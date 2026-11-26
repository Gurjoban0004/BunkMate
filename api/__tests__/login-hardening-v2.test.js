/** @jest-environment node */

process.env.ENCRYPTION_SECRET = process.env.ENCRYPTION_SECRET || '0123456789abcdef0123456789abcdef';
process.env.ERP_BASE_URL = process.env.ERP_BASE_URL || 'https://cuiet.codebrigade.in';

const makeRes = () => {
    const res = {
        statusCode: 200,
        headers: {},
        body: undefined,
        setHeader: jest.fn((k, v) => { res.headers[k] = v; }),
        status: jest.fn((c) => { res.statusCode = c; return res; }),
        json: jest.fn((b) => { res.body = b; return res; }),
        end: jest.fn(() => res),
    };
    return res;
};

const jsonResp = (payload, ok = true, status = 200) => ({
    ok,
    status,
    text: async () => (typeof payload === 'string' ? payload : JSON.stringify(payload)),
    headers: { getSetCookie: () => [], get: () => null, raw: () => ({}) },
});

jest.mock('../_rate-limit', () => ({
    tooManyAttempts: async () => false,
    tooManyAttemptsMemory: () => false,
}));

jest.mock('../_revocation', () => ({
    getRevocation: async () => null,
    blockIfRevoked: async () => false,
}));

jest.mock('../_firebase-admin', () => ({
    adminDb: {
        doc: () => ({ get: async () => ({ exists: false, data: () => ({}) }), set: async () => {} }),
        collection: () => ({ add: async () => ({ id: 'id1' }), limit: () => ({ get: async () => ({ docs: [], forEach: () => {} }) }) }),
    },
    isAdminRoll: (roll) => roll === '2410990296',
}));

jest.mock('../_activity', () => ({
    recordLogin: jest.fn(async () => {}),
    touchActive: jest.fn(async () => {}),
    recordPing: jest.fn(async () => true),
    recordEndpointEvent: jest.fn(async () => {}),
    clientMeta: () => ({ platform: 'web' }),
}));

describe('Phase 1 login branches, OTP helpers, and roll normalization', () => {
    afterEach(() => { global.fetch = undefined; });

    it('surfaces verificationStatus 8 validation errors as 400 VALIDATION_ERROR', async () => {
        global.fetch = jest.fn(async () => jsonResp({ verificationStatus: 8, validation: 'Password must not be blank' }));
        const loginHandler = require('../erp-login');
        const res = makeRes();
        await loginHandler({ method: 'POST', headers: {}, body: { username: '2610990101', password: 'pw' } }, res);
        expect(res.statusCode).toBe(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
        expect(res.body.message).toBe('Password must not be blank');
    });

    it('surfaces status 3 and status 5 missing contact/email as 422', async () => {
        const loginHandler = require('../erp-login');
        global.fetch = jest.fn(async () => jsonResp({ status: '3' }));
        const res3 = makeRes();
        await loginHandler({ method: 'POST', headers: {}, body: { username: '2610990102', password: 'pw' } }, res3);
        expect(res3.statusCode).toBe(422);
        expect(res3.body.code).toBe('CONTACT_MISSING');

        global.fetch = jest.fn(async () => jsonResp({ status: '5' }));
        const res5 = makeRes();
        await loginHandler({ method: 'POST', headers: {}, body: { username: '2610990103', password: 'pw' } }, res5);
        expect(res5.statusCode).toBe(422);
        expect(res5.body.code).toBe('EMAIL_MISSING');
    });

    it('surfaces inactive accounts without authUserId as 403 ACCOUNT_INACTIVE', async () => {
        global.fetch = jest.fn(async () => jsonResp({ status: '2', message: 'User is in-active!' }));
        const loginHandler = require('../erp-login');
        const res = makeRes();
        await loginHandler({ method: 'POST', headers: {}, body: { username: '2610990104', password: 'pw' } }, res);
        expect(res.statusCode).toBe(403);
        expect(res.body.code).toBe('ACCOUNT_INACTIVE');
    });

    it('distinguishes portal timeouts (504) and unexpected HTML pages (502 PORTAL_UNEXPECTED)', async () => {
        const loginHandler = require('../erp-login');
        global.fetch = jest.fn(async () => {
            const e = new Error('aborted');
            e.name = 'TimeoutError';
            throw e;
        });
        const rTimeout = makeRes();
        await loginHandler({ method: 'POST', headers: {}, body: { username: '2610990105', password: 'pw' } }, rTimeout);
        expect(rTimeout.statusCode).toBe(504);
        expect(rTimeout.body.code).toBe('PORTAL_TIMEOUT');

        global.fetch = jest.fn(async () => jsonResp('<html><body>Maintenance</body></html>'));
        const rHtml = makeRes();
        await loginHandler({ method: 'POST', headers: {}, body: { username: '2610990106', password: 'pw' } }, rHtml);
        expect(rHtml.statusCode).toBe(502);
        expect(rHtml.body.code).toBe('PORTAL_UNEXPECTED');
    });

    it('normalizes <roll>@chitkara.edu.in inputs and flags generatesendparent parent OTPs', async () => {
        global.fetch = jest.fn(async () => jsonResp({
            status: '4',
            mobileString: 'generatesendparent',
            data: [{ userId: '9911', roleId: '4', sessionId: '21', apiKey: 'k' }],
        }));
        const loginHandler = require('../erp-login');
        const res = makeRes();
        await loginHandler({ method: 'POST', headers: {}, body: { username: ' 2610990107@chitkara.edu.in ', password: 'pw' } }, res);
        expect(res.statusCode).toBe(200);
        expect(res.body.needsOtp).toBe(true);
        expect(res.body.parentOtp).toBe(true);
        expect(global.fetch.mock.calls[0][1].body).toContain('txtUsername=2610990107');
    });

    it('handles resendOtp, generateParentOtp allowlist, forgotPassword, and verifyOtp attempts', async () => {
        const { sealOtpTicket } = require('../_session-utils');
        const sessionHandler = require('../erp-session');
        const verifyHandler = require('../erp-verify-otp');
        const ticket = sealOtpTicket('9911', '2610990107', { password: 'pw', deviceId: 'D1', authRoleId: '4' });

        // resendOtp -> /mobile/resendOtpV2
        global.fetch = jest.fn(async () => jsonResp({ status: '4', mobileString: 'email abc****@chitkara.edu.in' }));
        const rResend = makeRes();
        await sessionHandler({ method: 'POST', headers: {}, body: { action: 'resendOtp', authUserId: ticket } }, rResend);
        expect(rResend.statusCode).toBe(200);
        expect(rResend.body.otpHint).toBe('email abc****@chitkara.edu.in');
        expect(String(global.fetch.mock.calls[0][0])).toContain('/mobile/resendOtpV2');

        // generateParentOtp validates allowlist and calls /mobile/generateSendParentOTP
        const badParent = makeRes();
        await sessionHandler({ method: 'POST', headers: {}, body: { action: 'generateParentOtp', authUserId: ticket, shareWith: 'stranger' } }, badParent);
        expect(badParent.statusCode).toBe(400);

        global.fetch = jest.fn(async () => jsonResp({ status: '4', mobileString: 'XXXXXX9876' }));
        const okParent = makeRes();
        await sessionHandler({ method: 'POST', headers: {}, body: { action: 'generateParentOtp', authUserId: ticket, shareWith: 'mother' } }, okParent);
        expect(okParent.statusCode).toBe(200);
        expect(String(global.fetch.mock.calls[0][0])).toContain('/mobile/generateSendParentOTP');

        // forgotPassword parses code|message
        global.fetch = jest.fn(async () => jsonResp('0|Reset link emailed~Check your inbox'));
        const rForgot = makeRes();
        await sessionHandler({ method: 'POST', headers: {}, body: { action: 'forgotPassword', username: '2610990107' } }, rForgot);
        expect(rForgot.statusCode).toBe(200);
        expect(rForgot.body.message).toContain('Reset link emailed.Check your inbox');

        // verifyOtp maps otpAttempt=4 to OTP_EXPIRED & otpAttempt=9 to OTP_LOCKOUT_WARNING
        global.fetch = jest.fn(async () => jsonResp({ status: '0', otpAttempt: 4 }));
        const rExp = makeRes();
        await verifyHandler({ method: 'POST', headers: {}, body: { authUserId: ticket, otp: '1234' } }, rExp);
        expect(rExp.statusCode).toBe(401);
        expect(rExp.body.code).toBe('OTP_EXPIRED');

        global.fetch = jest.fn(async () => jsonResp({ status: '0', otpAttempt: 9 }));
        const rLock = makeRes();
        await verifyHandler({ method: 'POST', headers: {}, body: { authUserId: ticket, otp: '1234' } }, rLock);
        expect(rLock.statusCode).toBe(403);
        expect(rLock.body.code).toBe('OTP_LOCKOUT_WARNING');
    });
});

describe('Empty 2026 attendance, 3-digit subject codes, and warmup cookie reuse', () => {
    afterEach(() => { global.fetch = undefined; });

    it('returns 200 empty:true when portal returns empty 200 bodies for fresh batches', async () => {
        const { encryptSession } = require('../_session-utils');
        const attendanceHandler = require('../erp-attendance');
        const token = encryptSession({
            rollNumber: '2610990107', userId: '9911', sessionId: '21', roleId: '4',
            apiKey: 'k', securityToken: 'sec', studentId: '9911',
        });
        global.fetch = jest.fn(async () => jsonResp('', true, 200));
        const res = makeRes();
        await attendanceHandler({ method: 'POST', headers: {}, body: { token } }, res);
        expect(res.statusCode).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.empty).toBe(true);
        expect(res.body.subjects).toEqual([]);
    });

    it('parses 3-digit and hyphenated subject codes in attendance register HTML', () => {
        const { parseRegisterHTML } = require('../erp-calendar');
        const html = `
            <table><thead>
                <tr><th>Programming Fundamentals<br>(26CS-101)</th><th>1<br>05-08<br>1</th></tr>
            </thead><tbody>
                <tr id='subject_55'>
                    <td>Count</td>
                    <td id='subject_55_2026_08_05_1'>1</td>
                    <td class='total_55'>1/1</td>
                    <td class='percent_55'>100%</td>
                </tr>
            </tbody></table>`;
        const parsed = parseRegisterHTML(html);
        expect(parsed.subjects).toHaveLength(1);
        expect(parsed.subjects[0]).toMatchObject({ code: '26CS-101', attended: 1, total: 1 });
    });

    it('skips showAttendance warmup when session carries fresh cookies', async () => {
        const { fetchRegisterLegacy } = require('../_erp-provider');
        const REGISTER = "<table><thead><tr><th>Maths<br>(24MAT0101)</th></tr></thead><tbody><tr id='subject_1'></tr></tbody></table>";
        global.fetch = jest.fn(async () => jsonResp(REGISTER, true, 200));

        const session = {
            userId: '1', sessionId: '2', roleId: '4', apiKey: 'k', studentId: '3',
            cookies: 'PHPSESSID=abc123', cookiesAt: Date.now(),
        };
        const out = await fetchRegisterLegacy(session);
        expect(out.response.ok).toBe(true);
        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(String(global.fetch.mock.calls[0][0])).toContain('getAttendanceRegister');
        expect(global.fetch.mock.calls[0][1].headers.Cookie).toBe('PHPSESSID=abc123');
    });
});

describe('Phase 3 bundled admin analytics & server endpoint telemetry', () => {
    it('serves metric bundles sharing one Firestore people/syncs scan', async () => {
        jest.resetModules();
        const ts = (ms) => ({ toMillis: () => ms, seconds: Math.floor(ms / 1000) });
        const now = Date.now();
        let syncGroupGets = 0;
        let serverSyncGets = 0;

        jest.doMock('../_firebase-admin', () => ({
            adminDb: {
                doc: () => ({ get: async () => ({ exists: false, data: () => ({}) }), set: async () => {} }),
                collection: (name) => {
                    const docs = name === 'admin/activity/syncs'
                        ? [{
                            id: 'srv1',
                            ref: { path: 'admin/activity/syncs/srv1' },
                            data: () => ({
                                rollNumber: '2610990107',
                                at: now - 30000,
                                timestamp: ts(now - 30000),
                                endpoints: [{ name: 'attendance', status: 'ok', durationMs: 240 }],
                                parserErrors: [],
                            }),
                        }]
                        : [];
                    const q = {
                        select: () => q,
                        where: () => q,
                        limit: () => q,
                        get: async () => {
                            if (name === 'admin/activity/syncs') serverSyncGets += 1;
                            return { docs, size: docs.length, forEach: (fn) => docs.forEach(fn) };
                        },
                    };
                    return q;
                },
                collectionGroup: () => {
                    const q = {
                        select: () => q,
                        where: () => q,
                        orderBy: () => q,
                        limit: () => q,
                        get: async () => {
                            syncGroupGets += 1;
                            return { docs: [], size: 0, forEach: () => {} };
                        },
                    };
                    return q;
                },
            },
            isAdminRoll: (roll) => roll === '2410990296',
        }));

        const handler = require('../admin-analytics');
        const res = makeRes();
        await handler({
            method: 'POST',
            headers: {},
            body: {
                token: require('../_session-utils').encryptSession({ rollNumber: '2410990296', userId: 'adm' }),
                metric: 'bundle',
                metrics: ['endpointHealth', 'downtime', 'parserFailures'],
                forceRefresh: true,
            },
        }, res);

        expect(res.statusCode).toBe(200);
        expect(res.body.results.endpointHealth.data).toHaveLength(1);
        expect(res.body.results.endpointHealth.data[0]).toMatchObject({ name: 'attendance', successRate: 100 });
        expect(res.body.results.downtime.data).toEqual([]);
        expect(res.body.results.parserFailures.data).toEqual([]);
        expect(serverSyncGets).toBe(1);
        expect(syncGroupGets).toBe(1);
        jest.resetModules();
    });

    it('records endpoint telemetry server-side safely without propagating Firestore errors', async () => {
        jest.resetModules();
        const adds = [];
        jest.doMock('../_firebase-admin', () => ({
            adminDb: {
                collection: (p) => ({ add: async (d) => { adds.push({ p, d }); return { id: 'e1' }; } }),
            },
            isAdminRoll: () => false,
        }));
        const { recordEndpointEvent } = jest.requireActual('../_activity');
        await recordEndpointEvent({
            rollNumber: '2610990107',
            endpoint: 'attendance',
            ok: false,
            durationMs: 412,
            error: 'upstream timeout',
        });
        expect(adds).toHaveLength(1);
        expect(adds[0].p).toBe('admin/activity/syncs');
        expect(adds[0].d.endpoints[0]).toMatchObject({ name: 'attendance', status: 'fail', durationMs: 412 });
        jest.resetModules();
    });
});
