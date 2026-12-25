// Startup checks belong to expo-updates. Recheck long-lived installs on resume.
// Never restart while a form is open. Downloaded bundles apply on next launch.
import { Platform } from 'react-native';

let inFlight;
let lastAttempt = 0;
let pending = false;

export function updatesModule() {
    if (Platform.OS !== 'android') return null;
    try { return require('expo-updates'); } catch { return null; }
}

export function checkBundle(manual = false, updates = updatesModule()) {
    if (!updates?.isEnabled || typeof updates.checkForUpdateAsync !== 'function') return Promise.resolve('unsupported');
    if (pending) return Promise.resolve('ready');
    if (inFlight) return inFlight;
    if (!manual && Date.now() - lastAttempt < 4 * 3600000) return Promise.resolve('recent');
    lastAttempt = Date.now();
    inFlight = (async () => {
        const check = await updates.checkForUpdateAsync();
        if (!check.isAvailable && !check.isRollBackToEmbedded) return 'current';
        const result = await updates.fetchUpdateAsync();
        pending = !!(result.isNew || result.isRollBackToEmbedded);
        return pending ? 'ready' : 'current';
    })().finally(() => { inFlight = null; });
    return inFlight;
}
