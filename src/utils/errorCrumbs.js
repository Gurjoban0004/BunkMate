import AsyncStorage from '@react-native-async-storage/async-storage';

export const ERROR_CRUMBS_KEY = 'presence_error_crumbs';
const MAX_CRUMBS = 10;

// Scrub digit runs (6+ digits such as roll numbers) or bearer/token substrings cleanly.
function sanitizeErrorText(text, maxLen = 160) {
    return String(text || '')
        .replace(/\b\d{6,16}\b/g, '[id]')
        .replace(/token[=:]\s*\S+/gi, 'token=[redacted]')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
}

/** Record a compact, non-PII diagnostic entry to AsyncStorage (rolling max 10). */
export async function recordErrorCrumb({ screen = 'root', message = '', componentStack = '' } = {}) {
    try {
        const entry = {
            at: new Date().toISOString(),
            screen: String(screen || 'root').slice(0, 32),
            message: sanitizeErrorText(message || 'Unexpected error', 180),
            stackHead: sanitizeErrorText(String(componentStack || '').split('\n').slice(0, 3).join(' | '), 160),
        };
        const raw = await AsyncStorage.getItem(ERROR_CRUMBS_KEY);
        const existing = raw ? JSON.parse(raw) : [];
        const next = [entry, ...(Array.isArray(existing) ? existing : [])].slice(0, MAX_CRUMBS);
        await AsyncStorage.setItem(ERROR_CRUMBS_KEY, JSON.stringify(next));
        return entry;
    } catch {
        return null;
    }
}

export async function getErrorCrumbs() {
    try {
        const raw = await AsyncStorage.getItem(ERROR_CRUMBS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export async function clearErrorCrumbs() {
    try {
        await AsyncStorage.removeItem(ERROR_CRUMBS_KEY);
    } catch { /* ignore */ }
}
