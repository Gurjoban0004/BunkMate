import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import TabScrollView from '../common/TabScrollView';
import { usePaperTopPadding } from '../common/PaperWash';
import { PAPER, DISPLAY_FONT, GROTESK_FONT, SHADOWS } from '../../theme/theme';
import { voteWord } from '../../utils/circleMath';
import FriendSubjects from './FriendSubjects';
import PrivacySheet from './PrivacySheet';
import {
    CircleIconButton,
    CircleSwitcher,
    Comparison,
    Note,
    PollDock,
    ToastPill,
} from './CircleViews';

const SAMPLE_CIRCLES = [
    { id: 'squad', name: 'Squad', count: 7 },
    { id: 'trio', name: 'Trio', count: 3 },
];

const SAMPLE_EVENTS = [
    { id: 'adi', code: 'ADI', label: 'ADI', date: '2026-12-29', start: '09:00', time: '09:00 · 2h', units: 2, best: false },
    { id: 'cn', code: 'CN', label: 'CN', date: '2026-12-29', start: '11:00', time: '11:00 · 1h', units: 1, best: true },
    { id: 'dsoops', code: 'DSOOPS', label: 'DSOOPS', date: '2026-12-29', start: '13:30', time: '13:30 · 1h', units: 1, best: false },
    { id: 'day', code: 'Today', label: 'Today', date: '2026-12-29', start: '09:00', time: 'All 5h', units: 5, best: false },
    { id: 'fri', code: 'Friday', label: 'Friday', date: '2026-12-30', start: '09:00', time: 'All 4h', units: 4, best: false },
];

const SAMPLE_MEMBERS = {
    me: { id: 'me', alias: 'You', mine: true },
    arsh: { id: 'arsh', alias: 'Arsh' },
    kabir: { id: 'kabir', alias: 'Kabir' },
    sim: { id: 'sim', alias: 'Simran' },
    meera: { id: 'meera', alias: 'Meera' },
    dev: { id: 'dev', alias: 'Dev' },
    tara: { id: 'tara', alias: 'Tara', stale: '2d ago' },
};

const EVENT_ROWS = {
    adi: {
        me: { current: 82.4, projected: 77.8, verdict: 'safe', allowance: 3, recovery: 0 },
        arsh: { current: 76.5, projected: 72.2, verdict: 'attend', allowance: 0, recovery: 2, vote: 'Attending' },
        kabir: { current: 75.8, projected: 73.1, verdict: 'attend', allowance: 0, recovery: 1, vote: 'Attending' },
        sim: { current: 79.4, projected: 75.0, verdict: 'limit', allowance: 0, recovery: 0, vote: 'Attending' },
        meera: { current: null, projected: null, verdict: 'safe', allowance: null, recovery: null, vote: 'In' },
        dev: { current: 88.2, projected: 83.3, verdict: 'safe', allowance: 5, recovery: 0, vote: 'In' },
        tara: { current: 81.0, projected: 77.3, verdict: 'safe', allowance: 2, recovery: 0, vote: 'Undecided' },
    },
    cn: {
        me: { current: 85.0, projected: 81.0, verdict: 'safe', allowance: 2, recovery: 0 },
        arsh: { current: 80.0, projected: 76.2, verdict: 'safe', allowance: 1, recovery: 0, vote: 'In' },
        kabir: { current: 84.0, projected: 80.8, verdict: 'safe', allowance: 3, recovery: 0, vote: 'In' },
        sim: { current: 81.8, projected: 78.3, verdict: 'safe', allowance: 2, recovery: 0, vote: 'In' },
        meera: { current: null, projected: null, verdict: 'safe', allowance: null, recovery: null, vote: 'In' },
        dev: { current: 91.3, projected: 87.5, verdict: 'safe', allowance: 4, recovery: 0, vote: 'In' },
        tara: { current: 83.3, projected: 80.0, verdict: 'safe', allowance: 2, recovery: 0, vote: 'Undecided' },
    },
    dsoops: {
        me: { current: 74.2, projected: 71.9, verdict: 'attend', allowance: 0, recovery: 2 },
        arsh: { current: 75.0, projected: 72.7, verdict: 'attend', allowance: 0, recovery: 1, vote: 'Attending' },
        kabir: { current: 78.6, projected: 75.9, verdict: 'safe', allowance: 1, recovery: 0, vote: 'Undecided' },
        sim: { current: 79.3, projected: 76.7, verdict: 'safe', allowance: 1, recovery: 0, vote: 'Undecided' },
        meera: { current: null, projected: null, verdict: 'limit', allowance: null, recovery: null, vote: 'Attending' },
        dev: { current: 82.8, projected: 80.0, verdict: 'safe', allowance: 2, recovery: 0, vote: 'In' },
        tara: { current: 77.8, projected: 75.0, verdict: 'limit', allowance: 0, recovery: 0, vote: 'Attending' },
    },
    day: {
        me: { current: 81.2, projected: 78.1, verdict: 'safe', allowance: 5, recovery: 0 },
        arsh: { current: 77.0, projected: 73.8, verdict: 'attend', allowance: 0, recovery: 2, vote: 'Attending' },
        kabir: { current: 76.8, projected: 74.1, verdict: 'attend', allowance: 0, recovery: 1, vote: 'Attending' },
        sim: { current: 80.1, projected: 76.9, verdict: 'safe', allowance: 2, recovery: 0, vote: 'Undecided' },
        meera: { current: null, projected: null, verdict: 'safe', allowance: null, recovery: null, vote: 'In' },
        dev: { current: 86.4, projected: 83.1, verdict: 'safe', allowance: 8, recovery: 0, vote: 'In' },
        tara: { current: 79.0, projected: 75.5, verdict: 'safe', allowance: 1, recovery: 0, vote: 'Undecided' },
    },
    fri: {
        me: { current: 81.2, projected: 78.8, verdict: 'safe', allowance: 6, recovery: 0 },
        arsh: { current: 78.5, projected: 75.9, verdict: 'safe', allowance: 2, recovery: 0, vote: 'In' },
        kabir: { current: 76.4, projected: 74.3, verdict: 'attend', allowance: 0, recovery: 1, vote: 'Attending' },
        sim: { current: 80.6, projected: 78.1, verdict: 'safe', allowance: 3, recovery: 0, vote: 'In' },
        meera: { current: null, projected: null, verdict: 'safe', allowance: null, recovery: null, vote: 'In' },
        dev: { current: 87.1, projected: 84.5, verdict: 'safe', allowance: 9, recovery: 0, vote: 'In' },
        tara: { current: 79.6, projected: 77.1, verdict: 'safe', allowance: 3, recovery: 0, vote: 'Undecided' },
    },
};

const ROSTER = [
    ['ADI', 'Algorithm Design'],
    ['CN', 'Computer Networks'],
    ['ADI-L', 'Algorithms Lab'],
    ['DSOOPS', 'OOP Programming'],
    ['AOC', 'Computer Arch.'],
    ['SD', 'Software Design'],
];

const SUBJECT_NAMES = Object.fromEntries(ROSTER);

const MY_SAMPLE_SUBJECTS = [
    { code: 'ADI', name: 'Algorithm Design', attended: 28, delivered: 34, target: 75 },
    { code: 'CN', name: 'Computer Networks', attended: 17, delivered: 20, target: 75 },
    { code: 'ADI-L', name: 'Algorithms Lab', attended: 17, delivered: 20, target: 75 },
    { code: 'DSOOPS', name: 'OOP Programming', attended: 23, delivered: 31, target: 75 },
    { code: 'AOC', name: 'Computer Arch.', attended: 27, delivered: 35, target: 75 },
    { code: 'SD', name: 'Software Design', attended: 21, delivered: 24, target: 75 },
];

const FRIEND_RECORDS = {
    dev: [['ADI', 30, 34], ['CN', 21, 23], ['DSOOPS', 24, 29], ['AOC', 29, 34], ['SD', 22, 24]],
    arsh: [['ADI', 26, 34], ['CN', 16, 20], ['ADI-L', 17, 20], ['DSOOPS', 24, 32], ['AOC', 27, 36], ['SD', 21, 24]],
    kabir: [['ADI', 25, 33], ['CN', 21, 25], ['DSOOPS', 22, 28], ['AOC', 24, 31]],
    sim: [['ADI', 27, 34], ['CN', 18, 22], ['ADI-L', 18, 20], ['DSOOPS', 23, 29], ['AOC', 28, 35]],
    tara: [['ADI', 26, 32], ['CN', 15, 18], ['DSOOPS', 22, 28], ['AOC', 17, 22]],
    meera: [],
};

const registerFor = (id) => ({
    subjects: (FRIEND_RECORDS[id] || []).map(([code, attended, delivered]) => ({
        code,
        name: SUBJECT_NAMES[code] || code,
        attended,
        delivered,
    })),
});

const INITIAL_SHARING = {
    current: true,
    projected: true,
    allowance: true,
    recovery: true,
    hidden: [],
    published: ['ADI', 'CN', 'ADI-L', 'AOC', 'SD'],
};

const styles = StyleSheet.create({
    container: { flex: 1 },
    content: {
        paddingHorizontal: 17,
        gap: 13,
        width: '100%',
        maxWidth: 600,
        alignSelf: 'center',
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    headerTitle: {
        ...DISPLAY_FONT.semibold,
        fontSize: 32,
        lineHeight: 34,
        letterSpacing: -0.8,
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    pausedHero: {
        borderRadius: 16,
        paddingVertical: 18,
        paddingHorizontal: 18,
        borderWidth: 1,
        gap: 6,
    },
    pausedTitle: {
        ...DISPLAY_FONT.semibold,
        fontSize: 25,
        lineHeight: 28,
        letterSpacing: -0.5,
    },
    pausedTitleEm: {
        ...DISPLAY_FONT.italic,
    },
    pausedBtn: {
        alignSelf: 'flex-start',
        borderWidth: 1,
        borderRadius: 999,
        paddingVertical: 8,
        paddingHorizontal: 14,
        minHeight: 40,
        justifyContent: 'center',
        marginTop: 8,
    },
});

// No account, storage, or network dependencies. Leaving the preview discards all choices.
export default function CirclePreview({ exit }) {
    const topPad = usePaperTopPadding(12);
    const tabBarHeight = useContext(BottomTabBarHeightContext) || 0;

    const [circleId, setCircleId] = useState('squad');
    const [person, openPerson] = useState(null);
    const [eventId, choose] = useState('day');
    const [votes, setVotes] = useState({
        adi: 'Undecided',
        cn: 'In',
        dsoops: 'Attending',
        day: 'Undecided',
        fri: 'In',
    });
    const [paused, pause] = useState(false);
    const [sharing, setSharing] = useState(INITIAL_SHARING);
    const [privacyOpen, setPrivacyOpen] = useState(false);
    const [toastState, setToastState] = useState({ message: '', onUndo: null });
    const toastTimer = useRef(null);

    useEffect(() => () => clearTimeout(toastTimer.current), []);

    const showToast = (message, onUndo = null) => {
        setToastState({ message, onUndo });
        clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToastState({ message: '', onUndo: null }), 3200);
    };

    const memberIds = circleId === 'squad'
        ? ['me', 'arsh', 'kabir', 'sim', 'meera', 'dev', 'tara']
        : ['me', 'arsh', 'sim'];

    const buildRows = (evId) => {
        const source = EVENT_ROWS[evId] || EVENT_ROWS.day;
        return memberIds.map((id) => {
            const m = SAMPLE_MEMBERS[id];
            const d = source[id];
            if (m.mine) {
                return {
                    ...m,
                    ...d,
                    vote: votes[evId] || 'Undecided',
                    current: sharing.current ? d.current : null,
                    projected: sharing.projected ? d.projected : null,
                    allowance: sharing.allowance ? d.allowance : null,
                    recovery: sharing.recovery ? d.recovery : null,
                };
            }
            return { ...m, ...d };
        });
    };

    const rows = useMemo(() => buildRows(eventId), [circleId, eventId, votes, sharing]);

    const eventVerdicts = useMemo(() => {
        const out = {};
        for (const e of SAMPLE_EVENTS) {
            const rList = buildRows(e.id);
            if (rList.some((r) => r.verdict === 'attend')) out[e.id] = 'attend';
            else if (rList.some((r) => r.verdict === 'limit')) out[e.id] = 'limit';
            else out[e.id] = 'safe';
        }
        return out;
    }, [circleId, votes, sharing]);

    const peers = useMemo(() => rows.filter((r) => !r.mine), [rows]);
    const myRow = rows.find((r) => r.mine) || null;
    const currentEventObj = SAMPLE_EVENTS.find((e) => e.id === eventId);

    const data = {
        count: rows.length,
        name: circleId === 'squad' ? 'Squad' : 'Trio',
        events: SAMPLE_EVENTS,
        event: eventId,
        next: eventId === 'cn' ? null : 'cn',
        rows,
        ranges: [{ dates: ['2026-12-29'], classes: 3, verdict: 'attend' }],
    };

    const friend = rows.find((r) => r.id === person && !r.mine);

    if (friend && !paused) {
        return (
            <FriendSubjects
                key={friend.id}
                member={friend}
                peers={peers}
                mySubjects={MY_SAMPLE_SUBJECTS}
                publishedCodes={sharing.published}
                defaultTarget={75}
                eventLabel={currentEventObj?.label || 'ADI'}
                sample={registerFor(friend.id)}
                onSelectPeer={(id) => openPerson(id)}
                onUnhideSubject={async (code) => {
                    setSharing((prev) => ({
                        ...prev,
                        published: [...new Set([...(prev.published || []), code])],
                        hidden: (prev.hidden || []).filter((c) => c !== code),
                    }));
                }}
                close={() => openPerson(null)}
            />
        );
    }

    const handleVote = (choice) => {
        const prev = votes[eventId] || 'Undecided';
        setVotes((v) => ({ ...v, [eventId]: choice }));
        showToast(`Voted ${voteWord(choice)}`, () => {
            setVotes((v) => ({ ...v, [eventId]: prev }));
            setToastState({ message: '', onUndo: null });
        });
    };

    const dockBottomPadding =
        Platform.OS === 'web'
            ? 'calc(var(--tabbar-height, 60px) + var(--tabbar-inset-bottom, 16px) + 10px)'
            : Platform.OS === 'ios'
                ? tabBarHeight + 10
                : 10;

    return (
        <SafeAreaView edges={['left', 'right']} style={[styles.container, { backgroundColor: PAPER.canvas }]}>
            <TabScrollView
                keyboardShouldPersistTaps="handled"
                style={{ flex: 1, backgroundColor: PAPER.canvas }}
                contentContainerStyle={{ paddingTop: topPad, paddingBottom: paused ? 48 : 24 }}
            >
                <View style={styles.content}>
                    <View style={styles.headerRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            {exit && (
                                <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={exit} hitSlop={8}>
                                    <Text style={[GROTESK_FONT.semibold, { fontSize: 13, color: PAPER.muted }]}>‹</Text>
                                </Pressable>
                            )}
                            <Text accessibilityRole="header" style={[styles.headerTitle, { color: PAPER.ink }]}>
                                Circles
                            </Text>
                        </View>
                        <View style={styles.headerActions}>
                            <CircleIconButton
                                icon="plus"
                                label="Add circle"
                                onPress={() => showToast('New circle creation flow')}
                            />
                            <CircleIconButton
                                icon="lock"
                                label="Privacy"
                                onPress={() => setPrivacyOpen(true)}
                            />
                        </View>
                    </View>

                    {paused ? (
                        <View
                            style={[
                                styles.pausedHero,
                                PAPER.isDark ? {} : SHADOWS.small,
                                {
                                    backgroundColor: PAPER.surface,
                                    borderColor: PAPER.cardBorder || PAPER.line,
                                },
                            ]}
                        >
                            <Text style={[styles.pausedTitle, { color: PAPER.ink }]}>
                                Sharing <Text style={styles.pausedTitleEm}>paused</Text>
                            </Text>
                            <Text style={[GROTESK_FONT.regular, { fontSize: 12.5, lineHeight: 18, color: PAPER.muted }]}>
                                Your attendance and votes stay completely private until you resume.
                            </Text>
                            <Pressable
                                accessibilityRole="button"
                                onPress={() => {
                                    pause(false);
                                    showToast('Sharing resumed');
                                }}
                                style={[styles.pausedBtn, { borderColor: PAPER.sepStrong }]}
                            >
                                <Text style={[GROTESK_FONT.semibold, { fontSize: 12.5, color: PAPER.ink }]}>
                                    Resume sharing
                                </Text>
                            </Pressable>
                        </View>
                    ) : (
                        <>
                            <CircleSwitcher
                                circles={SAMPLE_CIRCLES}
                                selectedId={circleId}
                                onSelect={(id) => setCircleId(id)}
                            />

                            <Comparison
                                data={data}
                                eventVerdicts={eventVerdicts}
                                choose={choose}
                                onOpenMember={(id) => openPerson(id)}
                                onOpenPrivacy={() => setPrivacyOpen(true)}
                            />

                            <Note>Sample preview — choices reset when you leave.</Note>
                        </>
                    )}
                </View>
            </TabScrollView>

            {!paused && (
                <PollDock
                    vote={votes[eventId] || 'Undecided'}
                    eventLabel={currentEventObj?.label || currentEventObj?.code || ''}
                    onVote={handleVote}
                    supportsNotes={false}
                    bottomPadding={dockBottomPadding}
                />
            )}

            <ToastPill
                message={toastState.message}
                onUndo={toastState.onUndo}
                bottomOffset={Platform.OS === 'web' ? (paused ? 102 : 174) : paused ? 20 : 96}
            />

            <PrivacySheet
                visible={privacyOpen}
                sharing={sharing}
                setSharing={setSharing}
                goals={ROSTER.map(([code, name]) => ({ code, name }))}
                myRow={myRow}
                paused={paused}
                onTogglePauseAll={() => {
                    const next = !paused;
                    pause(next);
                    setPrivacyOpen(false);
                    showToast(next ? 'Sharing paused' : 'Sharing resumed');
                }}
                onSave={() => setPrivacyOpen(false)}
                onClose={() => setPrivacyOpen(false)}
            />
        </SafeAreaView>
    );
}
