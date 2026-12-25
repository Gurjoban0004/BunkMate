process.env.ENCRYPTION_SECRET = 'local-test-'.repeat(4);
jest.mock('../_firebase-admin', () => ({adminDb:{}}));
const { removeAccountData } = require('../_account-removal');

function mockDb(profile) {
    const deleted = [];
    const markers = [];
    return {
        deleted, markers,
        doc: path => ({path, delete: async () => deleted.push(path), set: async v => markers.push(v)}),
        runTransaction: fn => fn({
            get: async () => ({ data: () => profile }),
            set: (_,v) => markers.push(v), delete: ref => deleted.push(ref.path),
        }),
        recursiveDelete: async ref => deleted.push(ref.path),
    };
}
test('active Circle membership blocks account removal',async () => {
    const db = mockDb({ids:['circle']});
    await expect(removeAccountData(db,'student',1000)).rejects.toThrow('Leave');
    expect(db.deleted).toEqual([]);
});
test('the write barrier covers every scoped deletion',async () => {
    const db = mockDb();
    await removeAccountData(db,'student',1000);
    expect(db.markers.map(m => m.removing)).toEqual([true,false]);
    expect(db.deleted).toEqual(['circleProfiles/student','users/student','telemetry/student',
        'admin/activity/attendanceCache/student','admin/activity/students/student']);
});
