/**
 * Shared session utilities for ERP serverless functions.
 *
 * Three sealed blobs cross the client boundary, all AES-256-GCM under a
 * server-only secret with independent derived keys:
 *   session token     — the live ERP session (userId/sessionId/apiKey/…)
 *   persistent token  — the credentials + device id used for silent re-login
 *   OTP ticket        — authUserId + username + password + device id, bound at login
 *
 * Every blob carries `iat`. Sessions and persistent tokens die after a year
 * (the student signs in again, once), OTP tickets after 15 min.
 */

const crypto = require('crypto');
const {
    loginLegacy,
    verifyOtpLegacy,
    resendOtpLegacy,
    generateParentOtpLegacy,
    forgotPasswordLegacy,
    encodeForm,
} = require('./_erp-provider');

const ERP_BASE = process.env.ERP_BASE_URL;
const SECRET   = process.env.ENCRYPTION_SECRET;

// Fail fast at module load — a weak or missing secret is a critical misconfiguration.
if (!SECRET || SECRET.length < 32) {
    throw new Error('ENCRYPTION_SECRET must be set and at least 32 characters long');
}

// Separate salts so the token types are cryptographically independent.
const SESSION_SALT    = 'presence-erp-salt';
const PERSISTENT_SALT = 'presence-persistent-salt';
const OTP_TICKET_SALT = 'presence-otp-ticket-salt';

// scryptSync is intentionally slow. Derive once at module load, never per request.
const SESSION_KEY    = crypto.scryptSync(SECRET, SESSION_SALT,    32);
const PERSISTENT_KEY = crypto.scryptSync(SECRET, PERSISTENT_SALT, 32);
const OTP_TICKET_KEY = crypto.scryptSync(SECRET, OTP_TICKET_SALT, 32);

// A student signs in once and is not asked again for a year. The session token
// used to expire after 30 days, which forced a re-login — and on this college's
// ERP every re-login is an OTP email — so the app itself was the reason people
// kept getting "session expired". Both blobs still expire: a leaked pair stops
// working after a year, and the student can revoke sooner by disconnecting.
const SESSION_MAX_AGE_MS    = 365 * 24 * 60 * 60 * 1000;
const PERSISTENT_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;
const OTP_TICKET_MAX_AGE_MS = 15  * 60 * 1000;             // OTPs die long before this

const MOBILE_HEADERS = {
    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
    'Accept': 'application/json, text/javascript, */*; q=0.01',
    'Origin': 'null',
};

// ── Device identity (audit C1) ────────────────────────────────────────
// The ERP's trusted-device exemption is keyed on deviceIdUUID. It used to be
// md5(username), which anyone could compute from a public roll number, turning
// the university's OTP into single-factor auth. Now the device id is a random
// UUID minted per install on the client (or here, if the client sent none) and
// sealed into the persistent token, so the same install keeps its trust and a
// new device correctly meets an OTP.
const DEVICE_ID_RE = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i;

/** First candidate that is a well-formed UUID (uppercased), else a fresh random one. */
function resolveDeviceId(...candidates) {
    for (const c of candidates) {
        if (typeof c === 'string' && DEVICE_ID_RE.test(c.trim())) return c.trim().toUpperCase();
    }
    return crypto.randomUUID().toUpperCase();
}

// ── Input hygiene at the trust boundary ───────────────────────────────
/** Coerce an untrusted value to a trimmed string of bounded length ('' if not a string). */
function cleanString(value, max) {
    if (typeof value !== 'string') return '';
    const s = value.trim();
    return s.length > max ? '' : s;
}

/**
 * Normalize common roll-number entry mistakes (leading/trailing whitespace, or
 * pasting `<roll>@chitkara.edu.in`) while leaving non-numeric usernames untouched.
 */
function normalizeUsername(value, max = 64) {
    const cleaned = cleanString(value, 128);
    if (!cleaned) return '';
    const rollEmail = cleaned.match(/^(\d{6,16})@[a-z0-9.-]+$/i);
    const normalized = rollEmail ? rollEmail[1] : cleaned;
    return normalized.length > max ? '' : normalized;
}

/** Client IP as Vercel reports it. Never trusted for auth — only for rate-limit keys. */
function getClientIp(req) {
    const xff = String((req.headers && req.headers['x-forwarded-for']) || '');
    return xff.split(',')[0].trim() || 'unknown';
}

// ── Sealing ───────────────────────────────────────────────────────────
function _encrypt(data, key) {
    const iv     = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    let enc = cipher.update(JSON.stringify(data), 'utf8', 'hex');
    enc += cipher.final('hex');
    return `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${enc}`;
}

function _decrypt(token, key) {
    if (typeof token !== 'string' || token.length > 16384) throw new Error('Malformed token');
    const [ivHex, tagHex, enc] = token.split(':');
    if (!ivHex || !tagHex || !enc) throw new Error('Malformed token');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    let dec = decipher.update(enc, 'hex', 'utf8');
    dec += decipher.final('utf8');
    return JSON.parse(dec);
}

const ageOf = (data) => (Number.isFinite(data?.iat) ? Date.now() - data.iat : Infinity);

/** Seal a session. Callers go through mintSessionToken; this is the raw primitive. */
function encryptSession(session) {
    return _encrypt({ ...session, iat: Date.now() }, SESSION_KEY);
}

/** Open a session token. Throws on forgery/tampering. Staleness is a separate check. */
function decryptSession(token) {
    return _decrypt(token, SESSION_KEY);
}

/**
 * A session minted before the expiry policy existed has no iat; treat it as
 * stale so the next sync re-logs-in and mints a dated one.
 */
function isSessionStale(session) {
    return ageOf(session) > SESSION_MAX_AGE_MS;
}

/**
 * The roll number sealed inside a session token, or null if the token is
 * missing, forged, tampered with, or stale. This is the trust anchor for admin
 * authorization: never trust a roll number sent in plaintext by the client.
 */
function decodeSessionRollNumber(token) {
    if (!token || typeof token !== 'string') return null;
    try {
        const session = decryptSession(token);
        if (isSessionStale(session)) return null;
        const roll = session.rollNumber;
        return roll ? String(roll).trim() : null;
    } catch {
        return null;
    }
}

/** Seal credentials (+ device id) for silent re-login. */
function encryptPersistent(creds) {
    return _encrypt({ ...creds, iat: Date.now() }, PERSISTENT_KEY);
}

/**
 * Open a persistent token. Throws on forgery, and throws `PERSISTENT_EXPIRED`
 * once it is older than PERSISTENT_MAX_AGE_MS so the caller can ask for a
 * fresh sign-in rather than replaying semester-old credentials forever.
 */
function decryptPersistent(token) {
    const creds = _decrypt(token, PERSISTENT_KEY);
    if (ageOf(creds) > PERSISTENT_MAX_AGE_MS) {
        const err = new Error('Persistent token expired');
        err.code = 'PERSISTENT_EXPIRED';
        throw err;
    }
    return creds;
}

// ── OTP tickets ───────────────────────────────────────────────────────
// The ERP's OTP-verify response proves "this OTP belongs to *some* account" but
// never says which. Only the login step knows the username, password and device
// id the challenge was issued for, so all four are sealed together here and the
// client hands the ticket straight back. Nothing in it can be swapped.
function sealOtpTicket(authUserId, username, { password = '', deviceId = '', authRoleId = '4' } = {}) {
    return _encrypt({
        authUserId: String(authUserId),
        username:   String(username).trim(),
        password:   String(password),
        deviceId:   String(deviceId),
        authRoleId: String(authRoleId || '4'),
        iat:        Date.now(),
    }, OTP_TICKET_KEY);
}

/**
 * @returns {{ authUserId, username, password, deviceId } | null}
 *   null if missing, forged, tampered with, or older than 15 minutes.
 */
function openOtpTicket(ticket) {
    const meta = openOtpTicketMeta(ticket);
    if (!meta) return null;
    return {
        authUserId: meta.authUserId,
        username:   meta.username,
        password:   meta.password,
        deviceId:   meta.deviceId,
    };
}

/** Open an OTP ticket including sealed `authRoleId` for ChalkPad v2 OTP helpers. */
function openOtpTicketMeta(ticket) {
    if (!ticket || typeof ticket !== 'string') return null;
    let data;
    try {
        data = _decrypt(ticket, OTP_TICKET_KEY);
    } catch {
        return null;
    }
    const username = data.username ? String(data.username).trim() : '';
    if (!data.authUserId || !username) return null;
    if (ageOf(data) > OTP_TICKET_MAX_AGE_MS) return null;
    return {
        authUserId: String(data.authUserId),
        username,
        password:   typeof data.password === 'string' ? data.password : '',
        deviceId:   typeof data.deviceId === 'string' ? data.deviceId : '',
        authRoleId: data.authRoleId ? String(data.authRoleId) : '4',
    };
}

/** A stable, non-reversible handle for a ticket — used as the OTP attempt-counter key. */
function ticketFingerprint(ticket) {
    return crypto.createHash('sha256').update(String(ticket)).digest('hex').slice(0, 32);
}

// ── ERP round-trips ───────────────────────────────────────────────────
async function verifyOtpWithERP(authUserId, otp, deviceIdUUID) {
    return verifyOtpLegacy(authUserId, otp, deviceIdUUID);
}

/**
 * Re-login to ERP with stored credentials, presenting `deviceId`.
 *   - trusted device (ERP status 1) → { session, authUserId }
 *   - OTP demanded   (ERP status 4) → { needsOtp: true, authUserId }
 * With `otp` set, completes the full flow and returns the session directly.
 */
async function reloginERP(username, password, otp, deviceId) {
    const deviceIdUUID = resolveDeviceId(deviceId);
    const login = await loginLegacy(username, password, deviceIdUUID);

    if (otp) return verifyOtpWithERP(String(login.authUserId), otp, deviceIdUUID);

    // The ONE place that decides trusted-vs-OTP. Callers must not re-derive it.
    //
    // An MFA challenge (status 4) carries userId, sessionId AND apiKey — the
    // real captured login proves it (proxyman/cuiet…19-56-14.har). The only
    // thing it does not carry is `token`, the server-issued securityToken that
    // every mobilev2 call validates. Treating sessionId+apiKey as proof of a
    // trusted device therefore skipped the OTP screen on every single login and
    // handed the app a session the college immediately called expired — which
    // surfaced to the student as "those details did not match".
    const s = login.session;
    if (login.status !== '4' && s && s.sessionId && s.apiKey && s.securityToken) {
        return { session: s, authUserId: login.authUserId, deviceId: deviceIdUUID };
    }
    // otpHint is the college's own masked destination ("email address gur****@…").
    // It has to reach the student: this ERP mails the code, and a screen that says
    // "check your SMS" sends people looking in the wrong place until they give up.
    const out = { needsOtp: true, authUserId: login.authUserId, deviceId: deviceIdUUID, otpHint: login.otpHint || '' };
    // Attach roleId non-enumerably so strict equality checks on reloginERP's public shape remain intact.
    Object.defineProperty(out, 'authRoleId', { value: login.session?.roleId || '4', enumerable: false });
    return out;
}

/** Seal a full ERP session into a client token — the one shape used everywhere. */
function mintSessionToken(session, { username = '', studentName = '', isMock = false } = {}) {
    return encryptSession({
        rollNumber:    username ? String(username).trim() : '',
        userId:        session.userId,
        sessionId:     session.sessionId,
        roleId:        session.roleId,
        apiKey:        session.apiKey,
        securityToken: session.securityToken || '',
        deviceIdUUID:  session.deviceIdUUID || '',
        studentId:     session.studentId,
        studentName:   session.studentName || studentName || '',
        studentPhoto:  session.studentPhoto || '',
        ...(session.cookies ? { cookies: session.cookies, cookiesAt: session.cookiesAt || Date.now() } : {}),
        ...(session.photoCheckedAt ? { photoCheckedAt: session.photoCheckedAt } : {}),
        ...(session.leaveCheckedAt ? { leaveCheckedAt: session.leaveCheckedAt } : {}),
        isMock:        session.isMock || isMock || false,
    });
}

/** Seal credentials for silent re-login. Always carries the device id (C1). */
function mintPersistentToken({ username, password, deviceId, studentName = '', isMock = false }) {
    return encryptPersistent({
        username:    String(username).trim(),
        password:    String(password),
        deviceId:    resolveDeviceId(deviceId),
        studentName: studentName || '',
        isMock:      !!isMock,
    });
}

/**
 * Detect whether an ERP API response indicates a dead/invalid session.
 * ERP doesn't return HTTP 401 — it returns 200 with an error payload or
 * an empty/login-redirect HTML body.
 *
 * status === '0' alone is NOT a session error — ERP uses it for many
 * non-session failures. Only treat it as one alongside session/login keywords.
 */
function isSessionDead(responseData, htmlBody = '') {
    if (!responseData && !htmlBody) return false;

    if (responseData) {
        const str = JSON.stringify(responseData).toLowerCase();
        if (
            (str.includes('session') && (str.includes('invalid') || str.includes('expired') || str.includes('logout'))) ||
            str.includes('please login') ||
            str.includes('unauthorized') ||
            (responseData.status === '0' && (str.includes('session') || str.includes('login'))) ||
            responseData.status === 'error'
        ) return true;
    }

    if (htmlBody && (
        (htmlBody.toLowerCase().includes('login') && htmlBody.length < 2000) ||
        htmlBody.toLowerCase().includes('session expired')
    )) return true;

    return false;
}

/**
 * Authoritative session-liveness probe — the exact call the official mobile app uses.
 * Returns true (alive) | false (confirmed dead) | null (ambiguous / network error).
 *
 * `false` is the only answer that can make the app ask the student to sign in
 * again, so it is reserved for the college explicitly saying so in JSON. An
 * HTML page (maintenance, Cloudflare, a login form served during an outage)
 * that happens to contain the word "login" is NOT a dead session — it is an
 * outage, and outages must never cost a student an OTP.
 */
async function checkSessionAlive(session) {
    if (!ERP_BASE || !session?.userId) return null;
    try {
        const res = await fetch(`${ERP_BASE}/mobilev2/checkUserStatusMobileApp`, {
            method: 'POST',
            headers: MOBILE_HEADERS,
            body: encodeForm({
                userId:        session.userId,
                roleId:        session.roleId,
                securityToken: session.securityToken || '',
                deviceIdUUID:  session.deviceIdUUID || '',
            }),
        });
        const raw = await res.text();
        const body = raw.replace(/\s/g, '');
        if (body === '1') return true;
        if (!body.startsWith('{') && !body.startsWith('[')) return null;
        let payload;
        try { payload = JSON.parse(raw); } catch { return null; }
        const text = JSON.stringify(payload).toLowerCase();
        if (/session|login|expired|logout|unauthor/.test(text)) return false;
        return null;
    } catch {
        return null;
    }
}

// ── CORS (Check 21/22) ────────────────────────────────────────────────
// The PWA calls /api/* same-origin and native apps send no Origin header, so no
// legitimate caller needs CORS at all. Browsers on other origins only get a
// permissive header if ALLOWED_ORIGIN lists them (comma-separated). A literal
// "*" is honoured for local development only.
function setCorsHeaders(res, req) {
    const origin = String((req && req.headers && req.headers.origin) || '');
    const allowed = String(process.env.ALLOWED_ORIGIN || '')
        .split(',').map(s => s.trim()).filter(Boolean);

    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    // X-Presence-* are the build/platform the app reports for the activity
    // ledger. Without them here the browser preflight fails and the web build
    // cannot call the API at all.
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Presence-Version, X-Presence-Platform');
    res.setHeader('Access-Control-Max-Age', '600');

    if (!origin) return;
    if (allowed.includes('*') || allowed.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
    }
}

module.exports = {
    encryptSession,
    decryptSession,
    isSessionStale,
    decodeSessionRollNumber,
    encryptPersistent,
    decryptPersistent,
    sealOtpTicket,
    openOtpTicket,
    openOtpTicketMeta,
    ticketFingerprint,
    reloginERP,
    mintSessionToken,
    mintPersistentToken,
    verifyOtpWithERP,
    resendOtpLegacy,
    generateParentOtpLegacy,
    forgotPasswordLegacy,
    isSessionDead,
    checkSessionAlive,
    setCorsHeaders,
    resolveDeviceId,
    cleanString,
    normalizeUsername,
    getClientIp,
    encodeForm,
    MOBILE_HEADERS,
    ERP_BASE,
    SESSION_MAX_AGE_MS,
    PERSISTENT_MAX_AGE_MS,
};
