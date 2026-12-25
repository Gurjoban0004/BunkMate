/**
 * POST /api/erp-session
 * Body:
 *   check:      { action: 'check', token }
 *   requestOtp: { action: 'requestOtp', persistentToken, deviceId? }
 *   refresh:    { action: 'refresh', persistentToken, authUserId, otp, deviceId? }
 *
 * check      — app start. Opens the session token locally, never contacts the
 *              college, and reports revoked / admin so the client needs no
 *              Firestore reads.
 * requestOtp — the ONLY place a re-login (and therefore an OTP email) happens
 *              after onboarding, and only because the student tapped
 *              "Sign in again". Trusted device → fresh tokens straight back.
 *              Otherwise → a sealed ticket for `refresh`.
 * refresh    — completes the OTP with that ticket.
 * ping       — { action: 'ping', token, screens? } the app is open: a usage
 *              beat plus the screens viewed since the last ping (admin panel
 *              "who used it today, for how long, and what"). Rides on this
 *              endpoint because the project is at Vercel Hobby's 12-function cap.
 */

const {
    decryptSession,
    decryptPersistent,
    mintSessionToken,
    mintPersistentToken,
    verifyOtpWithERP,
    resendOtpLegacy,
    generateParentOtpLegacy,
    forgotPasswordLegacy,
    reloginERP,
    sealOtpTicket,
    openOtpTicket,
    openOtpTicketMeta,
    resolveDeviceId,
    setCorsHeaders,
    cleanString,
    normalizeUsername,
    getClientIp,
    ERP_BASE,
} = require('./_session-utils');
const { getRevocation, blockIfRevoked } = require('./_revocation');
const { tooManyAttempts } = require('./_rate-limit');
const { isAdminRoll } = require('./_firebase-admin');
const { touchActive, recordPing, clientMeta } = require('./_activity');

// The per-username caps are the real ceilings; the per-IP ones only stop a spray
// across accounts. A client IP is a whole lecture hall on campus WiFi or behind
// carrier NAT, so an IP cap sized for one person locks out everyone who shares
// it. See the same reasoning in api/erp-login.js.
const REFRESH_POLICY    = { max: 60, windowMs: 15 * 60 * 1000 };
// One tap = one email. Three per quarter hour per student is generous for a
// human and a hard ceiling for anything else.
const REQUEST_OTP_USER  = { max: 3,  windowMs: 15 * 60 * 1000 };
const REQUEST_OTP_IP    = { max: 60, windowMs: 15 * 60 * 1000 };
const FORGOT_PW_USER    = { max: 3,  windowMs: 15 * 60 * 1000 };
const PARENT_SHARE_SET  = new Set(['father', 'mother', 'guardian']);
const OTP_RE = /^\d{4,6}$/;

function openPersistent(res, persistentToken) {
    try {
        return decryptPersistent(persistentToken);
    } catch (err) {
        if (err.code === 'PERSISTENT_EXPIRED') {
            res.status(401).json({ error: 'Sign-in expired', needsLogin: true });
        } else {
            res.status(401).json({ error: 'Invalid persistent token', needsLogin: true });
        }
        return null;
    }
}

module.exports = async function handler(req, res) {
    setCorsHeaders(res, req);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST')    return res.status(405).json({ error: 'Method not allowed' });
    if (!ERP_BASE) return res.status(500).json({ error: 'Server configuration error' });

    const body = req.body || {};
    const action = cleanString(body.action, 24);

    if (action === 'deleteAccountData') return require('./_account-removal').handleRemoval(req,res);
    if (action === 'circles') return require('./_circle-handler')(req, res);
    if (action === 'check') {
        const token = cleanString(body.token, 16384);
        if (!token) return res.status(200).json({ valid: false, reason: 'no_token' });

        let session;
        try {
            session = decryptSession(token);
        } catch {
            return res.status(200).json({ valid: false, reason: 'invalid_token' });
        }
        // securityToken included: every mobilev2 call validates it, so a token
        // without one is dead on arrival — including the ones the old trusted-path
        // bug minted from an OTP challenge. Rejecting it here retires them quietly.
        if (!session.userId || !session.sessionId || !session.roleId || !session.apiKey || !session.studentId
            || !session.securityToken) {
            return res.status(200).json({ valid: false, reason: 'incomplete_session' });
        }

        // Launch is an app opening even when nothing needs syncing, and it is
        // the one signal APKs from before the usage ping send on every start.
        const revocation = await getRevocation(session.rollNumber, session.iat ?? 0);
        if (revocation?.unavailable) return res.status(503).json({ error: 'Access check temporarily unavailable' });
        if (revocation?.closed) return res.status(200).json({valid:false, reason:'invalid_token'});
        if (!revocation) await touchActive(session.rollNumber, {
            ip: getClientIp(req), studentName: session.studentName, studentPhoto: session.studentPhoto, isMock: session.isMock, ...clientMeta(req),
        });
        return res.status(200).json({
            valid: true,
            reason: 'session_available',
            studentId: session.studentId,
            studentName: session.studentName || '',
            isAdmin: isAdminRoll(session.rollNumber),
            ...(revocation && { revoked: { reason: revocation.reason || 'Your access to Presence has been revoked.' } }),
        });
    }

    if (action === 'ping') {
        let session;
        try {
            session = decryptSession(cleanString(body.token, 16384));
        } catch {
            return res.status(200).json({ ok: false });
        }
        if (await blockIfRevoked(res, session.rollNumber, session.iat ?? 0)) return;
        const ok = await recordPing(session.rollNumber, {
            studentName: session.studentName, isMock: session.isMock, ...clientMeta(req),
        }, body.screens);
        return res.status(200).json({ ok });
    }

    if (action === 'requestOtp') {
        const persistentToken = cleanString(body.persistentToken, 16384);
        if (!persistentToken) return res.status(400).json({ error: 'persistentToken is required', needsLogin: true });

        const creds = openPersistent(res, persistentToken);
        if (!creds) return;

        if (await blockIfRevoked(res, creds.username, creds.iat ?? 0)) return;
        if (await tooManyAttempts(res, 'otp-request-ip', getClientIp(req), REQUEST_OTP_IP)) return;
        if (await tooManyAttempts(res, 'otp-request-user', String(creds.username).toLowerCase(), REQUEST_OTP_USER)) return;

        const deviceId = resolveDeviceId(creds.deviceId, body.deviceId);

        try {
            const result = await reloginERP(creds.username, creds.password, null, deviceId);
            const studentName = creds.studentName || result.session?.studentName || '';

            // reloginERP is the only judge of trusted-vs-OTP (see _session-utils).
            if (result.session) {
                return res.status(200).json({
                    success: true,
                    trusted: true,
                    token: mintSessionToken({ ...result.session, studentName, isMock: creds.isMock }, { username: creds.username }),
                    persistentToken: mintPersistentToken({
                        username: creds.username, password: creds.password, deviceId, studentName, isMock: creds.isMock,
                    }),
                    studentName,
                    isAdmin: isAdminRoll(creds.username),
                });
            }

            return res.status(200).json({
                success: true,
                needsOtp: true,
                parentOtp: (result.otpHint || '').toLowerCase().includes('generatesendparent'),
                authUserId: sealOtpTicket(result.authUserId, creds.username, {
                    password: creds.password,
                    deviceId,
                    authRoleId: result.authRoleId || '4',
                }),
                otpHint: (result.otpHint || '').toLowerCase().includes('generatesendparent') ? '' : (result.otpHint || ''),
                studentName,
            });
        } catch (err) {
            if (err.code === 'ERP_REJECTED' || err.code === 'ERP_VALIDATION') {
                // The password changed since it was stored: the student has to
                // sign in properly. Tokens are forgotten client-side on needsLogin.
                return res.status(401).json({ error: 'Sign-in rejected', code: 'INVALID_CREDENTIALS', message: err.message || 'Our college did not accept the saved sign-in.', needsLogin: true });
            }
            if (err.code === 'ERP_CONTACT_MISSING' || err.code === 'ERP_EMAIL_MISSING') {
                return res.status(422).json({ error: 'Contact missing', code: err.code === 'ERP_CONTACT_MISSING' ? 'CONTACT_MISSING' : 'EMAIL_MISSING', message: err.message });
            }
            console.error('ERP requestOtp error:', err.message);
            return res.status(err.code === 'ERP_TIMEOUT' ? 504 : 502).json({
                error: 'Connection failed',
                code: err.code === 'ERP_TIMEOUT' ? 'PORTAL_TIMEOUT' : 'PORTAL_UNREACHABLE',
                message: 'Could not reach our college. Please try again.',
            });
        }
    }

    if (action === 'resendOtp' || action === 'generateParentOtp') {
        const ticket = cleanString(body.authUserId, 4096);
        const shareWith = cleanString(body.shareWith, 16).toLowerCase();
        if (!ticket) return res.status(400).json({ error: 'authUserId ticket is required' });
        if (action === 'generateParentOtp' && !PARENT_SHARE_SET.has(shareWith)) {
            return res.status(400).json({ error: 'Select father, mother, or guardian' });
        }
        if (shareWith && !PARENT_SHARE_SET.has(shareWith)) {
            return res.status(400).json({ error: 'Invalid OTP recipient selection' });
        }

        const bound = openOtpTicketMeta(ticket);
        if (!bound) {
            return res.status(401).json({
                error: 'Code expired',
                code: 'OTP_EXPIRED',
                message: 'Your sign-in session expired. Please sign in again.',
            });
        }
        if (await blockIfRevoked(res, bound.username)) return;
        if (await tooManyAttempts(res, 'otp-request-ip', getClientIp(req), REQUEST_OTP_IP)) return;
        if (await tooManyAttempts(res, 'otp-request-user', String(bound.username).toLowerCase(), REQUEST_OTP_USER)) return;

        try {
            const fn = action === 'generateParentOtp' ? generateParentOtpLegacy : resendOtpLegacy;
            const sent = await fn({
                authRoleId: bound.authRoleId,
                authUserId: bound.authUserId,
                shareWith,
            });
            return res.status(200).json({
                success: true,
                otpHint: sent.otpHint || '',
                message: sent.otpHint
                    ? `An OTP has been sent to ${sent.otpHint}.`
                    : 'A fresh OTP has been sent.',
            });
        } catch (err) {
            if (err.code === 'ERP_CONTACT_MISSING' || err.code === 'ERP_EMAIL_MISSING') {
                return res.status(422).json({
                    error: 'Contact missing',
                    code: err.code === 'ERP_CONTACT_MISSING' ? 'CONTACT_MISSING' : 'EMAIL_MISSING',
                    message: err.message,
                });
            }
            if (err.code === 'ERP_REJECTED' || err.code === 'ERP_VALIDATION') {
                return res.status(400).json({ error: 'OTP request rejected', code: 'VALIDATION_ERROR', message: err.message });
            }
            console.error(`ERP ${action} error:`, err.message);
            return res.status(err.code === 'ERP_TIMEOUT' ? 504 : 502).json({
                error: 'OTP resend failed',
                code: err.code === 'ERP_TIMEOUT' ? 'PORTAL_TIMEOUT' : 'PORTAL_UNREACHABLE',
                message: 'Could not reach our college to send the OTP. Please try again.',
            });
        }
    }

    if (action === 'forgotPassword') {
        const username = normalizeUsername(body.username, 64);
        if (!username) return res.status(400).json({ error: 'Roll number is required' });
        if (await tooManyAttempts(res, 'forgot-pw-ip', getClientIp(req), REQUEST_OTP_IP)) return;
        if (await tooManyAttempts(res, 'forgot-pw-user', username.toLowerCase(), FORGOT_PW_USER)) return;

        try {
            const result = await forgotPasswordLegacy(username);
            return res.status(result.ok ? 200 : 400).json({
                success: result.ok,
                message: result.message,
            });
        } catch (err) {
            console.error('ERP forgotPassword error:', err.message);
            return res.status(err.code === 'ERP_TIMEOUT' ? 504 : 502).json({
                error: 'Reset failed',
                code: err.code === 'ERP_TIMEOUT' ? 'PORTAL_TIMEOUT' : 'PORTAL_UNREACHABLE',
                message: 'Could not reach our college to reset your password. Please try again.',
            });
        }
    }

    if (action === 'refresh') {
        const persistentToken = cleanString(body.persistentToken, 16384);
        const ticket = cleanString(body.authUserId, 4096);
        const otp = cleanString(body.otp, 8);
        if (!persistentToken || !ticket || !otp) {
            return res.status(400).json({ error: 'persistentToken, authUserId and otp are required' });
        }
        if (!OTP_RE.test(otp)) return res.status(400).json({ error: 'OTP must be 4–6 digits' });

        if (await tooManyAttempts(res, 'erp-refresh-ip', getClientIp(req), REFRESH_POLICY)) return;

        const creds = openPersistent(res, persistentToken);
        if (!creds) return;

        // The ticket is what requestOtp minted; its device id is the one the
        // college has already seen for this challenge. The roll number comes
        // from the sealed persistent token — the ticket grants nothing alone.
        const bound = openOtpTicket(ticket);
        if (!bound) return res.status(401).json({ error: 'Code expired', message: 'That code has expired. Tap "Sign in again" to get a new one.' });
        const deviceId = resolveDeviceId(bound.deviceId, creds.deviceId, body.deviceId);

        try {
            const session = await verifyOtpWithERP(bound.authUserId, otp, deviceId);
            const studentName = creds.studentName || session.studentName || '';
            const isMock = creds.isMock || session.isMock || false;

            return res.status(200).json({
                success:         true,
                token:           mintSessionToken({ ...session, studentName, isMock }, { username: creds.username }),
                persistentToken: mintPersistentToken({ username: creds.username, password: creds.password, deviceId, studentName, isMock }),
                studentName,
                isAdmin:         isAdminRoll(creds.username),
            });
        } catch (err) {
            if (err.code === 'INVALID_OTP' || err.code === 'ERP_REJECTED') {
                return res.status(401).json({ error: 'Invalid OTP', message: 'That code did not work. Check the latest message and try again.' });
            }
            console.error('ERP session refresh error:', err.message);
            return res.status(502).json({ error: 'Session refresh failed', message: 'Could not finish signing in. Please try again.' });
        }
    }

    return res.status(400).json({ error: 'Invalid action. Use "check", "ping", "requestOtp", "resendOtp", "generateParentOtp", "forgotPassword" or "refresh".' });
};
