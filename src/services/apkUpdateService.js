import { validApk } from '../../shared/androidRelease';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAdminConfig } from './adminService';
import { APP_VERSION, compareVersions } from '../config/version';

export const DISMISSED_APK_UPDATE_KEY = 'dismissed_apk_update_version';

/**
 * Checks whether a newer native APK is available in admin/config without blocking.
 * Returns { available: false } on web/iOS, when up to date, or if this version was dismissed.
 */
export async function checkApkUpdateAvailability() {
    if (Platform.OS !== 'android') return { available: false };
    try {
        const config = await getAdminConfig();
        const latestVersion = String(config?.latestVersion || '').trim();
        const updateUrl = String(config?.updateUrl || '').trim();
        if (!validApk(latestVersion, updateUrl)) return { available: false };
        if (compareVersions(APP_VERSION, latestVersion) >= 0) return { available: false };

        const dismissed = await AsyncStorage.getItem(DISMISSED_APK_UPDATE_KEY);
        const [version, when] = (dismissed || '').split('@');
        if (version === latestVersion && (!when || Date.now() - Number(when) < 7 * 86400000)) return { available: false };

        return { available: true, latestVersion, updateUrl };
    } catch {
        return { available: false };
    }
}

export async function dismissApkUpdate(version) {
    if (!version) return;
    try {
        await AsyncStorage.setItem(DISMISSED_APK_UPDATE_KEY, version + '@' + Date.now());
    } catch { /* ignore */ }
}
