// Pure math & formatting helpers for Refined R2 Circles & Friends Compare.
// Zoomed 60%–95% attendance ruler so real student differences read immediately.

export const RULER_MIN = 60;
export const RULER_MAX = 95;
export const GOAL_POS_PCT = ((75 - RULER_MIN) / (RULER_MAX - RULER_MIN)) * 100;

export function barPos(val) {
    if (!Number.isFinite(val)) return 2;
    return Math.max(2, Math.min(98, ((val - RULER_MIN) / (RULER_MAX - RULER_MIN)) * 100));
}

export function goalPos(target = 75) {
    if (!Number.isFinite(target)) return GOAL_POS_PCT;
    return Math.max(2, Math.min(98, ((target - RULER_MIN) / (RULER_MAX - RULER_MIN)) * 100));
}

export function fmtPct(attended, delivered) {
    return delivered > 0 ? (100 * attended) / delivered : 0;
}

export function normalizeVerdict(verdict) {
    if (verdict === 'safe') return 'safe';
    if (verdict === 'limit') return 'limit';
    if (verdict === 'attend' || verdict === 'risk') return 'risk';
    return 'unknown';
}

export function verdictOfPct(pct, target = 75) {
    if (!Number.isFinite(pct)) return 'unknown';
    if (pct > target + 0.05) return 'safe';
    if (pct >= target - 0.05) return 'limit';
    return 'risk';
}

export function skipBuffer(attended, delivered, target = 75) {
    if (!Number.isFinite(attended) || !Number.isFinite(delivered) || delivered <= 0) {
        return { safe: false, edge: false, count: 0, text: 'No classes' };
    }
    const cur = fmtPct(attended, delivered);
    const next = fmtPct(attended, delivered + 1);
    if (next > target + 0.05) {
        const spares = Math.max(1, Math.floor((attended * 100) / target - delivered));
        return { safe: true, edge: false, count: spares, text: `${spares} spare` };
    }
    if (next >= target - 0.05) {
        return { safe: false, edge: true, count: 0, text: `At ${target}% next` };
    }
    if (cur >= target - 0.05) {
        return { safe: false, edge: false, count: 0, text: 'Attend next' };
    }
    if (target >= 100) {
        return { safe: false, edge: false, count: 0, text: 'Attend next' };
    }
    const need = Math.max(1, Math.ceil((target * delivered - 100 * attended) / (100 - target)));
    return { safe: false, edge: false, count: need, text: `${need} to recover` };
}

export function voteKey(vote) {
    if (vote === 'Attending') return 'going';
    if (vote === 'In') return 'skip';
    return 'unsure';
}

export function voteWord(vote) {
    if (vote === 'Attending') return 'Going';
    if (vote === 'In') return 'Skip';
    return 'Unsure';
}

export function verdictShort(verdict, target = 75) {
    const v = normalizeVerdict(verdict);
    if (v === 'safe') return 'Safe';
    if (v === 'limit') return `At ${target}%`;
    if (v === 'risk') return 'Must go';
    return 'Unavailable';
}

export function statusTag(row, target = 75) {
    const v = normalizeVerdict(row?.verdict);
    if (v === 'risk') return row?.recovery > 0 ? `${row.recovery} to recover` : 'Must go';
    if (v === 'limit') return `At ${target}%`;
    if (v === 'safe') return row?.allowance > 0 ? `${row.allowance} spare` : 'Safe';
    return 'Unavailable';
}

export function formatStaleAge(cachedAt, now = Date.now()) {
    if (!Number.isFinite(cachedAt) || cachedAt > now) return null;
    const hours = (now - cachedAt) / 3600000;
    if (hours < 6) return null;
    if (hours < 24) return `${Math.floor(hours)}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
}

export function compareDecision(friendBuf, myBuf, friendAlias, friendVerdict, shared) {
    const fv = normalizeVerdict(friendVerdict);
    if (myBuf && shared) {
        if (friendBuf.safe && myBuf.safe) return { tone: 'both-safe', label: 'Both can skip' };
        if (!friendBuf.safe && !myBuf.safe && !friendBuf.edge && !myBuf.edge) {
            return { tone: 'both-risk', label: 'Both must go' };
        }
        if (friendBuf.safe && !myBuf.safe) return { tone: 'one-safe', label: `Only ${friendAlias} safe` };
        if (!friendBuf.safe && myBuf.safe) return { tone: 'one-safe', label: 'Only you safe' };
        return { tone: 'edge', label: 'Edge · 75%' };
    }
    return {
        tone: fv === 'safe' ? 'both-safe' : fv === 'limit' ? 'edge' : 'both-risk',
        label: verdictShort(fv),
    };
}
