/**
 * ERP provider — every HTTP round-trip to the university portal lives here.
 *
 * Only paths verified live against this ERP remain (2026-07-17 → 2026-07-20 captures):
 *   /mobilev2/appLoginAuthV2                       login (status 1 trusted, 4 = OTP sent)
 *   /mobilev2/verifyOtp                            OTP verify → session + securityToken
 *   /mobilev2/showAttendance                       warm-up that binds the server session (cookies)
 *   /chalkpadpro/studentDetails/getAttendanceRegister   the day-wise register (primary data source)
 *   /mobilev2/commonPage 28 / 99                   attendance summary cards / weekly timetable grid
 *
 * The old /mobile/* (no securityToken) and speculative timetable endpoints were
 * removed: none returned data on this ERP, and a miss fanned out into a dozen
 * requests per sync — exactly the traffic pattern that gets an egress IP blocked.
 */

const ERP_BASE = process.env.ERP_BASE_URL;

const LEGACY_HEADERS = {
    'Content-Type': 'application/x-www-form-urlencoded',
    'User-Agent': 'Dalvik/2.1.0 (Linux; U; Android 10; SM-G960F)',
    'Accept': '*/*',
    'Cache-Control': 'no-cache',
    'Pragma': 'no-cache',
};

function encodeForm(obj) {
    return Object.entries(obj)
        .filter(([, value]) => value !== undefined && value !== null)
        .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
        .join('&');
}

async function readErpText(response) {
    if (typeof response.text === 'function') return response.text();
    if (typeof response.json === 'function') return JSON.stringify(await response.json());
    return '';
}

async function readErpPayload(response) {
    const text = (await readErpText(response)).trim();
    if (!text) return {};

    try {
        return JSON.parse(text);
    } catch {
        const jsonStart = Math.min(
            ...['{', '['].map(ch => {
                const idx = text.indexOf(ch);
                return idx === -1 ? Number.POSITIVE_INFINITY : idx;
            })
        );
        if (Number.isFinite(jsonStart)) {
            try {
                return JSON.parse(text.slice(jsonStart));
            } catch {
                // Fall through to raw HTML.
            }
        }
    }

    return { content: text };
}

function firstDataItem(data) {
    if (Array.isArray(data)) return data[0] || null;
    return data || null;
}

function parseLegacySession(payload) {
    const firstUser = firstDataItem(payload?.data) || payload || {};
    const session = {
        userId: String(firstUser.userId || payload?.userId || ''),
        sessionId: String(firstUser.sessionId || payload?.sessionId || ''),
        roleId: String(firstUser.roleId || payload?.roleId || ''),
        apiKey: String(firstUser.apiKey || firstUser.appKey || payload?.apiKey || ''),
        // securityToken is server-issued at login (top-level `token`); required by /mobilev2/*.
        securityToken: String(payload?.token || firstUser.token || ''),
        studentId: String(firstUser.studentId || firstUser.id || payload?.studentId || ''),
        studentName: String(firstUser.name || firstUser.profileName || payload?.name || ''),
        studentPhoto: String(firstUser.photo || payload?.photo || ''),
        otpHint: String(payload?.mobileString || ''),
    };

    // roleId==2 (parent) acts on the child's userId.
    if (session.roleId === '2' && firstUser.fatherUserId) {
        session.userId = String(firstUser.fatherUserId);
    }

    if (!session.userId) return null;
    return session;
}

/**
 * Reject a login payload that the ERP treated as a failure.
 *
 * The MFA challenge is status 4 and is NOT a failure — it means the credentials were
 * accepted and an OTP was sent. Only an explicit failure marker counts.
 *
 * Keeps `ERP_REJECTED` for credential/OTP mismatches and adds explicit error
 * codes for official ChalkPad branches (`verificationStatus == 8`, status `3`
 * missing contact, status `5` missing email, or unexpected HTML portal responses)
 * so 502 "college not responding" is reserved strictly for actual outages.
 *
 * The thrown error carries `erpShape`: the payload's keys and its status/error/message
 * fields, never a credential, so a rejected login is diagnosable from the logs.
 */
function stripHtmlTags(text) {
    return String(text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function makeErpError(message, code, extra = {}) {
    const err = new Error(message);
    err.code = code;
    Object.assign(err, extra);
    return err;
}

function sanitizeErpShape(payload) {
    if (!payload || typeof payload !== 'object') return { type: typeof payload };
    return {
        keys: Object.keys(payload),
        status: payload.status,
        error: payload.error,
        verificationStatus: payload.verificationStatus,
        message: payload.message ? stripHtmlTags(payload.message).slice(0, 120) : undefined,
        validation: payload.validation ? stripHtmlTags(payload.validation).slice(0, 120) : undefined,
        hasAuthUserId: Boolean(payload.authUserId),
    };
}

function assertNotLoginFailure(payload) {
    const status = String(payload?.status ?? '').toLowerCase();
    // `error` is only a failure when it carries something. Some ERP responses include
    // the key set to '', '0', false or null on a perfectly good challenge.
    const errorField = payload?.error;
    const hasError = errorField !== undefined && errorField !== null
        && errorField !== '' && errorField !== false
        && String(errorField).toLowerCase() !== '0' && String(errorField).toLowerCase() !== 'false';

    if (String(payload?.verificationStatus ?? '') === '8' || (payload?.validation && !hasError && status !== '1' && status !== '4')) {
        throw makeErpError(
            stripHtmlTags(payload?.validation || payload?.message) || 'Please check your login details and try again.',
            'ERP_VALIDATION',
            { erpShape: sanitizeErpShape(payload) },
        );
    }

    if (status === '3') {
        throw makeErpError(
            stripHtmlTags(payload?.message) || 'Please update your contact information with your institute admin to receive the OTP.',
            'ERP_CONTACT_MISSING',
            { erpShape: sanitizeErpShape(payload) },
        );
    }

    if (status === '5') {
        throw makeErpError(
            stripHtmlTags(payload?.message) || 'Please update your email address with your institute admin to receive the OTP.',
            'ERP_EMAIL_MISSING',
            { erpShape: sanitizeErpShape(payload) },
        );
    }

    if (hasError || status === '0' || status === 'error' || status === 'fail') {
        throw makeErpError(
            stripHtmlTags(payload?.message || payload?.mobileString) || 'ERP credentials rejected',
            'ERP_REJECTED',
            {
                erpShape: sanitizeErpShape(payload),
                ...(payload?.otpAttempt !== undefined ? { otpAttempt: payload.otpAttempt } : {}),
            },
        );
    }

    if (payload && typeof payload === 'object' && !('status' in payload) && typeof payload.content === 'string') {
        throw makeErpError(
            'The college portal returned a temporary web page instead of a login response.',
            'ERP_PORTAL_UNEXPECTED',
            { erpShape: sanitizeErpShape(payload) },
        );
    }
}

async function postLegacy(path, body, extraHeaders = {}, timeoutMs = 15000) {
    const init = {
        method: 'POST',
        headers: { ...LEGACY_HEADERS, ...extraHeaders },
        body: encodeForm(body),
    };
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' && timeoutMs > 0) {
        init.signal = AbortSignal.timeout(timeoutMs);
    }
    let response;
    try {
        response = await fetch(`${ERP_BASE}${path}`, init);
    } catch (err) {
        const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError' || err?.code === 'ETIMEDOUT';
        throw makeErpError(
            isTimeout ? 'College portal timed out' : (err?.message || 'Could not reach the college portal'),
            isTimeout ? 'ERP_TIMEOUT' : 'ERP_NETWORK',
        );
    }
    const payload = await readErpPayload(response);
    return { response, payload };
}

// Dev-only mock login: with it on, anyone can mint a session for ANY roll number
// (including the admin) using the bypass password, with no real ERP auth at all.
//
// ALLOW_MOCK_LOGIN alone is NOT enough to turn it on. Vercel stamps VERCEL_ENV
// on every deployment, so a production deploy refuses the bypass even if the
// variable is set there by accident — the one failure mode nobody would notice,
// because the app keeps working perfectly while the door stands open.
const IS_PRODUCTION = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
const MOCK_LOGIN_ENABLED = process.env.ALLOW_MOCK_LOGIN === '1' && !IS_PRODUCTION;

if (process.env.ALLOW_MOCK_LOGIN === '1' && IS_PRODUCTION) {
    console.error('[SECURITY] ALLOW_MOCK_LOGIN is set in production and was IGNORED. Remove it from the deployment environment.');
}

function mockSession(deviceIdUUID) {
    return {
        userId: 'mock-user-id',
        sessionId: 'mock-session-id',
        roleId: 'mock-role-id',
        apiKey: 'mock-api-key',
        securityToken: 'mock-security-token',
        deviceIdUUID,
        studentId: 'mock-student-id',
        studentName: 'Mock Student',
        studentPhoto: '',
        isMock: true,
    };
}

async function loginLegacy(username, password, deviceIdUUID = '') {
    if (MOCK_LOGIN_ENABLED && ((username && username.toLowerCase().startsWith('mock')) || password === 'presence-mock-bypass')) {
        // A mock username containing "otp" takes the OTP branch. Without it the
        // mock only ever exercised the trusted-device path, so the screen every
        // first-time student actually sees could not be run locally at all.
        const wantsOtp = String(username || '').toLowerCase().includes('otp');
        return {
            status: wantsOtp ? '4' : '1',
            authUserId: 'mock-auth-user-id',
            otpHint: 'email address moc****@example.edu',
            session: wantsOtp ? null : mockSession(deviceIdUUID),
        };
    }

    // A device that has completed MFA once is trusted and returns status==1
    // (session + token) with NO OTP. deviceIdUUID identifies that device.
    const { response, payload } = await postLegacy('/mobilev2/appLoginAuthV2', {
        txtUsername: username,
        txtPassword: password,
        deviceIdUUID,
        device: 'android',
    });
    if (!response.ok) {
        throw makeErpError(
            `ERP login request failed (${response.status || 'http'})`,
            response.status >= 500 ? 'ERP_HTTP_5XX' : 'ERP_HTTP_ERROR',
            { httpStatus: response.status },
        );
    }
    assertNotLoginFailure(payload);

    const session = parseLegacySession(payload);
    if (session) session.deviceIdUUID = deviceIdUUID;
    const status = String(payload?.status ?? '');
    const authUserId = payload?.authUserId || session?.userId || payload?.userId;
    if (!authUserId) {
        if (payload && typeof payload === 'object' && 'status' in payload && status !== '1' && status !== '4') {
            throw makeErpError(
                stripHtmlTags(payload?.message) || 'Your portal account is inactive or restricted. Please contact your institute admin.',
                'ERP_INACTIVE',
                { erpShape: sanitizeErpShape(payload) },
            );
        }
        throw makeErpError('No authUserId in ERP login response', 'ERP_PORTAL_UNEXPECTED', { erpShape: sanitizeErpShape(payload) });
    }

    return {
        // The ERP's own verdict: '1' = trusted device (full session), '4' = OTP sent.
        status,
        authUserId: String(authUserId),
        otpHint: payload.mobileString || '',
        session,
    };
}

async function verifyOtpLegacy(authUserId, otp, deviceIdUUID = '') {
    if (MOCK_LOGIN_ENABLED && (authUserId === 'mock-auth-user-id' || (authUserId && authUserId.startsWith('mock')))) {
        return mockSession(deviceIdUUID);
    }

    // Verified live 2026-07-17: the fresh-device OTP-verify endpoint is /mobilev2/verifyOtp.
    // It returns status:1 with res.data.token = the securityToken, which parseLegacySession reads.
    const { response, payload } = await postLegacy('/mobilev2/verifyOtp', {
        deviceIdUUID,
        OTPText: otp,
        authUserId,
    });
    if (!response.ok) {
        throw makeErpError(
            `OTP verification request failed (${response.status || 'http'})`,
            response.status >= 500 ? 'ERP_HTTP_5XX' : 'ERP_HTTP_ERROR',
        );
    }
    assertNotLoginFailure(payload);

    const session = parseLegacySession(payload);
    if (session) session.deviceIdUUID = deviceIdUUID;
    if (!session?.userId || !session.sessionId) {
        throw makeErpError('Unexpected ERP OTP response', 'INVALID_OTP', {
            ...(payload?.otpAttempt !== undefined ? { otpAttempt: payload.otpAttempt } : {}),
        });
    }
    return session;
}

/** Resend OTP through the official ChalkPad endpoint without replaying passwords. */
async function resendOtpLegacy({ authRoleId = '4', authUserId, shareWith = '' }) {
    if (MOCK_LOGIN_ENABLED && String(authUserId).startsWith('mock')) {
        return { status: '4', otpHint: 'email address moc****@example.edu' };
    }
    const { response, payload } = await postLegacy('/mobile/resendOtpV2', {
        authRoleId: String(authRoleId || '4'),
        authUserId: String(authUserId),
        shareWith: String(shareWith || ''),
    });
    if (!response.ok) throw makeErpError('Could not resend OTP', response.status >= 500 ? 'ERP_HTTP_5XX' : 'ERP_HTTP_ERROR');
    assertNotLoginFailure(payload);
    return {
        status: String(payload?.status ?? ''),
        otpHint: String(payload?.mobileString || ''),
    };
}

/** Generate OTP sent to father/mother/guardian when portal returns `generatesendparent`. */
async function generateParentOtpLegacy({ authRoleId = '4', authUserId, shareWith }) {
    if (MOCK_LOGIN_ENABLED && String(authUserId).startsWith('mock')) {
        return { status: '4', otpHint: `${shareWith || 'parent'}'s registered contact` };
    }
    const { response, payload } = await postLegacy('/mobile/generateSendParentOTP', {
        authRoleId: String(authRoleId || '4'),
        authUserId: String(authUserId),
        shareWith: String(shareWith),
    });
    if (!response.ok) throw makeErpError('Could not send parent OTP', response.status >= 500 ? 'ERP_HTTP_5XX' : 'ERP_HTTP_ERROR');
    assertNotLoginFailure(payload);
    return {
        status: String(payload?.status ?? ''),
        otpHint: String(payload?.mobileString || ''),
    };
}

/** Forward forgot-password request using ChalkPad's `loginManager/forgotPassword`. */
async function forgotPasswordLegacy(username) {
    const { response, payload } = await postLegacy('/loginManager/forgotPassword', {
        txtForgotPassword: String(username || '').trim(),
        submitClose: '1',
    });
    if (!response.ok) throw makeErpError('Password reset request failed', response.status >= 500 ? 'ERP_HTTP_5XX' : 'ERP_HTTP_ERROR');
    const raw = typeof payload?.content === 'string'
        ? payload.content
        : (typeof payload?.message === 'string' ? payload.message : JSON.stringify(payload || ''));
    const parts = raw.split('|');
    const code = String(parts[0] || '').trim();
    let msg = parts.slice(1).join('|').replace(/~/g, '.');
    if (code === '10' && msg.includes('-')) {
        msg = msg.split('-').slice(1).join('-');
    }
    msg = stripHtmlTags(msg);
    if (code === '0') {
        return { ok: true, message: msg || 'Password reset instructions have been sent to your registered email.' };
    }
    if (code === '10') {
        return { ok: false, message: msg || 'No matching account was found for that roll number.' };
    }
    throw makeErpError('The college portal returned an unexpected password reset response.', 'ERP_PORTAL_UNEXPECTED');
}

// ── Session-bound data calls ──────────────────────────────────────────

function sessionForm(session) {
    return {
        userId: session.userId,
        sessionId: session.sessionId,
        roleId: session.roleId,
        apiKey: session.apiKey,
        securityToken: session.securityToken || '',
        deviceIdUUID: session.deviceIdUUID || '',
    };
}

// Set-Cookie name=value pairs from a response, across the ways runtimes expose them.
function extractCookies(resp) {
    const cookies = [];
    const add = (c) => {
        const name = String(c || '').trim().split(';')[0];
        if (name && !cookies.includes(name)) cookies.push(name);
    };
    try { if (typeof resp.headers.getSetCookie === 'function') resp.headers.getSetCookie().forEach(add); } catch { /* ignore */ }
    try { if (typeof resp.headers.raw === 'function') (resp.headers.raw()['set-cookie'] || []).forEach(add); } catch { /* ignore */ }
    try { const single = resp.headers.get('set-cookie'); if (single) single.split(/,(?=[^;]*=)/).forEach(add); } catch { /* ignore */ }
    return cookies.join('; ');
}

const COOKIE_TTL_MS = 10 * 60 * 1000;

function freshSessionCookies(session) {
    if (!session?.cookies || !Number.isFinite(session.cookiesAt)) return '';
    return (Date.now() - session.cookiesAt) < COOKIE_TTL_MS ? String(session.cookies) : '';
}

function rememberCookies(session, cookies) {
    if (!session || !cookies) return;
    session.cookies = String(cookies).slice(0, 1024);
    session.cookiesAt = Date.now();
    session._cookiesRefreshed = true;
}

/**
 * The ERP binds its server-side session on /mobilev2/showAttendance and hands back
 * PHPSESSID/ci_session. Every data call needs those cookies or it reads as a dead
 * session. Failure here is non-fatal — the data call is still attempted.
 */
async function warmup(session) {
    try {
        const init = {
            method: 'POST',
            headers: LEGACY_HEADERS,
            redirect: 'manual',
            body: encodeForm({ prevNext: '0', month: '', ...sessionForm(session) }),
        };
        if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
            init.signal = AbortSignal.timeout(10000);
        }
        const resp = await fetch(`${ERP_BASE}/mobilev2/showAttendance`, init);
        const cookies = extractCookies(resp);
        await resp.text(); // drain
        rememberCookies(session, cookies);
        return cookies;
    } catch {
        return '';
    }
}

const withCookies = (cookies) => (cookies ? { Cookie: cookies } : {});

/** Official app's personalInformation request; returns only the portrait URL. */
async function fetchStudentPhotoV2(session) {
    const response = await fetch(`${ERP_BASE}/mobilev2/getUserDetails`, {
        method: 'POST',
        headers: LEGACY_HEADERS,
        body: encodeForm(sessionForm(session)),
        signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const payload = await readErpPayload(response);
    const profile = firstDataItem(payload?.data || payload);
    return typeof profile?.photo === 'string' ? profile.photo : null;
}

/** Attendance summary cards (commonPage 28). Fallback when the register is unavailable. */
async function fetchSummaryV2(session) {
    const cached = freshSessionCookies(session);
    const cookies = cached || await warmup(session);
    const first = await postLegacy('/mobilev2/commonPage',
        { commonPageId: '28', device: 'android', ...sessionForm(session) },
        withCookies(cookies));
    if (cached && (!first.response.ok || !(first.payload?.content || first.payload?.data?.content))) {
        const fresh = await warmup(session);
        if (fresh && fresh !== cached) {
            return postLegacy('/mobilev2/commonPage',
                { commonPageId: '28', device: 'android', ...sessionForm(session) },
                withCookies(fresh));
        }
    }
    return first;
}

/** The full published weekly timetable grid (commonPage 99) — verified live 2026-07-20. */
async function fetchTimetableV2(session) {
    const cached = freshSessionCookies(session);
    const cookies = cached || await warmup(session);
    const first = await postLegacy('/mobilev2/commonPage',
        { commonObj: '', commonPageId: '99', device: '', ...sessionForm(session) },
        withCookies(cookies));
    if (cached && (!first.response.ok || !first.payload?.content)) {
        const fresh = await warmup(session);
        if (fresh && fresh !== cached) {
            return postLegacy('/mobilev2/commonPage',
                { commonObj: '', commonPageId: '99', device: '', ...sessionForm(session) },
                withCookies(fresh));
        }
    }
    return first;
}

function isRegisterTable(html) {
    return !!html && /id=['"]subject_\d+['"]/.test(html) && html.includes('<thead');
}

/**
 * The day-wise attendance register — the primary data source. Reuses cached
 * warm-up cookies (sealed inside the session token) when fresh (<10m) to cut
 * one portal round-trip per sync; falls back cleanly to warm-up + bare shapes.
 */
async function fetchRegisterLegacy(session) {
    const body = { studentId: session.studentId, ...sessionForm(session) };
    let last = null;

    const tryFetch = async (headers) => {
        try {
            const init = {
                method: 'POST',
                headers: { ...LEGACY_HEADERS, ...headers },
                body: encodeForm(body),
            };
            if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
                init.signal = AbortSignal.timeout(15000);
            }
            const resp = await fetch(`${ERP_BASE}/chalkpadpro/studentDetails/getAttendanceRegister`, init);
            const text = await resp.text();
            last = { response: resp, payload: { content: text } };
            return resp.ok && isRegisterTable(text);
        } catch {
            return false;
        }
    };

    const cached = freshSessionCookies(session);
    if (cached && await tryFetch(withCookies(cached))) {
        return last;
    }

    const fresh = await warmup(session);
    for (const headers of [withCookies(fresh), {}]) {
        if (await tryFetch(headers)) return last;
    }

    return last || { response: { ok: false, status: 0 }, payload: { content: '' } };
}

module.exports = {
    LEGACY_HEADERS,
    assertNotLoginFailure,
    encodeForm,
    readErpPayload,
    parseLegacySession,
    loginLegacy,
    verifyOtpLegacy,
    resendOtpLegacy,
    generateParentOtpLegacy,
    forgotPasswordLegacy,
    fetchSummaryV2,
    fetchTimetableV2,
    fetchRegisterLegacy,
    fetchStudentPhotoV2,
    isRegisterTable,
};
