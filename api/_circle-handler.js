const { setCorsHeaders, getClientIp, decryptSession, isSessionStale } = require('./_session-utils');
const { tooManyAttempts } = require('./_rate-limit');
const { adminDb } = require('./_firebase-admin');
const { eligible } = require('./_circle-access');
const { runCircle } = require('./_circles');

module.exports = async (req, res) => {
    setCorsHeaders(res, req);
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return res.status(405).end();
    const b = { ...req.body, action: req.body.operation };
    if (JSON.stringify(b).length > 20000) return res.status(413).end();
    let session;
    try { session = decryptSession(b.token); } catch { /* expired */ }
    const uid = String(session?.rollNumber || '').trim();
    if (!/^[\w-]{1,64}$/.test(uid) || session.isMock || !session.securityToken || !session.studentId || !session.sessionId || isSessionStale(session))
        return res.status(401).json({ error: 'Reconnect your college account' });
    const allowed = eligible(uid);
    if (b.action === 'access') return res.status(200).json({ allowed });
    if (!allowed && process.env.CIRCLES_PILOT_ROLLS !== undefined && b.action === 'list')
        return res.status(503).json({ error: 'Circles is paused' });
    // Keep exit and pause available after a rollout freeze.
    if (!allowed && !['leave','delete','revoke','list','cancel'].includes(b.action) &&
        !(b.action === 'pause' && b.paused === true)) return res.status(503).json({ error: 'Circles is paused' });
    try {
        const joining = ['review','join'].includes(b.action);
        const policy = { max: joining ? 12 : 90, windowMs: 60000, strict: true };
        if (joining && await tooManyAttempts(res,'circle-invite-ip',getClientIp(req),policy)) return;
        if (await tooManyAttempts(res,joining ? 'circle-join' : 'circle-member',uid,policy)) return;
        const result = await runCircle(adminDb,uid,{ ...b, sessionIssuedAt:session.iat });
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.publicError ? 400 : 503).json({ error: err.publicError ? err.message : 'Circles unavailable. Try again.' });
    }
};
