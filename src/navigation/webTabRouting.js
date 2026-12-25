export const PUBLIC_TABS = ['Today', 'Subjects', ...(process.env.EXPO_PUBLIC_CIRCLES_ENABLED === 'true' ? ['Circles'] : []), 'Insights'];
// The preview is a local, fictional comparison. The live API has its own server switch.
export function webTabs(isAdmin, live = PUBLIC_TABS.includes('Circles')) {
    return ['Today', 'Subjects', ...(live || isAdmin ? ['Circles'] : []), 'Insights', ...(isAdmin ? ['Admin'] : [])];
}
export function allowedWebTab(tab, isAdmin, live) {
    return webTabs(isAdmin, live).includes(tab) ? tab : 'Today';
}
export function initialWebTab(search, isAdmin, live) {
    return allowedWebTab(new URLSearchParams(search || '').get('tab'), isAdmin, live);
}
