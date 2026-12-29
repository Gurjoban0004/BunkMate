import React, { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Platform, AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import {
    Newsreader_500Medium,
    Newsreader_600SemiBold,
    Newsreader_700Bold,
    Newsreader_500Medium_Italic,
    Newsreader_600SemiBold_Italic,
} from '@expo-google-fonts/newsreader';
import {
    SchibstedGrotesk_400Regular,
    SchibstedGrotesk_500Medium,
    SchibstedGrotesk_600SemiBold,
    SchibstedGrotesk_700Bold,
} from '@expo-google-fonts/schibsted-grotesk';
import { AppProvider, useApp } from './src/context/AppContext';
import AppNavigator from './src/navigation/AppNavigator';
import { applyTheme, COLORS } from './src/theme/theme';
import { DEV_MODE, SKIP_SETUP, MOCK_SCENARIO } from './src/dev/config';
import ErrorBoundary from './src/components/common/ErrorBoundary';
import BrandLoader from './src/components/common/BrandLoader';
import { AlertProvider, useAlert } from './src/context/AlertContext';
import { setGlobalWebAlert } from './src/utils/alert';
import ReconnectSheet from './src/components/erp/ReconnectSheet';
import { syncDailyPlanNotifications, cancelAllReminders, checkSmartAlerts } from './src/utils/notifications';
import { registerBackgroundSyncAsync } from './src/services/backgroundSync';
import { getSubjectAttendance } from './src/utils/attendance';
import { checkBundle } from './src/services/ota';
import useWebViewport from './src/hooks/useWebViewport';
import { WEB_SHELL_STYLES } from './src/hooks/webShellStyles';

// Dev tooling (time travel, mock scenarios, date-fns) is only compiled into
// development builds. A production export drops the whole branch.
const DevModePanel = __DEV__ ? require('./src/dev/DevModePanel').default : null;

// ─── Web: disable react-native-screens ───────────────────────────────────────
// react-native-screens leaves ghost overlay divs in the DOM during navigation
// transitions that swallow taps. Plain Views on web avoid it entirely.
if (Platform.OS === 'web') {
    const { enableScreens } = require('react-native-screens');
    enableScreens(false);

    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
            console.warn('Offline mode unavailable. Reload when online.');
        });
    }

    if (!document.querySelector('link[rel="manifest"]')) {
        const link = document.createElement('link');
        link.rel = 'manifest';
        link.href = '/manifest.json';
        document.head.appendChild(link);
    }

    const style = document.createElement('style');
    style.textContent = WEB_SHELL_STYLES;
    document.head.appendChild(style);
}

function AppContent() {
    useWebViewport();
    useFonts({
        Newsreader_500Medium,
        Newsreader_600SemiBold,
        Newsreader_700Bold,
        Newsreader_500Medium_Italic,
        Newsreader_600SemiBold_Italic,
        SchibstedGrotesk_400Regular,
        SchibstedGrotesk_500Medium,
        SchibstedGrotesk_600SemiBold,
        SchibstedGrotesk_700Bold,
    });
    const { state, dispatch, isLoading, erpLastSynced } = useApp();
    const [devReady, setDevReady] = useState(!DEV_MODE || !SKIP_SETUP);

    const currentTheme = state?.settings?.theme || 'light';
    const currentPalette = state?.settings?.uiPalette || 'vellum';
    applyTheme(currentTheme, currentPalette);

    useEffect(() => {
        if (Platform.OS === 'web') {
            document.documentElement.style.setProperty('--presence-background', COLORS.background);
            document.documentElement.style.setProperty('--presence-focus', COLORS.textPrimary);
            document.body.style.backgroundColor = COLORS.background;
            const grainOn = currentTheme !== 'dark' && (currentPalette === 'vellum' || currentPalette === 'paper');
            document.documentElement.dataset.vellumGrain = grainOn ? 'on' : 'off';
            const themeMeta = document.querySelector('meta[name="theme-color"]');
            if (themeMeta) themeMeta.content = COLORS.background;
        }
    }, [currentTheme, currentPalette]);

    useEffect(() => {
        if (DEV_MODE && SKIP_SETUP && !isLoading && !devReady) {
            if (!state.setupComplete) {
                const { MOCK_SCENARIOS } = require('./src/dev/mockData/mockScenarios');
                const mockData = MOCK_SCENARIOS[MOCK_SCENARIO] || MOCK_SCENARIOS.NORMAL;
                dispatch({ type: 'LOAD_STATE', payload: { ...mockData, userId: 'DEV-MODE', isAuthenticated: true } });
            }
            setDevReady(true);
        } else if (!DEV_MODE || !SKIP_SETUP) {
            if (!devReady) setDevReady(true);
        }
    }, [isLoading, state.setupComplete, devReady]); // DEV_MODE, SKIP_SETUP are constants; dispatch is stable

    useEffect(() => {
        if (Platform.OS !== 'android') return;
        const sub = AppState.addEventListener('change', next => {
            if (next === 'active') checkBundle().catch(() => {});
        });
        return () => sub.remove();
    }, []);

    // ── Android: the morning plan, as real notifications ──────────────
    // One per day for the next week, each written from the timetable and the
    // college's current numbers. Re-planned whenever those change or the app
    // comes to the foreground, so the text is never stale.
    const reminderOn = !!state?.settings?.notificationEnabled;
    const reminderTime = state?.settings?.notificationTime || '07:30';
    const stateRef = useRef(state);
    useEffect(() => { stateRef.current = state; }, [state]);
    const planTimerRef = useRef(null);
    const replan = () => {
        if (Platform.OS !== 'android') return;
        clearTimeout(planTimerRef.current);
        planTimerRef.current = setTimeout(() => {
            const s = stateRef.current;
            (s.setupComplete && s.settings?.notificationEnabled ? syncDailyPlanNotifications(s) : cancelAllReminders())
                .catch(() => { /* notifications are non-critical */ });
        }, 1500);
    };
    useEffect(() => {
        if (Platform.OS !== 'android' || isLoading) return undefined;
        replan();
        const sub = AppState.addEventListener('change', (next) => { if (next === 'active') replan(); });
        return () => { sub.remove(); clearTimeout(planTimerRef.current); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isLoading, state.setupComplete, reminderOn, reminderTime, erpLastSynced, state.timetable, state.timeSlots, state.timetableMeta, state.settings?.semesterEndDate, state.settings?.skipPlan, state.holidays, state.subjects, state.attendanceRecords]);

    // ── Android: background attendance check + smart alerts ───────────
    useEffect(() => {
        if (Platform.OS !== 'android' || isLoading) return undefined;
        const enabled = !!(state.setupComplete && (reminderOn || (state.settings?.erpConnected && state.settings?.smartAlertsEnabled !== false)));
        registerBackgroundSyncAsync(enabled).catch(() => {});
    }, [isLoading, reminderOn, state.setupComplete, state.settings?.erpConnected, state.settings?.smartAlertsEnabled]);

    // ── Android: warn the moment a subject crosses the line ───────────
    useEffect(() => {
        if (Platform.OS !== 'android' || !erpLastSynced || !state.settings?.smartAlertsEnabled) return;
        checkSmartAlerts(stateRef.current, dispatch, getSubjectAttendance).catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [erpLastSynced, state.settings?.smartAlertsEnabled]);

    if (isLoading || !devReady) {
        return <BrandLoader />;
    }

    return (
        <>
            <StatusBar style={currentTheme === 'dark' ? 'light' : 'dark'} />
            <AppNavigator key={currentTheme} />
            <ReconnectSheet />

            {DevModePanel ? <DevModePanel /> : null}
        </>
    );
}

function AlertGlobalConnector({ children }) {
    const { showAlert } = useAlert();
    useEffect(() => {
        setGlobalWebAlert(showAlert);
    }, [showAlert]);
    return children;
}

export default function App() {
    return (
        <SafeAreaProvider>
            <ErrorBoundary>
                <AppProvider>
                    <AlertProvider>
                        <AlertGlobalConnector>
                            <AppContent />
                        </AlertGlobalConnector>
                    </AlertProvider>
                </AppProvider>
            </ErrorBoundary>
        </SafeAreaProvider>
    );
}
