export const PUBLIC_TABS = ['Today', 'Subjects', ...(process.env.EXPO_PUBLIC_CIRCLES_ENABLED === 'true' ? ['Circles'] : []), 'Insights'];
// The preview is a local, fictional comparison. The live API has its own server switch.
export function webTabs(isAdmin) {
    if (!isAdmin) return PUBLIC_TABS;
    return PUBLIC_TABS.includes('Circles') ? [...PUBLIC_TABS, 'Admin'] :
        ['Today', 'Subjects', 'Circles', 'Insights', 'Admin'];
}
export function allowedWebTab(tab, isAdmin) {
    return webTabs(isAdmin).includes(tab) ? tab : 'Today';
}
export function initialWebTab(search, isAdmin) {
    return allowedWebTab(new URLSearchParams(search || '').get('tab'), isAdmin);
}
