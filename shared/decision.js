// Both runtimes compare fractions before rounding the display values.
function projectMiss(attended, total, units, target = 75) {
    if (![attended, total, units].every(Number.isSafeInteger) || attended < 0 ||
        total < attended || total <= 0 || units < 1 || !Number.isFinite(target) ||
        target <= 0 || target > 100) return { verdict: 'unknown', safe: false };
    const after = total + units;
    const margin = attended * 100 - target * after;
    return {
        verdict: margin < 0 ? 'attend' : margin === 0 ? 'limit' : 'safe',
        safe: margin >= 0,
        current: 100 * attended / total,
        projected: 100 * attended / after,
        allowance: Math.max(0, Math.floor(attended * 100 / target) - total),
        recovery: margin >= 0 ? 0 : target === 100 ? null : Math.ceil(-margin / (100 - target)),
    };
}
module.exports = { projectMiss };
