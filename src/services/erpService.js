/**
 * College API — client side. Talks ONLY to our own /api/* proxy; the app never
 * contacts the college directly.
 *
 * Session lifecycle, as the app sees it:
 *   1. Every data call sends token + persistentToken.
 *   2. { sessionExpired: true, needsOtp: true, reason }  → the college signed us
 *      out. The app shows a "Sign in again" card and does NOTHING else — no
 *      code is sent until the student taps it (erpRequestOtp).
 *   3. { sessionExpired: true, needsLogin: true }        → the saved sign-in is
 *      gone (a year old, or the password changed). Forget tokens; reconnect
 *      from Settings with the password.
 *   4. A silently refreshed session comes back as `token`; dataCall persists it.
 */

import { Platform } from 'react-native';
import { buildApiUrl, getApiBaseUrl } from './apiConfig';
import { APP_VERSION } from '../config/version';
import { reportNetworkConnectivity } from '../utils/firebaseHelpers';
import { updateErpToken, getDeviceId } from '../storage/erpTokenStorage';
import {
    getResearchId, getConsentedAt, shouldUploadResearch, markResearchUploaded,
} from '../storage/researchStorage';

// The functions cap at 30s (vercel.json); the client must outlive the server so a
// slow college surfaces as the server's JSON error, not as a client-side abort.
const API_TIMEOUT = 35000;

async function apiCall(endpoint, body) {
    const controller = new AbortController();
    const timeoutId  = setTimeout(() => controller.abort(), API_TIMEOUT);
    const requestUrl = buildApiUrl(endpoint, Platform.OS);

    try {
        const response = await fetch(requestUrl, {
            method:  'POST',
            headers: {
                'Content-Type': 'application/json',
                // Which build and platform is calling. The server's activity
                // ledger records these so the admin panel can answer "who is
                // still on an old version" without the app having to report in
                // separately.
                'X-Presence-Version': APP_VERSION,
                'X-Presence-Platform': Platform.OS,
            },
            body:    JSON.stringify(body),
            signal:  controller.signal,
        });

        clearTimeout(timeoutId);
        reportNetworkConnectivity(true);
        const responseText = await response.text();
        let data = {};
        try {
            data = responseText ? JSON.parse(responseText) : {};
        } catch {
            data = { error: 'NON_JSON_RESPONSE', message: responseText };
        }

        if (!response.ok) {
            const protectedDeployment = response.status === 401 && /vercel|authentication|sso/i.test(responseText);
            const message = protectedDeployment
                ? `API host is protected and cannot be reached by the app. Disable Vercel Deployment Protection for ${getApiBaseUrl(Platform.OS)} or set EXPO_PUBLIC_API_BASE_URL to a public API deployment.`
                : data.message || data.error || `HTTP ${response.status}`;
            const error    = new Error(message);
            error.status   = response.status;
            error.code     = response.status === 429 ? 'RATE_LIMITED' : (data.code || data.error);
            error.data     = data;
            throw error;
        }

        return data;
    } catch (err) {
        clearTimeout(timeoutId);
        if (err.name === 'AbortError') {
            const e = new Error('Request timed out. Please check your internet connection.');
            e.code  = 'TIMEOUT';
            throw e;
        }
        if (err.status) throw err; // already a structured API error
        reportNetworkConnectivity(false);
        const e = new Error(`Could not connect to ${requestUrl}. Please check your internet connection.`);
        e.code  = 'NETWORK_ERROR';
        e.cause = err.message;
        throw e;
    }
}

// ─── SIGN IN ──────────────────────────────────────────────────────────

/**
 * Sign in with the college ID and password. Sends this install's device id so
 * a phone that has done OTP once may be trusted next time.
 * Returns { trusted, token, persistentToken, isAdmin } or { needsOtp, authUserId }
 * where authUserId is an opaque sealed ticket.
 */
export async function erpLogin(username, password) {
    return apiCall('/api/erp-login', { username, password, deviceId: await getDeviceId() });
}

/** Verify the OTP for a ticket from erpLogin. Returns { token, persistentToken, studentName, isAdmin }. */
export async function erpVerifyOtp(ticket, otp) {
    return apiCall('/api/erp-verify-otp', { authUserId: ticket, otp });
}

/** Resend OTP through ChalkPad's official endpoint without replaying password. */
export async function erpResendOtp(ticket, shareWith = '') {
    return apiCall('/api/erp-session', {
        action: 'resendOtp',
        authUserId: ticket,
        ...(shareWith ? { shareWith } : {}),
    });
}

/** Generate OTP to a parent/guardian contact when required by ChalkPad. */
export async function erpGenerateParentOtp(ticket, shareWith) {
    return apiCall('/api/erp-session', {
        action: 'generateParentOtp',
        authUserId: ticket,
        shareWith,
    });
}

/** Request a ChalkPad password reset email for a roll number. */
export async function erpForgotPassword(username) {
    return apiCall('/api/erp-session', {
        action: 'forgotPassword',
        username,
    });
}

// ─── SESSION ──────────────────────────────────────────────────────────

/** App start. Opens the stored token locally; never contacts the college. */
export async function erpCheckSession(token) {
    return apiCall('/api/erp-session', { action: 'check', token });
}

/** The app is open: a usage beat plus the screens viewed since the last ping. Returns { ok }. */
export async function erpPing(token, screens) {
    return apiCall('/api/erp-session', { action: 'ping', token, screens });
}

/**
 * The student tapped "Sign in again". This is the one call after onboarding
 * that can make the college send a code.
 * Returns { trusted, token, persistentToken } or { needsOtp, authUserId }.
 */
export async function erpRequestOtp(persistentToken) {
    return apiCall('/api/erp-session', { action: 'requestOtp', persistentToken, deviceId: await getDeviceId() });
}

/** Finish signing in again with the code. Returns { token, persistentToken, studentName, isAdmin }. */
export async function erpRefreshSession(persistentToken, ticket, otp) {
    return apiCall('/api/erp-session', {
        action: 'refresh', persistentToken, authUserId: ticket, otp, deviceId: await getDeviceId(),
    });
}

// ─── DATA ─────────────────────────────────────────────────────────────

// The endpoints that hold the raw register/timetable HTML server-side. Tagging
// the request with the participant UUID lets the server file the dataset row
// itself instead of shipping a semester of marks down to the phone and back up.
// erp-attendance is on the list because it now parses the register itself and
// answers with the calendar — it is where the marks are written from.
const RESEARCH_ENDPOINTS = ['/api/erp-attendance', '/api/erp-calendar', '/api/erp-timetable'];

async function dataCall(endpoint, body) {
    let tagged = false;
    if (RESEARCH_ENDPOINTS.includes(endpoint) && await shouldUploadResearch(endpoint)) {
        const researchId = await getResearchId();
        if (researchId) {
            body = { ...body, researchId, consentedAt: await getConsentedAt() };
            tagged = true;
        }
    }
    const result = await apiCall(endpoint, body);
    // Marked after the answer, so a request that never reached the server is
    // retried on the next sync instead of silently skipping a whole window.
    if (tagged) await markResearchUploaded(endpoint);
    if (result?.token) await updateErpToken(result.token); // never throws
    return result;
}

export async function erpFetchAttendance(token, persistentToken = null, { preferCache = false, includeLeaves = false, force = false } = {}) {
    return dataCall('/api/erp-attendance', {
        token,
        persistentToken,
        ...(preferCache ? { preferCache: true } : {}),
        ...(includeLeaves ? { includeLeaves: true } : {}),
        ...(force ? { force: true } : {}),
    });
}

export async function erpFetchCalendar(token, persistentToken = null) {
    return dataCall('/api/erp-calendar', { token, persistentToken });
}

export async function erpFetchTimetable(token, persistentToken = null) {
    return dataCall('/api/erp-timetable', { token, persistentToken });
}

/** Record why a class was missed. Fire-and-forget; failures are not worth surfacing. */
export async function researchLogReason(researchId, { d, s, p, r }) {
    try {
        return await apiCall('/api/research', { researchId, action: 'reason', d, s, p, r });
    } catch {
        return null;
    }
}
