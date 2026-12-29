import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    BackHandler,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PAPER, TABULAR, DISPLAY_FONT, GROTESK_FONT, SHADOWS } from '../../theme/theme';
import { usePaperTopPadding } from '../common/PaperWash';
import TabScrollView from '../common/TabScrollView';
import { triggerHaptic } from '../../utils/haptics';
import {
    barPos,
    goalPos,
    fmtPct,
    verdictOfPct,
    normalizeVerdict,
    skipBuffer,
    voteWord,
    formatStaleAge,
    compareDecision,
} from '../../utils/circleMath';
import { Button, Panel, Title, ToastPill } from './CircleViews';

// Retained as a safe no-op export so legacy imports never break; Friends Compare
// now opens directly when tapping any member row in Circles (no Friends -> All feed).
export function Friends() {
    return null;
}

const cardShadow = () => (PAPER.isDark ? {} : SHADOWS.small);

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    content: {
        paddingHorizontal: 17,
        gap: 13,
        width: '100%',
        maxWidth: 600,
        alignSelf: 'center',
    },
    topBarRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    backPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingVertical: 6,
        paddingLeft: 9,
        paddingRight: 13,
        minHeight: 36,
        borderRadius: 999,
        borderWidth: 1,
        alignSelf: 'flex-start',
    },
    backPillText: {
        ...GROTESK_FONT.semibold,
        fontSize: 13,
        lineHeight: 16,
    },
    title: {
        ...DISPLAY_FONT.semibold,
        fontSize: 32,
        lineHeight: 34,
        letterSpacing: -0.8,
        marginTop: 6,
    },
    voteStatusPill: {
        paddingVertical: 5,
        paddingHorizontal: 10,
        borderRadius: 999,
        borderWidth: 1,
    },
    voteStatus: {
        ...GROTESK_FONT.semibold,
        fontSize: 11.5,
        lineHeight: 15,
    },

    // Horizontal peer switcher
    chipRail: {
        marginHorizontal: -17,
    },
    chipRailContent: {
        paddingHorizontal: 17,
        gap: 6,
        alignItems: 'center',
    },
    peerChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 7,
        paddingHorizontal: 13,
        borderRadius: 999,
        borderWidth: 1,
        minHeight: 36,
    },
    peerChipText: {
        ...GROTESK_FONT.semibold,
        fontSize: 12.5,
        lineHeight: 16,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 999,
        flexShrink: 0,
    },

    // Paired Paper Tonal hero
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
    heroPair: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginTop: 6,
    },
    heroStat: {
        flex: 1,
        gap: 3,
    },
    heroStatRight: {
        alignItems: 'flex-end',
    },
    heroNum: {
        ...DISPLAY_FONT.semibold,
        ...TABULAR,
        fontSize: 33,
        lineHeight: 35,
        letterSpacing: -0.8,
    },
    heroDivider: {
        width: 1,
        height: 38,
        opacity: 0.16,
    },
    heroGapLine: {
        marginTop: 13,
        paddingTop: 10,
        borderTopWidth: StyleSheet.hairlineWidth,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    heroVerdict: {
        ...DISPLAY_FONT.semibold,
        fontSize: 25,
        lineHeight: 28,
        letterSpacing: -0.5,
    },
    heroVerdictEm: {
        ...DISPLAY_FONT.italic,
    },
    heroBtn: {
        alignSelf: 'flex-start',
        borderWidth: 1,
        borderRadius: 999,
        paddingVertical: 8,
        paddingHorizontal: 14,
        minHeight: Platform.OS === 'android' ? 44 : 38,
        justifyContent: 'center',
        marginTop: 14,
    },
    heroBtnText: {
        ...GROTESK_FONT.semibold,
        fontSize: 12.5,
        lineHeight: 16,
    },

    // Legend bar
    legendBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 2,
        paddingTop: 2,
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

    // Subject comparison ledger card
    card: {
        borderRadius: 16,
        borderWidth: 1,
        overflow: 'hidden',
    },
    subjRow: {
        paddingVertical: 13,
        paddingHorizontal: 14,
        gap: 8,
    },
    subjRule: {
        borderTopWidth: StyleSheet.hairlineWidth,
    },
    subjHead: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    subjTitleWrap: {
        flex: 1,
        minWidth: 0,
    },
    subjCode: {
        ...GROTESK_FONT.bold,
        fontSize: 13.5,
        lineHeight: 18,
    },
    cmpBadge: {
        paddingVertical: 3,
        paddingHorizontal: 9,
        borderRadius: 999,
        flexShrink: 0,
    },
    cmpBadgeText: {
        ...GROTESK_FONT.bold,
        fontSize: 11,
        lineHeight: 14,
    },
    cmpGrid: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    cmpWho: {
        width: 48,
        fontSize: 11,
        lineHeight: 14,
    },
    cmpTrack: {
        flex: 1,
        height: 6,
        borderRadius: 999,
        position: 'relative',
        overflow: 'visible',
    },
    cmpFill: {
        height: '100%',
        borderRadius: 999,
    },
    cmpGoal: {
        position: 'absolute',
        top: -3,
        bottom: -3,
        width: 1.5,
        borderRadius: 1,
        opacity: 0.5,
    },
    cmpPct: {
        ...GROTESK_FONT.bold,
        ...TABULAR,
        width: 54,
        textAlign: 'right',
        fontSize: 12,
        lineHeight: 16,
    },
    cmpMetaLine: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    cmpMetaText: {
        ...GROTESK_FONT.regular,
        ...TABULAR,
        fontSize: 11,
        lineHeight: 15,
        flex: 1,
    },
    cmpDiffText: {
        ...GROTESK_FONT.semibold,
        ...TABULAR,
        fontSize: 11,
        lineHeight: 15,
    },

    // Flat inline hidden subject row (ZERO nested card box!)
    hiddenRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        paddingTop: 2,
    },
    hiddenText: {
        ...GROTESK_FONT.regular,
        ...TABULAR,
        fontSize: 11.5,
        lineHeight: 15,
        flex: 1,
    },
    unhideBtn: {
        paddingVertical: 4,
        minHeight: Platform.OS === 'android' ? 40 : 32,
        justifyContent: 'center',
        flexShrink: 0,
    },
    unhideText: {
        ...GROTESK_FONT.bold,
        fontSize: 11.5,
        lineHeight: 15,
        textDecorationLine: 'underline',
    },
});

function dotColor(verdict) {
    const v = normalizeVerdict(verdict);
    if (v === 'safe') return PAPER.safe;
    if (v === 'limit') return PAPER.limit;
    if (v === 'risk') return PAPER.risk;
    return PAPER.sepStrong;
}

function pctTone(verdict) {
    const v = normalizeVerdict(verdict);
    if (v === 'risk') return PAPER.risk;
    if (v === 'limit') return PAPER.limit;
    return PAPER.ink;
}

function badgePalette(tone) {
    if (tone === 'both-safe') return { bg: PAPER.safeBg, fg: PAPER.safe };
    if (tone === 'one-safe') return { bg: PAPER.skipBg, fg: PAPER.skip };
    if (tone === 'edge') return { bg: PAPER.limitBg, fg: PAPER.limit };
    return { bg: PAPER.riskBg, fg: PAPER.risk };
}

function normalizeMySubjects(mySubjects, defaultTarget = 75) {
    const map = {};
    if (!Array.isArray(mySubjects)) return map;
    for (const s of mySubjects) {
        if (!s?.code) continue;
        const attended = Number(s.attended ?? s.initialAttended ?? 0);
        const delivered = Number(s.delivered ?? s.initialTotal ?? 0);
        const target = Number(s.target || defaultTarget || 75);
        map[s.code] = { code: s.code, name: s.name || s.code, attended, delivered, target };
    }
    return map;
}

function CompareContent({
    member,
    result,
    myMap,
    sharedCodes,
    defaultTarget,
    eventLabel,
    nextPeer,
    onSelectPeer,
    onUnhideSubject,
    unhidingCode,
}) {
    const subjects = result.subjects || [];
    const stale = member.stale || formatStaleAge(result.cachedAt);

    const friendOverall = useMemo(() => {
        if (!subjects.length) return null;
        const a = subjects.reduce((acc, s) => acc + (s.attended || 0), 0);
        const d = subjects.reduce((acc, s) => acc + (s.delivered || 0), 0);
        return d > 0 ? { pct: fmtPct(a, d), a, d } : null;
    }, [subjects]);

    const myOverall = useMemo(() => {
        const vals = Object.values(myMap).filter((s) => s.delivered > 0);
        if (!vals.length) return null;
        const a = vals.reduce((acc, s) => acc + s.attended, 0);
        const d = vals.reduce((acc, s) => acc + s.delivered, 0);
        return d > 0 ? { pct: fmtPct(a, d), a, d } : null;
    }, [myMap]);

    const sharedSkips = useMemo(() => {
        return subjects
            .filter((s) => {
                const mine = myMap[s.code];
                if (!mine || !sharedCodes.has(s.code)) return false;
                const t = mine.target || defaultTarget;
                return (
                    fmtPct(s.attended, s.delivered + 1) > t + 0.05 &&
                    fmtPct(mine.attended, mine.delivered + 1) > t + 0.05
                );
            })
            .map((s) => s.code);
    }, [subjects, myMap, sharedCodes, defaultTarget]);

    if (!subjects.length) {
        return (
            <View
                style={[
                    styles.hero,
                    cardShadow(),
                    { backgroundColor: PAPER.surface, borderColor: PAPER.cardBorder || PAPER.line },
                ]}
            >
                <Text style={[styles.heroVerdict, { color: PAPER.ink }]}>
                    Subjects kept <Text style={styles.heroVerdictEm}>private</Text>
                </Text>
                <Text style={[GROTESK_FONT.regular, { fontSize: 12, lineHeight: 18, color: PAPER.muted, marginTop: 6 }]}>
                    {member.alias} shares daily verdicts only ({voteWord(member.vote)}
                    {eventLabel ? ` for ${eventLabel}` : ''}). Subject percentages stay hidden until they share them.
                </Text>
                {nextPeer && onSelectPeer && (
                    <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                            triggerHaptic('light');
                            onSelectPeer(nextPeer.id);
                        }}
                        style={({ pressed }) => [
                            styles.heroBtn,
                            { borderColor: PAPER.sepStrong, opacity: pressed ? 0.72 : 1 },
                        ]}
                    >
                        <Text style={[styles.heroBtnText, { color: PAPER.ink }]}>
                            Next: {nextPeer.alias} →
                        </Text>
                    </Pressable>
                )}
            </View>
        );
    }

    const gap = friendOverall && myOverall ? friendOverall.pct - myOverall.pct : null;
    const goalLeft = `${goalPos(defaultTarget).toFixed(2)}%`;

    return (
        <>
            {/* Paired Paper Tonal Hero */}
            <View
                style={[
                    styles.hero,
                    cardShadow(),
                    { backgroundColor: PAPER.surface, borderColor: PAPER.cardBorder || PAPER.line },
                ]}
            >
                <View style={styles.heroMeta}>
                    <Text style={[styles.heroMetaText, { color: PAPER.muted }]}>
                        {subjects.length} shared {subjects.length === 1 ? 'subject' : 'subjects'} · {stale || 'Live'}
                    </Text>
                    {gap != null && (
                        <Text style={[GROTESK_FONT.bold, TABULAR, { fontSize: 12, lineHeight: 16, color: PAPER.safe }]}>
                            {gap >= 0 ? `+${gap.toFixed(1)}% ahead` : `−${Math.abs(gap).toFixed(1)}% behind`}
                        </Text>
                    )}
                </View>

                <View style={styles.heroPair}>
                    <View style={styles.heroStat}>
                        <Text style={[styles.heroNum, { color: PAPER.ink }]}>
                            {friendOverall ? `${friendOverall.pct.toFixed(1)}%` : '—'}
                        </Text>
                        <Text style={[GROTESK_FONT.regular, { fontSize: 11, color: PAPER.muted }]}>{member.alias}</Text>
                    </View>
                    <View style={[styles.heroDivider, { backgroundColor: PAPER.ink }]} />
                    <View style={[styles.heroStat, styles.heroStatRight]}>
                        <Text style={[styles.heroNum, { color: PAPER.ink }]}>
                            {myOverall ? `${myOverall.pct.toFixed(1)}%` : '—'}
                        </Text>
                        <Text style={[GROTESK_FONT.regular, { fontSize: 11, color: PAPER.muted }]}>You</Text>
                    </View>
                </View>

                <View style={[styles.heroGapLine, { borderTopColor: PAPER.sep }]}>
                    <Text
                        style={[GROTESK_FONT.semibold, { fontSize: 12, lineHeight: 16, color: PAPER.ink, flex: 1 }]}
                        numberOfLines={2}
                    >
                        {sharedSkips.length
                            ? `${sharedSkips.length} shared skip${sharedSkips.length > 1 ? 's' : ''}: ${sharedSkips.join(', ')}`
                            : 'No shared skips right now'}
                    </Text>
                    <Text style={[GROTESK_FONT.regular, TABULAR, { fontSize: 11, color: PAPER.muted }]}>60–95%</Text>
                </View>
            </View>

            {/* Legend */}
            <View style={styles.legendBar}>
                <View style={styles.legendItem}>
                    <View style={[styles.dot, { backgroundColor: PAPER.safe }]} />
                    <Text style={[styles.legendText, { color: PAPER.muted }]}>{member.alias}</Text>
                </View>
                <View style={styles.legendItem}>
                    <View style={[styles.dot, { backgroundColor: PAPER.skip }]} />
                    <Text style={[styles.legendText, { color: PAPER.muted }]}>You</Text>
                </View>
                <View style={styles.legendItem}>
                    <View style={[styles.legendTick, { backgroundColor: PAPER.ink }]} />
                    <Text style={[styles.legendText, TABULAR, { color: PAPER.muted }]}>{defaultTarget}%</Text>
                </View>
            </View>

            {/* Subject Comparison Card */}
            <View
                style={[
                    styles.card,
                    cardShadow(),
                    { backgroundColor: PAPER.surface, borderColor: PAPER.cardBorder || PAPER.line },
                ]}
            >
                {subjects.map((s, idx) => {
                    const mine = myMap[s.code];
                    const target = mine?.target || defaultTarget;
                    const fp = fmtPct(s.attended, s.delivered);
                    const fv = verdictOfPct(fp, target);
                    const fBuf = skipBuffer(s.attended, s.delivered, target);
                    const isShared = !!(mine && sharedCodes.has(s.code));
                    const mp = mine ? fmtPct(mine.attended, mine.delivered) : null;
                    const mBuf = mine ? skipBuffer(mine.attended, mine.delivered, target) : null;
                    const badge = compareDecision(fBuf, mBuf, member.alias, fv, isShared);
                    const bColors = badgePalette(badge.tone);
                    const rowGoalLeft = `${goalPos(target).toFixed(2)}%`;

                    return (
                        <View
                            key={s.code}
                            style={[
                                styles.subjRow,
                                idx > 0 && styles.subjRule,
                                { borderTopColor: PAPER.sep },
                            ]}
                        >
                            <View style={styles.subjHead}>
                                <View style={styles.subjTitleWrap}>
                                    <Text style={[styles.subjCode, { color: PAPER.ink }]} numberOfLines={1}>
                                        {s.code}
                                    </Text>
                                </View>
                                <View style={[styles.cmpBadge, { backgroundColor: bColors.bg }]}>
                                    <Text style={[styles.cmpBadgeText, { color: bColors.fg }]}>{badge.label}</Text>
                                </View>
                            </View>

                            {/* Friend bar */}
                            <View style={styles.cmpGrid}>
                                <Text
                                    style={[styles.cmpWho, GROTESK_FONT.semibold, { color: PAPER.muted }]}
                                    numberOfLines={1}
                                >
                                    {member.alias}
                                </Text>
                                <View style={[styles.cmpTrack, { backgroundColor: PAPER.inset }]}>
                                    <View
                                        style={[
                                            styles.cmpFill,
                                            { width: `${barPos(fp).toFixed(1)}%`, backgroundColor: dotColor(fv) },
                                        ]}
                                    />
                                    <View style={[styles.cmpGoal, { left: rowGoalLeft, backgroundColor: PAPER.ink }]} />
                                </View>
                                <Text style={[styles.cmpPct, { color: pctTone(fv) }]}>{fp.toFixed(1)}%</Text>
                            </View>

                            {isShared && mp != null ? (
                                <>
                                    {/* You bar (Prussian blue) */}
                                    <View style={styles.cmpGrid}>
                                        <Text style={[styles.cmpWho, GROTESK_FONT.bold, { color: PAPER.skip }]}>
                                            You
                                        </Text>
                                        <View style={[styles.cmpTrack, { backgroundColor: PAPER.inset }]}>
                                            <View
                                                style={[
                                                    styles.cmpFill,
                                                    { width: `${barPos(mp).toFixed(1)}%`, backgroundColor: PAPER.skip },
                                                ]}
                                            />
                                            <View style={[styles.cmpGoal, { left: rowGoalLeft, backgroundColor: PAPER.ink }]} />
                                        </View>
                                        <Text style={[styles.cmpPct, { color: PAPER.ink }]}>{mp.toFixed(1)}%</Text>
                                    </View>

                                    <View style={styles.cmpMetaLine}>
                                        <Text style={[styles.cmpMetaText, { color: PAPER.muted }]} numberOfLines={2}>
                                            {member.alias} {s.attended}/{s.delivered} ({fBuf.text}) · You {mine.attended}/{mine.delivered} ({mBuf.text})
                                        </Text>
                                    </View>
                                </>
                            ) : mine && onUnhideSubject ? (
                                <View style={styles.hiddenRow}>
                                    <Text style={[styles.hiddenText, { color: PAPER.muted }]} numberOfLines={2}>
                                        Your {s.code} is hidden ({member.alias}: {s.attended}/{s.delivered} · {fBuf.text})
                                    </Text>
                                    <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel={`Unhide ${s.code}`}
                                        disabled={unhidingCode === s.code}
                                        hitSlop={8}
                                        onPress={() => {
                                            triggerHaptic('light');
                                            onUnhideSubject(s.code);
                                        }}
                                        style={({ pressed }) => [
                                            styles.unhideBtn,
                                            { opacity: unhidingCode === s.code ? 0.5 : pressed ? 0.7 : 1 },
                                        ]}
                                    >
                                        <Text style={[styles.unhideText, { color: PAPER.skip }]}>
                                            {unhidingCode === s.code ? 'Saving…' : 'Unhide'}
                                        </Text>
                                    </Pressable>
                                </View>
                            ) : (
                                <View style={styles.cmpMetaLine}>
                                    <Text style={[styles.cmpMetaText, { color: PAPER.muted }]}>
                                        {member.alias} {s.attended}/{s.delivered} ({fBuf.text})
                                    </Text>
                                </View>
                            )}
                        </View>
                    );
                })}
            </View>
        </>
    );
}

// Mounted only while the corresponding authorized row is visible.
// Clears a stale response even when the next request hangs (15s expiry, 10s refresh).
export default function FriendSubjects({
    member,
    peers = [],
    mySubjects = [],
    publishedCodes = [],
    defaultTarget = 75,
    eventLabel = '',
    close,
    load,
    sample,
    onSelectPeer,
    onUnhideSubject,
}) {
    const topPad = usePaperTopPadding(12);
    const scrollRef = useRef(null);
    const [snapshot, setSnapshot] = useState(null);
    const [retry, setRetry] = useState(0);
    const [unhidingCode, setUnhidingCode] = useState(null);
    const [toastMsg, setToastMsg] = useState('');
    const toastTimer = useRef(null);

    const showToast = (msg) => {
        setToastMsg(msg);
        clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToastMsg(''), 3000);
    };

    useEffect(() => () => clearTimeout(toastTimer.current), []);

    useEffect(() => {
        scrollRef.current?.scrollTo?.({ y: 0, animated: false });
    }, [member.id]);

    useEffect(() => {
        if (Platform.OS !== 'android') return undefined;
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            close();
            return true;
        });
        return () => sub.remove();
    }, [close]);

    useEffect(() => {
        if (sample) return undefined;
        let alive = true;
        let timer;
        setSnapshot(null);
        let expiry = setTimeout(() => {
            if (alive) setSnapshot({ failed: true });
        }, 15000);
        const refresh = async () => {
            try {
                const next = await load(member.id);
                if (!alive) return;
                setSnapshot(next);
                clearTimeout(expiry);
                expiry = setTimeout(() => setSnapshot({ failed: true }), 15000);
                timer = setTimeout(refresh, 10000);
            } catch {
                if (alive) setSnapshot({ failed: true });
            }
        };
        refresh();
        return () => {
            alive = false;
            clearTimeout(timer);
            clearTimeout(expiry);
        };
    }, [member.id, load, retry, sample]);

    const myMap = useMemo(() => normalizeMySubjects(mySubjects, defaultTarget), [mySubjects, defaultTarget]);
    const sharedSet = useMemo(() => new Set(publishedCodes || []), [publishedCodes]);

    const peerList = peers.length ? peers : [member];
    const currentIdx = peerList.findIndex((p) => p.id === member.id);
    const nextPeer = peerList.length > 1 ? peerList[(currentIdx + 1) % peerList.length] : null;
    const result = sample || snapshot;

    const handleUnhide = async (code) => {
        if (!onUnhideSubject) return;
        setUnhidingCode(code);
        try {
            await onUnhideSubject(code);
            showToast(`Showing ${code} in comparisons`);
        } catch (e) {
            showToast(e?.message || `Couldn’t unhide ${code}`);
        } finally {
            setUnhidingCode(null);
        }
    };

    const voteBits = [voteWord(member.vote), member.note].filter(Boolean).join(' · ');

    return (
        <SafeAreaView edges={['left', 'right']} style={[styles.container, { backgroundColor: PAPER.canvas }]}>
            <TabScrollView
                ref={scrollRef}
                style={{ flex: 1, backgroundColor: PAPER.canvas }}
                contentContainerStyle={{ paddingTop: topPad, paddingBottom: 40 }}
            >
                <View style={styles.content}>
                    {/* Header: crisp Honey Vellum back pill + vote status + Serif Alias */}
                    <View>
                        <View style={styles.topBarRow}>
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Go back"
                                hitSlop={6}
                                onPress={() => {
                                    triggerHaptic('light');
                                    close();
                                }}
                                style={({ pressed }) => [
                                    styles.backPill,
                                    cardShadow(),
                                    {
                                        backgroundColor: pressed ? PAPER.pressed : PAPER.surface,
                                        borderColor: PAPER.cardBorder || PAPER.line,
                                    },
                                ]}
                            >
                                <Svg width={14} height={14} viewBox="0 0 20 20" fill="none" stroke={PAPER.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                    <Path d="M12.5 4.5L7 10l5.5 5.5" />
                                </Svg>
                                <Text style={[styles.backPillText, { color: PAPER.ink }]}>Circles</Text>
                            </Pressable>
                            <View style={[styles.voteStatusPill, { backgroundColor: PAPER.inset, borderColor: PAPER.sep }]}>
                                <Text style={[styles.voteStatus, { color: PAPER.muted }]} numberOfLines={1}>
                                    {voteBits}
                                </Text>
                            </View>
                        </View>
                        <Text style={[styles.title, { color: PAPER.ink }]} numberOfLines={1}>
                            {member.alias}
                        </Text>
                    </View>

                    {/* Horizontal Friend Switcher Strip */}
                    {peerList.length > 1 && (
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            style={styles.chipRail}
                            contentContainerStyle={styles.chipRailContent}
                        >
                            {peerList.map((p) => {
                                const selected = p.id === member.id;
                                return (
                                    <Pressable
                                        key={p.id}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected }}
                                        hitSlop={{ top: 6, bottom: 6 }}
                                        onPress={() => {
                                            triggerHaptic('light');
                                            onSelectPeer?.(p.id);
                                        }}
                                        style={({ pressed }) => [
                                            styles.peerChip,
                                            {
                                                backgroundColor: selected ? PAPER.anchor : PAPER.surface,
                                                borderColor: selected ? (PAPER.isDark ? PAPER.anchorRing : PAPER.anchor) : PAPER.sep,
                                                opacity: pressed ? 0.78 : 1,
                                            },
                                        ]}
                                    >
                                        <View style={[styles.dot, { backgroundColor: dotColor(p.verdict) }]} />
                                        <Text
                                            style={[
                                                styles.peerChipText,
                                                { color: selected ? PAPER.anchorInk : PAPER.muted },
                                            ]}
                                        >
                                            {p.alias}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </ScrollView>
                    )}

                    {/* Body */}
                    {!result ? (
                        <View style={{ paddingVertical: 32, alignItems: 'center' }}>
                            <ActivityIndicator accessibilityLabel="Loading subjects" color={PAPER.ink} />
                        </View>
                    ) : result.failed ? (
                        <Panel>
                            <Title>Couldn’t refresh subjects</Title>
                            <Button
                                onPress={() => {
                                    setSnapshot(null);
                                    setRetry((n) => n + 1);
                                }}
                            >
                                Try again
                            </Button>
                        </Panel>
                    ) : (
                        <CompareContent
                            member={member}
                            result={result}
                            myMap={myMap}
                            sharedCodes={sharedSet}
                            defaultTarget={defaultTarget}
                            eventLabel={eventLabel}
                            nextPeer={nextPeer}
                            onSelectPeer={onSelectPeer}
                            onUnhideSubject={onUnhideSubject ? handleUnhide : null}
                            unhidingCode={unhidingCode}
                        />
                    )}
                </View>
            </TabScrollView>

            <ToastPill
                message={toastMsg}
                bottomOffset={Platform.OS === 'web' ? 102 : 20}
            />
        </SafeAreaView>
    );
}
