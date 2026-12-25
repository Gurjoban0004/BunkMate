import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { formatPct, getSubjectLeaveChips } from '../../utils/attendance';
import { shortSubjectName } from '../../utils/subjectName';
import { SPACING, FONT_SIZES, TABULAR, PAPER, subjectTint } from '../../theme/theme';
import ProgressRing from '../common/ProgressRing';
import usePressScale from '../../hooks/usePressScale';

/**
 * The one sentence this row exists to say. Plain words, no chip: "Skip 3" next
 * to a "3" gauge was the same number twice and neither said what it meant.
 */
export const skipVerdict = (status, skipCount) => {
    if (skipCount === null || skipCount === undefined) return '';

    if (status === 'danger') {
        return skipCount === Infinity || skipCount > 9999
            ? "Can't recover this semester"
            : `Attend ${skipCount} to recover`;
    }
    if (skipCount === Infinity) return 'Can skip freely';
    if (skipCount === 0) return "Can't skip next class";
    return `Can skip ${skipCount} class${skipCount === 1 ? '' : 'es'}`;
};

const SubjectRow = ({ subject, status, subjects, onPress }) => {
    const styles = getStyles();
    const { scale, onPressIn, onPressOut } = usePressScale(0.97);
    const { name, percentage, attendedUnits, totalUnits, skipInfo } = subject;

    // Only the ring and verdict use subject colour.
    const tint = subjectTint(subject.id, subjects);
    const leaveInfo = getSubjectLeaveChips(subject);

    return (
        <TouchableOpacity accessibilityRole="button" onPress={onPress} onPressIn={onPressIn} onPressOut={onPressOut} activeOpacity={0.95}>
            <Animated.View style={[
                styles.container,
                { backgroundColor: PAPER.surface, borderColor: PAPER.line, transform: [{ scale }] },
            ]}>
                {/* Ring and track are both the subject's accent — filled at full
                    weight, unfilled at low. It used to fill green/amber/red, and
                    a green ring inside a coral card said two different things
                    about the same subject; worse, a red ring on a subject sitting
                    comfortably above target read as an alarm that was not there.
                    Status is not gone, it is where it belongs: the section this
                    row sits under, and the sentence underneath the name. */}
                <ProgressRing
                    percentage={percentage}
                    size={52}
                    strokeWidth={4}
                    color={tint.accent}
                    trackColor={tint.accent}
                >
                    <Text style={{ ...TABULAR, fontSize: 12, fontWeight: '700', color: PAPER.ink }}>{formatPct(percentage)}%</Text>
                </ProgressRing>

                <View style={styles.content}>
                    <View style={styles.topRow}>
                        <Text style={[styles.name, { color: PAPER.ink }]} numberOfLines={1}>{shortSubjectName(name)}</Text>
                        <Text style={[styles.countText, { color: PAPER.secondary }]}>{attendedUnits} / {totalUnits}</Text>
                    </View>
                    <View style={styles.bottomRow}>
                        <Text style={[styles.verdict, { color: tint.ink }]} numberOfLines={1}>
                            {skipInfo ? skipVerdict(status, skipInfo.count) : '…'}
                        </Text>
                        {leaveInfo.hasAny && (
                            <View style={styles.leaveRow}>
                                {leaveInfo.chips.map((c) => (
                                    <View key={c.type} style={[styles.leaveBadge, { borderColor: tint.accent }]}>
                                        <Text style={[styles.leaveBadgeText, { color: tint.ink }]}>{c.shortLabel}</Text>
                                    </View>
                                ))}
                            </View>
                        )}
                    </View>
                </View>
            </Animated.View>
        </TouchableOpacity>
    );
};

const getStyles = () => StyleSheet.create({
    container: {
        flexDirection: 'row', alignItems: 'center', gap: SPACING.md,
        marginHorizontal: SPACING.screenPadding,
        marginBottom: SPACING.md - 4, padding: SPACING.md,
        borderRadius: 16, borderWidth: 1,
    },
    content: { flex: 1 },
    topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: SPACING.sm },
    bottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACING.sm, marginTop: SPACING.xs + 2 },
    name: { fontSize: FONT_SIZES.md, fontWeight: '700', flex: 1 },
    countText: { ...TABULAR, fontSize: FONT_SIZES.sm, fontWeight: '500' },
    verdict: { fontSize: FONT_SIZES.sm, fontWeight: '600', flex: 1 },
    leaveRow: { flexDirection: 'row', gap: 4 },
    leaveBadge: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1, opacity: 0.9 },
    leaveBadgeText: { ...TABULAR, fontSize: 10, fontWeight: '700' },
});

export default SubjectRow;
