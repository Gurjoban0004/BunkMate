const { projectMiss } = require('../shared/decision');

const DAY = 86400000;
const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const minutes = s => 60 * Number(s.slice(0, 2)) + Number(s.slice(3));
const codeOK = code => typeof code === 'string' && /^[a-z0-9-]{3,32}$/i.test(code);

// Only called with the portal parser's output. Do not retain rooms or faculty.
function weeklySchedule(parsed) {
    if (!parsed || parsed.timesAreInferred !== false) return [];
    const weekly = [];
    for (const [day, entries] of Object.entries(parsed.timetable)) {
        let last;
        for (const e of [...entries].sort((a,b) => a.period - b.period)) {
            if (!days.includes(day) || !codeOK(e.subjectCode) || !e.group || e.classes?.length > 1 ||
                !clock.test(e.startTime) || !clock.test(e.endTime) || e.startTime >= e.endTime ||
                last?.end > e.startTime) return [];
            if (last && last.code === e.subjectCode && last.group === e.group &&
                minutes(e.startTime) - minutes(last.end) <= 30) {
                last.end = e.endTime;
                last.units++;
            } else {
                last = { day, code: e.subjectCode, group: e.group, start: e.startTime, end: e.endTime, units: 1 };
                weekly.push(last);
            }
        }
    }
    return weekly;
}

function upcoming(profile, now) {
    if (!profile || !(now >= profile.gridAt && now - profile.gridAt < 7 * DAY)) return [];
    const ist = new Date(now + 330 * 60000);
    const time = ist.toISOString().slice(11,16);
    const result = [];
    for (let i = 0; i < 7; i++) {
        const date = ist.toISOString().slice(0,10);
        for (const s of profile.weekly || []) {
            if (s.day !== days[ist.getUTCDay()] || (!i && s.start <= time) ||
                s.units < 2 || s.units % 2) continue;
            const id = [date,s.code,s.start,s.end,s.units].join('|');
            result.push({ ...s, date, id });
        }
        ist.setUTCDate(ist.getUTCDate()+1);
    }
    return result;
}

// Reserve every scheduled period since the last subject mark, even between now
// and the proposed absence. No credit for assumed future attendance.
function outcome(profile, cache, event, now, permissions) {
    const unknown = { verdict: 'unknown' };
    if (!event || !profile || profile.paused || permissions.paused ||
        permissions.hidden.includes(event.code) || !cache?.calendar || !Array.isArray(cache.subjects) ||
        !(now >= cache.cachedAt && now - cache.cachedAt < DAY) ||
        !(now >= profile.goalsAt && now - profile.goalsAt < DAY) ||
        !upcoming(profile, now).some(e => e.id === event.id && e.group === event.group)) return unknown;
    const matches = cache.subjects.filter(s => s.code === event.code);
    if (matches.length !== 1 || !matches[0].erpSubjectId) return unknown;
    const s = matches[0];
    const target = profile.goals.find(g => g.code === s.code)?.target;
    if (!target) return unknown;
    const dates = Object.keys(cache.calendar).sort().reverse();
    const mark = d => Object.values(cache.calendar[d]).filter(m =>
        m.code === s.code && String(m.erpSubjectId) === String(s.erpSubjectId));
    const last = dates.find(d => mark(d).length);
    const first = Date.parse(last);
    const end = Date.parse(event.date);
    if (!Number.isSafeInteger(s.delivered) || s.attended > s.delivered || !Number.isFinite(first) || first > end || first > now + 330 * 60000 ||
        end - first > 31 * DAY || mark(last).length !== 1) return unknown;
    let reserved = 0;
    for (let t = first; t <= end; t += DAY) {
        const day = days[new Date(t).getUTCDay()];
        const scheduled = profile.weekly.filter(c => c.day === day && c.code === s.code);
        if (scheduled.some(c => c.units % 2 || c.group !== event.group)) return unknown;
        const periods = scheduled.filter(c => t !== end || c.start < event.start)
            .reduce((sum,c) => sum + c.units, 0);
        // Period-level identity is unavailable on partially posted days.
        if (first === t && periods !== mark(last)[0].units) return unknown;
        if (t > first) reserved += periods;
    }
    const r = projectMiss(s.attended, s.delivered + reserved, event.units, target);
    if (r.verdict === 'unknown') return unknown;
    return {
        verdict: r.verdict,
        ...(permissions.current && { current: +(100 * s.attended / s.delivered).toFixed(1) }),
        ...(permissions.projected && { projected: +r.projected.toFixed(1) }),
        ...(permissions.allowance && { allowance: r.allowance }),
        ...(permissions.recovery && { recovery: r.recovery }),
    };
}

module.exports = { codeOK, weeklySchedule, upcoming, outcome };
