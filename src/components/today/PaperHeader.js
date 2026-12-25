import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { usePaperTopPadding } from '../common/PaperWash';
import { PAPER, SERIF_FONT } from '../../theme/theme';

// The header owns the top inset. Leave room for name descenders on Android.
export default function PaperHeader({ greeting, name, dateString, statusLine, initial, onAvatarPress }) {
    const styles = getStyles();
    const topPad = usePaperTopPadding();

    return (
        <View style={[styles.header, { paddingTop: topPad }]}>
            <View style={styles.row}>
                <View style={styles.textCol}>
                    <Text style={styles.salutation} numberOfLines={1}>{greeting}</Text>
                    <Text style={styles.name} numberOfLines={1}>{name}</Text>
                    <Text style={styles.date}>{dateString}</Text>
                    {!!statusLine && <Text style={styles.status}>{statusLine}</Text>}
                </View>

                <TouchableOpacity
                    style={styles.avatar}
                    onPress={onAvatarPress}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel="Open settings"
                >
                    <Text style={styles.avatarText}>{initial}</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

// Android pads every Text box by the font's own ascent/descent on top of
// lineHeight, which reopens the same gap this component just closed.
const SERIF = {
    fontFamily: SERIF_FONT,
    ...Platform.select({ android: { includeFontPadding: false }, default: {} }),
};

const getStyles = () => StyleSheet.create({
    header: {
        paddingHorizontal: 20,
        paddingBottom: 16,
    },
    row: { flexDirection: 'row', alignItems: 'flex-start' },
    textCol: { flex: 1, minWidth: 0 },
    salutation: {
        fontSize: 15, fontWeight: '500', color: PAPER.secondary,
        lineHeight: 21,
    },
    // A full line box clears the serif descenders on both platforms.
    name: {
        ...SERIF, fontSize: 34, fontWeight: '700', color: PAPER.ink,
        letterSpacing: -1.2, lineHeight: 44, marginTop: 0,
    },
    date: { fontSize: 14, lineHeight: 20, color: PAPER.secondary, marginTop: 4, letterSpacing: 0.1 },
    status: { fontSize: 13, lineHeight: 18, color: PAPER.secondary, marginTop: 3 },
    avatar: {
        width: Platform.OS === 'android' ? 48 : 44, height: Platform.OS === 'android' ? 48 : 44, borderRadius: 22, marginLeft: 12, marginTop: 2,
        alignItems: 'center', justifyContent: 'center', backgroundColor: PAPER.ink,
    },
    avatarText: { fontSize: 13, fontWeight: '700', color: PAPER.surface },
});
