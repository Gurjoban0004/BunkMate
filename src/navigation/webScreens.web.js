import React from 'react';
import TodayScreen from '../screens/main/TodayScreen';
import SubjectsScreen from '../screens/main/SubjectsScreen';

// Startup tabs stay synchronous for zero-flash initial load; secondary routes
// split into separate web chunks fetched on navigation or browser idle.
export { TodayScreen, SubjectsScreen };

export const SubjectDetailScreen = React.lazy(() => import('../screens/main/SubjectDetailScreen'));
export const SubjectPlannerScreen = React.lazy(() => import('../screens/main/SubjectPlannerScreen'));
export const SettingsScreen = React.lazy(() => import('../screens/main/SettingsScreen'));
export const EditTimetableScreen = React.lazy(() => import('../screens/main/EditTimetableScreen'));
export const EditSubjectsScreen = React.lazy(() => import('../screens/main/EditSubjectsScreen'));
export const ERPConnectScreen = React.lazy(() => import('../screens/main/ERPConnectScreen'));
export const CirclesScreen = React.lazy(() => import('../screens/main/CirclesScreen'));
export const InsightsScreen = React.lazy(() => import('../screens/main/InsightsScreen'));
export const SkipPlanScreen = React.lazy(() => import('../screens/main/SkipPlanScreen'));

let preloaded = false;
export function preloadWebSecondaryScreens() {
    if (preloaded) return;
    preloaded = true;
    const warm = () => {
        import('../screens/main/InsightsScreen').catch(() => {});
        import('../screens/main/SubjectDetailScreen').catch(() => {});
        import('../screens/main/SettingsScreen').catch(() => {});
        import('../screens/main/SkipPlanScreen').catch(() => {});
    };
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(warm, { timeout: 2500 });
    } else {
        setTimeout(warm, 1200);
    }
}
