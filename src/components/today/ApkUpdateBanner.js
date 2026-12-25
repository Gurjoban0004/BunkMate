import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { showAlert } from '../../utils/alert';
import { COLORS, SPACING, TYPOGRAPHY, BORDER_RADIUS } from '../../theme/theme';
import { checkApkUpdateAvailability, dismissApkUpdate } from '../../services/apkUpdateService';
import { useBannerSlot, BANNER_PRIORITY } from './BannerSlot';

export default function ApkUpdateBanner() {
    const styles = getStyles();
    const [updateInfo, setUpdateInfo] = useState(null);

    useEffect(() => {
        let active = true;
        checkApkUpdateAvailability().then((res) => {
            if (active && res?.available) setUpdateInfo(res);
        });
        return () => { active = false; };
    }, []);

    const mayRender = useBannerSlot(BANNER_PRIORITY.apkUpdate, !!updateInfo?.available);
    if (!mayRender || !updateInfo) return null;

    const handleDownload = () => {
        if (updateInfo.updateUrl && /^https:\/\//i.test(updateInfo.updateUrl)) {
            Linking.openURL(updateInfo.updateUrl).catch(() => showAlert('Download unavailable', 'Open presence.runs-on.dev/update in your browser.'));
        }
    };

    const handleDismiss = async () => {
        const ver = updateInfo.latestVersion;
        setUpdateInfo(null);
        await dismissApkUpdate(ver);
    };

    return (
        <View style={styles.banner}>
            <View style={styles.content}>
                <Text style={styles.title}>Presence v{updateInfo.latestVersion} is ready</Text>
                <Text style={styles.message}>
                    Install over your current app to keep your data. Compatible fixes can then arrive over the air.
                </Text>
                {!!updateInfo.updateUrl && (
                    <TouchableOpacity onPress={handleDownload} style={styles.actionBtn} accessibilityRole="button">
                        <Text style={styles.actionText}>Download update</Text>
                    </TouchableOpacity>
                )}
            </View>
            <TouchableOpacity
                onPress={handleDismiss}
                style={styles.dismissBtn}
                accessibilityRole="button"
                accessibilityLabel={`Dismiss update banner for v${updateInfo.latestVersion}`}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
                <Text style={styles.dismissText}>✕</Text>
            </TouchableOpacity>
        </View>
    );
}

const getStyles = () => StyleSheet.create({
    banner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        borderRadius: BORDER_RADIUS.md,
        borderWidth: 1,
        borderColor: COLORS.primary,
        backgroundColor: COLORS.primaryLight,
        padding: SPACING.md,
        marginHorizontal: SPACING.screenPadding,
        marginBottom: SPACING.cardGap,
    },
    content: { flex: 1 },
    title: { ...TYPOGRAPHY.labelMedium, color: COLORS.primary, marginBottom: 2 },
    message: { ...TYPOGRAPHY.captionMedium, color: COLORS.textSecondary },
    actionBtn: {
        alignSelf: 'flex-start',
        marginTop: SPACING.xs + 2,
        backgroundColor: COLORS.primary,
        paddingHorizontal: SPACING.md,
        minHeight: 44, justifyContent: 'center',
        borderRadius: BORDER_RADIUS.sm,
    },
    actionText: { ...TYPOGRAPHY.labelSmall, color: COLORS.textOnPrimary },
    dismissBtn: { padding: 6, marginTop: -2 },
    dismissText: { ...TYPOGRAPHY.labelMedium, color: COLORS.textMuted },
});
