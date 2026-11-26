/**
 * friendlyError — turn a thrown API error into copy a student can act on.
 *
 * The setup flow used to render `err.message` verbatim, which meant students
 * saw `FUNCTION_INVOCATION_FAILED`, `HTTP 500` and Vercel request IDs. Those
 * say nothing about what to do next and read as "this app is broken".
 *
 * Everything here is deliberately calm: it states what happened and what to
 * try, and never blames the student for a server problem.
 */

const GENERIC = {
    title: 'Something went wrong',
    message: 'That did not go through. Give it another try in a moment.',
};

/** Infrastructure noise that must never reach a student. */
const INFRA = /FUNCTION_INVOCATION|NON_JSON_RESPONSE|HTTP \d{3}|<!DOCTYPE|Deployment Protection|vercel|request id/i;

/**
 * @param {Error} err   the thrown error (may carry .code / .status from erpService)
 * @param {'signin'|'otp'|'import'} context which step failed
 * @returns {{ title: string, message: string, detail?: string }}
 */
export function friendlyError(err, context = 'signin') {
    if (!err) return GENERIC;

    const code = err.code || '';
    const status = err.status || 0;
    const raw = String(err.message || '');
    // Only trust the server's own wording when it is a real sentence, not a
    // machine code — server copy is written for the student, infra codes aren't.
    const serverSaid = raw && !INFRA.test(raw) && /\s/.test(raw) ? raw : '';

    const detail = raw && raw !== serverSaid ? raw : undefined;
    const withDetail = (result) => (detail ? { ...result, detail } : result);

    if (code === 'NETWORK_ERROR') {
        return withDetail({
            title: 'No connection',
            message: 'Presence could not reach the internet. Check your Wi-Fi or mobile data, then try again.',
        });
    }

    if (status === 429 || code === 'RATE_LIMITED') {
        return withDetail({
            title: 'Too many attempts',
            message: 'Give it a few minutes before trying again.',
        });
    }

    if (code === 'TIMEOUT') {
        return withDetail({
            title: 'This is taking too long',
            message: 'Our college’s servers are slow right now. Nothing was lost — try again in a moment.',
        });
    }

    if (code === 'PORTAL_TIMEOUT') {
        return withDetail({
            title: 'College portal took too long',
            message: 'Our college’s portal did not finish in time. Try again in a few seconds.',
        });
    }

    if (code === 'PORTAL_UNEXPECTED') {
        return withDetail({
            title: 'College portal hiccup',
            message: serverSaid || 'The college portal returned a temporary web page instead of signing you in. Try again shortly.',
        });
    }

    if (code === 'CONTACT_MISSING' || code === 'EMAIL_MISSING') {
        return withDetail({
            title: code === 'EMAIL_MISSING' ? 'No email linked in Chalkpad' : 'No contact linked in Chalkpad',
            message: serverSaid || 'Your college account does not have an email/phone linked for OTPs yet. Ask your mentor or admin cell to update it.',
        });
    }

    if (code === 'ACCOUNT_INACTIVE') {
        return withDetail({
            title: 'College account inactive',
            message: serverSaid || 'Chalkpad reports your portal account is inactive right now. Contact your college admin cell.',
        });
    }

    if (code === 'VALIDATION_ERROR') {
        return withDetail({
            title: 'Check your details',
            message: serverSaid || 'Please check your roll number and password and try again.',
        });
    }

    if (code === 'OTP_EXPIRED') {
        return withDetail({
            title: 'Code expired',
            message: serverSaid || 'That code expired. Tap Resend code for a fresh one.',
        });
    }

    if (code === 'OTP_LOCKOUT_WARNING') {
        return withDetail({
            title: 'Too many wrong codes',
            message: serverSaid || 'Too many incorrect codes were entered. Wait a few minutes or contact your college admin.',
        });
    }

    // A dead session is not a rejected password. These come back as 401/403 too,
    // so they have to be answered before the credentials branch below — otherwise
    // a server-side session problem sends the student off to re-type a password
    // that was never wrong.
    if (err.data?.revoked) {
        return withDetail({
            title: 'Access removed',
            message: serverSaid || 'Your access to Presence has been turned off.',
        });
    }
    if (err.data?.sessionExpired || err.data?.needsLogin) {
        return withDetail({
            title: 'Our college signed this app out',
            message: 'Nothing is lost. Sign in again and our attendance picks up where it left off.',
        });
    }

    // Auth failures. 401/403 on sign-in means the credentials were rejected;
    // on the OTP step it means the code was wrong or has already expired.
    if (status === 401 || status === 403 || /invalid|incorrect|wrong|mismatch|expired/i.test(raw)) {
        if (context === 'otp') {
            return withDetail({
                title: 'That code did not work',
                message: 'Check the most recent code you were sent, or request a new one.',
            });
        }
        return withDetail({
            title: 'Those details did not match',
            message: 'Double-check your ID and password, then try again.',
        });
    }

    if (status >= 500 || code === 'NON_JSON_RESPONSE') {
        return withDetail({
            title: 'Our college is not responding',
            message: 'This is on their side, not yours. It usually clears within a few minutes.',
        });
    }

    if (context === 'import') {
        return withDetail({
            title: 'Setup did not finish',
            message: serverSaid || 'Your account is fine — nothing was saved yet. Try setting up again.',
        });
    }

    return withDetail(serverSaid ? { title: 'Something went wrong', message: serverSaid } : GENERIC);
}

export default friendlyError;
