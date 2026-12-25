const mockSession = jest.fn();
const mockRun = jest.fn(async () => ({ circles:[] }));
const mockLimit = jest.fn(async () => false);
jest.mock('../_session-utils', () => ({
    setCorsHeaders: jest.fn(),getClientIp: () => 'local',
    decryptSession: (...args) => mockSession(...args),isSessionStale: session => session.stale,
}));
jest.mock('../_firebase-admin', () => ({adminDb:{}}));
jest.mock('../_circles', () => ({ runCircle:(...args) => mockRun(...args) }));
jest.mock('../_rate-limit', () => ({ tooManyAttempts:(...args) => mockLimit(...args) }));
const handler = require('../_circle-handler');
const initial = process.env.CIRCLES_ENABLED;
const session = { rollNumber:'student',securityToken:'valid',studentId:'one',sessionId:'two',iat:10 };
async function send(operation = 'view') {
    const res = { setHeader:jest.fn(), status(code) { this.code = code; return this; }, json(data) { this.body = data; } };
    await handler({method:'POST',body:{operation,uid:'different',token:'opaque',sessionIssuedAt:20}},res);
    return res;
}
beforeEach(() => {
    jest.clearAllMocks();
    process.env.CIRCLES_ENABLED = 'true';
    mockSession.mockReturnValue(session);
});
afterAll(() => {
    if (initial === undefined) delete process.env.CIRCLES_ENABLED;
    else process.env.CIRCLES_ENABLED = initial;
});
test('uses sealed identity and rejects response caching',async () => {
    const res = await send();
    expect(res.code).toBe(200);
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control','private, no-store');
    expect(mockRun).toHaveBeenCalledWith({},'student',expect.objectContaining({sessionIssuedAt:10}));
});
test.each([{isMock:true},{stale:true},{sessionId:null}])('ineligible session %o cannot read a Circle',async patch => {
    mockSession.mockReturnValue({...session,...patch});
    expect((await send()).code).toBe(401);
    expect(mockRun).not.toHaveBeenCalled();
});
test('the release switch stops projections, and access check errors fail closed',async () => {
    process.env.CIRCLES_ENABLED = 'false';
    expect((await send()).code).toBe(503);
    mockLimit.mockRejectedValueOnce(new Error('Storage unavailable'));
    expect((await send('list')).code).toBe(503);
    expect(mockRun).not.toHaveBeenCalled();
});

test('pilot checks sealed identity, single admin, exclusions and emergency freeze',async () => {
    const {CIRCLES_PILOT_ROLLS,ADMIN_ROLL_NUMBERS} = process.env;
    try {
        process.env.CIRCLES_PILOT_ROLLS = '9000000011';
        process.env.ADMIN_ROLL_NUMBERS = '9000000022';
        for (const rollNumber of ['9000000011','9000000022','9000000033']) {
            mockSession.mockReturnValue({...session,rollNumber});
            const allowed = rollNumber !== '9000000033';
            expect((await send('access')).body).toEqual({allowed});
            expect((await send('subjects')).code).toBe(allowed?200:503);
        }
        mockSession.mockReturnValue({...session,rollNumber:'9000000022'});
        process.env.CIRCLES_PILOT_ROLLS = 'invalid';
        expect((await send('access')).body.allowed).toBe(false);
        process.env.CIRCLES_PILOT_ROLLS = '9000000011';
        process.env.CIRCLES_ENABLED = 'false';
        expect((await send('access')).body.allowed).toBe(false);
    } finally {
        for (const [key,value] of Object.entries({CIRCLES_PILOT_ROLLS,ADMIN_ROLL_NUMBERS})) {
            if(value===undefined) delete process.env[key];
            else process.env[key]=value;
        }
    }
});
