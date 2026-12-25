import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { TABULAR, PAPER, UI_FONT, subjectTint } from '../../theme/theme';
import { getSubjectSkipBudget } from '../../utils/attendance';
import { shortSubjectName } from '../../utils/subjectName';
import { getTodayKey } from '../../utils/dateHelpers';

// The time identifies the subject colour. The verdict has its own status colour.
/** "14:00", from the timetable's "14:00" or "14:00:00". */
const hhmm = (t) => String(t || '').slice(0, 5);

export default function ClassBento({ classInfo, state, decision, variant = 'upcoming', wide = false, onPress }) {
    const styles = getStyles();
    const { subjectId, subjectName, startTime, endTime, room } = classInfo;

    const done = variant === 'done';
    // A finished class keeps its SUBJECT's colour and simply recedes. It used to
    // switch to stone, which meant the same subject was lavender on the subject
    // list and grey here — the identity broke exactly where the student was
    // most likely to be comparing the two screens.
    const tint = subjectTint(subjectId, state.subjects);

    const budget = getSubjectSkipBudget(subjectId, state);
    const percentage = budget?.percentage || 0;

    const todayRecord = state.attendanceRecords?.[getTodayKey(state.devDate)]?.[subjectId];
    const recorded = todayRecord && todayRecord.source === 'erp' && todayRecord.status !== 'cancelled' ? todayRecord : null;

    // The bottom-left line. A recorded class states what the college said; one
    // still to come states what skipping it would cost.
    let footnote;
    if (decision) {
        footnote = { unknown: 'Check register', attend: 'Attend', limit: 'At limit if skipped', safe: 'Can skip' }[decision.verdict];
    } else if (recorded) {
        const units = Number(todayRecord.units || 1);
        const attended = Number(todayRecord.attendedUnits ?? (todayRecord.status === 'present' ? units : 0));
        footnote = attended >= units ? 'Marked present by our college'
            : attended === 0 ? 'Marked absent by our college'
                : `${attended} of ${units} hours`;
    } else if (!budget || budget.totalUnits === 0) {
        footnote = 'No numbers yet';
    } else if (!budget.onTrack) {
        footnote = Number.isFinite(budget.needClasses) ? `${budget.needClasses} to catch up` : 'Below goal';
    } else if (Number.isFinite(budget.skipClasses)) {
        footnote = budget.skipClasses === 1 ? '1 skip left' : `${budget.skipClasses} skips left`;
    } else {
        footnote = 'On track';
    }

    const resultInk = decision?.verdict === 'attend' ? PAPER.apricotInk
        : decision?.verdict === 'limit' ? PAPER.warningInk
        : decision?.verdict === 'safe' ? PAPER.sageInk : PAPER.secondary;
    const displayPct = budget?.totalUnits > 0 ? percentage.toFixed(1) + '%' : '—';
    const timeLabel = done
        ? `${hhmm(startTime)} – ${hhmm(endTime)} · COMPLETED`
        : hhmm(startTime);

    return (
        <TouchableOpacity
            style={[
                styles.card,
                { backgroundColor: PAPER.surface, borderColor: PAPER.line },
                done ? styles.cardDone : styles.cardTall,
                wide && styles.cardWide,
            ]}
            onPress={onPress}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={`${subjectName}, ${timeLabel}, ${displayPct}, ${footnote}`}
        >
            <Text style={[styles.time, { color: tint.ink }]} numberOfLines={1}>{timeLabel}</Text>
            <Text style={[styles.name, { color: PAPER.ink }, done && styles.nameDone]} numberOfLines={2}>
                {shortSubjectName(subjectName)}
            </Text>
            {!done && !!room && <Text style={[styles.room, { color: tint.ink }]} numberOfLines={1}>{room}</Text>}

            <View style={[styles.bottom, done && styles.bottomDone]}>
                <Text style={[styles.pct, TABULAR, { color: PAPER.ink }]}>{displayPct}</Text>
                <Text style={[styles.footnote, { color: resultInk }]}>{footnote}</Text>
            </View>
        </TouchableOpacity>
    );
}

const BODY = { fontFamily: UI_FONT };

const getStyles = () => StyleSheet.create({
    // Two to a row, as in the replica's 2-column grid. `flex: 1` alone would
    // let three tiles share one row; a 45% basis is wider than a third, so the
    // third tile wraps, and flexGrow then fills the row it lands on.
    card: { flexGrow: 1, flexBasis: '45%', padding: 14, borderRadius: 16, borderWidth: 1 },
    cardTall: { minHeight: 128 },
    // History recedes by weight, not by hue — the day ahead stays the loudest
    // thing on the screen without a finished class changing colour.
    cardDone: { minHeight: 104, opacity: 1 },
    cardWide: { flexBasis: '100%' },
    time: { ...BODY, fontSize: 12, fontWeight: '700' },
    name: { ...BODY, fontSize: 16, fontWeight: '700', letterSpacing: -0.3, lineHeight: 21, marginTop: 10 },
    nameDone: { marginTop: 12 },
    room: { ...BODY, fontSize: 12, marginTop: 4 },
    bottom: {
        alignItems: 'flex-start', gap: 3,
        marginTop: 'auto', paddingTop: 12,
    },
    bottomDone: { marginTop: 8, paddingTop: 0, flexDirection: 'row', alignItems: 'center', gap: 14 },
    footnote: { ...BODY, fontSize: 13, lineHeight: 17, fontWeight: '500', flexShrink: 1 },
    pct: { ...BODY, fontSize: 20, letterSpacing: -0.5, fontWeight: '600' },
});
