import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { View, StyleSheet, Platform, Animated } from 'react-native';
import useRouteTransition from '../hooks/useRouteTransition';
import PresenceTabBar from '../components/ios/PresenceTabBar';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { webTabs, allowedWebTab, initialWebTab } from './webTabRouting';

// Screens (web builds resolve webScreens.web.js to split secondary routes)
import {
    TodayScreen,
    SubjectsScreen,
    SubjectDetailScreen,
    SubjectPlannerScreen,
    SettingsScreen,
    EditTimetableScreen,
    EditSubjectsScreen,
    ERPConnectScreen,
    InsightsScreen, CirclesScreen,
    SkipPlanScreen,
    preloadWebSecondaryScreens,
} from './webScreens';
import BrandLoader from '../components/common/BrandLoader';
import { COLORS } from '../theme/theme';
import { NavigationContext, NavigationRouteContext } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { isAdminUser } from '../services/adminService';
import { trackScreen } from '../services/usage';

// Web only — AdminTab.native.js is an empty stub, so the panel is not in the APK.
import { ADMIN_AVAILABLE, AdminScreen, preloadAdminPanel } from './AdminTab';

export default function WebTabNavigator() {
    const styles = getStyles();
    const insets = useSafeAreaInsets();
    const { state: appState, circlesEnabled } = useApp();
    const isAdmin = ADMIN_AVAILABLE && isAdminUser(appState);
    const [currentTab, setCurrentTab] = useState(() => initialWebTab(window.location.search, isAdmin, circlesEnabled));
    const pendingTab = React.useRef(new URLSearchParams(window.location.search).get('tab') === 'Circles');
    const pendingInvite = React.useRef(window.location.hash?.match(/^#join=([0-9A-F]{16})$/)?.[1]);
    useEffect(() => {
        if (!circlesEnabled || !(pendingInvite.current || pendingTab.current)) return;
        pendingTab.current = false;
        pendingInvite.current = null;
        setCurrentTab('Circles');
        const url = new URL(window.location.href);
        url.searchParams.set('tab','Circles');
        url.hash = '';
        window.history.replaceState({tab:'Circles',index:0},'',url);
    },[circlesEnabled]);
    const urlParams = new URLSearchParams(window.location.search);
    const restoreCalendar = urlParams.get('section') === 'plan' || ['SkipPlan', 'SubjectPlanner'].includes(urlParams.get('screen'));
    const calendarRoute = { name: urlParams.get('screen') === 'SubjectPlanner' ? 'SubjectPlanner' : 'SkipPlan', params: { subjectId: urlParams.get('subject') || undefined, initialMode: urlParams.get('mode') === 'attend' ? 'attend' : 'skip' } };
    const [stacks, setStacks] = useState({
        Today: [{ name: 'TodayMain', params: {} }, ...(restoreCalendar && currentTab === 'Today' ? [calendarRoute] : [])],
        Subjects: [{ name: 'SubjectsList', params: {} }, ...(restoreCalendar && currentTab === 'Subjects' ? [calendarRoute] : [])],
        Circles: [{ name: 'CirclesMain', params: { invite: window.location.hash?.match(/^#join=([0-9A-F]{16})$/)?.[1], preview: urlParams.get('preview') === '1' } }],
        Insights: [{ name: 'InsightsMain', params: {} }, ...(restoreCalendar && currentTab === 'Insights' ? [calendarRoute] : [])],
        Admin: [{ name: 'AdminMain', params: {} }],
    });

    const activeStack = stacks[currentTab];
    const currentRoute = activeStack[activeStack.length - 1];
    const transitionStyle = useRouteTransition(`${currentTab}:${currentRoute.name}`);
    useEffect(() => { trackScreen(currentRoute.name); }, [currentTab, currentRoute.name]);
    useEffect(() => {
        if (Platform.OS === 'web') preloadWebSecondaryScreens();
    }, []);

    // Refs so navigation callbacks always see current values without stale closures
    const stacksRef = React.useRef(stacks);
    const currentTabRef = React.useRef(currentTab);
    stacksRef.current = stacks; // Update synchronously
    currentTabRef.current = currentTab; // Update synchronously

    useEffect(() => {
        if (Platform.OS === 'web') {
            const handlePopState = (event) => {
                const state = event.state;
                if (state && state.tab && typeof state.index === 'number') {
                    const tab = allowedWebTab(state.tab, isAdmin, circlesEnabled);
                    setCurrentTab(tab);
                    setStacks(prev => {
                        const tabStack = prev[tab];
                        if (tabStack && state.index < tabStack.length) {
                            return {
                                ...prev,
                                [tab]: tabStack.slice(0, state.index + 1)
                            };
                        }
                        return prev;
                    });
                } else {
                    setCurrentTab('Today');
                    setStacks({
                        Today: [{ name: 'TodayMain', params: {} }],
                        Subjects: [{ name: 'SubjectsList', params: {} }],
                        Circles: [{ name: 'CirclesMain', params: {} }],
                        Insights: [{ name: 'InsightsMain', params: {} }],
                        Admin: [{ name: 'AdminMain', params: {} }],
                    });
                }
            };

            window.addEventListener('popstate', handlePopState);
            const tab = initialWebTab(window.location.search, isAdmin, circlesEnabled);
            const params = new URLSearchParams(window.location.search);
            params.set('tab', tab);
            window.history.replaceState({ tab, index: stacks[tab].length - 1 }, '', `${window.location.pathname}?${params}`);

            return () => window.removeEventListener('popstate', handlePopState);
        }
    }, [isAdmin, circlesEnabled]);

    useEffect(() => {
        if (!webTabs(isAdmin, circlesEnabled).includes(currentTab)) setCurrentTab('Today');
    }, [isAdmin, circlesEnabled, currentTab]);

    // Preload AdminScreen code chunk + dashboard metrics in the background on app open for admins.
    useEffect(() => {
        if (!isAdmin || Platform.OS !== 'web') return undefined;
        const id = typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function'
            ? window.requestIdleCallback(() => preloadAdminPanel(), { timeout: 1500 })
            : setTimeout(() => preloadAdminPanel(), 900);
        return () => {
            if (typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
                try { window.cancelIdleCallback(id); } catch { clearTimeout(id); }
            } else {
                clearTimeout(id);
            }
        };
    }, [isAdmin]);

    const mockNavigation = useMemo(() => ({
        navigate: (screenOrTabName, params = {}) => {
            pendingTab.current = false;
            if (webTabs(true).includes(screenOrTabName)) {
                if (allowedWebTab(screenOrTabName, isAdmin, circlesEnabled) !== screenOrTabName) return;
                if (screenOrTabName === 'Insights' && params.section === 'plan') {
                    setStacks(prev => ({ ...prev, Insights: [{ name: 'InsightsMain', params: {} }, { name: 'SkipPlan', params: { subjectId: params.subjectId } }] }));
                    setCurrentTab('Insights');
                    window.history.pushState({ tab: 'Insights', index: 1 }, '', `?tab=Insights&screen=SkipPlan${params.subjectId ? `&subject=${encodeURIComponent(params.subjectId)}` : ''}`);
                    return;
                }
                // Tapping the already-active tab pops its stack to root (native tab behavior)
                if (currentTabRef.current === screenOrTabName) {
                    setStacks(prev => {
                        if (prev[screenOrTabName].length <= 1) return prev;
                        const root = [prev[screenOrTabName][0]];
                        if (Platform.OS === 'web') {
                            window.history.pushState({ tab: screenOrTabName, index: 0 }, '', `?tab=${screenOrTabName}`);
                        }
                        return { ...prev, [screenOrTabName]: root };
                    });
                    return;
                }
                setCurrentTab(screenOrTabName);
                if (Platform.OS === 'web') {
                    window.history.pushState({ tab: screenOrTabName, index: stacksRef.current[screenOrTabName].length - 1 }, '', `?tab=${screenOrTabName}`);
                }
            } else {
                setStacks(prev => {
                    const tab = currentTabRef.current;
                    const newStack = [...prev[tab], { name: screenOrTabName, params }];
                    if (Platform.OS === 'web') {
                        window.history.pushState({ tab, index: newStack.length - 1 }, '', `?tab=${tab}&screen=${screenOrTabName}${params.subjectId ? `&subject=${encodeURIComponent(params.subjectId)}` : ''}${params.initialMode === 'attend' ? '&mode=attend' : ''}`);
                    }
                    return { ...prev, [tab]: newStack };
                });
            }
        },
        push: (screenOrTabName, params = {}) => {
            setStacks(prev => {
                const tab = currentTabRef.current;
                const newStack = [...prev[tab], { name: screenOrTabName, params }];
                if (Platform.OS === 'web') {
                    window.history.pushState({ tab, index: newStack.length - 1 }, '', `?tab=${tab}&screen=${screenOrTabName}${params.subjectId ? `&subject=${encodeURIComponent(params.subjectId)}` : ''}${params.initialMode === 'attend' ? '&mode=attend' : ''}`);
                }
                return { ...prev, [tab]: newStack };
            });
        },
        replace: (screenName, params = {}) => {
            setStacks(prev => {
                const tab = currentTabRef.current;
                const newStack = [...prev[tab].slice(0, -1), { name: screenName, params }];
                if (Platform.OS === 'web') {
                    window.history.replaceState({ tab, index: newStack.length - 1 }, '', `?tab=${tab}&screen=${screenName}`);
                }
                return { ...prev, [tab]: newStack };
            });
        },
        reset: (stateConfig) => {
            setStacks(prev => {
                const tab = currentTabRef.current;
                const routes = stateConfig.routes || [{ name: 'TodayMain', params: {} }];
                if (Platform.OS === 'web') {
                    window.history.pushState({ tab, index: routes.length - 1 }, '', `?tab=${tab}&screen=${routes[routes.length - 1].name}`);
                }
                return { ...prev, [tab]: routes };
            });
        },
        goBack: () => {
            setStacks(prev => {
                const tab = currentTabRef.current;
                const currentTabStack = prev[tab];
                if (currentTabStack.length > 1) {
                    const newStack = currentTabStack.slice(0, -1);
                    if (Platform.OS === 'web') {
                        const previousRoute = newStack[newStack.length - 1];
                        window.history.replaceState(
                            { tab, index: newStack.length - 1 },
                            '',
                            `?tab=${tab}&screen=${previousRoute.name}`
                        );
                    }
                    return { ...prev, [tab]: newStack };
                }
                return prev;
            });
        },
        canGoBack: () => stacksRef.current[currentTabRef.current].length > 1,
        setOptions: () => { }, // no-op
    }), [isAdmin, circlesEnabled]); // stack refs stay live; admin capability follows authenticated state

    const renderScreen = () => {
        const props = {
            navigation: mockNavigation,
            route: { params: currentRoute.params }
        };

        let screen;
        switch (currentRoute.name) {
            case 'TodayMain': screen = <TodayScreen {...props} />; break;
            case 'SubjectsList': screen = <SubjectsScreen {...props} />; break;
            case 'SubjectDetail': screen = <Suspense fallback={<BrandLoader />}><SubjectDetailScreen {...props} /></Suspense>; break;
            case 'SkipPlan': screen = <Suspense fallback={<BrandLoader />}><SkipPlanScreen {...props} /></Suspense>; break;
            case 'SubjectPlanner': screen = <Suspense fallback={<BrandLoader />}><SubjectPlannerScreen {...props} /></Suspense>; break;
            case 'Settings': screen = <Suspense fallback={<BrandLoader />}><SettingsScreen {...props} /></Suspense>; break;
            case 'EditTimetable': screen = <Suspense fallback={<BrandLoader />}><EditTimetableScreen {...props} /></Suspense>; break;
            case 'EditSubjects': screen = <Suspense fallback={<BrandLoader />}><EditSubjectsScreen {...props} /></Suspense>; break;
            case 'ERPConnect': screen = <Suspense fallback={<BrandLoader />}><ERPConnectScreen {...props} /></Suspense>; break;
            case 'CirclesMain':
                // Temporarily mount the full Honey Vellum demo dataset live on Circles for hands-on PWA testing.
                screen = webTabs(isAdmin, circlesEnabled).includes('Circles') && <Suspense fallback={<BrandLoader />}>
                    <CirclesScreen {...props} preview />
                </Suspense>;
                break;
            case 'InsightsMain': screen = <Suspense fallback={<BrandLoader />}><InsightsScreen {...props} /></Suspense>; break;
            case 'AdminMain': screen = isAdmin && AdminScreen ? <Suspense fallback={<BrandLoader />}><AdminScreen {...props} /></Suspense> : <TodayScreen {...props} />; break;
            default: screen = <TodayScreen {...props} />; break;
        }

        return (
            <NavigationContext.Provider value={mockNavigation}>
                <NavigationRouteContext.Provider value={props.route}>
                    {screen}
                </NavigationRouteContext.Provider>
            </NavigationContext.Provider>
        );
    };

    return (
        <View style={styles.container}>
            <Animated.View style={[styles.content, transitionStyle]}>
                <SafeAreaInsetsContext.Provider value={{ ...insets, bottom: 0 }}>
                    {renderScreen()}
                </SafeAreaInsetsContext.Provider>
            </Animated.View>

            <PresenceTabBar tabs={webTabs(isAdmin, circlesEnabled)} activeTab={currentTab} onSelect={(tab) => mockNavigation.navigate(tab)} />
        </View>
    );
}

const getStyles = () => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
        minHeight: 0,
    },
    content: {
        flex: 1,
        minHeight: 0,
        overflow: 'hidden',
        position: 'relative',
        zIndex: 1,
    },
});
