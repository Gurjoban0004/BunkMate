import { Platform, Vibration } from 'react-native';

let Haptics = null;
try {
    Haptics = require('expo-haptics');
} catch (e) {
    // expo-haptics not installed, will fall back to Vibration
}

export const triggerHaptic = (type = 'medium') => {
    if (Platform.OS !== 'web' && Haptics) {
        switch (type) {
            case 'light':
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                break;
            case 'medium':
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                break;
            case 'heavy':
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                break;
            case 'success':
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                break;
            case 'error':
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
                break;
            case 'warning':
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                break;
            default:
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }
    } else if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            try {
                navigator.vibrate(type === 'light' ? 14 : type === 'heavy' ? 40 : 22);
            } catch (_) {
                // Ignore vibration failures in restricted browser contexts
            }
        }
    } else {
        Vibration.vibrate(type === 'light' ? 25 : type === 'heavy' ? 100 : 50);
    }
};
