// User-initiated removal of Presence data only. Never modifies the college account.
const { decryptSession } = require('./_session-utils');
const { tooManyAttempts } = require('./_rate-limit');
const { adminDb } = require('./_firebase-admin');

async function removeAccountData(db, uid, now) {
    const profile = db.doc('circleProfiles/' + uid);
    const marker = db.doc('accountClosures/' + uid);
    await db.runTransaction(async tx => {
        const p = (await tx.get(profile)).data();
        const pending = p?.request ? (await tx.get(db.doc('circles/' + p.request))).data() : null;
        if (p?.ids?.length || (pending?.pending?.guest.uid === uid && pending.pending.until > now)) {
            throw Object.assign(new Error('Leave or transfer your Circles and cancel pending requests first.'), { conflict: true });
        }
        tx.set(marker, { closedAt: now, removing: true });
        tx.delete(profile);
    });
    // Repeating this after an interrupted request is safe. Keep the write barrier
    // until all scoped deletes have finished.
    await Promise.all([
        db.recursiveDelete(db.doc('users/' + uid)),
        db.recursiveDelete(db.doc('telemetry/' + uid)),
        db.doc('admin/activity/attendanceCache/' + uid).delete(),
        db.doc('admin/activity/students/' + uid).delete(),
    ]);
    await marker.set({ closedAt: now, removing: false });
}

async function handleRemoval(req, res) {
    res.setHeader('Cache-Control','private, no-store');
    let session;
    try { session = decryptSession(req.body.token); } catch { /* sign in again */ }
    const uid = String(session?.rollNumber || '').trim();
    const now = Date.now();
    if (!/^[\w-]{1,64}$/.test(uid) || req.body.confirm !== uid || session.isMock ||
        !session.securityToken || !session.sessionId || !session.studentId || !Number.isFinite(session.iat) ||
        session.iat > now || now - session.iat > 10 * 60000) {
        return res.status(401).json({ error: 'Sign in again and confirm removal within ten minutes.' });
    }
    try {
        if (await tooManyAttempts(res,'account-removal',uid,{max:3, windowMs:600000, strict:true})) return;
        await removeAccountData(adminDb,uid,now);
        return res.status(200).json({ removed:true });
    } catch (e) {
        return res.status(e.conflict ? 409 : 503).json({ error: e.conflict ? e.message : 'Removal incomplete. Please retry.' });
    }
}
module.exports = { handleRemoval, removeAccountData };
