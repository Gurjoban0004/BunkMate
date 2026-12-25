const { runCircle } = require('../_circles');
const { weeklySchedule, upcoming, outcome } = require('../_circle-decisions');
const { projectMiss } = require('../../shared/decision');

const now = Date.parse('2026-12-24T02:00:00Z');
const code = '24CSE0317';
const members = ['student1','student2','student3'];
const [a,b,c] = members;
const minimal = { hidden: [] };
const prefs = alias => ({ alias, sharing: minimal });
const schedule = { timesAreInferred: false, timetable: { Thursday: [
    { subjectCode: code, period: 1, group: 'G1', startTime: '09:00', endTime: '09:50' },
    { subjectCode: code, period: 2, group: 'G1', startTime: '10:00', endTime: '10:50' },
] } };
const profile = { goals: [{code,target:75}], goalsAt: now, gridAt: now, weekly: weeklySchedule(schedule) };
const cache = {
    cachedAt: now, subjects: [{ erpSubjectId: '9', code, delivered: 30, attended: 24 }],
    calendar: { '2026-12-17': { ADI: { erpSubjectId: '9', code, units: 2 } } },
};
const event = upcoming(profile, now)[0];
let docs, db, id;
const call = (uid,action,body = {}, at = now) => runCircle(db,uid,{ id, action, ...body },at);
const view = uid => call(uid,'view');
const seed = uid => {
    Object.assign(docs.get('circleProfiles/' + uid), profile);
    docs.set('admin/activity/attendanceCache/' + uid,cache);
};
async function request(uid,alias) {
    await call(a,'invite');
    const invite = (await view(a)).invitation;
    const review = await call(uid,'review',{ code: invite.code });
    expect(review).not.toHaveProperty('rows');
    const body = { ...prefs(alias), code: invite.code, revision: review.revision, accept: true };
    await call(uid,'join',body);
    return body;
}
beforeEach(async () => {
    docs = new Map();
    db = { doc: path => path, runTransaction: async fn => {
        const next = new Map(docs);
        let writing = false;
        const result = await fn({
            get: async key => {
                if (writing) throw new Error('Read after write');
                return { data: () => docs.has(key) ? JSON.parse(JSON.stringify(docs.get(key))) : undefined };
            },
            set: (k,v) => { writing = true; next.set(k,v); },
            delete: k => { writing = true; next.delete(k); },
        });
        docs = next;
        return result;
    } };
    id = (await call(a,'create',{ name: 'Lunch', ...prefs('A') })).id;
    seed(a);
});
async function duo() {
    const body = await request(b,'B');
    await expect(call(b,'join',body)).rejects.toThrow();
    await expect(view(b)).rejects.toThrow();
    await call(a,'approve',{ member: (await view(a)).pending.id });
    seed(b);
}
test('a third member needs every current member to approve',async () => {
    await duo();
    await request(c,'C');
    const member = (await view(a)).pending.id;
    await call(a,'approve',{ member });
    await call(a,'approve',{ member });
    await expect(view(c)).rejects.toThrow();
    await call(b,'approve',{ member });
    expect((await view(c)).rows).toHaveLength(3);
    expect((await view(a)).rows[2].verdict).toBe('unknown');
});
test('pause, field projection, hidden subjects, revocation, removal and deletion',async () => {
    await duo();
    const peer = async () => (await view(a)).rows[1];
    const row = await peer();
    expect(row).toEqual({ id: expect.any(String), alias: 'B', owner:false, mine:false, verdict:'limit', vote:null });
    for (const uid of members) expect(JSON.stringify(await view(a))).not.toContain(uid);
    await expect(call(b,'delete')).rejects.toThrow();
    await expect(call(b,'remove',{ member: row.id })).rejects.toThrow();
    await call(b,'sharing',{ sharing: { hidden: [], projected: true } });
    expect((await peer()).projected).toBe(75);
    await call(b,'vote',{ event:event.id,choice:'In' });
    expect((await peer()).vote).toBe('In');
    await call(b,'pause',{paused:true});
    expect(await peer()).toEqual({ ...row,verdict:'unknown' });
    await call(b,'pause',{paused:false});
    await call(b,'sharing',{ sharing: { hidden: [code], current:true } });
    expect(await peer()).toEqual({ ...row,verdict:'unknown' });
    docs.set('admin/revokedUsers/items/' + b, {});
    await expect(view(b)).rejects.toThrow();
    await call(a,'remove',{ member: row.id });
    await expect(view(b)).rejects.toThrow();
    expect(docs.get('circleProfiles/' + b).ids).toEqual([]);
    await call(a,'delete');
    expect(docs.has('circles/' + id)).toBe(false);
});
test('expiry and revocation also invalidate preview',async () => {
    await call(a,'invite');
    const invite = (await view(a)).invitation;
    await expect(call(b,'review',invite,invite.until)).rejects.toThrow();
    await call(a,'revoke');
    await expect(call(b,'review',invite)).rejects.toThrow();
});
test('no authorisation by ID alone, per-user limits and ownership transfer',async () => {
    await duo();
    await expect(call(c,'sharing',{sharing:minimal})).rejects.toThrow();
    await call(a,'transfer',{ member:(await view(a)).rows[1].id });
    await call(a,'leave');
    await expect(view(a)).rejects.toThrow();
    expect((await view(b)).owner).toBe(true);
    const create = () => call(b,'create',{name:'Circle',...prefs('B')});
    await create(); await create();
    await expect(create()).rejects.toThrow();
});
test('missing or unverified inputs never produce positive decisions',() => {
    const result = (p, source = cache) => outcome(p,source,event,now,minimal).verdict;
    expect(result(profile)).toBe('limit');
    expect(result({...profile, goals:[{code,target:80}]})).toBe('attend');
    expect(result({...profile, weekly:[{...profile.weekly[0],group:'G2'}]})).toBe('unknown');
    expect(result(profile,{ ...cache, cachedAt: 0 })).toBe('unknown');
    expect(result(profile,{ ...cache, calendar:{} })).toBe('unknown');
    expect(result(profile,{ ...cache, calendar:{'2026-12-10':cache.calendar['2026-12-17']} })).toBe('attend');
    expect(result({...profile,weekly:weeklySchedule({...schedule,timesAreInferred:true})})).toBe('unknown');
    expect(projectMiss(24,30,4,75).safe).toBe(false);
    expect(projectMiss(24,30,2,75).verdict).toBe('limit');
});
test('cancelling a pending request prevents later admission',async () => {
    await request(b,'B');
    const member = (await view(a)).pending.id;
    expect((await call(b,'list')).request.id).toBe(id);
    await call(b,'cancel');
    await expect(call(a,'approve',{member})).rejects.toThrow();
    await expect(view(b)).rejects.toThrow();
});
test('consecutive day comparison reserves earlier absences and withholds incomplete results',async () => {
    await duo();
    for (const uid of [a,b]) {
        // The previous Friday was posted too, so Thursday is the first pending pair.
        docs.set('admin/activity/attendanceCache/'+uid,{...cache,calendar:{'2026-12-18':cache.calendar['2026-12-17']}});
        docs.get('circleProfiles/'+uid).weekly = [...profile.weekly,{...profile.weekly[0],day:'Friday'}];
    }
    const data = await view(a);
    expect(data.ranges.map(r => r.verdict)).toEqual(['limit','attend']);
    expect(data.next).toBeNull();
    await call(b,'sharing',{sharing:{hidden:[code]}});
    expect((await view(a)).ranges.map(r => r.verdict)).toEqual(['unknown','unknown']);
});
test('a previous Friday with no mark uses up the remaining margin before Thursday',async () => {
    await duo();
    for (const uid of [a,b]) {
        docs.get('circleProfiles/'+uid).weekly = [...profile.weekly,{...profile.weekly[0],day:'Friday'}];
    }
    expect((await view(a)).ranges.map(r => r.verdict)).toEqual(['attend','attend']);
});

test('friend subjects require opt-in and project only explicitly selected totals', async () => {
    await duo();
    const member = (await view(a)).rows[1].id;
    const read = () => call(a,'subjects',{member});
    expect(await read()).toEqual({subjects:[]});
    await expect(call(a,'subjects',{member:b})).rejects.toThrow();
    await expect(call(c,'subjects',{member})).rejects.toThrow();
    const path = 'admin/activity/attendanceCache/'+b;
    const other = { code:'BIO111', name:'Biology', attended:11, delivered:13 };
    docs.set(path,{...cache,subjects:[cache.subjects[0],{...other,teacher:'private'}, {...other,code:'NEW111'}]});
    const sharing = {published:[code,other.code],hidden:[code]};
    await expect(call(b,'sharing',{sharing})).rejects.toThrow();
    await call(b,'sharing',{sharing,revision:(await view(b)).revision});
    expect(await read()).toEqual({subjects:[other],cachedAt:now});
    expect(await call(a,'subjects',{member},now+86400000)).toEqual({subjects:[]});
    for (const who of [a,b]) {
        await call(who,'pause',{paused:true});
        expect(await read()).toEqual({subjects:[]});
        await call(who,'pause',{paused:false});
    }
    docs.set('admin/revokedUsers/items/'+b,{});
    await expect(read()).rejects.toThrow();
    await call(a,'remove',{member});
    await expect(read()).rejects.toThrow();
});
test('an expanded audience invalidates previous subject consent and stale settings',async () => {
    await duo();
    const initial = await view(a);
    const member = initial.rows[1].id;
    const grant = {sharing:{hidden:[],published:[code]},revision:initial.revision};
    await call(b,'sharing',grant);
    expect((await call(a,'subjects',{member})).subjects).toHaveLength(1);
    await request(c,'C');
    const pending = (await view(a)).pending.id;
    for (const who of [a,b]) await call(who,'approve',{member:pending});
    await expect(call(b,'sharing',grant)).rejects.toThrow();
    expect(await call(c,'subjects',{member})).toEqual({subjects:[]});
});
