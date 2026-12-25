/**
 * The running app's version, read from the build's own config so it can never
 * drift from app.json. The version gate (admin/config.minAndroidVersion) compares
 * against this; a literal here would be the thing everyone forgets to bump.
 */
import Constants from 'expo-constants';
import { nativeApplicationVersion } from 'expo-application';
import { Platform } from 'react-native';

export const APP_VERSION =
    (Platform.OS === 'android' && nativeApplicationVersion) ||
    Constants?.expoConfig?.version ||
    Constants?.manifest2?.extra?.expoClient?.version ||
    Constants?.manifest?.version ||
    '0.0.0';

/** Compare two dot-separated semver strings (returns -1, 0, or 1). */
export function compareVersions(a, b) {
    const pa = String(a || '').split('.').map(Number);
    const pb = String(b || '').split('.').map(Number);
    for (let i = 0; i < 3; i++) {
        if ((pa[i] || 0) < (pb[i] || 0)) return -1;
        if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    }
    return 0;
}
