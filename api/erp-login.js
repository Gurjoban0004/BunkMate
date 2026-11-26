/**
 * POST /api/erp-login
 * Body: { username, password, deviceId? }
 *
 * The APK login: appLoginAuthV2 is sent WITH the install's device id. A device
 * that has verified OTP once is trusted and the ERP returns status==1 (full
 * session, no OTP). Only a new/unknown device gets status==4 (OTP).
 *
 *   trusted device → { trusted, token, persistentToken, isAdmin }
 *   new device     → { needsOtp, authUserId } where authUserId is an opaque
 *                    sealed ticket carrying authUserId + username + password +
 *                    deviceId; the client hands it back to /api/erp-verify-otp.
 *
 * Rate limited per IP and per username (audit C4): this endpoint replays
 * credentials to the university, so it must never be a free credential oracle.
 * Credentials are forwarded once and never stored or logged in plaintext.
 */

const {
    setCorsHeaders,
    reloginERP,
    mintSessionToken,
    mintPersistentToken,
    sealOtpTicket,
    resolveDeviceId,
    cleanString,
    normalizeUsername,
    getClientIp,
    ERP_BASE,
} = require('./_session-utils');
const { tooManyAttempts } = require('./_rate-limit');
const { isAdminRoll } = require('./_firebase-admin');
const { recordLogin, clientMeta } = require('./_activity');

// The per-USERNAME cap is the real defence: it is what stops someone grinding
// passwords against one roll number, and it is unaffected by where the request
// came from. The per-IP cap only has to stop a spray across many accounts.
//
// It must be loose, because a client IP is not one student. A lecture hall on
// campus WiFi — or any carrier behind CGNAT — is one egress address for the
// whole class, so a tight IP cap does not stop an attacker, it just fails the
// 11th person to install the app that morning. 10/15min was that cap.
const IP_POLICY   = { max: 100, windowMs: 15 * 60 * 1000 };
const USER_POLICY = { max: 5,   windowMs: 15 * 60 * 1000 };

module.exports = async function handler(req, res) {
    setCorsHeaders(res, req);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST')    return res.status(405).json({ error: 'Method not allowed' });

    const body = req.body || {};
    const username = normalizeUsername(body.username, 64);
    const password = typeof body.password === 'string' && body.password.length <= 128 ? body.password : '';

    if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required' });
    }

    if (!ERP_BASE) {
        console.error('ERP_BASE_URL is not set');
        return res.status(500).json({ error: 'Server configuration error' });
    }

    if (await tooManyAttempts(res, 'erp-login-ip', getClientIp(req), IP_POLICY)) return;
    if (await tooManyAttempts(res, 'erp-login-user', username.toLowerCase(), USER_POLICY)) return;

    const deviceId = resolveDeviceId(body.deviceId);

    // Every branch below records what happened. This is the only choke point a
    // student cannot skip, so it is where the admin panel's truth comes from —
    // not from the app managing to write to Firestore afterwards.
    const meta = { rollNumber: username, deviceId, ip: getClientIp(req), ...clientMeta(req) };

    try {
        const result = await reloginERP(username, password, null, deviceId);

        // reloginERP already decided; re-deriving "trusted" here is what broke it.
        if (result.session) {
            await recordLogin({
                ...meta,
                outcome: 'trusted',
                studentName: result.session.studentName,
                studentPhoto: result.session.studentPhoto,
                isMock: !!result.session.isMock,
            });
            return res.status(200).json({
                success:         true,
                trusted:         true,
                token:           mintSessionToken(result.session, { username }),
                persistentToken: mintPersistentToken({
                    username, password, deviceId,
                    studentName: result.session.studentName,
                    isMock: result.session.isMock,
                }),
                studentName:  result.session.studentName || '',
                studentPhoto: result.session.studentPhoto || '',
                isAdmin:      isAdminRoll(username),
            });
        }

        const otpHint = result.otpHint || '';
        const parentOtp = otpHint.toLowerCase().includes('generatesendparent');
        await recordLogin({ ...meta, outcome: 'otp-sent' });
        return res.status(200).json({
            success:    true,
            needsOtp:   true,
            parentOtp,
            authUserId: sealOtpTicket(result.authUserId, username, {
                password,
                deviceId,
                authRoleId: result.authRoleId || '4',
            }),
            // The college's own masked destination, so the student knows where to look.
            otpHint:    parentOtp ? '' : otpHint,
            message:    parentOtp
                ? 'Choose Parent/Guardian below to receive your login code.'
                : 'OTP sent to your registered mobile/email',
        });

    } catch (err) {
        const LOGIN_ERRORS = {
            ERP_VALIDATION:        { http: 400, error: 'Validation error',           code: 'VALIDATION_ERROR',    outcome: 'rejected', fallback: 'Please check your login details and try again.' },
            ERP_CONTACT_MISSING:   { http: 422, error: 'Contact info missing',       code: 'CONTACT_MISSING',     outcome: 'rejected', fallback: 'No mobile number or email is linked in Chalkpad. Contact your institute admin.' },
            ERP_EMAIL_MISSING:     { http: 422, error: 'Email missing',              code: 'EMAIL_MISSING',       outcome: 'rejected', fallback: 'No email address is linked in Chalkpad. Contact your institute admin.' },
            ERP_INACTIVE:          { http: 403, error: 'Account inactive',           code: 'ACCOUNT_INACTIVE',    outcome: 'rejected', fallback: 'Your Chalkpad account is currently inactive. Please contact your institute admin.' },
            ERP_REJECTED:          { http: 401, error: 'Invalid credentials',        code: 'INVALID_CREDENTIALS', outcome: 'rejected', fallback: 'Username or password is incorrect' },
            ERP_TIMEOUT:           { http: 504, error: 'Portal timeout',             code: 'PORTAL_TIMEOUT',      outcome: 'error',    fallback: 'Our college portal took too long to respond. Please try again.' },
            ERP_PORTAL_UNEXPECTED: { http: 502, error: 'Unexpected portal response', code: 'PORTAL_UNEXPECTED',   outcome: 'error',    fallback: 'The college portal returned a temporary web page. Please try again in a moment.' },
        };
        const mapped = LOGIN_ERRORS[err.code];
        const errorCode = mapped?.code || err.code || 'PORTAL_UNREACHABLE';
        const outcome = mapped?.outcome || 'error';

        console.error('[LOGIN-FAIL]', JSON.stringify({
            code: errorCode,
            erpMessage: err.message,
            ...(err.erpShape || {}),
        }));
        await recordLogin({ ...meta, outcome, errorCode, errorStage: 'login' });

        if (mapped) {
            return res.status(mapped.http).json({
                error:   mapped.error,
                code:    mapped.code,
                message: err.message || mapped.fallback,
            });
        }
        return res.status(502).json({
            error:   'Connection failed',
            code:    errorCode,
            message: 'Could not reach the college portal. Please try again.',
        });
    }
};
