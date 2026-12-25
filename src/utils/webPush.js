/**
 * Web Push for the installed PWA.
 *
 * Native uses expo-notifications (local schedule). The web/PWA build can't run
 * JS while closed, so the browser subscription plus a small attendance and
 * timetable profile are stored server-side. Three daily cron windows then send
 * class-specific guidance without needing the app open.
 *
 * Requires EXPO_PUBLIC_VAPID_PUBLIC_KEY (the public half of the server's VAPID pair).
 */

import { buildApiUrl } from '../services/apiConfig';
import { auth } from '../config/firebase';
import { ensureAuthenticated } from './firebaseHelpers';
import { getErpToken } from '../storage/erpTokenStorage';
import { buildCombinedSkipPlan } from './planner/combinedSkipPlan';

const VAPID_PUBLIC_KEY = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY;

/**
 * Headers for /api/push-subscribe, which requires proof the caller owns userId.
 * @returns {Promise<Object|null>} null when no Firebase session can be established.
 */
async function pushHeaders(userId) {
    // The sealed ERP session is already the app's proof of identity and works
    // reliably in iOS Home Screen apps where Firebase Auth persistence may not.
    const erpToken = await getErpToken();
    if (erpToken) return { 'Content-Type': 'application/json', Authorization: `Bearer ${erpToken}` };

    // Keep Firebase as a fallback for existing sessions and non-ERP test users.
    if (auth?.currentUser?.uid !== userId) await ensureAuthenticated(userId);
    const idToken = await auth?.currentUser?.getIdToken?.();
    if (!idToken || auth.currentUser.uid !== userId) return null;
    return { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` };
}

export function isWebPushSupported() {
    return (
        typeof window !== 'undefined' &&
        'serviceWorker' in navigator &&
        'Notification' in window && 'PushManager' in window &&
        !!VAPID_PUBLIC_KEY
    );
}

// OS permission is origin-wide. A student's consent is local to this
// installation and account, never inherited from another device's settings.
const key = 'presence.push.v2';
const preference = () => {
    try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
};
const record = (uid, status) => localStorage.setItem(key, JSON.stringify({uid,status}));
let queue = Promise.resolve();
function serial(task) {
    queue = queue.then(task,task).catch(() => ({ok:false,reason:'error'}));
    return queue;
}

async function registration() {
    let timer;
    try {
        return await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Offline worker unavailable')), 10000);
        })]);
    } finally { clearTimeout(timer); }
}

export async function isWebPushEnabled(uid) {
    const saved = preference();
    if (!isWebPushSupported() || Notification.permission !== 'granted' ||
        saved.uid !== uid || saved.status !== 'active') return false;
    try { return !!await (await registration()).pushManager.getSubscription(); }
    catch { return false; }
}

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    const output = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
    return output;
}

// Send only the summary used by the planner. No full register, credentials,
// calendar notes, invite codes or personal identifiers in the profile.
function notificationProfile(state) {
    let plan;
    try { plan = buildCombinedSkipPlan(state, { weeks: 1, pairsPerWeek: 0, includeToday: true }); }
    catch { /* an incomplete timetable can only receive neutral guidance */ }
    const subjects = (state.subjects || []).map(({id, name, target}) => {
        const row = plan?.subjects.find(s => s.id === id);
        return { id, name, target, initialAttended: row?.recordedA, initialTotal: row?.recordedT,
            reserved: (row?.reservedPairs || 0) * 2, coverage: state.settings?.lastSubjectSyncDates?.[id] };
    });
    return {
        subjects,
        timeSlots: (state.timeSlots || []).map(({id,start,end}) => ({id,start,end})),
        timetable: Object.fromEntries(Object.entries(state.timetable || {}).map(([day, slots]) =>
            [day, slots.map(({slotId, subjectId, customStart, customEnd}) => ({slotId, subjectId, customStart, customEnd}))])),
        holidays: state.holidays,
        settings: { dangerThreshold: state.settings?.dangerThreshold, semesterEndDate: state.settings?.semesterEndDate },
        timetableMeta: { timesAreInferred: state.timetableMeta?.timesAreInferred === true },
        dataSyncedAt: !plan || plan.warnings.length ? null : state.settings?.lastErpSync,
    };
}

async function post(uid, subscription, state) {
    const headers = await pushHeaders(uid);
    if (!headers) return {ok:false, reason:'unauthenticated'};
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
        const response = await fetch(buildApiUrl('/api/push-subscribe', 'web'), {
            method:'POST', headers, signal:controller.signal,
            body: JSON.stringify({ userId:uid, subscription, enabled:!!state,
                ...(state ? {profile:notificationProfile(state), consentVersion:2} : {}) }),
        });
        return response.ok && (await response.json()).ok === true ? {ok:true} : {ok:false,reason:'server'};
    } finally { clearTimeout(timer); }
}

let lastSave;
async function reconcile(state, explicit) {
    const uid = state.userId;
    const prior = preference();
    if (!explicit && (prior.uid !== uid || prior.status === 'off')) return {ok:false};
    const manager = (await registration()).pushManager;
    if (!manager) return {ok:false,reason:'push-unavailable'};
    let sub = await manager.getSubscription();
    const applicationServerKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
    const previousKey = sub?.options?.applicationServerKey;
    if (sub && (prior.uid !== uid || (previousKey && String(new Uint8Array(previousKey)) !== String(applicationServerKey)))) {
        if (!await sub.unsubscribe()) return {ok:false,reason:'error'};
        sub = null;
    }
    const renewing = !sub;
    if (explicit || !sub) record(uid,'pending');
    if (!sub) sub = await manager.subscribe({userVisibleOnly:true, applicationServerKey});
    const json = sub.toJSON();
    const signature = JSON.stringify([uid,json.endpoint,state.settings?.lastErpSync,state.settings?.dangerThreshold,
        state.settings?.semesterEndDate,state.timetable,state.timeSlots,state.holidays,state.subjects,state.settings?.lastSubjectSyncDates]);
    if (!explicit && !renewing && prior.status === 'active' && lastSave?.signature === signature &&
        Date.now() - lastSave.time < 3600000) return {ok:true};
    const result = await post(uid,json,state);
    if (result.ok) {
        lastSave = {signature,time:Date.now()};
        record(uid,'active');
    }
    return result;
}

export async function enableWebPush(state) {
    if (!isWebPushSupported()) return {ok:false,reason:'unsupported'};
    if (!state?.userId) return {ok:false,reason:'no-user'};
    try {
        // Safari requires the permission call in the original tap handler.
        const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
        if (permission !== 'granted') return {ok:false,reason:'denied'};
        return serial(() => reconcile(state,true));
    } catch { return {ok:false,reason:'error'}; }
}

export async function syncWebPushProfile(state) {
    if (!state?.userId || !isWebPushSupported() || Notification.permission !== 'granted') return;
    return serial(() => reconcile(state,false));
}

export function disableWebPush(uid) {
    return serial(async () => {
        if (typeof navigator === 'undefined' || !navigator.serviceWorker) return {ok:true};
        lastSave = null;
        record(uid,'off');
        const sub = await (await registration()).pushManager?.getSubscription();
        if (!sub) return {ok:true};
        const json = sub.toJSON();
        const removed = await sub.unsubscribe().catch(() => false);
        const remote = await post(uid,json,null).catch(() => null);
        return {ok:!!(removed || remote?.ok)};
    });
}
