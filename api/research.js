// Legacy contribution IDs are accepted only for withdrawal.
const { setCorsHeaders, getClientIp } = require('./_session-utils');
const { tooManyAttempts } = require('./_rate-limit');
const { researchDoc, RESEARCH_ID } = require('./_research');

const REASONS = ['slept_in', 'sick', 'travel', 'chose_to_skip', 'clash', 'not_held', 'other'];
const IP_POLICY = { max: 60, windowMs: 10 * 60 * 1000 };

module.exports = async function handler(req, res) {
    setCorsHeaders(res, req);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST')    return res.status(405).json({ error: 'Method not allowed' });

    const { researchId, action } = req.body || {};
    if (!RESEARCH_ID.test(researchId || '')) return res.status(400).json({ error: 'Bad researchId' });

    if (await tooManyAttempts(res, 'research-ip', getClientIp(req), IP_POLICY)) return;

    try {
        if (action === 'withdraw') {
            await researchDoc(researchId).delete();
            return res.status(200).json({ success: true });
        }

        if (action === 'reason') return res.status(410).json({ error: 'Collection paused' });

        return res.status(400).json({ error: 'Unknown action' });
    } catch (err) {
        console.error('research action failed:', err.message);
        return res.status(500).json({ error: 'Write failed' });
    }
};

module.exports.REASONS = REASONS;
