/** @jest-environment node */

process.env.ENCRYPTION_SECRET = process.env.ENCRYPTION_SECRET || '0123456789abcdef0123456789abcdef';
process.env.ERP_BASE_URL = process.env.ERP_BASE_URL || 'https://cuiet.codebrigade.in';

jest.mock('../_firebase-admin', () => ({
    isAdminRoll: () => false,
    adminDb: { doc: () => ({ get: async () => ({ exists: false }) }) },
}));
jest.mock('../_activity', () => ({ touchActive: async () => {}, clientMeta: () => ({}) }));

function makeReq(body) {
    return { method: 'POST', body };
}

function makeRes() {
    const res = {
        statusCode: 200,
        headers: {},
        body: undefined,
        setHeader: jest.fn((key, value) => { res.headers[key] = value; }),
        status: jest.fn((code) => { res.statusCode = code; return res; }),
        json: jest.fn((body) => { res.body = body; return res; }),
        end: jest.fn(() => res),
    };
    return res;
}

describe('ERP session check', () => {
    test('validates encrypted session token without contacting ERP login', async () => {
        jest.resetModules();
        global.fetch = jest.fn(() => {
            throw new Error('session check must not hit ERP');
        });

        const { encryptSession } = require('../_session-utils');
        const handler = require('../erp-session');
        const token = encryptSession({
            userId: '10001',
            studentId: '10002',
            sessionId: '19',
            roleId: '4',
            apiKey: 'sample-key',
            securityToken: 'example-verified-session-token',   // every real session has one
        });

        const res = makeRes();
        await handler(makeReq({ action: 'check', token }), res);

        expect(global.fetch).not.toHaveBeenCalled();
        expect(res.statusCode).toBe(200);
        expect(res.body).toEqual(expect.objectContaining({
            valid: true,
            reason: 'session_available',
            studentId: '10002',
        }));
    });
});

describe('ERP session ping', () => {
    test('records usage for the roll sealed in the token, not one the body claims', async () => {
        jest.resetModules();
        const recordPing = jest.fn(async () => true);
        jest.doMock('../_activity', () => ({ recordPing, touchActive: async () => {}, clientMeta: () => ({ platform: 'web' }) }));
        const { encryptSession } = require('../_session-utils');
        const handler = require('../erp-session');
        const token = encryptSession({ rollNumber: '9900000001', studentName: 'Asha' });

        const res = makeRes();
        await handler(makeReq({ action: 'ping', token, rollNumber: '9999999999', screens: { TodayMain: 2 } }), res);
        expect(res.body).toEqual({ ok: true });
        expect(recordPing).toHaveBeenCalledWith('9900000001', expect.objectContaining({ studentName: 'Asha', platform: 'web' }), { TodayMain: 2 });

        const bad = makeRes();
        await handler(makeReq({ action: 'ping', token: 'forged' }), bad);
        expect(bad.body).toEqual({ ok: false });
        expect(recordPing).toHaveBeenCalledTimes(1);
        jest.dontMock('../_activity');
    });
});
