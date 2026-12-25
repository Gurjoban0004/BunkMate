import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getErpToken, getErpPersistentToken } from '../storage/erpTokenStorage';
import { erpFetchAttendance } from './erpService';
import { getFeatureFlags } from './adminService';
import { loadLocalState } from '../storage/storage';
import {
    usableUpdates, normalizeErpSubject,
    validateErpSubject,
    mapErpToAppState,
    mapCalendarToRecords,
} from '../utils/erpAttendanceMapper';
import { checkSmartAlerts, syncDailyPlanNotifications } from '../utils/notifications';
import { getSubjectAttendance } from '../utils/attendance';

export const BACKGROUND_SYNC_TASK = 'presence-background-attendance-sync';
const STORAGE_KEY = '@bunkmate_state';
const MIN_INTERVAL_SECONDS = 4 * 60 * 60; // Android WorkManager minimum floor + battery-friendly 4h cadence

function getBackgroundModules() {
    if (Platform.OS !== 'android') return { TaskManager: null, BackgroundFetch: null };
    try {
        const TaskManager = require('expo-task-manager');
        const BackgroundFetch = require('expo-background-fetch');
        if (!TaskManager?.defineTask || !BackgroundFetch?.registerTaskAsync) {
            return { TaskManager: null, BackgroundFetch: null };
        }
        return { TaskManager, BackgroundFetch };
    } catch {
        return { TaskManager: null, BackgroundFetch: null };
    }
}

/**
 * Execute one background attendance check and trigger smart goal alerts if
 * any subject dropped near or below its threshold. Safe to invoke offline or headless.
 */
export async function runBackgroundAttendanceCheck() {
    if (Platform.OS !== 'android') return 'no-data';

    const [token, persistentToken, flags, localState] = await Promise.all([
        getErpToken().catch(() => null),
        getErpPersistentToken().catch(() => null),
        getFeatureFlags().catch(() => ({ autoSync: true })),
        loadLocalState().catch(() => null),
    ]);

    // Renew local reminders even when the college session has expired.
    const renew = async snapshot => {
        if (!snapshot?.setupComplete || !snapshot.settings?.notificationEnabled) return;
        const latest = await loadLocalState();
        if (latest?.userId === snapshot.userId && latest?.settings?.notificationEnabled && latest.setupComplete) {
            await syncDailyPlanNotifications(latest).catch(() => {});
        }
    };
    if (!token || !localState?.setupComplete || !localState?.settings?.erpConnected || flags.autoSync === false) {
        await renew(localState);
        return 'no-data';
    }

    let res;
    try { res = await erpFetchAttendance(token, persistentToken, { preferCache: true }); }
    catch (error) { await renew(localState); throw error; }
    if (!res?.success || res.sessionExpired || !Array.isArray(res.subjects) || res.subjects.length === 0) {
        await renew(localState);
        return 'no-data';
    }

    const valid = res.subjects.map(normalizeErpSubject).filter(validateErpSubject);
    if (valid.length === 0 || valid.length !== res.subjects.length) return 'no-data';

    const existingSubjects = Array.isArray(localState.subjects) ? localState.subjects : [];
    const mapping = mapErpToAppState(valid, existingSubjects);
    const changedUpdates = usableUpdates(mapping.matchedUpdates, existingSubjects);
    const nextSubjects = existingSubjects.map((s) => {
        const u = changedUpdates.find((x) => x.subjectId === s.id);
        return u ? {
            ...s,
            erpSubjectId: u.erpSubjectId || s.erpSubjectId || null,
            initialAttended: u.newAttended,
            initialTotal: u.newTotal,
            ...(Number.isFinite(u.dl) ? { dl: u.dl } : {}),
            ...(Number.isFinite(u.ml) ? { ml: u.ml } : {}),
            ...(Number.isFinite(u.approvedDl) ? { approvedDl: u.approvedDl } : {}),
            ...(Number.isFinite(u.approvedMl) ? { approvedMl: u.approvedMl } : {}),
        } : s;
    }).concat(mapping.newSubjects);

    const nextRecords = { ...localState.attendanceRecords };
    const coverage = { ...localState.settings?.lastSubjectSyncDates };
    let calendarChanged = false;
    if (res.calendar && Object.keys(res.calendar).length > 0 && Array.isArray(res.registerSubjects)) {
        const cal = mapCalendarToRecords(res.calendar, res.registerSubjects, nextSubjects);
        for (const [date,day] of Object.entries(cal.records)) {
            const merged = { ...nextRecords[date], ...day };
            if (JSON.stringify(merged) !== JSON.stringify(nextRecords[date])) calendarChanged = true;
            nextRecords[date] = merged;
        }
        Object.assign(coverage,cal.lastSubjectSyncDates);
    }

    let nextNotificationState = { ...(localState.notificationState || {}) };
    let notifStateChanged = false;
    const nextState = {
        ...localState,
        subjects: nextSubjects,
        attendanceRecords: nextRecords,
        notificationState: nextNotificationState,
    };

    if (localState.settings?.smartAlertsEnabled !== false) {
        try {
            await checkSmartAlerts(nextState, (action) => {
                if (action?.type === 'UPDATE_NOTIFICATION_STATE' && action.payload?.subjectId) {
                    notifStateChanged = true;
                    nextNotificationState[action.payload.subjectId] = action.payload.data;
                }
            }, getSubjectAttendance);
        } catch {
            // Notification permission/channel failures must never mark fetch as failed
        }
    }

    const dataChanged = calendarChanged || changedUpdates.length > 0 || mapping.newSubjects.length > 0;
    if (dataChanged || notifStateChanged) {
        const latest = await loadLocalState();
        if (!latest || latest.userId !== localState.userId || latest._lastModified !== localState._lastModified ||
            !latest.settings?.erpConnected || !await getErpToken()) return 'no-data';
        const checkedAt = new Date().toISOString();
        const syncedAt = res.fetchedAt || (res.cached ? localState.settings.lastErpSync : checkedAt);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({
            ...nextState,
            notificationState: nextNotificationState,
            settings: { ...nextState.settings, lastErpSync: syncedAt, lastErpCheck: checkedAt, lastSubjectSyncDates: coverage },
            _lastModified: checkedAt,
        }));
    }

    await renew(localState);
    return dataChanged ? 'new-data' : 'no-data';
}

// Register task definition at module load on Android when TaskManager is available cleanly.
(() => {
    const { TaskManager, BackgroundFetch } = getBackgroundModules();
    if (!TaskManager || !BackgroundFetch) return;
    try {
        if (typeof TaskManager.isTaskDefined === 'function' && TaskManager.isTaskDefined(BACKGROUND_SYNC_TASK)) {
            return;
        }
        TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
            try {
                const outcome = await runBackgroundAttendanceCheck();
                return outcome === 'new-data'
                    ? BackgroundFetch.BackgroundFetchResult.NewData
                    : BackgroundFetch.BackgroundFetchResult.NoData;
            } catch {
                return BackgroundFetch.BackgroundFetchResult.Failed;
            }
        });
    } catch {
        // Older native OTA binaries without expo-task-manager simply skip background registration.
    }
})();

export async function registerBackgroundSyncAsync(enabled = true) {
    const { TaskManager, BackgroundFetch } = getBackgroundModules();
    if (!TaskManager || !BackgroundFetch) return { supported: false, registered: false };
    try {
        const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC_TASK);
        if (!enabled) {
            if (isRegistered) await BackgroundFetch.unregisterTaskAsync(BACKGROUND_SYNC_TASK);
            return { supported: true, registered: false };
        }
        const status = await BackgroundFetch.getStatusAsync();
        if (status !== BackgroundFetch.BackgroundFetchStatus.Available) {
            return { supported: false, registered: false };
        }
        if (!isRegistered) {
            await BackgroundFetch.registerTaskAsync(BACKGROUND_SYNC_TASK, {
                minimumInterval: MIN_INTERVAL_SECONDS,
                stopOnTerminate: false,
                startOnBoot: true,
            });
        }
        return { supported: true, registered: true };
    } catch {
        return { supported: false, registered: false };
    }
}
