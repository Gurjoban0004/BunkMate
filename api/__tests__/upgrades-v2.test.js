/** @jest-environment node */

process.env.ENCRYPTION_SECRET = process.env.ENCRYPTION_SECRET || '0123456789abcdef0123456789abcdef';
process.env.ERP_BASE_URL = process.env.ERP_BASE_URL || 'https://cuiet.codebrigade.in';

const makeRes = () => {
    const res = {
        statusCode: 200,
        body: null,
        headers: {},
        setHeader(k, v) { this.headers[k] = v; },
        status(c) { this.statusCode = c; return this; },
        json(b) { this.body = b; return this; },
        end() { return this; },
    };
    return res;
};

const htmlResponse = (html, ok = true, status = 200) => ({
    ok,
    status,
    headers: { get: () => '' },
    text: async () => html,
});

const REGISTER_WITH_LEAVES = `
<html><body>
<table border='1'>
<thead>
    <tr>
        <th>Count</th>
        <th>Software Engineering<br>(24CSE0318)</th>
        <th>1<br>08-08<br>1</th>
        <th>2<br>09-08<br>1</th>
        <th>3<br>10-08<br>1</th>
        <th>4<br>11-08<br>1</th>
    </tr>
</thead>
<tbody>
    <tr id='subject_501'>
        <td>Marks</td>
        <td id='subject_501_2026_08_08_1'>1</td>
        <td id='subject_501_2026_08_09_1'>DL</td>
        <td id='subject_501_2026_08_10_1'>ML</td>
        <td id='subject_501_2026_08_11_1'>X</td>
        <td class='total_501'>3/4</td>
        <td class='percent_501'>75%</td>
    </tr>
</tbody>
</table>
</body></html>`;

const SUMMARY_WITH_APPROVED_LEAVES = `
<div class='timetable-cont'><div id='timeTableMainDiv'><div class='timetable-wrap'><div id='timetable-container-content' class='timetable-container'>
<div class='tt-box-new'><div class='tt-details'>
    <div class='tt-period-number'><span>Software Engineering</span><span>24CSE0318</span></div>
    <div class='tt-period-name'><b>Teacher :&nbsp</b>Dr. Mehta</div>
    <div class='tt-period-name'><b>From :&nbsp</b>01 Aug 2026&nbsp;<b>TO :&nbsp</b>31 Aug 2026</div>
    <div class='tt-period-name'><b>Delivered :&nbsp</b>4</div>
    <div class='tt-period-name'><b>Attended :&nbsp</b>3</div>
    <div class='tt-period-name'><b>Absent :&nbsp</b>1</div>
    <div class='tt-period-name'><b>DL :&nbsp</b>2&nbsp;<b>ML :&nbsp</b>1</div>
    <div class='tt-period-name'><b>Total Percentage :&nbsp</b>75%</div>
    <div class='tt-period-name'><b>Total Approved DL :&nbsp</b>1</div>
    <div class='tt-period-name'><b>Total Approved ML :&nbsp</b>1</div>
</div></div></div></div></div></div>`;

describe('Area 1 — Short-TTL attendance snapshot cache', () => {
    beforeEach(() => jest.resetModules());
    afterEach(() => { global.fetch = undefined; });

    test('readAttendanceSnapshot / writeAttendanceSnapshot enforces 5m TTL and degrades without doc()', async () => {
        const docs = new Map();
        const adminDb = {
            doc: (path) => ({
                get: async () => (docs.has(path) ? { exists: true, data: () => docs.get(path) } : { exists: false }),
                set: async (data) => { docs.set(path, data); },
            }),
            collection: () => ({ add: async () => ({ id: 'x' }) }),
        };
        jest.doMock('../_firebase-admin', () => ({ adminDb, isAdminRoll: () => false }));
        jest.doMock('firebase-admin/firestore', () => ({
            FieldValue: { serverTimestamp: () => '@ts', increment: (n) => n, arrayUnion: (v) => v },
        }));

        const { writeAttendanceSnapshot, readAttendanceSnapshot } = require('../_activity');
        await writeAttendanceSnapshot('2410990101', {
            subjects: [{ name: 'OS', code: '24CSE0310', delivered: 10, attended: 9, absent: 1, percentage: 90 }],
            fetchedAt: '2026-10-01T08:00:00Z',
        });

        const fresh = await readAttendanceSnapshot('2410990101');
        expect(fresh.subjects).toHaveLength(1);
        expect(await readAttendanceSnapshot('a/../bad')).toBeNull();

        // Simulate stale cached entry > 5m
        docs.get('admin/activity/attendanceCache/2410990101').cachedAt = Date.now() - 6 * 60 * 1000;
        expect(await readAttendanceSnapshot('2410990101')).toBeNull();

        // Degrades cleanly if mock adminDb lacks doc()
        jest.resetModules();
        jest.doMock('../_firebase-admin', () => ({ adminDb: { collection: () => ({ add: async () => ({}) }) }, isAdminRoll: () => false }));
        jest.doMock('firebase-admin/firestore', () => ({
            FieldValue: { serverTimestamp: () => '@ts', increment: (n) => n, arrayUnion: (v) => v },
        }));
        const activityNoDoc = require('../_activity');
        await expect(activityNoDoc.readAttendanceSnapshot('2410990101')).resolves.toBeNull();
        await expect(activityNoDoc.writeAttendanceSnapshot('2410990101', { subjects: [{ name: 'OS' }] })).resolves.toBeUndefined();
    });

    test('/api/erp-attendance serves preferCache hit without hitting portal and force=true bypasses cache', async () => {
        const docs = new Map();
        jest.doMock('../_firebase-admin', () => ({
            adminDb: {
                doc: (path) => ({
                    get: async () => (docs.has(path) ? { exists: true, data: () => docs.get(path) } : { exists: false }),
                    set: async (data) => { docs.set(path, data); },
                }),
                collection: () => ({ add: async () => ({ id: 'e1' }) }),
            },
            isAdminRoll: () => false,
        }));
        jest.doMock('firebase-admin/firestore', () => ({
            FieldValue: { serverTimestamp: () => '@ts', increment: (n) => n, arrayUnion: (v) => v },
        }));
        jest.doMock('../_rate-limit', () => ({
            tooManyAttempts: async () => false,
            tooManyAttemptsMemory: async () => false,
        }));
        jest.doMock('../_revocation', () => ({ blockIfRevoked: async () => false }));
        jest.doMock('../_student-photo', () => ({ saveStudentPhoto: async () => {}, studentPhotoUrl: () => null }));
        jest.doMock('../_research', () => ({ saveResearch: async () => {}, RESEARCH_ID: /^[a-f0-9-]{36}$/i }));

        const { encryptSession } = require('../_session-utils');
        const token = encryptSession({
            rollNumber: '2410990202', userId: '22', sessionId: '1', roleId: '4',
            apiKey: 'k', securityToken: 'sec', studentId: '22', photoCheckedAt: Date.now(), leaveCheckedAt: Date.now(),
        });

        // Pre-seed cache snapshot
        docs.set('admin/activity/attendanceCache/2410990202', {
            subjects: [{ name: 'Software Engineering', code: '24CSE0318', delivered: 4, attended: 3, absent: 1, percentage: 75, approvedDl: 1 }],
            calendar: { '2026-08-09': { 'Software Engineering': { status: 'present', leaveType: 'DL', units: 1, attendedUnits: 1 } } },
            registerSubjects: [{ name: 'Software Engineering', code: '24CSE0318', erpSubjectId: '501', attended: 3, total: 4, percentage: 75 }],
            latestDate: '2026-08-09',
            fetchedAt: '2026-08-09T10:00:00.000Z',
            cachedAt: Date.now() - 45000,
        });

        let fetchCount = 0;
        global.fetch = jest.fn(async (url) => {
            fetchCount += 1;
            if (String(url).includes('getAttendanceRegister')) return htmlResponse(REGISTER_WITH_LEAVES);
            if (String(url).includes('commonPage')) return htmlResponse(JSON.stringify({ content: SUMMARY_WITH_APPROVED_LEAVES }));
            return htmlResponse('');
        });

        const handler = require('../erp-attendance');
        const cacheRes = makeRes();
        await handler({ method: 'POST', headers: {}, body: { token, preferCache: true } }, cacheRes);
        expect(cacheRes.statusCode).toBe(200);
        expect(cacheRes.body.cached).toBe(true);
        expect(cacheRes.body.subjects[0].approvedDl).toBe(1);
        expect(fetchCount).toBe(0);

        const forceRes = makeRes();
        await handler({ method: 'POST', headers: {}, body: { token, preferCache: true, force: true, includeLeaves: true } }, forceRes);
        expect(forceRes.statusCode).toBe(200);
        expect(forceRes.body.cached).toBeUndefined();
        expect(fetchCount).toBeGreaterThanOrEqual(1);
        expect(forceRes.body.subjects[0]).toMatchObject({ dl: 2, ml: 1, approvedDl: 1, approvedMl: 1, teacher: 'Dr. Mehta' });
    });
});

describe('Area 2 — DL/ML HTML and register parsing', () => {
    test('parseAttendanceHTML parses DL/ML and Total Approved DL/ML cleanly without corrupting subject names', () => {
        const { parseAttendanceHTML } = require('../erp-attendance');
        const parsed = parseAttendanceHTML(SUMMARY_WITH_APPROVED_LEAVES);
        expect(parsed).toHaveLength(1);
        expect(parsed[0]).toMatchObject({
            name: 'Software Engineering',
            code: '24CSE0318',
            teacher: 'Dr. Mehta',
            delivered: 4,
            attended: 3,
            absent: 1,
            percentage: 75,
            dl: 2,
            ml: 1,
            approvedDl: 1,
            approvedMl: 1,
        });
    });

    test('parseRegisterHTML marks DL/ML cells present with leave metadata while preserving marks contract', () => {
        const { parseRegisterHTML } = require('../erp-calendar');
        const parsed = parseRegisterHTML(REGISTER_WITH_LEAVES);
        expect(parsed.subjects[0]).toMatchObject({ code: '24CSE0318', attended: 3, total: 4, dl: 1, ml: 1 });
        expect(parsed.calendar['2026-08-09']['Software Engineering']).toMatchObject({
            status: 'present', leaveType: 'DL', dlUnits: 1, mlUnits: 0, attendedUnits: 1,
        });
        expect(parsed.calendar['2026-08-10']['Software Engineering']).toMatchObject({
            status: 'present', leaveType: 'ML', dlUnits: 0, mlUnits: 1, attendedUnits: 1,
        });
        // Marks remain { d, s, p, a } with excused leaves recorded as attended (a: 1)
        expect(parsed.marks).toContainEqual({ d: '2026-08-09', s: '24CSE0318', p: 1, a: 1 });
        expect(parsed.marks).toContainEqual({ d: '2026-08-11', s: '24CSE0318', p: 1, a: 0 });
    });
});

describe('Area 3 — Admin failure breakdown, morning rollup, push-send hook & config latestVersion', () => {
    beforeEach(() => jest.resetModules());

    test('computeLoginEvents aggregates byErrorCode and byStage, and warmup accepts CRON_SECRET', async () => {
        process.env.CRON_SECRET = 'cron-secret-test';
        const cacheWrites = {};
        const loginDocs = [
            { id: 'l1', data: () => ({ rollNumber: '2410990001', outcome: 'rejected', errorCode: 'INVALID_CREDENTIALS', errorStage: 'password', at: Date.now() }) },
            { id: 'l2', data: () => ({ rollNumber: '2410990002', outcome: 'error', errorCode: 'PORTAL_UNREACHABLE', errorStage: 'password', at: Date.now() }) },
            { id: 'l3', data: () => ({ rollNumber: '2410990003', outcome: 'trusted', at: Date.now() }) },
        ];
        const emptySnap = { forEach: () => {}, empty: true, size: 0 };
        const queryChain = {
            orderBy: () => queryChain,
            where: () => queryChain,
            limit: () => queryChain,
            count: () => ({ get: async () => ({ data: { count: 0 } }) }),
            get: async () => emptySnap,
        };

        jest.doMock('../_firebase-admin', () => ({
            adminDb: {
                doc: (path) => ({
                    get: async () => ({ exists: false }),
                    set: async (data) => { cacheWrites[path] = data; },
                }),
                collection: (name) => (name === 'admin/activity/logins' ? {
                    orderBy: () => ({ limit: () => ({ get: async () => ({ forEach: (fn) => loginDocs.forEach(fn) }) }) }),
                    limit: () => ({ get: async () => ({ forEach: (fn) => loginDocs.forEach(fn) }) }),
                } : queryChain),
                collectionGroup: () => queryChain,
            },
            isAdminRoll: () => false,
        }));
        jest.doMock('firebase-admin/firestore', () => ({
            FieldValue: { serverTimestamp: () => '@ts' },
            Timestamp: { fromMillis: (ms) => ms },
        }));
        jest.doMock('../_rate-limit', () => ({ tooManyAttempts: async () => false }));

        const analytics = require('../admin-analytics');
        const loginStats = await analytics.METRICS.loginEvents();
        expect(loginStats.byErrorCode).toEqual({ INVALID_CREDENTIALS: 1, PORTAL_UNREACHABLE: 1 });
        expect(loginStats.byStage).toEqual({ password: 2 });

        // Warmup requires CRON_SECRET or admin token
        const unauthRes = makeRes();
        await analytics({ method: 'POST', headers: {}, body: { metric: 'warmup' } }, unauthRes);
        expect(unauthRes.statusCode).toBe(403);

        const warmRes = makeRes();
        await analytics({
            method: 'POST',
            headers: { authorization: 'Bearer cron-secret-test' },
            body: { metric: 'warmup' },
        }, warmRes);
        expect(warmRes.statusCode).toBe(200);
        expect(warmRes.body.ok).toBe(true);
        expect(warmRes.body.warmed.length).toBeGreaterThanOrEqual(8);
        expect(Object.keys(cacheWrites)).toContain('admin/analyticsCache/metrics/loginEvents');
    });

    test('push-send warms rollups only on live morning cron runs', async () => {
        process.env.CRON_SECRET = 'cron-secret-test';
        process.env.VAPID_PUBLIC_KEY = 'pub';
        process.env.VAPID_PRIVATE_KEY = 'priv';
        process.env.VAPID_SUBJECT = 'mailto:a@b.c';
        process.env.PUSH_ALLOWED_USER_IDS = '*';
        const refreshMock = jest.fn(async () => ({ warmed: ['overview'], ms: 12 }));

        jest.doMock('web-push', () => ({ setVapidDetails: jest.fn(), sendNotification: jest.fn(async () => {}) }));
        jest.doMock('../_firebase-admin', () => ({
            adminDb: {
                doc: () => ({ get: async () => ({ exists: false }) }),
                collectionGroup: () => ({ where: () => ({ limit: () => ({ get: async () => ({ forEach: () => {} }) }) }) }),
            },
        }));
        jest.doMock('../admin-analytics', () => ({ refreshAdminRollups: refreshMock }));

        const pushSend = require('../push-send');
        const morningRes = makeRes();
        await pushSend({ method: 'GET', headers: { authorization: 'Bearer cron-secret-test' }, query: { slot: 'morning' } }, morningRes);
        expect(morningRes.statusCode).toBe(200);
        expect(refreshMock).toHaveBeenCalledTimes(1);

        const middayRes = makeRes();
        await pushSend({ method: 'GET', headers: { authorization: 'Bearer cron-secret-test' }, query: { slot: 'midday' } }, middayRes);
        expect(middayRes.statusCode).toBe(200);
        expect(refreshMock).toHaveBeenCalledTimes(1);
    });

    test('api/admin validates latestVersion semver cleanly', async () => {
        const sets = [];
        jest.doMock('../_firebase-admin', () => ({
            adminDb: {
                doc: (path) => ({ set: async (data) => sets.push({ path, data }) }),
                collection: () => ({ add: async () => ({}) }),
            },
            isAdminRoll: (r) => r === '2410990001',
        }));
        jest.doMock('firebase-admin/firestore', () => ({
            FieldValue: { serverTimestamp: () => '@ts' },
            Timestamp: { fromMillis: (ms) => ms },
        }));
        jest.doMock('../_rate-limit', () => ({ tooManyAttempts: async () => false }));

        const { encryptSession } = require('../_session-utils');
        const adminToken = encryptSession({ rollNumber: '2410990001', userId: '1', sessionId: '1', roleId: '4', apiKey: 'k', securityToken: 's', studentId: '1' });
        const adminHandler = require('../admin');

        const badRes = makeRes();
        await adminHandler({ method: 'POST', headers: {}, body: { token: adminToken, action: 'updateConfig', payload: { latestVersion: 'v2' } } }, badRes);
        expect(badRes.statusCode).toBe(400);

        const okRes = makeRes();
        await adminHandler({ method: 'POST', headers: {}, body: { token: adminToken, action: 'updateConfig', payload: { latestVersion: '2.2.0' } } }, okRes);
        expect(okRes.statusCode).toBe(200);
        expect(sets[0].data.latestVersion).toBe('2.2.0');
    });
});
