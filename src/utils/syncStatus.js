/**
 * Shared sync freshness formatting across Today and Subjects screens.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatSyncFreshness({ lastSyncAt, isSyncing = false, isOnline = true, changedCount = 0 } = {}) {
    if (isSyncing) return 'Updating attendance…';
    if (isOnline === false) return 'Offline — showing saved copy';
    if (!lastSyncAt) return null;

    const ts = new Date(lastSyncAt).getTime();
    if (!Number.isFinite(ts)) return null;

    const diffMs = Math.max(0, Date.now() - ts);
    let base;
    if (diffMs < 60 * 1000) {
        base = 'Updated just now';
    } else if (diffMs < 60 * 60 * 1000) {
        base = `Updated ${Math.floor(diffMs / 60000)}m ago`;
    } else if (diffMs < 24 * 60 * 60 * 1000) {
        base = `Updated ${Math.floor(diffMs / 3600000)}h ago`;
    } else {
        const d = new Date(ts);
        base = `Updated ${MONTHS[d.getMonth()]} ${d.getDate()}`;
    }

    if (changedCount > 0 && diffMs < 15 * 60 * 1000) {
        return `${base} · ${changedCount} ${changedCount === 1 ? 'subject' : 'subjects'} updated`;
    }
    return base;
}
