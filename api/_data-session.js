/**
 * The one session lifecycle every data endpoint shares:
 *
 *   open token → revoked? → fetch → looks dead? → confirm with the college's
 *   own liveness probe, twice → tell the app to reconnect
 *
 * What it deliberately does NOT do: log in again on its own. On this college's
 * ERP every login sends the student an OTP — there is no silent trusted-device
 * refresh — so an automatic re-login is an unsolicited OTP email. Instead the
 * app shows a quiet "Sign in again" card, and only a tap on it asks
 * /api/erp-session `requestOtp` to send the code. Nothing here ever emails.
 *
 * The answer shapes the app understands:
 *   { sessionExpired: true, needsOtp: true, reason }   → show the card
 *   { sessionExpired: true, needsLogin: true }         → forget tokens, reconnect from Settings
 *   401 { sessionExpired: true }                       → no stored sign-in at all; same as needsLogin
 */

const {
    decryptSession,
    decryptPersistent,
    mintSessionToken,
    isSessionStale,
    checkSessionAlive,
    cleanString,
    ticketFingerprint,
    getClientIp,
} = require('./_session-utils');
const { blockIfRevoked } = require('./_revocation');
const rateLimit = require('./_rate-limit');
const activity = require('./_activity');
const touchActive = activity.touchActive || (() => Promise.resolve());
const recordEndpointEvent = activity.recordEndpointEvent || (() => Promise.resolve());
const clientMeta = activity.clientMeta || (() => ({}));

const checkRateLimit = (res, scope, key, policy) => (
    typeof rateLimit.tooManyAttemptsMemory === 'function'
        ? rateLimit.tooManyAttemptsMemory(res, scope, key, policy)
        : rateLimit.tooManyAttempts(res, scope, key, policy)
);

// A phone syncs three endpoints every three minutes plus a few manual pulls;
// 150 per ten minutes is far above any real use and stops a leaked token from
// hammering the college through us.
const SESSION_POLICY = { max: 150, windowMs: 10 * 60 * 1000 };

const RECONFIRM_DELAY_MS = 1500;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function needsReconnect(res, reason) {
    res.status(200).json({ sessionExpired: true, needsOtp: true, reason });
    return null;
}

/**
 * Whether the stored sign-in (persistent token) is still usable.
 * @returns {'ok' | 'expired' | 'invalid' | 'missing'}
 */
function persistentState(persistentToken) {
    if (!persistentToken) return 'missing';
    try {
        decryptPersistent(persistentToken);
        return 'ok';
    } catch (err) {
        return err.code === 'PERSISTENT_EXPIRED' ? 'expired' : 'invalid';
    }
}

/** Answer for a session that cannot be used, based on what the app still holds. */
function answerForDeadSession(res, persistentToken, reason, rollNumber = null) {
    const state = persistentState(persistentToken);
    if (state === 'ok') {
        recordEndpointEvent({
            rollNumber,
            endpoint: 'session',
            ok: false,
            error: reason,
            sessionEvent: { type: 'needsOtp', reason: reason || 'expired' },
        });
        return needsReconnect(res, reason);
    }
    recordEndpointEvent({
        rollNumber,
        endpoint: 'session',
        ok: false,
        error: reason,
        sessionEvent: { type: 'needsLogin', reason: state === 'expired' ? 'expired' : 'no_persistent' },
    });
    if (state === 'expired') {
        res.status(200).json({ sessionExpired: true, needsLogin: true });
        return null;
    }
    res.status(401).json({ error: 'Session expired', sessionExpired: true });
    return null;
}

/**
 * Open and authorize the request's session token.
 * @returns {{ session, persistentToken } | null}  null → a response was already sent
 */
async function openSession(req, res) {
    const body = req.body || {};
    const token = cleanString(body.token, 16384);
    const persistentToken = cleanString(body.persistentToken, 16384) || null;
    if (!token) {
        res.status(400).json({ error: 'Session token is required' });
        return null;
    }

    let session;
    try {
        session = decryptSession(token);
    } catch {
        // A token this server cannot open (rotated secret, older format). The
        // stored sign-in decides what the app does next — never a bare 401
        // that leaves the student stuck with a permanent sync error.
        return answerForDeadSession(res, persistentToken, 'invalid_token');
    }

    if (await blockIfRevoked(res, session.rollNumber, session.iat ?? 0)) return null;
    if (await checkRateLimit(res, 'data-session', ticketFingerprint(token), SESSION_POLICY)) return null;

    // Liveness heartbeat. Every data endpoint opens its session here, and the
    // app syncs every three minutes while it is in the foreground, so this is
    // what makes "students with the app open right now" a real number. Not
    // awaited: a telemetry write must never sit in front of a student's sync.
    touchActive(session.rollNumber, {
        studentPhoto: session.studentPhoto,
        ip: getClientIp(req), studentName: session.studentName, isMock: session.isMock, ...clientMeta(req),
    });

    return { session, persistentToken };
}

/**
 * Run `fetchData(session)` against a live session.
 *
 * @returns {{ session, result, refreshedToken: null } | { transient: true } | null}
 *          null → a response was already sent
 */
async function fetchWithLiveSession(res, session, persistentToken, fetchData, isDead) {
    if (isSessionStale(session)) return answerForDeadSession(res, persistentToken, 'stale', session?.rollNumber);

    const result = await fetchData(session);
    if (!isDead(result)) {
        const refreshedToken = (session._cookiesRefreshed || session._photoSyncedNow)
            ? mintSessionToken(session, { username: session.rollNumber })
            : null;
        return { session, result, refreshedToken };
    }

    // The dead-session heuristics false-positive on partial pages. Only the
    // college's own probe, saying "dead" twice in a row, counts.
    const first = await checkSessionAlive(session);
    if (first !== false) return { transient: true };
    await sleep(RECONFIRM_DELAY_MS);
    const second = await checkSessionAlive(session);
    if (second !== false) return { transient: true };

    return answerForDeadSession(res, persistentToken, 'dead', session?.rollNumber);
}

module.exports = { openSession, fetchWithLiveSession, persistentState };
