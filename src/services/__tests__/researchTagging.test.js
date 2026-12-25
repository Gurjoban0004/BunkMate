const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
    setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
    removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
    multiSet: jest.fn(async (pairs) => { pairs.forEach(([k, v]) => mockStore.set(k, v)); }),
    multiRemove: jest.fn(async (keys) => { keys.forEach((k) => mockStore.delete(k)); }),
}));
jest.mock('../../storage/erpTokenStorage', () => ({
    updateErpToken: jest.fn(async () => {}),
    getDeviceId: jest.fn(async () => 'DEADBEEF-0000-0000-0000-00000000BEEF'),
}));

const KNOWN_UUID = '3f2a9c14-8b7d-4e6a-9c21-7d5e0f1a2b3c';

const bodyOf = (call) => JSON.parse(call[1].body);
const okFetch = () => jest.fn(async () => ({
    ok: true, status: 200, text: async () => JSON.stringify({ success: true }),
}));

beforeEach(() => { mockStore.clear(); jest.resetModules(); });

test.each([null, KNOWN_UUID])('sync never auto-enrolls or uploads legacy IDs %s', async id => {
    if (id) mockStore.set('@presence_research_id', id);
    const { erpFetchAttendance, erpFetchCalendar, erpFetchTimetable } = require('../erpService');
    const original = global.fetch;
    try {
        global.fetch = okFetch();
        for (const fetchData of [erpFetchAttendance, erpFetchCalendar, erpFetchTimetable]) await fetchData('session');
        expect(global.fetch).toHaveBeenCalledTimes(3);
        for (const call of global.fetch.mock.calls) {
            expect(bodyOf(call)).not.toHaveProperty('researchId');
            expect(bodyOf(call)).not.toHaveProperty('consentedAt');
        }
        expect(mockStore.get('@presence_research_id')).toBe(id || undefined);
    } finally { global.fetch = original; }
});
