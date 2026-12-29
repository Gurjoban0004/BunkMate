import React, { useEffect, useRef } from 'react';
import {
    Animated,
    Modal,
    PanResponder,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PAPER, DISPLAY_FONT, GROTESK_FONT, TABULAR, SHADOWS } from '../../theme/theme';
import { triggerHaptic } from '../../utils/haptics';
import { normalizeVerdict, verdictShort, voteWord } from '../../utils/circleMath';
import { Sharing } from './CircleViews';

const styles = StyleSheet.create({
    root: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(14, 10, 8, 0.48)',
    },
    sheet: {
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingTop: 10,
        paddingHorizontal: 18,
        maxHeight: '86%',
        width: '100%',
        maxWidth: 600,
        alignSelf: 'center',
    },
    grabberZone: {
        paddingVertical: 6,
        alignItems: 'center',
        marginBottom: 8,
    },
    grabber: {
        width: 36,
        height: 4.5,
        borderRadius: 999,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        marginBottom: 12,
    },
    sheetTitle: {
        ...DISPLAY_FONT.semibold,
        fontSize: 24,
        lineHeight: 27,
        letterSpacing: -0.45,
    },
    ghostBtn: {
        borderWidth: 1,
        borderRadius: 999,
        paddingVertical: 7,
        paddingHorizontal: 13,
        minHeight: 36,
        justifyContent: 'center',
    },
    ghostBtnText: {
        ...GROTESK_FONT.semibold,
        fontSize: 12,
        lineHeight: 16,
    },
    previewCard: {
        padding: 14,
        borderRadius: 16,
        borderWidth: 1,
        borderStyle: 'dashed',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    previewName: {
        ...GROTESK_FONT.semibold,
        fontSize: 14.5,
        lineHeight: 18,
    },
    previewMeta: {
        ...GROTESK_FONT.regular,
        ...TABULAR,
        fontSize: 11.5,
        lineHeight: 15,
        marginTop: 2,
    },
    previewVerdict: {
        ...GROTESK_FONT.bold,
        fontSize: 12,
        lineHeight: 16,
    },
    primaryCta: {
        minHeight: 48,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 12,
    },
    primaryCtaText: {
        ...GROTESK_FONT.bold,
        fontSize: 13.5,
        lineHeight: 18,
    },
    secondaryRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginTop: 6,
    },
    secondaryBtn: {
        minHeight: 40,
        paddingHorizontal: 14,
        justifyContent: 'center',
        alignItems: 'center',
    },
});

function verdictTone(verdict) {
    const n = normalizeVerdict(verdict);
    if (n === 'safe') return PAPER.safe;
    if (n === 'limit') return PAPER.limit;
    if (n === 'risk') return PAPER.risk;
    return PAPER.muted;
}

export default function PrivacySheet({
    visible,
    sharing,
    setSharing,
    goals,
    myRow,
    paused,
    circlePaused,
    busy,
    onTogglePauseAll,
    onToggleCirclePause,
    onSave,
    onClose,
}) {
    const insets = useSafeAreaInsets();
    const translateY = useRef(new Animated.Value(480)).current;
    const backdropOpacity = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (visible) {
            translateY.setValue(360);
            backdropOpacity.setValue(0);
            Animated.parallel([
                Animated.timing(backdropOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
                Animated.spring(translateY, { toValue: 0, damping: 26, stiffness: 260, mass: 0.9, useNativeDriver: true }),
            ]).start();
        }
    }, [visible, translateY, backdropOpacity]);

    const dismiss = () => {
        triggerHaptic('medium');
        onClose?.();
    };

    const panResponder = useRef(
        PanResponder.create({
            onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
            onPanResponderMove: (_, gesture) => {
                const dy = gesture.dy >= 0 ? gesture.dy : gesture.dy * 0.2;
                translateY.setValue(dy);
                backdropOpacity.setValue(Math.max(0, Math.min(1, 1 - dy / 260)));
            },
            onPanResponderRelease: (_, gesture) => {
                if (gesture.dy > 100 || gesture.vy > 0.8) {
                    dismiss();
                } else {
                    Animated.parallel([
                        Animated.spring(translateY, { toValue: 0, damping: 24, stiffness: 280, useNativeDriver: true }),
                        Animated.timing(backdropOpacity, { toValue: 1, duration: 150, useNativeDriver: true }),
                    ]).start();
                }
            },
        })
    ).current;

    if (!visible || !sharing) return null;

    const effectivePaused = !!(paused || circlePaused);
    const pCur = sharing.current && myRow?.current != null ? `${Number(myRow.current).toFixed(1)}%` : 'Hidden';
    const pProj = sharing.projected && myRow?.projected != null ? `${Number(myRow.projected).toFixed(1)}%` : 'Hidden';
    const myVerdict = myRow?.verdict || 'safe';

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            statusBarTranslucent
            onRequestClose={dismiss}
        >
            <View style={styles.root}>
                <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessibilityLabel="Close privacy sheet" />
                </Animated.View>

                <Animated.View
                    style={[
                        styles.sheet,
                        SHADOWS.large,
                        {
                            backgroundColor: PAPER.surface,
                            paddingBottom: Math.max(24, insets.bottom + 14),
                            transform: [{ translateY }],
                        },
                    ]}
                >
                    <View {...panResponder.panHandlers}>
                        <View style={styles.grabberZone}>
                            <View style={[styles.grabber, { backgroundColor: PAPER.sepStrong }]} />
                        </View>

                        <View style={styles.headerRow}>
                            <Text accessibilityRole="header" style={[styles.sheetTitle, { color: PAPER.ink }]}>
                                What friends see
                            </Text>
                            {onTogglePauseAll && (
                                <Pressable
                                    accessibilityRole="button"
                                    disabled={busy}
                                    onPress={() => {
                                        triggerHaptic('medium');
                                        onTogglePauseAll();
                                    }}
                                    style={({ pressed }) => [
                                        styles.ghostBtn,
                                        {
                                            borderColor: paused ? PAPER.safeBg : PAPER.riskBg,
                                            opacity: busy ? 0.5 : pressed ? 0.72 : 1,
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.ghostBtnText,
                                            { color: paused ? PAPER.safe : PAPER.risk },
                                        ]}
                                    >
                                        {paused ? 'Resume' : 'Pause all'}
                                    </Text>
                                </Pressable>
                            )}
                        </View>
                    </View>

                    <ScrollView
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={{ gap: 12, paddingBottom: 4 }}
                        keyboardShouldPersistTaps="handled"
                    >
                        {/* Live preview of what friends see */}
                        <View
                            style={[
                                styles.previewCard,
                                {
                                    backgroundColor: PAPER.inset,
                                    borderColor: PAPER.sepStrong,
                                },
                            ]}
                        >
                            <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={[styles.previewName, { color: PAPER.ink }]}>
                                    You · {voteWord(myRow?.vote)}
                                </Text>
                                <Text style={[styles.previewMeta, { color: PAPER.muted }]}>
                                    {effectivePaused
                                        ? 'Hidden from all circles'
                                        : `Now ${pCur} · Skip ${pProj}`}
                                </Text>
                            </View>
                            <Text style={[styles.previewVerdict, { color: verdictTone(myVerdict) }]}>
                                {verdictShort(myVerdict)}
                            </Text>
                        </View>

                        <Sharing value={sharing} set={setSharing} goals={goals} />

                        {onToggleCirclePause && (
                            <View style={styles.secondaryRow}>
                                <Pressable
                                    accessibilityRole="button"
                                    disabled={busy}
                                    onPress={onToggleCirclePause}
                                    style={styles.secondaryBtn}
                                >
                                    <Text style={[GROTESK_FONT.semibold, { fontSize: 12.5, color: PAPER.muted }]}>
                                        {circlePaused ? 'Resume this circle only' : 'Pause this circle only'}
                                    </Text>
                                </Pressable>
                            </View>
                        )}
                    </ScrollView>

                    <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => {
                            triggerHaptic('light');
                            onSave ? onSave() : dismiss();
                        }}
                        style={({ pressed }) => [
                            styles.primaryCta,
                            {
                                backgroundColor: PAPER.anchor,
                                opacity: busy ? 0.55 : pressed ? 0.85 : 1,
                            },
                        ]}
                    >
                        <Text style={[styles.primaryCtaText, { color: PAPER.anchorInk }]}>
                            {busy ? 'Saving…' : 'Done'}
                        </Text>
                    </Pressable>
                </Animated.View>
            </View>
        </Modal>
    );
}
