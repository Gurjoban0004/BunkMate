import {
    RULER_MIN,
    RULER_MAX,
    GOAL_POS_PCT,
    barPos,
    goalPos,
    fmtPct,
    verdictOfPct,
    normalizeVerdict,
    skipBuffer,
    statusTag,
    voteKey,
    voteWord,
    formatStaleAge,
    compareDecision,
} from '../circleMath';

describe('circleMath — zoomed 60–95% ruler and buffer phrasing', () => {
    test('GOAL_POS_PCT places 75% at 42.857% of the 60–95% scale', () => {
        expect(RULER_MIN).toBe(60);
        expect(RULER_MAX).toBe(95);
        expect(GOAL_POS_PCT).toBeCloseTo(42.857, 2);
        expect(goalPos(75)).toBeCloseTo(42.857, 2);
        expect(goalPos(80)).toBeCloseTo(((80 - 60) / 35) * 100, 2);
    });

    test('barPos clamps low, high, and invalid percentages cleanly into [2, 98]', () => {
        expect(barPos(0)).toBe(2);
        expect(barPos(55)).toBe(2);
        expect(barPos(60)).toBe(2);
        expect(barPos(75.0)).toBeCloseTo(42.857, 2);
        expect(barPos(77.5)).toBeCloseTo(50, 2);
        expect(barPos(95)).toBe(98);
        expect(barPos(100)).toBe(98);
        expect(barPos(NaN)).toBe(2);
    });

    test('skipBuffer distinguishes spares, exact edge, attend-next, and recovery', () => {
        // Comfortably safe (Dev ADI: 30/34 -> 88.2%, after skip 30/35 = 85.7%)
        expect(skipBuffer(30, 34, 75)).toEqual({ safe: true, edge: false, count: 6, text: '6 spare' });
        // You ADI: 28/34 -> 3 spare
        expect(skipBuffer(28, 34, 75)).toEqual({ safe: true, edge: false, count: 3, text: '3 spare' });
        // Lands right on 75.0% if skipped (27/35 -> 27/36 = 75.0%)
        expect(skipBuffer(27, 35, 75)).toEqual({ safe: false, edge: true, count: 0, text: 'At 75% next' });
        // Currently >= 75% (26/34 = 76.5%) but dropping below 75% next (26/35 = 74.3%) -> "Attend next" (NOT "1 to recover"!)
        expect(skipBuffer(26, 34, 75)).toEqual({ safe: false, edge: false, count: 0, text: 'Attend next' });
        // Currently right at 75.0% (24/32 = 75.0%), skipping drops to 72.7% -> "Attend next"
        expect(skipBuffer(24, 32, 75)).toEqual({ safe: false, edge: false, count: 0, text: 'Attend next' });
        // Already below 75% (23/31 = 74.2%) -> needs 1 class to reach 75% (24/32 = 75.0%)
        expect(skipBuffer(23, 31, 75)).toEqual({ safe: false, edge: false, count: 1, text: '1 to recover' });
        // Deep deficit (20/30 = 66.7%) -> needs ceil((2250 - 2000)/25) = 10 to recover
        expect(skipBuffer(20, 30, 75)).toEqual({ safe: false, edge: false, count: 10, text: '10 to recover' });
        // Zero delivered
        expect(skipBuffer(0, 0, 75).text).toBe('No classes');
    });

    test('verdict and vote helpers normalize backend contracts cleanly', () => {
        expect(normalizeVerdict('attend')).toBe('risk');
        expect(normalizeVerdict('risk')).toBe('risk');
        expect(normalizeVerdict('limit')).toBe('limit');
        expect(normalizeVerdict('safe')).toBe('safe');
        expect(normalizeVerdict('unknown')).toBe('unknown');

        expect(verdictOfPct(82.4)).toBe('safe');
        expect(verdictOfPct(75.0)).toBe('limit');
        expect(verdictOfPct(73.8)).toBe('risk');
        expect(fmtPct(28, 34)).toBeCloseTo(82.35, 1);

        expect(voteKey('Attending')).toBe('going');
        expect(voteKey('In')).toBe('skip');
        expect(voteKey('Undecided')).toBe('unsure');
        expect(voteKey(null)).toBe('unsure');
        expect(voteWord('Attending')).toBe('Class');
        expect(voteWord('In')).toBe('Skip');
        expect(voteWord(undefined)).toBe('Unsure');

        expect(statusTag({ verdict: 'attend', recovery: 2 })).toBe('2 to recover');
        expect(statusTag({ verdict: 'attend', recovery: null })).toBe('Must go');
        expect(statusTag({ verdict: 'limit' })).toBe('At 75%');
        expect(statusTag({ verdict: 'safe', allowance: 5 })).toBe('5 spare');
        expect(statusTag({ verdict: 'safe' })).toBe('Safe');
    });

    test('formatStaleAge hides fresh syncs (<6h) and formats older ones', () => {
        const now = 1_700_000_000_000;
        expect(formatStaleAge(now - 2 * 3600000, now)).toBeNull();
        expect(formatStaleAge(now - 7 * 3600000, now)).toBe('7h ago');
        expect(formatStaleAge(now - 50 * 3600000, now)).toBe('2d ago');
        expect(formatStaleAge(null, now)).toBeNull();
    });

    test('compareDecision produces clear pair verdicts', () => {
        const safe = { safe: true, edge: false };
        const edge = { safe: false, edge: true };
        const risk = { safe: false, edge: false };
        expect(compareDecision(safe, safe, 'Dev', 'safe', true)).toEqual({ tone: 'both-safe', label: 'Both can skip' });
        expect(compareDecision(safe, risk, 'Dev', 'safe', true)).toEqual({ tone: 'one-safe', label: 'Only Dev safe' });
        expect(compareDecision(risk, safe, 'Arsh', 'safe', true)).toEqual({ tone: 'one-safe', label: 'Only you safe' });
        expect(compareDecision(risk, risk, 'Arsh', 'attend', true)).toEqual({ tone: 'both-risk', label: 'Both must go' });
        expect(compareDecision(edge, risk, 'Arsh', 'limit', true)).toEqual({ tone: 'edge', label: 'Edge · 75%' });
        expect(compareDecision(safe, null, 'Dev', 'safe', false)).toEqual({ tone: 'both-safe', label: 'Safe' });
    });
});
