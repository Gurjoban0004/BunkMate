const { eligible } = require('./_circle-access');
const { randomBytes } = require('crypto');
const { codeOK, weeklySchedule, upcoming, outcome } = require('./_circle-decisions');

const random = () => randomBytes(12).toString('hex');
const safeId = value => typeof value === 'string' && /^[a-f0-9]{24}$/.test(value);
const invitation = () => randomBytes(8).toString('hex').toUpperCase();
const check = (ok, message = 'Unavailable or expired') => {
    if (!ok) throw Object.assign(new Error(message), { publicError: true });
};
const label = value => {
    check(typeof value === 'string' && /^[\p{L}\p{M}\d ._-]{1,32}$/u.test(value.trim()), 'Use 1–32 letters, spaces or numbers');
    return value.trim();
};
const preferences = (p = {}) => {
    check(p && Array.isArray(p.hidden) && p.hidden.length <= 60 && p.hidden.every(codeOK));
    const published = p.published ?? [];
    check(Array.isArray(published) && published.length <= 60 && published.every(codeOK));
    return { published: [...new Set(published)].filter(code => !p.hidden.includes(code)), paused: p.paused === true, current: p.current === true, projected: p.projected === true,
        recovery: p.recovery === true, allowance: p.allowance === true, hidden: p.hidden };
};
const member = (uid, body) => ({ uid, id: random(), alias: label(body.alias), sharing: preferences(body.sharing) });
const profilePath = uid => 'circleProfiles/' + uid;
const revoked = uid => 'admin/revokedUsers/items/' + uid;
const circlePath = id => 'circles/' + id;
const invitePath = code => 'circleInvites/' + code;
const summary = c => ({ id: c.id, name: c.name, color: c.color, count: c.members.length });
const roster = c => c.members.map(m => ({ id: m.id, alias: m.alias }));
const fresh = () => ({ ids: [], paused: false });
const joinLimit = p => check(p.ids.length < 3, 'Up to three Circles per account');

// Capture only the grid of a student who has joined. The client cannot write it.
async function recordGrid(db, uid, parsed) {
    if (!eligible(uid) || !/^[\w-]{1,64}$/.test(uid)) return;
    try {
        await db.runTransaction(async tx => {
            const ref = db.doc(profilePath(uid));
            const p = (await tx.get(ref)).data();
            if (!p?.ids.length || p.paused) return;
            tx.update(ref, { weekly: weeklySchedule(parsed), gridAt: Date.now() });
        });
    } catch { /* No fresh grid means no decision. Personal sync still works. */ }
}

async function runCircle(db, uid, b, now = Date.now()) {
    return db.runTransaction(async tx => {
        const read = async path => (await tx.get(db.doc(path))).data();
        const put = (path,data) => tx.set(db.doc(path),data);
        const drop = path => tx.delete(db.doc(path));
        const profile = async id => await read(profilePath(id)) || fresh();
        const save = (id,p) => put(profilePath(id), p.ids.length ? p :
            { ...fresh(), paused: p.paused, request: p.request || null });
        const { action } = b;
        const inPilot = other => process.env.CIRCLES_PILOT_ROLLS === undefined || eligible(other);
        check(!await read(revoked(uid)));
        const closure = await read('accountClosures/' + uid);
        check(!closure || (!closure.removing && b.sessionIssuedAt > closure.closedAt));
        const me = await profile(uid);
        if (action === 'list') {
            const circles = await Promise.all(me.ids.map(id => read(circlePath(id))));
            const requested = me.request ? await read(circlePath(me.request)) : null;
            const request = requested?.pending?.guest.uid === uid && requested.pending.until > now ? summary(requested) : null;
            return { paused: me.paused, request, circles: circles.filter(c => c?.members.some(m => m.uid === uid)).map(summary) };
        }
        if (action === 'cancel') {
            check(me.request && me.request === b.id);
            const c = await read(circlePath(me.request));
            if (c?.pending?.guest.uid === uid) {
                delete c.pending;
                put(circlePath(c.id), c);
            }
            delete me.request;
            save(uid,me);
            return {};
        }
        if (action === 'pause') {
            check(typeof b.paused === 'boolean');
            me.paused = b.paused;
            save(uid,me);
            return { paused: me.paused };
        }
        if (action === 'goals') {
            check(me.ids.length && Array.isArray(b.goals) && b.goals.length <= 60);
            me.goals = b.goals.map(({code,target}) => {
                check(codeOK(code) && Number.isFinite(target) && target > 0 && target <= 100);
                return {code,target};
            });
            me.goalsAt = now;
            save(uid,me);
            return {};
        }
        if (action === 'create') {
            joinLimit(me);
            const id = random();
            const c = { id, name: label(b.name), color: ['lilac','mint','peach'].includes(b.color) ? b.color : 'lilac',
                owner: uid, members: [member(uid,b)], revision: random() };
            me.ids.push(id);
            put(circlePath(id),c);
            save(uid,me);
            return summary(c);
        }
        const joining = ['review','join'].includes(action);
        let id = b.id;
        if (joining) {
            check(typeof b.code === 'string' && /^[A-F0-9]{16}$/.test(b.code));
            const invite = await read(invitePath(b.code));
            check(invite && invite.until > now);
            id = invite.id;
        }
        check(safeId(id));
        const c = await read(circlePath(id));
        check(c);
        const self = c.members.find(m => m.uid === uid);
        const owner = c.owner === uid;
        const write = () => put(circlePath(id),c);
        const cancelInvite = () => {
            if (c.invite) drop(invitePath(c.invite.code));
            delete c.invite;
        };
        const changed = () => {
            c.revision = random();
            delete c.pending;
            for (const m of c.members) delete m.vote;
            cancelInvite();
        };
        if (joining) {
            joinLimit(me);
            check(!self && c.invite?.code === b.code && c.invite.until > now && c.members.length < 8);
            if (action === 'review') return { ...summary(c), aliases: c.members.map(m => m.alias), revision: c.revision };
            check(b.revision === c.revision && b.accept === true, 'Review the current membership first');
            const guest = member(uid,b);
            check(!c.members.some(m => m.alias === guest.alias), 'Choose a different display name');
            if (me.request) {
                const old = await read(circlePath(me.request));
                check(!old?.pending || old.pending.guest.uid !== uid || old.pending.until <= now, 'Cancel the previous request first');
            }
            me.request = id;
            save(uid,me);
            c.pending = { guest, approved: [], until: now + 86400000 };
            cancelInvite();
            write();
            return { pending: true };
        }
        check(self && me.ids.includes(id));
        const pending = c.pending?.until > now ? c.pending : null;
        if (action === 'subjects') {
            const other = c.members.find(m => m.id === b.member);
            check(other && other !== self && inPilot(other.uid));
            const them = await profile(other.uid);
            check(them.ids.includes(id) && !await read(revoked(other.uid)));
            const consent = other.sharing.published;
            const empty = { subjects: [] };
            if (me.paused || them.paused || self.sharing.paused || other.sharing.paused || !consent?.length) return empty;
            const cache = await read('admin/activity/attendanceCache/' + other.uid);
            if (!Array.isArray(cache?.subjects) || !Number.isFinite(cache.cachedAt) ||
                cache.cachedAt > now || now - cache.cachedAt >= 86400000) return empty;
            // Only unique, explicitly selected codes qualify, even after a semester change.
            const subjects = [];
            for (const code of consent) {
                if (!codeOK(code) || other.sharing.hidden.includes(code)) continue;
                const matches = cache.subjects.filter(s => s?.code === code);
                if (matches.length !== 1) continue;
                const { name, attended, delivered } = matches[0];
                if (!Number.isSafeInteger(attended) || !Number.isSafeInteger(delivered) ||
                    attended < 0 || attended > delivered) continue;
                subjects.push({ code, name: typeof name === 'string' ? name.slice(0,100) : code, attended, delivered });
            }
            return subjects.length ? { subjects, cachedAt: cache.cachedAt } : empty;
        }
        if (action === 'view') {
            const events = upcoming(me, now);
            const event = events.find(e => e.id === b.event) || events[0];
            const audience = await Promise.all(c.members.map(async m => {
                const p = m === self ? me : await profile(m.uid);
                const blocked = !inPilot(m.uid) || me.paused || self.sharing.paused || !event || p.paused || m.sharing.paused ||
                    !p.ids.includes(id) || (m !== self && await read(revoked(m.uid)));
                const cache = blocked ? null : await read('admin/activity/attendanceCache/' + m.uid);
                const sharing = m === self ? { ...m.sharing, current: true, projected: true } : m.sharing;
                return { m, p, cache, sharing };
            }));
            const results = new Map();
            function compare(e) {
                if (!e) return audience.map(() => ({ verdict:'unknown' }));
                if (!results.has(e.id)) results.set(e.id, audience.map(({ p, cache, sharing }) =>
                    outcome(p, cache, e, now, sharing)));
                return results.get(e.id);
            }
            const rows = audience.map(({ m },i) => {
                const result = compare(event)[i];
                const vote = result.verdict !== 'unknown' && m.vote?.event === event.id ? m.vote.choice : null;
                return { id:m.id, alias:m.alias, mine:m === self, owner:m.uid === c.owner, ...result, vote };
            });
            // Only aggregate complete, authorised comparisons. The per-class
            // evaluator already reserves earlier periods of the same subject.
            function together(list) {
                const values = list.flatMap(compare).map(r => r.verdict);
                if (!values.length || values.includes('unknown')) return 'unknown';
                if (values.includes('attend')) return 'attend';
                return values.includes('limit') ? 'limit' : 'safe';
            }
            const later = events.slice(events.indexOf(event) + 1);
            const next = c.members.length > 1 && later.find(e => ['safe','limit'].includes(together([e])));
            const days = [...new Set(events.map(e => e.date))];
            const start = days.indexOf(event?.date);
            const ranges = [];
            if (start >= 0 && c.members.length > 1) {
                for (const dates of [days.slice(start,start+1), days.slice(start,start+2), days.slice(start+1,start+3)]) {
                    if (dates.length < (ranges.length ? 2 : 1)) continue;
                    const selected = events.filter(e => dates.includes(e.date));
                    ranges.push({ dates, classes:selected.length, verdict:together(selected) });
                }
            }
            return { ...summary(c), revision:c.revision, rows, owner, paused: me.paused, sharing: self.sharing,
                next: next?.id || null, ranges,
                events: events.map(({id,code,start,end,date,units}) => ({id,code,start,end,date,units})),
                event: event?.id || null, invitation: owner && c.invite?.until > now ? c.invite : null,
                pending: pending ? { id: pending.guest.id, alias: pending.guest.alias,
                    approved: pending.approved.includes(uid), count: pending.approved.length } : null };
        }
        if (action === 'invite') {
            check(owner && c.members.length < 8 && !pending);
            const code = invitation();
            const until = now + 15 * 60000;
            cancelInvite();
            c.invite = { code, until };
            put(invitePath(code), { id, until, expiresAt: new Date(until) });
        } else if (action === 'revoke') {
            check(owner);
            cancelInvite();
        } else if (action === 'approve' || action === 'decline') {
            check(pending && b.member === pending.guest.id);
            if (action === 'decline') delete c.pending;
            else {
                if (!pending.approved.includes(uid)) pending.approved.push(uid);
                if (pending.approved.length === c.members.length) {
                    const guest = pending.guest.uid;
                    const p = await profile(guest);
                    check(inPilot(guest) && !await read(revoked(guest)) && !p.ids.includes(id));
                    joinLimit(p);
                    check(p.request === id);
                    delete p.request;
                    p.ids.push(id);
                    // Existing members must renew list sharing for the expanded audience.
                    for (const m of c.members) m.sharing.published = [];
                    c.members.push(pending.guest);
                    save(guest,p);
                    changed();
                }
            }
        } else if (action === 'sharing') {
            const sharing = preferences(b.sharing);
            if (sharing.published.length) check(b.revision === c.revision, 'Membership changed. Review your sharing choices again.');
            self.sharing = sharing;
            delete self.vote;
        } else if (action === 'vote') {
            check(!me.paused && !self.sharing.paused && ['In','Attending','Undecided'].includes(b.choice));
            check(upcoming(me, now).some(e => e.id === b.event && !self.sharing.hidden.includes(e.code)));
            self.vote = { event: b.event, choice: b.choice };
        } else if (action === 'remove' || action === 'leave' || action === 'transfer') {
            const target = action === 'leave' ? self : c.members.find(m => m.id === b.member);
            check(target && target.uid !== c.owner && (owner || action === 'leave'), 'Transfer ownership before leaving');
            if (action === 'transfer') c.owner = target.uid;
            else {
                const p = await profile(target.uid);
                p.ids = p.ids.filter(x => x !== id);
                save(target.uid,p);
                c.members = c.members.filter(m => m !== target);
            }
            changed();
        } else if (action === 'delete') {
            check(owner);
            const profiles = await Promise.all(c.members.map(m => profile(m.uid)));
            profiles.forEach((p,i) => {
                p.ids = p.ids.filter(x => x !== id);
                save(c.members[i].uid,p);
            });
            cancelInvite();
            drop(circlePath(id));
            return {};
        } else check(false);
        write();
        return {};
    });
}
module.exports = { runCircle, recordGrid };
