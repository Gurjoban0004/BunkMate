import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Platform, AppState } from 'react-native';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { MaintenanceGate, UpdateGate, RevokedGate } from '../components/common/GateOverlay';
import BrandLoader from '../components/common/BrandLoader';
import { getAdminConfig, isAdminUser } from '../services/adminService';
import { APP_VERSION, compareVersions } from '../config/version';
import { startUsagePings, trackScreen } from '../services/usage';
import { validApk } from '../../shared/androidRelease';

import SetupNavigator from './SetupNavigator';
import TabNavigator from './TabNavigator';
import WebNavigator from './WebNavigator';
import WebTabNavigator from './WebTabNavigator';

export default function AppNavigator() {
    const { state, isLoading } = useApp();
    const [gate, setGate] = useState(null);
    const isAdmin = isAdminUser(state);
    const isAdminRef = useRef(isAdmin);
    useEffect(() => { isAdminRef.current = isAdmin; }, [isAdmin]);

    // Maintenance and version gates are checked in the background — after
    // first paint, and again whenever the app comes to the foreground — so a
    // slow config read never delays the screen. Revocation is NOT decided here:
    // the server checks it on every sync and AppContext turns that verdict
    // into state.accessRevoked.
    const checkGates = useCallback(async () => {
        let config;
        try {
            config = await getAdminConfig();
        } catch {
            // An offline launch must never strand a student behind an obsolete link.
            setGate(null);
            return;
        }
        if (isAdminRef.current) { setGate(null); return; }
        if (config.maintenanceMode) {
            setGate(<MaintenanceGate message={config.maintenanceMessage} />);
        } else if (Platform.OS === 'android' && validApk(config.latestVersion, config.updateUrl) &&
            /^\d+\.\d+\.\d+$/.test(config.minAndroidVersion || '') &&
            compareVersions(config.minAndroidVersion, config.latestVersion) <= 0 &&
            compareVersions(APP_VERSION, config.minAndroidVersion) < 0) {
            setGate(<UpdateGate minVersion={config.latestVersion} updateUrl={config.updateUrl} />);
        } else {
            setGate(null);
        }
    }, []);

    useEffect(() => {
        if (isLoading || !state.isAuthenticated) return undefined;
        checkGates();
        const sub = AppState.addEventListener('change', (next) => { if (next === 'active') checkGates(); });
        return () => sub.remove();
    }, [isLoading, state.isAuthenticated, isAdmin, checkGates]);

    // Usage pings for the admin panel (who used the app, when, for how long).
    useEffect(() => {
        if (isLoading || !state.isAuthenticated) return undefined;
        return startUsagePings();
    }, [isLoading, state.isAuthenticated]);

    const navRef = useNavigationContainerRef();
    useEffect(() => {
        if (Platform.OS !== 'android' || !state.isAuthenticated || !state.setupComplete || gate || state.accessRevoked) return;
        const notifications = require('expo-notifications');
        let live = true;
        const open = response => {
            if (!live || !navRef.isReady()) return;
            const request = response?.notification?.request;
            const data = request?.content?.data;
            if (!data || (data.kind !== 'daily-plan' && data.kind !== 'goal-alert')) return;
            notifications.clearLastNotificationResponseAsync?.().catch(() => {});
            if (data.kind === 'goal-alert' && state.subjects.some(s => s.id === data.subjectId)) {
                navRef.navigate('Subjects', { screen: 'SubjectDetail', initial: false, params: { subjectId: data.subjectId } });
            } else navRef.navigate('Today', { screen: 'TodayMain' });
        };
        const sub = notifications.addNotificationResponseReceivedListener?.(open);
        notifications.getLastNotificationResponseAsync?.().then(open).catch(() => {});
        return () => { live = false; sub?.remove(); };
    }, [navRef, gate, state.isAuthenticated, state.setupComplete, state.accessRevoked, state.subjects]);
    const trackCurrent = useCallback(() => trackScreen(navRef.getCurrentRoute()?.name), [navRef]);

    if (isLoading) return <BrandLoader />;

    // The server's verdict wins over anything cached.
    if (state.accessRevoked) return <RevokedGate reason={state.accessRevoked.reason} />;
    if (gate) return gate;

    if (Platform.OS === 'web') {
        if (!state.isAuthenticated) return <WebNavigator />;
        return state.setupComplete ? <WebTabNavigator /> : <WebNavigator />;
    }

    return (
        <NavigationContainer ref={navRef} onReady={trackCurrent} onStateChange={trackCurrent}>
            {state.isAuthenticated && state.setupComplete ? <TabNavigator /> : <SetupNavigator />}
        </NavigationContainer>
    );
}
