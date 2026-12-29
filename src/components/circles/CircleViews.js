import React, { useMemo, useState } from 'react';
import {
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    useWindowDimensions,
    View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { PAPER, COLORS, TABULAR, DISPLAY_FONT, GROTESK_FONT, SHADOWS } from '../../theme/theme';
import { triggerHaptic } from '../../utils/haptics';
import {
    RULER_MIN,
    RULER_MAX,
    GOAL_POS_PCT,
    barPos,
    goalPos,
    skipBuffer,
    normalizeVerdict,
    voteKey,
    voteWord,
    verdictShort,
    statusTag,
    formatStaleAge,
} from '../../utils/circleMath';

export { RULER_MIN, RULER_MAX, GOAL_POS_PCT, barPos, goalPos, skipBuffer };

const QUICK_NOTES = ['Leaving now', 'Late 10m', 'Already here', 'Out today'];
const SORT_ORDER = ['risk', 'vote', 'safe'];
const SORT_LABELS = { risk: 'Risk', vote: 'Vote', safe: 'Safe' };

const fields = {
    current: 'Current percentage',
    projected: 'If-skipped percentage',
    allowance: 'Spare classes count',
    recovery: 'Recovery count',
};

const verdicts = { safe: 'Safe', limit: 'At 75%', attend: 'Must go', risk: 'Must go', unknown: 'Unavailable' };
export const tint = (color) => ({ lilac: PAPER.lavender, mint: PAPER.sage, peach: PAPER.apricot })[color];
export const kind = (n) => (n < 2 ? 'Just you' : n === 2 ? 'Duo' : n === 3 ? 'Trio' : `${n} friends`);

const shortDate = (iso) => {
    if (!iso || !iso.includes('-')) return '';
    const [, month, day] = iso.split('-');
    return `${Number(day)} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(month) - 1] || ''}`;
};

const minTouch = Platform.OS === 'android' ? 48 : 44;

const cardShadow = () => (PAPER.isDark ? {} : SHADOWS.small);

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    wrap: { flexWrap: 'wrap' },
    panel: { padding: 16, gap: 12, borderRadius: 16, borderWidth: 1 },
    title: { ...DISPLAY_FONT.semibold, fontSize: 20, lineHeight: 24, letterSpacing: -0.4 },
    button: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        minHeight: minTouch,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 14,
        flexShrink: 1,
    },
    label: { ...GROTESK_FONT.semibold, fontSize: 13.5, lineHeight: 18, textAlign: 'center' },
    input: { ...GROTESK_FONT.regular, borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 48, fontSize: 16 },
    note: { ...GROTESK_FONT.regular, fontSize: 13, lineHeight: 19 },
    rule: { borderTopWidth: StyleSheet.hairlineWidth },

    // Header icon buttons (40px visual circle with hitSlop for 44/48 touch target)
    iconBtn: {
        width: 40,
        height: 40,
        borderRadius: 999,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Multi-circle underline tabs
    circleTabs: {
        flexDirection: 'row',
        gap: 18,
        borderBottomWidth: 1,
    },
    circleTab: {
        paddingTop: 4,
        paddingBottom: 9,
        borderBottomWidth: 2,
        marginBottom: -1,
        minHeight: 36,
        justifyContent: 'center',
    },
    circleTabText: {
        fontSize: 13.5,
        lineHeight: 18,
    },

    // Event chips
    chipRail: {
        marginHorizontal: -17,
    },
    chipRailContent: {
        paddingHorizontal: 17,
        gap: 6,
        alignItems: 'center',
    },
    classChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 7,
        paddingHorizontal: 13,
        borderRadius: 999,
        borderWidth: 1,
        minHeight: 36,
    },
    classChipText: {
        ...GROTESK_FONT.semibold,
        fontSize: 12.5,
        lineHeight: 16,
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 999,
        flexShrink: 0,
    },

    // Paper Tonal hero card
    hero: {
        borderRadius: 16,
        paddingVertical: 17,
        paddingHorizontal: 18,
        borderWidth: 1,
    },
    heroMeta: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginBottom: 9,
    },
    heroMetaText: {
        ...GROTESK_FONT.semibold,
        ...TABULAR,
        fontSize: 12,
        lineHeight: 16,
    },
    bestMark: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    bestMarkText: {
        ...DISPLAY_FONT.semiboldItalic,
        fontSize: 13.5,
        lineHeight: 17,
    },
    verdict: {
        ...DISPLAY_FONT.semibold,
        fontSize: 30,
        lineHeight: 33,
        letterSpacing: -0.6,
    },
    verdictEm: {
        ...DISPLAY_FONT.italic,
    },
    heroSub: {
        ...GROTESK_FONT.regular,
        fontSize: 12,
        lineHeight: 17,
        marginTop: 4,
    },
    splitBar: {
        flexDirection: 'row',
        gap: 3,
        height: 5,
        borderRadius: 999,
        overflow: 'hidden',
        marginTop: 13,
    },
    splitSeg: {
        height: '100%',
        borderRadius: 999,
    },
    splitSummary: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 13,
        marginTop: 9,
    },
    legItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    legText: {
        ...GROTESK_FONT.medium,
        ...TABULAR,
        fontSize: 12,
        lineHeight: 16,
    },

    // Legend & Sort cycle row
    listBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        paddingHorizontal: 2,
        paddingTop: 2,
    },
    keyLegend: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        flexShrink: 1,
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    legendText: {
        ...GROTESK_FONT.regular,
        fontSize: 11.5,
        lineHeight: 15,
    },
    legendTick: {
        width: 1.5,
        height: 9,
        borderRadius: 1,
        opacity: 0.48,
    },
    legendCaret: {
        width: 0,
        height: 0,
        borderLeftWidth: 3.5,
        borderRightWidth: 3.5,
        borderTopWidth: 5,
        borderLeftColor: 'transparent',
        borderRightColor: 'transparent',
    },
    sortCycleBtn: {
        paddingVertical: 4,
        paddingHorizontal: 2,
        minHeight: 32,
        justifyContent: 'center',
    },
    sortCycleText: {
        ...GROTESK_FONT.semibold,
        fontSize: 11.5,
        lineHeight: 15,
    },

    // Balanced 3-Column Register Card & Rows
    ledgerCard: {
        borderRadius: 16,
        borderWidth: 1,
        overflow: 'hidden',
    },
    memberRow: {
        paddingVertical: 13,
        paddingHorizontal: 14,
    },
    r2Grid: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
    },
    r2Left: {
        flex: 1,
        minWidth: 98,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
    },
    r2Spine: {
        width: 3.5,
        height: 30,
        borderRadius: 999,
        flexShrink: 0,
    },
    r2Center: {
        flex: 1.08,
        minWidth: 0,
    },
    r2Right: {
        minWidth: 62,
        alignItems: 'flex-end',
    },
    memberName: {
        ...GROTESK_FONT.semibold,
        fontSize: 14.5,
        lineHeight: 18,
    },
    memberStatus: {
        ...GROTESK_FONT.semibold,
        fontSize: 11.5,
        lineHeight: 15,
        marginTop: 2,
    },
    memberVoteCaption: {
        ...GROTESK_FONT.regular,
        fontSize: 11,
        lineHeight: 14,
        marginTop: 5,
    },
    memberProjPct: {
        ...GROTESK_FONT.bold,
        ...TABULAR,
        fontSize: 15,
        lineHeight: 19,
    },
    memberWasPct: {
        ...GROTESK_FONT.regular,
        ...TABULAR,
        fontSize: 11,
        lineHeight: 14,
        marginTop: 1,
    },
    memberPrivateVerdict: {
        ...GROTESK_FONT.bold,
        fontSize: 12.5,
        lineHeight: 16,
    },

    // Ghost-Tail Drop Meter (zero colliding dots/diamonds!)
    dropMeterWrap: {
        position: 'relative',
        paddingTop: 8, // dedicated clean lane for the You caret above track
    },
    dropTrack: {
        position: 'relative',
        height: 7,
        borderRadius: 999,
        overflow: 'visible',
    },
    dropBar: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        borderRadius: 999,
    },
    dropGoal: {
        position: 'absolute',
        top: -3,
        bottom: -3,
        width: 1.5,
        borderRadius: 1,
        opacity: 0.55,
    },
    youCaret: {
        position: 'absolute',
        top: 0,
        marginLeft: -4,
        width: 0,
        height: 0,
        borderLeftWidth: 4,
        borderRightWidth: 4,
        borderTopWidth: 5.5,
        borderLeftColor: 'transparent',
        borderRightColor: 'transparent',
    },

    // Floating Ivory Poll Dock
    pollDockOuter: {
        paddingHorizontal: 17,
        paddingTop: 6,
    },
    pollDockCard: {
        width: '100%',
        maxWidth: 600,
        alignSelf: 'center',
        borderRadius: 20,
        borderWidth: 1,
        padding: 6,
        gap: 6,
    },
    pollDockHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 8,
        paddingTop: 2,
    },
    pollDockHeading: {
        ...GROTESK_FONT.semibold,
        fontSize: 11.5,
        lineHeight: 15,
    },
    pollDockState: {
        ...GROTESK_FONT.bold,
        fontSize: 11.5,
        lineHeight: 15,
    },
    dockRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    voteTrack: {
        flex: 1,
        flexDirection: 'row',
        gap: 3,
        padding: 3,
        borderRadius: 14,
    },
    voteBtn: {
        flex: 1,
        minHeight: Platform.OS === 'android' ? 42 : 38,
        borderRadius: 11,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: 6,
    },
    voteBtnDot: {
        width: 6,
        height: 6,
        borderRadius: 999,
    },
    voteBtnText: {
        fontSize: 12.5,
        lineHeight: 16,
    },
    noteTrigger: {
        minHeight: Platform.OS === 'android' ? 42 : 38,
        paddingHorizontal: 11,
        borderRadius: 999,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        maxWidth: 108,
    },
    quickStatusChip: {
        paddingVertical: 5,
        paddingHorizontal: 10,
        borderRadius: 999,
        borderWidth: 1,
        minHeight: 32,
        justifyContent: 'center',
    },

    // Floating Toast Pill
    toastPill: {
        position: 'absolute',
        left: 17,
        right: 17,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 14,
        backgroundColor: '#1d1611',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        zIndex: 60,
    },
    toastMsg: {
        ...GROTESK_FONT.semibold,
        fontSize: 12.5,
        lineHeight: 16,
        color: '#f9f3e8',
        flex: 1,
    },
    toastUndo: {
        ...GROTESK_FONT.bold,
        fontSize: 12.5,
        lineHeight: 16,
        color: '#ecc97f',
    },
});

const touch = ({ pressed }) => ({ opacity: pressed ? 0.68 : 1 });

export const Line = ({ children }) => <View style={[styles.row, styles.wrap]}>{children}</View>;
export const Panel = ({ children, color }) => (
    <View style={[styles.panel, cardShadow(), { backgroundColor: color || PAPER.surface, borderColor: PAPER.cardBorder || PAPER.line }]}>
        {children}
    </View>
);
export const Title = ({ children }) => (
    <Text accessibilityRole="header" style={[styles.title, { color: PAPER.ink }]}>
        {children}
    </Text>
);
export const Note = ({ children }) => (
    <Text selectable style={[styles.note, { color: PAPER.secondary }]}>
        {children}
    </Text>
);

export function Button({ children, onPress, active, danger, disabled, plain }) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !!disabled }}
            onPress={onPress}
            disabled={disabled}
            style={({ pressed }) => [
                styles.button,
                {
                    opacity: disabled ? 0.5 : pressed ? 0.72 : 1,
                    backgroundColor: active ? PAPER.anchor : plain ? 'transparent' : PAPER.inset,
                },
            ]}
        >
            <Text style={[styles.label, { color: active ? PAPER.anchorInk : danger ? PAPER.risk : PAPER.ink }]}>
                {children}
            </Text>
        </Pressable>
    );
}

export function Input({ label, value, change, max = 32 }) {
    return (
        <TextInput
            accessibilityLabel={label}
            placeholder={label}
            placeholderTextColor={PAPER.muted}
            maxLength={max}
            value={value}
            onChangeText={change}
            autoCorrect={false}
            style={[styles.input, { borderColor: PAPER.sepStrong, color: PAPER.ink, backgroundColor: PAPER.surface }]}
        />
    );
}

export function CircleIconButton({ icon, onPress, label, disabled }) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            disabled={disabled}
            hitSlop={4}
            onPress={() => {
                triggerHaptic('light');
                onPress?.();
            }}
            style={({ pressed }) => [
                styles.iconBtn,
                cardShadow(),
                {
                    backgroundColor: pressed ? PAPER.pressed : PAPER.surface,
                    borderColor: PAPER.cardBorder || PAPER.line,
                    opacity: disabled ? 0.45 : 1,
                },
            ]}
        >
            {icon === 'plus' ? (
                <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={PAPER.ink} strokeWidth={2.1} strokeLinecap="round" aria-hidden>
                    <Path d="M12 5v14M5 12h14" />
                </Svg>
            ) : (
                <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={PAPER.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <Path d="M6 11h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2ZM8 11V7a4 4 0 0 1 8 0v4" />
                </Svg>
            )}
        </Pressable>
    );
}

export function PrivacyButton({ onPress }) {
    return <CircleIconButton icon="lock" label="Privacy" onPress={onPress} />;
}

export function CircleSwitcher({ circles, selectedId, onSelect }) {
    if (!circles || circles.length <= 1) return null;
    return (
        <View style={[styles.circleTabs, { borderBottomColor: PAPER.sep }]} accessibilityRole="tablist">
            {circles.map((c) => {
                const active = c.id === selectedId;
                return (
                    <Pressable
                        key={c.id}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                            triggerHaptic('light');
                            onSelect(c.id);
                        }}
                        style={[
                            styles.circleTab,
                            { borderBottomColor: active ? PAPER.ink : 'transparent' },
                        ]}
                    >
                        <Text
                            style={[
                                styles.circleTabText,
                                active ? GROTESK_FONT.bold : GROTESK_FONT.semibold,
                                { color: active ? PAPER.ink : PAPER.muted },
                            ]}
                        >
                            {c.name}{' '}
                            <Text style={[GROTESK_FONT.medium, TABULAR, { opacity: 0.6 }]}>
                                {c.count}
                            </Text>
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

export function Toggle({ label, value, change, first = false }) {
    return (
        <View style={[styles.row, !first && styles.rule, { minHeight: minTouch, borderColor: PAPER.sep, paddingHorizontal: 14, paddingVertical: 8 }]}>
            <Text style={[GROTESK_FONT.semibold, { flex: 1, color: PAPER.ink, fontSize: 13.5, lineHeight: 18 }]}>{label}</Text>
            <Switch
                accessibilityLabel={label}
                value={!!value}
                onValueChange={(next) => {
                    triggerHaptic('light');
                    change(next);
                }}
                trackColor={{ false: PAPER.sepStrong, true: PAPER.safe }}
                thumbColor="#ffffff"
            />
        </View>
    );
}

export function Sharing({ value, set, goals, showCoreToggles = true }) {
    const visible = goals.filter((g) => !(value.hidden || []).includes(g.code));
    const published = value.published || [];
    const all = visible.length > 0 && visible.every((g) => published.includes(g.code));
    return (
        <View style={{ gap: 12 }}>
            {showCoreToggles && (
                <View style={[styles.ledgerCard, { backgroundColor: PAPER.surface, borderColor: PAPER.cardBorder || PAPER.line }]}>
                    {Object.entries(fields).map(([key, label], i) => (
                        <Toggle
                            key={key}
                            first={i === 0}
                            label={label}
                            value={value[key]}
                            change={(v) => set({ ...value, [key]: v })}
                        />
                    ))}
                </View>
            )}

            <Disclosure label={`Subject list · ${visible.filter((g) => published.includes(g.code)).length} shared`}>
                <Note>Share subject names, periods attended, totals and percentages with this circle. New subjects stay private.</Note>
                {visible.length > 0 ? (
                    <View style={[styles.ledgerCard, { backgroundColor: PAPER.surface, borderColor: PAPER.cardBorder || PAPER.line }]}>
                        <Toggle
                            first
                            label="Share all current subjects"
                            value={all}
                            change={(on) => set({ ...value, published: on ? visible.map((g) => g.code) : [] })}
                        />
                        {visible.map((g) => (
                            <Toggle
                                key={g.code}
                                label={g.name || g.code}
                                value={published.includes(g.code)}
                                change={(show) =>
                                    set({
                                        ...value,
                                        published: show
                                            ? [...published, g.code]
                                            : published.filter((code) => code !== g.code),
                                    })
                                }
                            />
                        ))}
                    </View>
                ) : (
                    <Note>No eligible subjects. Sync your college account or unhide a class.</Note>
                )}
            </Disclosure>

            {goals.length > 0 && (
                <Disclosure label="Visible classes">
                    <Note>Turning off a class hides it from both comparisons and your subject list.</Note>
                    <View style={[styles.ledgerCard, { backgroundColor: PAPER.surface, borderColor: PAPER.cardBorder || PAPER.line }]}>
                        {goals.map(({ code, name }, i) => (
                            <Toggle
                                key={code}
                                first={i === 0}
                                label={name || code}
                                value={!(value.hidden || []).includes(code)}
                                change={(show) =>
                                    set({
                                        ...value,
                                        published: published.filter((x) => x !== code),
                                        hidden: show
                                            ? (value.hidden || []).filter((x) => x !== code)
                                            : [...(value.hidden || []), code],
                                    })
                                }
                            />
                        ))}
                    </View>
                </Disclosure>
            )}
        </View>
    );
}

export function Disclosure({ label, children, defaultOpen = false }) {
    const [open, set] = useState(defaultOpen);
    return (
        <View style={[styles.rule, { borderColor: PAPER.sep }]}>
            <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                onPress={() => {
                    triggerHaptic('light');
                    set(!open);
                }}
                style={(s) => [styles.row, touch(s), { minHeight: minTouch }]}
            >
                <Text style={[GROTESK_FONT.semibold, { fontSize: 13.5, color: PAPER.ink, flex: 1 }]}>{label}</Text>
                <Svg aria-hidden width={16} height={16} viewBox="0 0 20 20">
                    <Path
                        d={open ? 'M5 12l5-5 5 5' : 'M5 8l5 5 5-5'}
                        stroke={PAPER.muted}
                        fill="none"
                        strokeWidth={1.8}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </Svg>
            </Pressable>
            {open && <View style={{ gap: 10, paddingBottom: 14 }}>{children}</View>}
        </View>
    );
}

function verdictColor(v) {
    const n = normalizeVerdict(v);
    if (n === 'safe') return PAPER.safe;
    if (n === 'limit') return PAPER.limit;
    if (n === 'risk') return PAPER.risk;
    return PAPER.muted;
}

function ghostColor(v) {
    const n = normalizeVerdict(v);
    if (n === 'safe') return PAPER.safeGhost;
    if (n === 'limit') return PAPER.limitGhost;
    if (n === 'risk') return PAPER.riskGhost;
    return PAPER.inset;
}

function pctColor(v) {
    const n = normalizeVerdict(v);
    if (n === 'risk') return PAPER.risk;
    if (n === 'limit') return PAPER.limit;
    return PAPER.ink;
}

function spineColor(vote) {
    const k = voteKey(vote);
    if (k === 'going') return PAPER.safe;
    if (k === 'skip') return PAPER.skip;
    return PAPER.sepStrong;
}

export function DropMeter({ current, projected, verdict, isMine, myProjected, target = 75 }) {
    const pAfter = barPos(projected ?? current);
    const pNow = barPos(current ?? projected);
    const ghostW = Math.max(pAfter, pNow);
    const tickLeft = `${goalPos(target).toFixed(2)}%`;

    return (
        <View style={styles.dropMeterWrap} importantForAccessibility="no-hide-descendants">
            {!isMine && myProjected != null && (
                <View
                    style={[
                        styles.youCaret,
                        { left: `${barPos(myProjected).toFixed(1)}%`, borderTopColor: PAPER.skip },
                    ]}
                />
            )}
            <View style={[styles.dropTrack, { backgroundColor: PAPER.inset }]}>
                <View
                    style={[
                        styles.dropBar,
                        { width: `${ghostW.toFixed(1)}%`, backgroundColor: ghostColor(verdict) },
                    ]}
                />
                <View
                    style={[
                        styles.dropBar,
                        { width: `${pAfter.toFixed(1)}%`, backgroundColor: verdictColor(verdict) },
                    ]}
                />
                <View style={[styles.dropGoal, { left: tickLeft, backgroundColor: PAPER.ink }]} />
            </View>
        </View>
    );
}

export function Member({ row, myProjected, onPress, first = false, largeText = false }) {
    const displayName = row.mine ? 'You' : row.alias;
    const stale = row.stale || formatStaleAge(row.cachedAt);
    const hasNumbers = row.projected != null || row.current != null;
    const vNorm = normalizeVerdict(row.verdict);
    const statusText = hasNumbers ? statusTag(row) : verdictShort(row.verdict);
    const subBits = [voteWord(row.vote)];
    if (row.note) subBits.push(row.note);
    else if (stale) subBits.push(stale);
    else if (!hasNumbers && vNorm !== 'unknown') subBits.push('Verdict only');

    const a11yLabel = row.mine
        ? `You, ${statusText}. Edit privacy settings`
        : `View ${row.alias}’s subjects`;

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={a11yLabel}
            onPress={() => {
                triggerHaptic('light');
                onPress?.(row);
            }}
            style={({ pressed }) => [
                styles.memberRow,
                !first && styles.rule,
                {
                    borderTopColor: PAPER.sep,
                    backgroundColor: pressed
                        ? PAPER.pressed
                        : row.mine
                            ? PAPER.surfaceWarm
                            : 'transparent',
                },
            ]}
        >
            <View style={styles.r2Grid}>
                <View style={[styles.r2Left, largeText && { minWidth: 88 }]}>
                    <View style={[styles.r2Spine, { backgroundColor: spineColor(row.vote) }]} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <Text
                            style={[styles.memberName, { color: PAPER.ink }]}
                            numberOfLines={largeText ? 2 : 1}
                        >
                            {displayName}
                        </Text>
                        <Text
                            style={[styles.memberStatus, { color: verdictColor(row.verdict) }]}
                            numberOfLines={largeText ? 2 : 1}
                        >
                            {statusText}
                        </Text>
                    </View>
                </View>

                <View style={styles.r2Center}>
                    {hasNumbers ? (
                        <>
                            <DropMeter
                                current={row.current}
                                projected={row.projected}
                                verdict={row.verdict}
                                isMine={!!row.mine}
                                myProjected={myProjected}
                            />
                            <Text
                                style={[styles.memberVoteCaption, { color: PAPER.muted }]}
                                numberOfLines={largeText ? 2 : 1}
                            >
                                {subBits.join(' · ')}
                            </Text>
                        </>
                    ) : (
                        <>
                            <Text style={[GROTESK_FONT.regular, { fontSize: 11, lineHeight: 15, color: PAPER.muted }]}>
                                Numbers private
                            </Text>
                            <Text
                                style={[GROTESK_FONT.regular, { fontSize: 11, lineHeight: 14, color: PAPER.muted, marginTop: 3 }]}
                                numberOfLines={largeText ? 2 : 1}
                            >
                                {subBits.join(' · ')}
                            </Text>
                        </>
                    )}
                </View>

                <View style={[styles.r2Right, largeText && { minWidth: 68 }]}>
                    {row.projected != null ? (
                        <>
                            <Text style={[styles.memberProjPct, { color: pctColor(row.verdict) }]}>
                                {Number(row.projected).toFixed(1)}%
                            </Text>
                            {row.current != null && (
                                <Text style={[styles.memberWasPct, { color: PAPER.muted }]}>
                                    was {Math.round(row.current)}%
                                </Text>
                            )}
                        </>
                    ) : (
                        <Text style={[styles.memberPrivateVerdict, { color: verdictColor(row.verdict) }]}>
                            {verdictShort(row.verdict)}
                        </Text>
                    )}
                </View>
            </View>
        </Pressable>
    );
}

export function PollDock({
    vote,
    onVote,
    eventLabel = '',
    disabled,
    supportsNotes = false,
    note = '',
    onSelectNote,
    bottomPadding = 10,
}) {
    const [noteOpen, setNoteOpen] = useState(false);
    const currentVote = vote || 'Undecided';
    const options = [
        ['Attending', 'Class'],
        ['In', 'Skip'],
        ['Undecided', 'Unsure'],
    ];

    const stateColor =
        currentVote === 'Attending'
            ? PAPER.safe
            : currentVote === 'In'
                ? PAPER.skip
                : PAPER.muted;

    return (
        <View
            style={[
                styles.pollDockOuter,
                {
                    backgroundColor: PAPER.canvas,
                    paddingBottom: bottomPadding,
                },
            ]}
        >
            <View
                style={[
                    styles.pollDockCard,
                    PAPER.isDark ? null : SHADOWS.medium,
                    {
                        backgroundColor: PAPER.surface,
                        borderColor: PAPER.cardBorder || PAPER.line,
                    },
                ]}
            >
                <View style={styles.pollDockHeader}>
                    <Text style={[styles.pollDockHeading, { color: PAPER.muted }]} numberOfLines={1}>
                        Your vote{eventLabel ? ` · ${eventLabel}` : ''}
                    </Text>
                    <Text style={[styles.pollDockState, { color: stateColor }]}>
                        {voteWord(currentVote)}
                    </Text>
                </View>

                <View style={styles.dockRow}>
                    <View style={[styles.voteTrack, { backgroundColor: PAPER.inset }]}>
                        {options.map(([val, lbl]) => {
                            const selected = currentVote === val;
                            let bg = 'transparent';
                            let fg = PAPER.muted;
                            let dotCol =
                                val === 'Attending'
                                    ? PAPER.safe
                                    : val === 'In'
                                        ? PAPER.skip
                                        : PAPER.sepStrong;

                            if (selected) {
                                if (val === 'Attending') {
                                    bg = PAPER.safe;
                                    fg = PAPER.isDark ? '#052016' : '#ffffff';
                                } else if (val === 'In') {
                                    bg = PAPER.skip;
                                    fg = PAPER.skipInk;
                                } else {
                                    bg = PAPER.anchor;
                                    fg = PAPER.anchorInk;
                                }
                            }
                            return (
                                <Pressable
                                    key={val}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Vote ${lbl}`}
                                    accessibilityState={{ selected, disabled: !!disabled }}
                                    disabled={disabled}
                                    onPress={() => {
                                        triggerHaptic('light');
                                        onVote?.(val);
                                    }}
                                    style={({ pressed }) => [
                                        styles.voteBtn,
                                        {
                                            backgroundColor: bg,
                                            opacity: disabled ? 0.55 : pressed ? 0.84 : 1,
                                        },
                                    ]}
                                >
                                    {selected ? (
                                        <Svg
                                            width={12}
                                            height={12}
                                            viewBox="0 0 16 16"
                                            fill="none"
                                            stroke={fg}
                                            strokeWidth={2.2}
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            aria-hidden
                                        >
                                            {val === 'Attending' ? (
                                                <Path d="M3.5 8.5l3 3 6-6.5" />
                                            ) : val === 'In' ? (
                                                <Path d="M4 8h8M9 4.5L12.5 8 9 11.5" />
                                            ) : (
                                                <Path d="M4.5 8h7" />
                                            )}
                                        </Svg>
                                    ) : (
                                        <View style={[styles.voteBtnDot, { backgroundColor: dotCol }]} />
                                    )}
                                    <Text
                                        style={[
                                            styles.voteBtnText,
                                            selected ? GROTESK_FONT.bold : GROTESK_FONT.semibold,
                                            { color: fg },
                                        ]}
                                    >
                                        {lbl}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>

                    {supportsNotes && (
                        <Pressable
                            accessibilityRole="button"
                            accessibilityState={{ expanded: noteOpen }}
                            onPress={() => {
                                triggerHaptic('light');
                                setNoteOpen((o) => !o);
                            }}
                            style={[
                                styles.noteTrigger,
                                {
                                    borderColor: note ? PAPER.skip : PAPER.sepStrong,
                                    backgroundColor: note ? PAPER.skipBg : PAPER.surface,
                                },
                            ]}
                        >
                            <Text
                                numberOfLines={1}
                                style={[
                                    GROTESK_FONT.semibold,
                                    { fontSize: 11.5, color: note ? PAPER.skip : PAPER.ink },
                                ]}
                            >
                                {note || '+ Note'}
                            </Text>
                        </Pressable>
                    )}
                </View>

                {supportsNotes && noteOpen && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
                        {QUICK_NOTES.map((s) => {
                            const active = note === s;
                            return (
                                <Pressable
                                    key={s}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: active }}
                                    onPress={() => {
                                        triggerHaptic('light');
                                        onSelectNote?.(active ? '' : s);
                                        setNoteOpen(false);
                                    }}
                                    style={[
                                        styles.quickStatusChip,
                                        {
                                            borderColor: active ? PAPER.skip : PAPER.sep,
                                            backgroundColor: active ? PAPER.skipBg : PAPER.surface,
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            GROTESK_FONT.semibold,
                                            { fontSize: 11, color: active ? PAPER.skip : PAPER.muted },
                                        ]}
                                    >
                                        {s}
                                    </Text>
                                </Pressable>
                            );
                        })}
                        {!!note && (
                            <Pressable
                                accessibilityRole="button"
                                onPress={() => {
                                    triggerHaptic('light');
                                    onSelectNote?.('');
                                    setNoteOpen(false);
                                }}
                                style={[styles.quickStatusChip, { borderColor: PAPER.sep, backgroundColor: PAPER.surface }]}
                            >
                                <Text style={[GROTESK_FONT.semibold, { fontSize: 11, color: PAPER.muted }]}>Clear</Text>
                            </Pressable>
                        )}
                    </ScrollView>
                )}
            </View>
        </View>
    );
}

export function ToastPill({ message, onUndo, bottomOffset = 78 }) {
    if (!message) return null;
    return (
        <View
            accessibilityLiveRegion="polite"
            style={[styles.toastPill, SHADOWS.large, { bottom: bottomOffset }]}
        >
            <Text style={styles.toastMsg} numberOfLines={1}>{message}</Text>
            {onUndo && (
                <Pressable accessibilityRole="button" onPress={onUndo} hitSlop={8}>
                    <Text style={styles.toastUndo}>Undo</Text>
                </Pressable>
            )}
        </View>
    );
}

function summarizeHero(rows, totalCount) {
    const incomplete =
        !rows.length ||
        rows.length !== totalCount ||
        rows.some((r) => !['attend', 'risk', 'limit', 'safe'].includes(r.verdict));

    const risk = rows.filter((r) => normalizeVerdict(r.verdict) === 'risk');
    const limit = rows.filter((r) => normalizeVerdict(r.verdict) === 'limit');
    const going = rows.filter((r) => r.vote === 'Attending').length;
    const skip = rows.filter((r) => r.vote === 'In').length;
    const unsure = rows.length - going - skip;

    const allSafe = !incomplete && risk.length === 0 && limit.length === 0 && rows.length > 0;

    let lead = '';
    let em = '';
    let sub = '';

    if (incomplete) {
        lead = 'Missing ';
        em = 'attendance';
        sub = 'Some results are private or out of date.';
    } else if (totalCount === 1) {
        lead = 'Your ';
        em = 'projection';
        sub = risk.length
            ? 'You need this one to stay above 75%.'
            : limit.length
                ? 'You land right on the 75% line.'
                : 'You stay comfortably above 75%.';
    } else if (allSafe) {
        lead = `All ${rows.length} `;
        em = 'safe';
        sub = 'Everyone stays comfortably clear — good day for a breather.';
    } else if (risk.length === rows.length) {
        lead = 'Everyone ';
        em = 'must go';
        sub = 'No one has spare buffer for this class right now.';
    } else if (risk.length > 0) {
        lead = `${risk.length} `;
        em = 'must go';
        const names = risk.slice(0, 2).map((r) => (r.mine ? 'You' : r.alias)).join(' & ');
        const extra = risk.length > 2 ? ` +${risk.length - 2}` : '';
        const verb = risk.length === 1 && !risk[0].mine ? 'needs' : 'need';
        sub = `${names}${extra} ${verb} this one to stay above 75%.`;
    } else {
        lead = `${limit.length} `;
        em = 'at 75%';
        const names = limit.slice(0, 2).map((r) => (r.mine ? 'You' : r.alias)).join(' & ');
        const verb = limit.length === 1 && !limit[0].mine ? 'lands' : 'land';
        sub = `${names} ${verb} right on the 75% line.`;
    }

    return { incomplete, allSafe, risk: risk.length, limit: limit.length, going, skip, unsure, lead, em, sub };
}

function eventMetaText(event) {
    if (!event) return '';
    if (event.time) return `${event.label || event.code} · ${event.time}`;
    const units = event.units || 1;
    const label = event.label || event.code;
    const dateBit = event.date ? shortDate(event.date) : '';
    return [label, event.start || dateBit, `${units}h`].filter(Boolean).join(' · ');
}

function eventChipLabel(event, allEvents) {
    if (event.label) return event.label;
    const sameCode = allEvents.filter((e) => e.code === event.code);
    if (sameCode.length > 1 && event.date) {
        return `${event.code} · ${shortDate(event.date)}`;
    }
    return event.code;
}

export function Comparison({ data, choose, onOpenMember, onOpenPrivacy, sync, eventVerdicts }) {
    const [sort, setSort] = useState('risk');
    const { fontScale } = useWindowDimensions();
    const largeText = fontScale >= 1.3;

    const events = data.events || [];
    const event = events.find((e) => e.id === data.event) || events[0];
    const rows = data.rows || [];
    const sum = useMemo(() => summarizeHero(rows, data.count), [rows, data.count]);
    const myRow = rows.find((r) => r.mine);
    const myProjected = myRow?.projected ?? null;

    const sortedRows = useMemo(() => {
        const copy = [...rows];
        if (sort === 'risk') {
            const rank = { risk: 0, limit: 1, safe: 2, unknown: 3 };
            return copy.sort((a, b) => {
                const ra = rank[normalizeVerdict(a.verdict)];
                const rb = rank[normalizeVerdict(b.verdict)];
                if (ra !== rb) return ra - rb;
                return (a.projected ?? 999) - (b.projected ?? 999);
            });
        }
        if (sort === 'vote') {
            const vRank = { Attending: 0, In: 1, Undecided: 2 };
            return copy.sort((a, b) => (vRank[a.vote] ?? 2) - (vRank[b.vote] ?? 2));
        }
        return copy.sort((a, b) => {
            const sa = normalizeVerdict(a.verdict) === 'safe' ? 0 : 1;
            const sb = normalizeVerdict(b.verdict) === 'safe' ? 0 : 1;
            if (sa !== sb) return sa - sb;
            return (b.projected ?? -1) - (a.projected ?? -1);
        });
    }, [rows, sort]);

    const cycleSort = () => {
        triggerHaptic('light');
        setSort((prev) => SORT_ORDER[(SORT_ORDER.indexOf(prev) + 1) % SORT_ORDER.length]);
    };

    const isCurrentBest = !!(event?.best || (sum.allSafe && rows.length > 1));

    const chipDotColor = (e) => {
        if (e.id === data.event) {
            if (sum.risk > 0) return PAPER.risk;
            if (sum.limit > 0) return PAPER.limit;
            if (sum.allSafe) return PAPER.safe;
            return PAPER.sepStrong;
        }
        const ev = eventVerdicts?.[e.id] || e.verdict;
        if (ev) return verdictColor(ev);
        if (e.best || e.id === data.next) return PAPER.safe;
        return PAPER.sepStrong;
    };

    return (
        <View style={{ gap: 13 }}>
            {!event ? (
                <>
                    <Panel>
                        <Title>No confirmed classes yet</Title>
                        <Note>Each member needs a synced timetable and a matching class. Hidden subjects stay private.</Note>
                        {sync && <Button onPress={sync}>Sync college data</Button>}
                    </Panel>
                    {sortedRows.length > 0 && (
                        <View
                            style={[
                                styles.ledgerCard,
                                cardShadow(),
                                { backgroundColor: PAPER.surface, borderColor: PAPER.cardBorder || PAPER.line },
                            ]}
                        >
                            {sortedRows.map((row, idx) => (
                                <Member
                                    key={row.id}
                                    row={row}
                                    first={idx === 0}
                                    myProjected={myProjected}
                                    largeText={largeText}
                                    onPress={(r) => {
                                        if (r.mine) onOpenPrivacy?.();
                                        else onOpenMember?.(r.id);
                                    }}
                                />
                            ))}
                        </View>
                    )}
                </>
            ) : (
                <>
                    {/* Horizontal event chips rail */}
                    {events.length > 0 && (
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            style={styles.chipRail}
                            contentContainerStyle={styles.chipRailContent}
                        >
                            {events.map((item) => {
                                const selected = item.id === event.id;
                                const isBest = !!(item.best || (selected && isCurrentBest) || (!selected && item.id === data.next));
                                return (
                                    <Pressable
                                        key={item.id}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected }}
                                        hitSlop={{ top: 6, bottom: 6 }}
                                        onPress={() => {
                                            triggerHaptic('light');
                                            choose?.(item.id);
                                        }}
                                        style={({ pressed }) => [
                                            styles.classChip,
                                            {
                                                backgroundColor: selected
                                                    ? PAPER.anchor
                                                    : isBest
                                                        ? PAPER.bestBg
                                                        : PAPER.surface,
                                                borderColor: selected
                                                    ? (PAPER.isDark ? PAPER.anchorRing : PAPER.anchor)
                                                    : isBest
                                                        ? (PAPER.isDark ? 'rgba(241,207,135,0.22)' : 'rgba(111,72,0,0.20)')
                                                        : PAPER.sep,
                                                opacity: pressed ? 0.78 : 1,
                                            },
                                        ]}
                                    >
                                        <View style={[styles.statusDot, { backgroundColor: chipDotColor(item) }]} />
                                        <Text
                                            style={[
                                                styles.classChipText,
                                                {
                                                    color: selected
                                                        ? PAPER.anchorInk
                                                        : isBest
                                                            ? PAPER.bestInk
                                                            : PAPER.muted,
                                                },
                                            ]}
                                        >
                                            {eventChipLabel(item, events)}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </ScrollView>
                    )}

                    {/* Paper Tonal Hero Card */}
                    <View
                        accessibilityLiveRegion="polite"
                        style={[
                            styles.hero,
                            cardShadow(),
                            { backgroundColor: PAPER.surface, borderColor: PAPER.cardBorder || PAPER.line },
                        ]}
                    >
                        <View style={styles.heroMeta}>
                            <Text style={[styles.heroMetaText, { color: PAPER.muted }]}>
                                {eventMetaText(event)}
                            </Text>
                            {isCurrentBest && (
                                <View style={styles.bestMark}>
                                    <Svg width={12} height={12} viewBox="0 0 16 16" fill={PAPER.safe} aria-hidden>
                                        <Path d="M8 1l1.7 4.8L14.5 7.5 9.7 9.2 8 14 6.3 9.2 1.5 7.5 6.3 5.8z" />
                                    </Svg>
                                    <Text style={[styles.bestMarkText, { color: PAPER.safe }]}>Best skip</Text>
                                </View>
                            )}
                        </View>

                        <Text style={[styles.verdict, { color: PAPER.ink }]}>
                            {sum.lead}
                            <Text style={styles.verdictEm}>{sum.em}</Text>
                        </Text>

                        <Text style={[styles.heroSub, { color: PAPER.muted }]}>{sum.sub}</Text>

                        {rows.length > 0 && (
                            <>
                                <View style={styles.splitBar} accessibilityLabel="Vote split">
                                    {sum.going > 0 && (
                                        <View style={[styles.splitSeg, { flex: sum.going, backgroundColor: PAPER.safe }]} />
                                    )}
                                    {sum.skip > 0 && (
                                        <View style={[styles.splitSeg, { flex: sum.skip, backgroundColor: PAPER.skip }]} />
                                    )}
                                    {sum.unsure > 0 && (
                                        <View style={[styles.splitSeg, { flex: sum.unsure, backgroundColor: PAPER.sepStrong }]} />
                                    )}
                                </View>

                                <View style={styles.splitSummary}>
                                    <View style={styles.legItem}>
                                        <View style={[styles.statusDot, { backgroundColor: PAPER.safe }]} />
                                        <Text style={[styles.legText, { color: PAPER.muted }]}>{sum.going} class</Text>
                                    </View>
                                    <View style={styles.legItem}>
                                        <View style={[styles.statusDot, { backgroundColor: PAPER.skip }]} />
                                        <Text style={[styles.legText, { color: PAPER.muted }]}>{sum.skip} skip</Text>
                                    </View>
                                    <View style={styles.legItem}>
                                        <View style={[styles.statusDot, { backgroundColor: PAPER.sepStrong }]} />
                                        <Text style={[styles.legText, { color: PAPER.muted }]}>{sum.unsure} unsure</Text>
                                    </View>
                                </View>
                            </>
                        )}
                    </View>

                    {/* Meter Legend + Sort Cycle */}
                    <View style={styles.listBar}>
                        <View style={styles.keyLegend}>
                            <View style={styles.legendItem}>
                                <View style={[styles.legendTick, { backgroundColor: PAPER.ink }]} />
                                <Text style={[styles.legendText, TABULAR, { color: PAPER.muted }]}>75%</Text>
                            </View>
                            <View style={styles.legendItem}>
                                <View style={[styles.legendCaret, { borderTopColor: PAPER.skip }]} />
                                <Text style={[styles.legendText, { color: PAPER.muted }]}>You</Text>
                            </View>
                            <Text style={[styles.legendText, { color: PAPER.muted }]}>faded = now</Text>
                        </View>

                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Cycle sort order"
                            hitSlop={8}
                            onPress={cycleSort}
                            style={styles.sortCycleBtn}
                        >
                            <Text style={[styles.sortCycleText, { color: PAPER.ink }]}>
                                Sort: {SORT_LABELS[sort]} ↕
                            </Text>
                        </Pressable>
                    </View>

                    {/* Balanced 3-Column Member Register */}
                    <View
                        style={[
                            styles.ledgerCard,
                            cardShadow(),
                            { backgroundColor: PAPER.surface, borderColor: PAPER.cardBorder || PAPER.line },
                        ]}
                    >
                        {sortedRows.map((row, idx) => (
                            <Member
                                key={row.id}
                                row={row}
                                first={idx === 0}
                                myProjected={myProjected}
                                largeText={largeText}
                                onPress={(r) => {
                                    if (r.mine) onOpenPrivacy?.();
                                    else onOpenMember?.(r.id);
                                }}
                            />
                        ))}
                    </View>

                    {sum.incomplete && (
                        <View style={{ gap: 10 }}>
                            <Note>Each member needs a synced timetable and a matching class. Hidden subjects stay private.</Note>
                            {sync && <Button onPress={sync}>Sync college data</Button>}
                        </View>
                    )}

                    <View>
                        {data.ranges?.length > 0 && (
                            <Disclosure label="Compare class days">
                                <Note>Only confirmed classes on your timetable count. Friends may have other classes.</Note>
                                {data.ranges.map((r) => (
                                    <View key={r.dates.join()} style={styles.row}>
                                        <Text style={[GROTESK_FONT.medium, { color: PAPER.ink, flex: 1, fontSize: 13 }]}>
                                            {r.dates.map(shortDate).join(' + ')} · {r.classes} {r.classes === 1 ? 'class' : 'classes'}
                                        </Text>
                                        <Text style={[GROTESK_FONT.semibold, { color: verdictColor(r.verdict), fontSize: 13 }]}>
                                            {verdicts[r.verdict] || verdicts.unknown}
                                        </Text>
                                    </View>
                                ))}
                            </Disclosure>
                        )}
                        <Disclosure label="How we calculate this">
                            <Note>
                                Each person has their own attendance goal. Votes leave attendance unchanged. Earlier unmarked periods count as missed. Confirm cancellations with your class. Times are in IST.
                            </Note>
                        </Disclosure>
                    </View>
                </>
            )}
        </View>
    );
}
