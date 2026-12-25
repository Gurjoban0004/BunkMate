import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { usePaperTopPadding } from './PaperWash';
import { PAPER, UI_FONT } from '../../theme/theme';

// Root screens use a large title. A pushed screen keeps the back action alongside its title.
export default function PaperScreenHeader({ title, subtitle, onBack, right, children, bleed }) {
    const styles = getStyles();
    const compact = !!onBack;
    const topPad = usePaperTopPadding(compact ? 12 : 20);

    // Long titles step down rather than ellipsing into meaninglessness
    // ("Numerical Aptitude & Logi…").
    const t = String(title || '');
    const titleSize = compact
        ? (t.length > 30 ? styles.titleXs : null)
        : (t.length > 34 ? styles.titleXs : t.length > 20 ? styles.titleSm : null);

    const bleedStyle = bleed
        ? { marginHorizontal: -(bleed.horizontal || 0), marginTop: -(bleed.top || 0) }
        : null;

    return (
        <View style={[styles.header, compact && styles.headerCompact, bleedStyle, { paddingTop: topPad }]}>
            <View style={styles.row}>
                {compact && (
                    <TouchableOpacity
                        style={styles.back}
                        onPress={onBack}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                    >
                        <Svg width={20} height={20} viewBox="0 0 20 20" accessible={Platform.OS === 'web' ? undefined : false} aria-hidden>
                            <Path d="M13 4l-6 6 6 6" fill="none" stroke={PAPER.primary} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
                        </Svg>
                    </TouchableOpacity>
                )}

                <View style={styles.textCol}>
                    <Text
                        style={[styles.title, compact && styles.titleCompact, titleSize]}
                        numberOfLines={2}
                    >
                        {title}
                    </Text>
                    {!!subtitle && <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text>}
                </View>
                {right}
            </View>

            {children}
        </View>
    );
}

const BASE = {
    fontFamily: UI_FONT,
    ...Platform.select({ android: { includeFontPadding: false }, default: {} }),
};

const getStyles = () => StyleSheet.create({
    header: {
        paddingHorizontal: 20,
        paddingBottom: 16,
        backgroundColor: PAPER.background,
    },
    headerCompact: { paddingBottom: 12 },
    back: {
        width: Platform.OS === 'android' ? 48 : 44, height: Platform.OS === 'android' ? 48 : 44, borderRadius: 12, marginRight: 12,
        alignItems: 'center', justifyContent: 'center',
        backgroundColor: PAPER.surface,
        borderWidth: 1, borderColor: PAPER.line,
    },
    row: { flexDirection: 'row', alignItems: 'center' },
    textCol: { flex: 1, minWidth: 0 },
    // lineHeight clears fontSize — see PaperHeader for why that is not optional.
    title: {
        ...BASE, fontSize: 32, fontWeight: '700', color: PAPER.ink,
        letterSpacing: -1.1, lineHeight: 38,
    },
    titleCompact: { fontSize: 22, lineHeight: 27, letterSpacing: -0.5 },
    titleSm: { fontSize: 24, lineHeight: 29, letterSpacing: -0.6 },
    titleXs: { fontSize: 18, lineHeight: 23, letterSpacing: -0.3 },
    subtitle: { ...BASE, fontSize: 14, lineHeight: 19, color: PAPER.secondary, marginTop: 4 },
});
