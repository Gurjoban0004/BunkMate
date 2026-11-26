/**
 * The admin panel's own API surface — every write and every metric.
 *
 * Split out of adminService.js so it is imported by AdminScreen and nothing
 * else. AdminScreen is web-only (see navigation/AdminTab.native.js), so this
 * whole contract — which endpoints exist, which actions they take, what can be
 * revoked or purged — stays out of the APK instead of sitting in a file anyone
 * can unzip. Authorization was never here: the server checks the roll sealed in
 * the session token against ADMIN_ROLL_NUMBERS on every call.
 */

import { Platform } from 'react-native';
import { buildApiUrl } from './apiConfig';
import { getErpToken } from '../storage/erpTokenStorage';

// ─── API HELPERS ────────────────────────────────────────────────

// All admin calls authenticate with the encrypted session token (proof of a real
// ERP login), never a plaintext roll number. Legacy callers may still pass a roll
// number as the first argument; it is ignored in favor of the token.
async function adminApiCall(endpoint, body) {
    const token = await getErpToken();
    const url = buildApiUrl(endpoint, Platform.OS);
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, token }),
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok) {
        throw new Error((payload && payload.error) || `Request failed (HTTP ${res.status})`);
    }
    if (!payload) {
        throw new Error('Server returned a non-JSON response — is the API deployed?');
    }
    return payload;
}

export const updateAdminConfig = async (rollNumber, updates) => {
    return adminApiCall('/api/admin', { rollNumber, action: 'updateConfig', payload: updates });
};

export const publishAnnouncement = async (rollNumber, { title, message, type, expiryHours }) => {
    const result = await adminApiCall('/api/admin', {
        rollNumber, action: 'publishAnnouncement', payload: { title, message, type, expiryHours },
    });
    return { id: result.id, title, message, type, active: true };
};

export const deleteAnnouncement = async (rollNumber, id) => {
    return adminApiCall('/api/admin', { rollNumber, action: 'deleteAnnouncement', payload: { id } });
};

// ─── REVOKED USERS (server-side only — the list is no longer world-readable)

export const listAuditLog = async () => {
    const result = await adminApiCall('/api/admin', { action: 'listAuditLog' });
    return result.entries || [];
};

/** Deletes leftover accounts from the old login codes. Returns { deleted, remaining }. */
export const purgeUnfinishedSignups = async (olderThanDays = 7) => {
    return adminApiCall('/api/admin', { action: 'purgeUnfinishedSignups', payload: { olderThanDays } });
};

export const getRevokedUsers = async () => {
    const result = await adminApiCall('/api/admin', { action: 'listRevokedUsers' });
    return result.users || [];
};

export const revokeUser = async (rollNumber, targetRollNumber, reason) => {
    return adminApiCall('/api/admin', { rollNumber, action: 'revokeUser', payload: { targetRollNumber, reason } });
};

export const unrevokeUser = async (rollNumber, targetRollNumber) => {
    return adminApiCall('/api/admin', { rollNumber, action: 'unrevokeUser', payload: { targetRollNumber } });
};

// ─── ANALYTICS (computed server-side, with client-side memory cache & preloading)

const CLIENT_TTL_MS = { live: 15 * 1000, default: 60 * 1000 };
const metricCache = new Map();    // cacheKey -> { data, cachedAt }
const inflightCache = new Map();  // cacheKey -> Promise<any>
let lastPreloadAt = 0;

function cacheKeyOf(name, params = {}) {
    return `${name}:${params.day || ''}:${params.roll || ''}`;
}

async function metric(name, params = {}, forceRefresh = false) {
    const key = cacheKeyOf(name, params);
    const ttl = CLIENT_TTL_MS[name] || CLIENT_TTL_MS.default;
    const hit = metricCache.get(key);
    if (!forceRefresh && hit && (Date.now() - hit.cachedAt) < ttl) {
        return hit.data;
    }
    if (!forceRefresh && inflightCache.has(key)) {
        return inflightCache.get(key);
    }

    const req = adminApiCall('/api/admin-analytics', { metric: name, ...params, forceRefresh })
        .then((result) => {
            metricCache.set(key, { data: result.data, cachedAt: Date.now() });
            return result.data;
        })
        .finally(() => {
            if (inflightCache.get(key) === req) inflightCache.delete(key);
        });

    inflightCache.set(key, req);
    return req;
}

/**
 * Fetch a bundle of metrics in one serverless invocation (sharing one Firestore
 * people/syncs scan server-side) and hydrate the client cache for instant tab switches.
 */
export const fetchMetricsBundle = async (metrics, { day = null, forceRefresh = false } = {}) => {
    const req = adminApiCall('/api/admin-analytics', {
        metric: 'bundle',
        metrics,
        ...(day ? { day } : {}),
        forceRefresh,
    });
    metrics.forEach((m) => {
        const key = cacheKeyOf(m, day && m === 'daily' ? { day } : {});
        if (!forceRefresh && !inflightCache.has(key)) {
            inflightCache.set(
                key,
                req.then((res) => res.results?.[m]?.data)
                    .finally(() => inflightCache.delete(key)),
            );
        }
    });
    const res = await req;
    const now = Date.now();
    Object.entries(res.results || {}).forEach(([name, entry]) => {
        if (entry && entry.data !== undefined) {
            const key = cacheKeyOf(name, day && name === 'daily' ? { day } : {});
            metricCache.set(key, { data: entry.data, cachedAt: now });
        }
    });
    return res.results || {};
};

/** Background preload for web admins on app open — silently hydrates every tab. */
export const preloadAdminMetrics = async () => {
    if (Date.now() - lastPreloadAt < 45 * 1000) return;
    lastPreloadAt = Date.now();
    try {
        await Promise.allSettled([
            fetchMetricsBundle(['live', 'daily', 'usage', 'loginEvents', 'userRoster']),
            fetchMetricsBundle(['overview', 'endpointHealth', 'downtime', 'sessionEvents', 'parserFailures']),
            fetchMetricsBundle(['subjectDifficulty', 'bunkCulture', 'batchDistribution']),
        ]);
    } catch { /* silent background preload */ }
};

// From the server-side activity ledger (api/_activity.js) — populated whether
// or not a student's phone ever completed a Firebase sign-in.
export const fetchLive = (force) => metric('live', {}, force);
/** One college day; `day` is 'YYYY-MM-DD' (IST) or null for today. */
export const fetchDaily = (day, force) => metric('daily', day ? { day } : {}, force);
export const fetchUsage = (force) => metric('usage', {}, force);
export const fetchStudent = (roll, force) => metric('student', { roll }, force);
export const fetchLoginEvents = (force) => metric('loginEvents', {}, force);
/** { users, byVersion, byPlatform, unfinished: { count, olderThan7d } } */
export const fetchUserRoster = (force) => metric('userRoster', {}, force);

// From what the app writes to the cloud (users/, semesters/, sync telemetry).
export const fetchOverview = (force) => metric('overview', {}, force);
export const fetchSessionEvents = (force) => metric('sessionEvents', {}, force);
export const fetchSubjectDifficulty = (force) => metric('subjectDifficulty', {}, force);
export const fetchBunkCultureIndex = (force) => metric('bunkCulture', {}, force);
export const fetchBatchDistribution = (force) => metric('batchDistribution', {}, force);
export const fetchEndpointHealth = (force) => metric('endpointHealth', {}, force);
export const fetchParserFailures = (force) => metric('parserFailures', {}, force);
// Outages are inferred from the same telemetry that powers Endpoint Health.
export const fetchDowntime = (force) => metric('downtime', {}, force);
