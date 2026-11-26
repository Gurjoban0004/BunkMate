/**
 * POST /api/erp-attendance
 * Body: { token, persistentToken?, keepAlive? }
 *
 * keepAlive=true: only probes session liveness (one ERP round-trip), no parsing.
 *   → { success: true, alive: true } | the shared sessionExpired/needsOtp shape
 *
 * Normal flow: register table (primary, proven for this college) → mobile
 * summary cards (fallback). The session lifecycle — stale/dead detection, silent
 * re-login on the sealed device id, OTP hand-off — lives in api/_data-session.js.
 *
 * When the register is the source, the answer also carries `calendar`,
 * `registerSubjects` and `latestDate` — the exact payload /api/erp-calendar
 * returns. The register page IS the calendar; parsing it once here spares the
 * client a second fetch of the same page on every sync and during onboarding.
 * The client only falls back to /api/erp-calendar when `calendar` is absent
 * (summary-card fallback, or mock).
 *
 * SECURITY: all ERP communication and HTML parsing is server-side. The client
 * receives clean JSON only; nothing about the ERP's raw responses leaks out.
 */

const { setCorsHeaders, isSessionDead, isSessionStale, checkSessionAlive, mintSessionToken, ERP_BASE } = require('./_session-utils');
const { openSession, fetchWithLiveSession } = require('./_data-session');
const { isAdminRoll } = require('./_firebase-admin');
const {
    recordEndpointEvent = () => Promise.resolve(),
    readAttendanceSnapshot = async () => null,
    writeAttendanceSnapshot = async () => {},
} = require('./_activity');
const { saveResearch, RESEARCH_ID } = require('./_research');
const { saveStudentPhoto } = require('./_student-photo');
const { fetchSummaryV2, fetchRegisterLegacy, isRegisterTable } = require('./_erp-provider');
const { parseRegisterHTML, mockCalendar } = require('./erp-calendar');

// ─── HTML PARSING ────────────────────────────────────────────────────

function parseAttendanceHTML(htmlContent) {
    const subjects = [];
    const blockRegex = /class=["']tt-box-new["'][^>]*>([\s\S]*?)(?=class=["']tt-box-new["']|$)/gi;
    const cellRegex  = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    const stripTags  = (html) => html.replace(/<[^>]+>/g, '').trim();

    const blocks = htmlContent.match(blockRegex);
    if (blocks && blocks.length > 0) {
        for (const block of blocks) {
            cellRegex.lastIndex = 0;
            const cells    = block.match(/<td[^>]*>[\s\S]*?<\/td>/gi) || [];
            let textParts  = cells.map(c => stripTags(c)).filter(Boolean);

            if (textParts.length === 0) {
                const spans = block.match(/<(?:span|div|p)[^>]*>([^<]+)<\/(?:span|div|p)>/gi) || [];
                textParts   = spans.map(s => stripTags(s)).filter(Boolean);
            }

            const subject = extractSubjectFromParts(textParts, block);
            if (subject) subjects.push(subject);
        }
    }

    if (subjects.length === 0) {
        const allRows = htmlContent.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
        for (const row of allRows) {
            const cells     = row.match(/<td[^>]*>[\s\S]*?<\/td>/gi) || [];
            const textParts = cells.map(c => stripTags(c)).filter(Boolean);
            const subject   = extractSubjectFromParts(textParts, row);
            if (subject) subjects.push(subject);
        }
    }

    if (subjects.length === 0) {
        subjects.push(...extractFromGenericHTML(htmlContent));
    }

    return subjects;
}

/**
 * Extract Duty Leave (DL), Medical Leave (ML), and approved totals from ChalkPad
 * summary HTML blocks (`DL : 0`, `ML : 0`, `Total Approved DL : 0`, `Total Approved ML : 0`).
 */
function extractLeaveMeta(rawHtmlOrText) {
    const text = String(rawHtmlOrText || '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;?/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const appDlMatch = text.match(/Total\s+Approved\s+DL\s*:\s*(\d+)/i);
    const appMlMatch = text.match(/Total\s+Approved\s+ML\s*:\s*(\d+)/i);
    const stripped = text.replace(/Total\s+Approved\s+(?:DL|ML)\s*:\s*\d+/gi, ' ');
    const dlMatch = stripped.match(/\bDL\s*:\s*(\d+)/i);
    const mlMatch = stripped.match(/\bML\s*:\s*(\d+)/i);
    const hasLeaves = Boolean(appDlMatch || appMlMatch || dlMatch || mlMatch);
    return {
        hasLeaves,
        dl: dlMatch ? parseInt(dlMatch[1], 10) : 0,
        ml: mlMatch ? parseInt(mlMatch[1], 10) : 0,
        approvedDl: appDlMatch ? parseInt(appDlMatch[1], 10) : 0,
        approvedMl: appMlMatch ? parseInt(appMlMatch[1], 10) : 0,
    };
}

function mergeSummaryLeaves(subjects, summarySubjects) {
    if (!Array.isArray(summarySubjects) || summarySubjects.length === 0) return subjects;
    const byCode = new Map();
    const byName = new Map();
    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const s of summarySubjects) {
        if (s.code) byCode.set(String(s.code).trim().toUpperCase(), s);
        if (s.name) byName.set(norm(s.name), s);
    }
    return subjects.map((sub) => {
        const match = (sub.code && byCode.get(String(sub.code).trim().toUpperCase()))
            || (sub.name && byName.get(norm(sub.name)));
        if (!match) return sub;
        const dl = Math.max(Number(sub.dl) || 0, Number(match.dl) || 0);
        const ml = Math.max(Number(sub.ml) || 0, Number(match.ml) || 0);
        const approvedDl = Math.max(Number(sub.approvedDl) || 0, Number(match.approvedDl) || 0);
        const approvedMl = Math.max(Number(sub.approvedMl) || 0, Number(match.approvedMl) || 0);
        return {
            ...sub,
            ...(sub.teacher ? {} : match.teacher ? { teacher: match.teacher } : {}),
            ...(dl > 0 ? { dl } : {}),
            ...(ml > 0 ? { ml } : {}),
            ...(approvedDl > 0 ? { approvedDl } : {}),
            ...(approvedMl > 0 ? { approvedMl } : {}),
        };
    });
}

function extractSubjectFromParts(textParts, rawBlock) {
    if (textParts.length < 3) return null;

    let name = '', code = '', teacher = '', delivered = 0, attended = 0, absent = 0, percentage = 0;
    const numericParts = [];

    for (let i = 0; i < textParts.length; i++) {
        const part = textParts[i];
        if (part.includes('%') || (i === textParts.length - 1 && /^\d+\.?\d*$/.test(part))) {
            percentage = parseFloat(part.replace('%', '')) || 0;
            continue;
        }
        if (/^\d+$/.test(part)) { numericParts.push(parseInt(part)); continue; }
        if (/^[A-Z]{2,}\s*[-]?\s*\d{2,}/.test(part) && !code) { code = part; continue; }
        if (!name && part.length > 2 && !/^\d/.test(part) && !/^(from|to|date)/i.test(part)) { name = part; continue; }
        if (name && !teacher && part.length > 2 && !/^\d/.test(part) && !/^(from|to|date)/i.test(part)) { teacher = part; continue; }
    }

    if (numericParts.length >= 3) {
        let anchorIdx = -1;
        for (let i = 0; i < numericParts.length - 1; i++) {
            if (numericParts[i] >= numericParts[i + 1] && numericParts[i] <= 500) { anchorIdx = i; break; }
        }
        if (anchorIdx >= 0) {
            delivered = numericParts[anchorIdx];
            attended  = numericParts[anchorIdx + 1];
            absent    = numericParts[anchorIdx + 2] !== undefined ? numericParts[anchorIdx + 2] : delivered - attended;
        }
    }

    if (percentage === 0) {
        const m = rawBlock.match(/(\d+\.?\d*)\s*%/);
        if (m) percentage = parseFloat(m[1]);
    }

    if (!name || (delivered === 0 && attended === 0 && !/delivered\s*:\s*0/i.test(rawBlock))) return null;
    if (absent === 0 && delivered > attended) absent = delivered - attended;

    const leaveMeta = extractLeaveMeta(rawBlock);

    return {
        name, code: code || '', teacher: teacher || '',
        delivered, attended, absent,
        percentage: percentage || (delivered > 0 ? Math.round((attended / delivered) * 1000) / 10 : 0),
        ...(leaveMeta.hasLeaves ? {
            dl: leaveMeta.dl,
            ml: leaveMeta.ml,
            approvedDl: leaveMeta.approvedDl,
            approvedMl: leaveMeta.approvedMl,
        } : {}),
    };
}

function extractFromGenericHTML(html) {
    const subjects  = [];
    const plainText = html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;?/gi, ' ').replace(/\s+/g, ' ').trim();
    const regex     = /(.+?)\s+Teacher\s*:\s*(.+?)\s+From([\s\S]*?)Delivered\s*:\s*(\d+)\s+Attended\s*:\s*(\d+)\s+Absent\s*:\s*(\d+)([\s\S]*?)Total Percentage\s*:\s*([\d.]+)%(?:\s+Total\s+Approved\s+DL\s*:\s*(\d+))?(?:\s+Total\s+Approved\s+ML\s*:\s*(\d+))?/gi;

    let match;
    while ((match = regex.exec(plainText)) !== null) {
        let rawName    = match[1].replace(/Total Approved (?:DL|ML)\s*:\s*\d+/gi, '').replace(/\b(?:DL|ML)\s*:\s*\d+/gi, '').trim();
        const teacher  = match[2].trim();
        const delivered = parseInt(match[4], 10);
        const attended  = parseInt(match[5], 10);
        const absent    = parseInt(match[6], 10);
        const midMeta   = extractLeaveMeta(match[7]);
        const percentage = parseFloat(match[8]);
        const approvedDl = match[9] !== undefined ? parseInt(match[9], 10) : midMeta.approvedDl;
        const approvedMl = match[10] !== undefined ? parseInt(match[10], 10) : midMeta.approvedMl;
        const hasLeaves = midMeta.hasLeaves || match[9] !== undefined || match[10] !== undefined;

        let name = rawName, code = '';
        const codeMatch = rawName.match(/(.+?)\s+([A-Z0-9-]{5,})$/i);
        if (codeMatch && /\d/.test(codeMatch[2])) { name = codeMatch[1].trim(); code = codeMatch[2].trim(); }

        subjects.push({
            name, code, teacher, delivered, attended, absent, percentage,
            ...(hasLeaves ? {
                dl: midMeta.dl,
                ml: midMeta.ml,
                approvedDl,
                approvedMl,
            } : {}),
        });
    }
    return subjects;
}

// ─── HANDLER ─────────────────────────────────────────────────────────

const MOCK_SUBJECTS = [
    { name: 'Database Management Systems', code: 'CS201', teacher: 'Dr. John Doe', delivered: 30, attended: 24, absent: 6, percentage: 80 },
    { name: 'Data Structures & Algorithms', code: 'CS202', teacher: 'Prof. Jane Smith', delivered: 32, attended: 22, absent: 10, percentage: 68.8 },
    { name: 'Discrete Mathematics', code: 'MA201', teacher: 'Dr. Alan Turing', delivered: 28, attended: 21, absent: 7, percentage: 75 },
    { name: 'Computer Networks', code: 'CS203', teacher: 'Prof. Grace Hopper', delivered: 35, attended: 31, absent: 4, percentage: 88.6 },
    { name: 'Web Development', code: 'CS204', teacher: 'Dr. Tim Berners-Lee', delivered: 24, attended: 22, absent: 2, percentage: 91.7 },
];

async function fetchAttendance(sess) {
    // PRIMARY: the register (chalkpadpro) via the showAttendance warm-up + cookies —
    // the same path the calendar and timetable use.
    const register = await fetchRegisterLegacy(sess);
    const registerHtml = register.payload?.content || '';
    if (register.response.ok && isRegisterTable(registerHtml)) {
        return { response: register.response, payload: register.payload, htmlBody: registerHtml, source: 'register' };
    }

    // FALLBACK: mobilev2 commonPage/28 summary cards.
    const v2 = await fetchSummaryV2(sess);
    const v2Content = v2.payload?.content || v2.payload?.data?.content || '';
    if (v2.response.ok && v2Content) {
        return { response: v2.response, payload: v2.payload, htmlBody: v2Content, source: 'summary' };
    }

    return {
        response: register.response.ok ? register.response : v2.response,
        payload:  register.response.ok ? register.payload  : v2.payload,
        htmlBody: registerHtml || v2Content,
        source:   'summary',
    };
}

const attendanceIsDead = (r) => !r.response.ok || isSessionDead(r.payload, r.htmlBody);

// keepAlive: the ERP's own liveness probe, nothing else.
const probeSession = async (sess) => ({ alive: await checkSessionAlive(sess) });
const probeIsDead = (r) => r.alive === false;

module.exports = async function handler(req, res) {
    setCorsHeaders(res, req);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST')    return res.status(405).json({ error: 'Method not allowed' });
    if (!ERP_BASE) return res.status(500).json({ error: 'Server configuration error' });

    const opened = await openSession(req, res);
    if (!opened) return;
    const { session, persistentToken } = opened;
    const body = req.body || {};
    const keepAlive = body.keepAlive === true;
    const researchId = RESEARCH_ID.test(body.researchId || '') ? body.researchId : null;
    const consentedAt = typeof body.consentedAt === 'string' ? body.consentedAt.slice(0, 40) : undefined;

    if (session.isMock) {
        if (keepAlive) return res.status(200).json({ success: true, alive: true });
        // Same shape as the register path, so mock login exercises the branch
        // production takes rather than the summary-card fallback.
        const mock = mockCalendar();
        return res.status(200).json({
            success: true, subjects: MOCK_SUBJECTS,
            calendar: mock.calendar, registerSubjects: mock.subjects, latestDate: mock.latestDate,
            fetchedAt: new Date().toISOString(),
        });
    }

    const startedAt = Date.now();
    const preferCache = !keepAlive && !session.isMock && body.preferCache === true && body.force !== true;
    const rawCacheAge = Number(body.cacheMaxAgeMs);
    const cacheMaxAgeMs = Number.isFinite(rawCacheAge)
        ? Math.max(30000, Math.min(rawCacheAge, 5 * 60 * 1000))
        : 5 * 60 * 1000;

    if (preferCache && !isSessionStale(session)) {
        const cached = await readAttendanceSnapshot(session.rollNumber, { maxAgeMs: cacheMaxAgeMs });
        if (cached && Array.isArray(cached.subjects) && cached.subjects.length > 0) {
            await recordEndpointEvent({
                rollNumber: session.rollNumber,
                endpoint: 'attendance',
                ok: true,
                durationMs: Date.now() - startedAt,
                isMock: session.isMock,
            });
            return res.status(200).json({
                success: true,
                cached: true,
                cacheAgeMs: Math.max(0, Date.now() - cached.cachedAt),
                subjects: cached.subjects,
                ...(cached.calendar ? {
                    calendar: cached.calendar,
                    registerSubjects: cached.registerSubjects,
                    latestDate: cached.latestDate,
                } : {}),
                isAdmin: isAdminRoll(session.rollNumber),
                fetchedAt: cached.fetchedAt,
            });
        }
    }

    try {
        const live = await fetchWithLiveSession(
            res, session, persistentToken,
            keepAlive ? probeSession : fetchAttendance,
            keepAlive ? probeIsDead : attendanceIsDead,
        );
        if (!live) return;
        if (live.transient) {
            await recordEndpointEvent({
                rollNumber: session.rollNumber,
                endpoint: 'attendance',
                ok: false,
                durationMs: Date.now() - startedAt,
                error: 'transient_upstream',
                isMock: session.isMock,
            });
            return res.status(200).json({ success: true, subjects: [], transient: true, fetchedAt: new Date().toISOString() });
        }
        const { result, refreshedToken } = live;
        let nextToken = refreshedToken;

        // Run portrait backfill in parallel with HTML parsing and skip Firestore
        // entirely when this session token already verified it within 24 hours.
        const needsPhotoCheck = !live.session.photoCheckedAt
            || (Date.now() - live.session.photoCheckedAt) > 86400000;
        const photoPromise = needsPhotoCheck
            ? saveStudentPhoto(live.session).then(() => {
                live.session.photoCheckedAt = Date.now();
                nextToken = mintSessionToken(live.session, { username: live.session.rollNumber });
            }).catch(() => {})
            : Promise.resolve();

        if (keepAlive) {
            await photoPromise;
            const withToken = nextToken ? { token: nextToken } : {};
            return res.status(200).json({ success: true, alive: true, isAdmin: isAdminRoll(session.rollNumber), ...withToken });
        }

        const htmlContent = result.htmlBody;
        if (!htmlContent) {
            await photoPromise;
            const withToken = nextToken ? { token: nextToken } : {};
            if (result.response?.ok) {
                await recordEndpointEvent({
                    rollNumber: session.rollNumber,
                    endpoint: 'attendance',
                    ok: true,
                    durationMs: Date.now() - startedAt,
                    isMock: session.isMock,
                });
                return res.status(200).json({
                    success: true,
                    subjects: [],
                    empty: true,
                    isAdmin: isAdminRoll(session.rollNumber),
                    message: 'Attendance has not been uploaded yet for this session.',
                    fetchedAt: new Date().toISOString(),
                    ...withToken,
                });
            }
            await recordEndpointEvent({
                rollNumber: session.rollNumber,
                endpoint: 'attendance',
                ok: false,
                durationMs: Date.now() - startedAt,
                error: `empty_body_${result.response?.status || 0}`,
                isMock: session.isMock,
            });
            return res.status(502).json({ error: 'Empty response', message: 'The portal returned no attendance data.' });
        }

        // One parse, both answers. `register` is null on the summary-card fallback,
        // which carries totals only — the client then asks /api/erp-calendar.
        const register = result.source === 'register' ? parseRegisterHTML(htmlContent) : null;
        const needsLeaveSummary = !!register && (
            body.includeLeaves === true
            || !live.session.leaveCheckedAt
            || (Date.now() - live.session.leaveCheckedAt) > 3600000
        );
        const summaryLeavePromise = needsLeaveSummary
            ? fetchSummaryV2(live.session).then((v2) => {
                const v2Content = v2?.payload?.content || v2?.payload?.data?.content || '';
                if (v2?.response?.ok && v2Content) {
                    const parsed = parseAttendanceHTML(v2Content);
                    if (parsed.length > 0) {
                        live.session.leaveCheckedAt = Date.now();
                        nextToken = mintSessionToken(live.session, { username: live.session.rollNumber });
                        return parsed;
                    }
                }
                return null;
            }).catch(() => null)
            : Promise.resolve(null);

        const baseSubjects = register
            ? (register.subjects || []).map(s => ({
                name: s.name,
                code: s.code,
                teacher: s.teacher || '',
                delivered: s.total,
                attended: s.attended,
                absent: Math.max(0, (s.total || 0) - (s.attended || 0)),
                percentage: s.percentage,
                ...(s.dl > 0 ? { dl: s.dl } : {}),
                ...(s.ml > 0 ? { ml: s.ml } : {}),
            }))
            : parseAttendanceHTML(htmlContent);

        const summarySubjects = await summaryLeavePromise;
        const subjects = summarySubjects ? mergeSummaryLeaves(baseSubjects, summarySubjects) : baseSubjects;

        if (subjects.length === 0) {
            const isEmptyState = /not uploaded|no records?\s*found|no data|attendance not/i.test(htmlContent);
            const hasDataStructure = /tt-box-new|id=['"]subject_\d+['"]|delivered\s*:/i.test(htmlContent);
            if (isEmptyState || (!hasDataStructure && htmlContent.length < 4000)) {
                await Promise.all([
                    photoPromise,
                    recordEndpointEvent({
                        rollNumber: session.rollNumber,
                        endpoint: 'attendance',
                        ok: true,
                        durationMs: Date.now() - startedAt,
                        isMock: session.isMock,
                    }),
                ]);
                const withToken = nextToken ? { token: nextToken } : {};
                return res.status(200).json({
                    success: true, subjects: [], empty: true,
                    isAdmin: isAdminRoll(session.rollNumber),
                    message: 'Attendance has not been uploaded yet for this session.',
                    fetchedAt: new Date().toISOString(),
                    ...withToken,
                });
            }
            console.warn('[ATTENDANCE] parse produced no subjects', JSON.stringify({ source: result.source, length: htmlContent.length }));
            await Promise.all([
                photoPromise,
                recordEndpointEvent({
                    rollNumber: session.rollNumber,
                    endpoint: 'attendance',
                    ok: true,
                    durationMs: Date.now() - startedAt,
                    parserErrors: [{ endpoint: 'attendance', message: `0 subjects parsed (${result.source}, len ${htmlContent.length})` }],
                    isMock: session.isMock,
                }),
            ]);
            const withToken = nextToken ? { token: nextToken } : {};
            return res.status(200).json({
                success: true, subjects: [],
                isAdmin: isAdminRoll(session.rollNumber),
                warning: 'Could not parse attendance data. The portal layout may have changed.',
                ...withToken,
            });
        }

        // The register carries the day-by-day calendar too. Shipping it here is what
        // lets the client skip /api/erp-calendar — same data, one fetch instead of two.
        const withCalendar = register && Object.keys(register.calendar).length > 0
            ? { calendar: register.calendar, registerSubjects: register.subjects, latestDate: register.latestDate }
            : {};
        const fetchedAt = new Date().toISOString();

        // Research dataset + portrait + snapshot cache + telemetry settle in parallel before response freezes instance.
        await Promise.all([
            photoPromise,
            register ? saveResearch(researchId, { marks: register.marks, subjects: register.subjects }, consentedAt) : Promise.resolve(),
            writeAttendanceSnapshot(session.rollNumber, { subjects, ...withCalendar, fetchedAt }),
            recordEndpointEvent({
                rollNumber: session.rollNumber,
                endpoint: 'attendance',
                ok: true,
                durationMs: Date.now() - startedAt,
                isMock: session.isMock,
            }),
        ]);
        const withToken = nextToken ? { token: nextToken } : {};

        return res.status(200).json({
            success: true, subjects, ...withCalendar,
            isAdmin: isAdminRoll(session.rollNumber),
            fetchedAt, ...withToken,
        });

    } catch (err) {
        console.error('ERP attendance fetch error:', err.message);
        await recordEndpointEvent({
            rollNumber: session.rollNumber,
            endpoint: 'attendance',
            ok: false,
            durationMs: Date.now() - startedAt,
            error: err.message,
            isMock: session.isMock,
        });
        return res.status(502).json({ error: 'Fetch failed', message: 'Could not retrieve attendance. Please try again.' });
    }
};

module.exports.parseAttendanceHTML = parseAttendanceHTML;
module.exports.extractLeaveMeta = extractLeaveMeta;
module.exports.mergeSummaryLeaves = mergeSummaryLeaves;
