import React, { useEffect, useState } from 'react';
import { Platform, View, Text, TouchableOpacity } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useBannerSlot, BANNER_PRIORITY } from './BannerSlot';
import { PAPER, SPACING } from '../../theme/theme';
import { isWebPushSupported } from '../../utils/webPush';

// A quiet invitation, once per installation. Only a Settings action may prompt.
const seen = '@presence_reminder_offer';
export default function ReminderOffer({ navigation }) {
    const [visible, setVisible] = useState(false);
    useEffect(() => {
        let active = true;
        (async () => {
            if (await AsyncStorage.getItem(seen)) return;
            const eligible = Platform.OS === 'android'
                ? (await require('expo-notifications').getPermissionsAsync()).status === 'undetermined'
                : Platform.OS === 'web' && isWebPushSupported() && Notification.permission === 'default';
            if (active && eligible) setVisible(true);
        })().catch(() => {});
        return () => { active = false; };
    }, []);
    const show = useBannerSlot(BANNER_PRIORITY.reminders, visible);
    if (!show || !visible) return null;
    const dismiss = () => {
        setVisible(false);
        AsyncStorage.setItem(seen, '1').catch(() => {});
    };
    return <View style={{ marginHorizontal: SPACING.screenPadding, marginBottom: 12, paddingHorizontal: 16,
        paddingTop: 14, borderRadius: 16, backgroundColor: PAPER.surface }}>
        <Text style={{ color: PAPER.ink, fontSize: 17, fontWeight: '600' }}>A reminder before class?</Text>
        <Text style={{ color: PAPER.muted, fontSize: 15, lineHeight: 21, marginTop: 4 }}>
            {Platform.OS === 'android' ? 'Choose a morning plan or a warning when attendance drops.' : 'See your next class without opening Presence.'}
        </Text>
        <View style={{ flexDirection: 'row', gap: 24, flexWrap: 'wrap' }}>
            {['Choose alerts', 'Not now'].map((label, index) =>
                <TouchableOpacity key={label} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center' }}
                    onPress={() => { dismiss(); if (!index) navigation.navigate('Settings', { section: 'reminders' }); }}>
                    <Text style={{ color: index ? PAPER.muted : PAPER.ink, fontSize: 15, fontWeight: index ? '400' : '700' }}>{label}</Text>
                </TouchableOpacity>)}
        </View>
    </View>;
}
