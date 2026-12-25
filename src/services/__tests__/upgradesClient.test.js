import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import {
    normalizeErpSubject,
    mapErpToAppState,
    buildResyncPayload,
    mapCalendarToRecords,
} from '../../utils/erpAttendanceMapper';
import { getSubjectLeaveChips } from '../../utils/attendance';
import { compareVersions } from '../../config/version';
import { isNetStateOnline, initNetworkListener, onNetworkStatusChange, checkOnlineStatus } from '../../utils/firebaseHelpers';
import { recordErrorCrumb, getErrorCrumbs, clearErrorCrumbs, ERROR_CRUMBS_KEY } from '../../utils/errorCrumbs';

describe('Area 2 client — Leave normalization, mapping & summary chips', () => {
    test('carries dl, ml, approvedDl, approvedMl, and leaveType through mapper functions', () => {
        const rawSub = {
            name: 'Software Engineering',
            code: '24CSE0318',
            delivered: '10',
            attended: '9',
            percentage: '90',
            dl: 2,
            ml: 1,
            approvedDl: 1,
            approvedMl: 1,
        };
        const norm = normalizeErpSubject(rawSub);
        expect(norm).toMatchObject({ delivered: 10, attended: 9, dl: 2, ml: 1, approvedDl: 1, approvedMl: 1 });

        const mapped = mapErpToAppState([norm], []);
        expect(mapped.newSubjects[0]).toMatchObject({ dl: 2, ml: 1, approvedDl: 1, approvedMl: 1 });

        const resync = mapErpToAppState([norm], mapped.newSubjects);
        const payload = buildResyncPayload(resync.matchedUpdates);
        expect(payload.updates[0]).toMatchObject({ dl: 2, ml: 1, approvedDl: 1, approvedMl: 1 });

        const cal = mapCalendarToRecords(
            { '2026-08-09': { 'Software Engineering': { status: 'present', leaveType: 'DL', dlUnits: 1, mlUnits: 0, code: '24CSE0318', erpSubjectId: '501', units: 1, attendedUnits: 1 } } },
            [{ erpSubjectId: '501', name: 'Software Engineering', code: '24CSE0318', attended: 9, total: 10, percentage: 90 }],
            mapped.newSubjects
        );
        expect(cal.records['2026-08-09'][mapped.newSubjects[0].id]).toMatchObject({
            status: 'present', leaveType: 'DL', dlUnits: 1,
        });

        const chips = getSubjectLeaveChips({ dl: 2, approvedDl: 1, ml: 1, approvedMl: 1 });
        expect(chips.hasAny).toBe(true);
        expect(chips.chips.map((c) => c.shortLabel)).toEqual(['2 DL', '1 ML']);
        expect(chips.chips[0].detailLabel).toContain('1 appr.');
    });
});

describe('Area 3 client — Web lazy route splitting', () => {
    test('webScreens.web keeps startup tabs eager and splits 8 secondary screens via React.lazy', () => {
        const webScreens = require('../../navigation/webScreens.web');
        const syncScreens = require('../../navigation/webScreens');

        const lazyMarker = Symbol.for('react.lazy');
        expect(typeof webScreens.TodayScreen).toBe('function');
        expect(typeof webScreens.SubjectsScreen).toBe('function');
        for (const name of [
            'SubjectDetailScreen', 'SubjectPlannerScreen', 'SettingsScreen',
            'EditTimetableScreen', 'EditSubjectsScreen', 'ERPConnectScreen',
            'InsightsScreen', 'SkipPlanScreen',
        ]) {
            expect(webScreens[name]?.$$typeof).toBe(lazyMarker);
            expect(typeof syncScreens[name]).toBe('function');
        }
    });
});

describe('Area 4 client — APK updates, NetInfo listener, error crumbs & background sync', () => {
    const origOs = Platform.OS;
    afterEach(() => { Platform.OS = origOs; jest.clearAllMocks(); });

    test('compareVersions and checkApkUpdateAvailability gate correctly by platform and dismissed version', async () => {
        expect(compareVersions('2.1.0', '2.2.0')).toBe(-1);
        expect(compareVersions('2.2.0', '2.2.0')).toBe(0);
        expect(compareVersions('2.3.0', '2.2.0')).toBe(1);

        jest.resetModules();
        jest.doMock('../../services/adminService', () => ({
            getAdminConfig: jest.fn(async () => ({ latestVersion: '9.9.0', updateUrl: 'https://github.com/Gurjoban0004/presence-releases/releases/download/v9.9.0/presence-latest.apk' })),
        }));

        const { Platform: RNPlatform } = require('react-native');
        RNPlatform.OS = 'android';
        const MockStorage = require('@react-native-async-storage/async-storage');
        MockStorage.getItem.mockResolvedValueOnce(null);

        const svc = require('../../services/apkUpdateService');
        const avail = await svc.checkApkUpdateAvailability();
        expect(avail).toEqual({ available: true, latestVersion: '9.9.0', updateUrl: 'https://github.com/Gurjoban0004/presence-releases/releases/download/v9.9.0/presence-latest.apk' });

        // Dismissed version is suppressed
        MockStorage.getItem.mockResolvedValueOnce('9.9.0');
        await expect(svc.checkApkUpdateAvailability()).resolves.toEqual({ available: false });

        // Web auto-updates via SW, never shows APK banner
        RNPlatform.OS = 'web';
        await expect(svc.checkApkUpdateAvailability()).resolves.toEqual({ available: false });
    });

    test('isNetStateOnline & NetInfo integration propagate connectivity cleanly', () => {
        expect(isNetStateOnline({ isConnected: true, isInternetReachable: true })).toBe(true);
        expect(isNetStateOnline({ isConnected: false, isInternetReachable: false })).toBe(false);
        expect(isNetStateOnline({ isConnected: true, isInternetReachable: false })).toBe(false);

        const NetInfo = require('@react-native-community/netinfo').default;
        let captured = null;
        NetInfo.addEventListener.mockImplementation((fn) => { captured = fn; return jest.fn(); });

        Platform.OS = 'android';
        const events = [];
        const unsub = onNetworkStatusChange((v) => events.push(v));
        initNetworkListener();
        expect(typeof captured).toBe('function');
        captured({ isConnected: false, isInternetReachable: false });
        expect(checkOnlineStatus()).toBe(false);
        captured({ isConnected: true, isInternetReachable: true });
        expect(checkOnlineStatus()).toBe(true);
        expect(events).toEqual([false, true]);
        unsub();
    });

    test('recordErrorCrumb scrubs roll numbers and tokens and maintains rolling max 10 entries', async () => {
        const mem = new Map();
        AsyncStorage.getItem.mockImplementation(async (k) => (mem.has(k) ? mem.get(k) : null));
        AsyncStorage.setItem.mockImplementation(async (k, v) => { mem.set(k, v); });
        AsyncStorage.removeItem.mockImplementation(async (k) => { mem.delete(k); });

        for (let i = 0; i < 12; i++) {
            await recordErrorCrumb({
                screen: 'Today',
                message: `Sync error for 2410990420 token=secret123 idx=${i}`,
            });
        }
        const crumbs = await getErrorCrumbs();
        expect(crumbs).toHaveLength(10);
        expect(crumbs[0].message).toContain('[id]');
        expect(crumbs[0].message).toContain('token=[redacted]');
        expect(crumbs[0].message).not.toContain('2410990420');
        expect(crumbs[0].message).not.toContain('secret123');

        await clearErrorCrumbs();
        await expect(getErrorCrumbs()).resolves.toEqual([]);
        expect(ERROR_CRUMBS_KEY).toBe('presence_error_crumbs');
    });

    test('runBackgroundAttendanceCheck updates local state and triggers alerts on Android', async () => {
        jest.resetModules();
        const { Platform: RNPlatform } = require('react-native');
        RNPlatform.OS = 'android';

        const stored = {
            setupComplete: true,
            settings: { erpConnected: true, smartAlertsEnabled: true, dangerThreshold: 75 },
            subjects: [{ id: 's1', name: 'Algorithms', code: '24CSE0317', initialAttended: 7, initialTotal: 9, target: 75 }],
            attendanceRecords: {},
            notificationState: {},
        };
        const mem = new Map([['@bunkmate_state', JSON.stringify(stored)]]);
        const AsyncSt = require('@react-native-async-storage/async-storage');
        AsyncSt.getItem.mockImplementation(async (k) => (mem.has(k) ? mem.get(k) : null));
        AsyncSt.setItem.mockImplementation(async (k, v) => { mem.set(k, v); });

        jest.doMock('../../storage/erpTokenStorage', () => ({
            getErpToken: async () => 'tok',
            getErpPersistentToken: async () => 'ptok',
        }));
        jest.doMock('../../services/adminService', () => ({
            getFeatureFlags: async () => ({ autoSync: true }),
        }));
        jest.doMock('../../services/erpService', () => ({
            erpFetchAttendance: jest.fn(async () => ({
                success: true,
                subjects: [{ name: 'Algorithms', code: '24CSE0317', delivered: 12, attended: 8, absent: 4, percentage: 66.7 }],
            })),
        }));
        const Notifications = require('expo-notifications');

        const { runBackgroundAttendanceCheck } = require('../backgroundSync');
        const result = await runBackgroundAttendanceCheck();
        expect(result).toBe('new-data');
        const nextSaved = JSON.parse(mem.get('@bunkmate_state'));
        expect(nextSaved.subjects[0].initialAttended).toBe(8);
        expect(nextSaved.subjects[0].initialTotal).toBe(12);
        expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    });
});
