import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    AppState,
    Platform,
    Pressable,
    Share,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import Svg, { Circle, Path } from 'react-native-svg';
import QR from 'qrcode/lib/core/qrcode';
import { useApp } from '../../context/AppContext';
import TabScrollView from '../../components/common/TabScrollView';
import { usePaperTopPadding } from '../../components/common/PaperWash';
import { PAPER, DISPLAY_FONT, GROTESK_FONT, SHADOWS } from '../../theme/theme';
import { showAlert } from '../../utils/alert';
import { circleRequest, goalsFor, inviteCode, minimal, pauseKey, retryPause } from '../../services/circles';
import { voteWord } from '../../utils/circleMath';

import {
    Button,
    CircleIconButton,
    CircleSwitcher,
    Comparison,
    Disclosure,
    Input,
    Line,
    Note,
    Panel,
    PollDock,
    Sharing,
    Title,
    ToastPill,
} from '../../components/circles/CircleViews';
import PrivacySheet from '../../components/circles/PrivacySheet';
import FriendSubjects from '../../components/circles/FriendSubjects';
import CirclePreview from '../../components/circles/CirclePreview';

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
        marginBottom: 4,
    },
    backPillText: {
        ...GROTESK_FONT.semibold,
        fontSize: 13,
        lineHeight: 16,
    },
});

function Invitation({ invite, revoke }) {
    const link = 'https://presence.runs-on.dev/app?tab=Circles#join=' + invite.code;
    const qr = useMemo(() => {
        const m = QR.create(link).modules;
        let path = '';
        m.data.forEach((v, i) => {
            if (v) path += 'M' + (i % m.size) + ' ' + Math.floor(i / m.size) + 'h1v1h-1z';
        });
        return { path, size: m.size + 8 };
    }, [link]);
    const share = async () => {
        try {
            if (Platform.OS === 'web') {
                await navigator.clipboard.writeText(link);
                showAlert('Link copied', 'Share it privately.');
            } else {
                await Share.share({ message: link });
            }
        } catch {
            showAlert('Copy the code', invite.code);
        }
    };
    return (
        <Panel>
            <Title>One private invite</Title>
            <View style={{ alignSelf: 'center', backgroundColor: '#ffffff', padding: 8, borderRadius: 12 }}>
                <Svg width={180} height={180} viewBox={[-4, -4, qr.size, qr.size].join(' ')}>
                    <Path fill="#000000" d={qr.path} />
                </Svg>
            </View>
            <Note>{invite.code}</Note>
            <Note>
                Single use · expires {new Date(invite.until).toLocaleTimeString()}. Anyone with the link can preview aliases.
            </Note>
            <Line>
                <Button active onPress={share}>
                    {Platform.OS === 'web' ? 'Copy link' : 'Share'}
                </Button>
                <Button danger onPress={revoke}>
                    Revoke
                </Button>
            </Line>
        </Panel>
    );
}

export default function CirclesScreen({ preview = false, ...props }) {
    const [sample, showSample] = useState(false);
    return preview || sample ? (
        <CirclePreview exit={preview ? undefined : () => showSample(false)} />
    ) : (
        <LiveCircles {...props} showSample={() => showSample(true)} />
    );
}

function LiveCircles({ navigation, route, showSample }) {
    const { state, triggerErpSync } = useApp();
    const topPad = usePaperTopPadding(12);
    const tabBarHeight = useContext(BottomTabBarHeightContext) || 0;
    const uid = state.userId;

    const [index, setIndex] = useState(null);
    const [selected, select] = useState(null);
    const [person, openPerson] = useState(null);
    const loadSubjects = useCallback(
        (member) => circleRequest('subjects', { id: selected, member }),
        [selected]
    );
    const [audience, setAudience] = useState(null);
    const [event, choose] = useState(null);
    const [data, setData] = useState(null);
    const [mode, setMode] = useState(route?.params?.invite ? 'join' : '');
    const [privacyOpen, setPrivacyOpen] = useState(false);
    const [code, setCode] = useState(route?.params?.invite || '');
    const [alias, setAlias] = useState('');
    const [name, setName] = useState('');
    const [color, setColor] = useState('lilac');
    const [sharing, setSharing] = useState(minimal);
    const [review, setReview] = useState(null);
    const [notice, tell] = useState('');
    const [busy, setBusy] = useState(false);
    const [pending, setPending] = useState(false);
    const [revision, reload] = useState(0);
    const [toastState, setToastState] = useState({ message: '', onUndo: null });
    const toastTimer = useRef(null);

    const [focused, focus] = useState(
        () => AppState.currentState !== 'background' && (Platform.OS !== 'web' || !document.hidden)
    );
    const epoch = useRef(0);
    const visible = useRef(true);
    const goals = useMemo(() => goalsFor(state), [state.subjects, state.settings?.dangerThreshold]);
    const refresh = useCallback(() => {
        epoch.current++;
        setData(null);
        reload((x) => x + 1);
    }, []);
    const open = (id) => {
        openPerson(null);
        select(id);
        choose(null);
        setMode('');
        setPrivacyOpen(false);
        setReview(null);
        refresh();
    };

    const showToast = useCallback((message, onUndo = null) => {
        setToastState({ message, onUndo });
        clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToastState({ message: '', onUndo: null }), 3200);
    }, []);

    useEffect(() => () => clearTimeout(toastTimer.current), []);

    useEffect(() => {
        const hide = () => {
            visible.current = false;
            epoch.current++;
            focus(false);
            setData(null);
            setReview(null);
            setIndex(null);
            setPrivacyOpen(false);
        };
        const show = () => {
            if (
                navigation.isFocused?.() === false ||
                AppState.currentState === 'background' ||
                (Platform.OS === 'web' && document.hidden)
            ) {
                return;
            }
            visible.current = true;
            focus(true);
        };
        const visibility = () => (document.hidden ? hide() : show());
        if (Platform.OS === 'web') document.addEventListener('visibilitychange', visibility);
        const sub = AppState.addEventListener('change', (s) => (s === 'active' ? show() : hide()));
        const blur = navigation.addListener?.('blur', hide);
        const enter = navigation.addListener?.('focus', show);
        return () => {
            if (Platform.OS === 'web') document.removeEventListener('visibilitychange', visibility);
            epoch.current++;
            sub.remove();
            blur?.();
            enter?.();
        };
    }, [navigation.addListener]);

    useEffect(() => {
        let live = true;
        const ticket = ++epoch.current;
        const current = () => live && epoch.current === ticket;
        let timer, expiry;
        setData(null);
        if (!focused || busy || state.isOnline === false) {
            if (state.isOnline === false) {
                setIndex(null);
                setReview(null);
                openPerson(null);
            }
            return;
        }
        const load = async (initial) => {
            try {
                if (initial) {
                    await retryPause(uid);
                    if (!current()) return;
                    setPending(false);
                    const list = await circleRequest('list');
                    if (!current()) return;
                    setIndex(list);
                    const circles = list.circles || [];
                    if (!circles.length) {
                        if (selected) {
                            setMode('');
                            select(null);
                        }
                        return;
                    }
                    const validSelected = selected && circles.some((c) => c.id === selected);
                    if (!validSelected) {
                        // Single- or multi-group Refined R2: open first circle directly!
                        select(circles[0].id);
                        return;
                    }
                    if (!list.paused) await circleRequest('goals', { goals });
                }
                if (!current()) return;
                const view = await circleRequest('view', { id: selected, event });
                if (!current()) return;
                setData(view);
                setIndex((prev) => ({ ...prev, paused: view.paused }));
                clearTimeout(expiry);
                expiry = setTimeout(() => setData(null), 15000);
                timer = setTimeout(() => load(false), 10000);
            } catch (e) {
                if (current()) {
                    setData(null);
                    setIndex(null);
                    openPerson(null);
                    tell(e.message);
                }
            }
        };
        load(true);
        return () => {
            live = false;
            clearTimeout(timer);
            clearTimeout(expiry);
        };
    }, [focused, busy, uid, selected, event, state.isOnline, goals, revision]);

    const send = async (action, args = {}) => {
        if (busy) return;
        if (action === 'review') setReview(null);
        epoch.current++;
        setBusy(true);
        tell('');
        setData(null);
        try {
            if (action === 'pause' && args.paused) {
                await AsyncStorage.setItem(pauseKey(uid), '1');
                setPending(true);
                await retryPause(uid);
                setPending(false);
                setPrivacyOpen(false);
                showToast('Sharing paused');
            } else {
                const result = await circleRequest(action, { id: selected, ...args });
                if (!visible.current) return;
                if (action === 'review') setReview(result);
                if (action === 'create') open(result.id);
                if (action === 'join') {
                    open(null);
                    tell('Request sent. Every member needs to approve. Refresh to check.');
                }
                if (['leave', 'delete'].includes(action)) open(null);
                if (action === 'sharing') {
                    setPrivacyOpen(false);
                    setMode('');
                }
                if (action === 'pause' && !args.paused) {
                    setPrivacyOpen(false);
                    showToast('Sharing resumed');
                }
                if (action === 'cancel') tell('Request cancelled.');
            }
        } catch (e) {
            tell(e.message);
        } finally {
            setBusy(false);
        }
    };

    // Optimistic vote with undo toast and automatic rollback on failure.
    const castVote = async (choice, isUndo = false) => {
        if (!data?.event || busy) return;
        const prevVote = data.rows.find((r) => r.mine)?.vote ?? null;
        if (prevVote === choice) return;

        setData((prev) =>
            prev
                ? {
                      ...prev,
                      rows: prev.rows.map((r) => (r.mine ? { ...r, vote: choice } : r)),
                  }
                : prev
        );

        if (!isUndo) {
            showToast(`Voted ${voteWord(choice)}`, () => {
                if (prevVote) castVote(prevVote, true);
                else castVote('Undecided', true);
            });
        } else {
            setToastState({ message: '', onUndo: null });
        }

        try {
            await circleRequest('vote', { id: selected, event: data.event, choice });
        } catch (e) {
            if (!visible.current) return;
            setData((prev) =>
                prev
                    ? {
                          ...prev,
                          rows: prev.rows.map((r) => (r.mine ? { ...r, vote: prevVote } : r)),
                      }
                    : prev
            );
            tell(e.message);
        }
    };

    // Live inline Unhide inside Friends Compare screen
    const handleUnhideSubject = async (subjectCode) => {
        if (!data || !selected) return;
        const prevSharing = data.sharing || minimal;
        const nextPublished = [...new Set([...(prevSharing.published || []), subjectCode])];
        const nextHidden = (prevSharing.hidden || []).filter((c) => c !== subjectCode);
        const nextSharing = { ...prevSharing, published: nextPublished, hidden: nextHidden };
        await circleRequest('sharing', {
            id: selected,
            sharing: nextSharing,
            revision: data.revision,
        });
        if (!visible.current) return;
        setData((prev) => (prev ? { ...prev, sharing: nextSharing } : prev));
        reload((x) => x + 1);
    };

    const confirm = (text, action, member) =>
        showAlert(text, 'This changes who can see shared decisions.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Confirm', style: 'destructive', onPress: () => send(action, { member }) },
        ]);

    const paused = pending || index?.paused;
    const circles = index?.circles || [];
    const joining = mode === 'join';
    const creatingOrJoining = mode === 'create' || mode === 'join';
    const defaultTarget = Number(state.settings?.dangerThreshold || 75);

    const openPrivacy = () => {
        if (data) {
            setAudience(data.revision);
            setSharing(data.sharing || minimal);
        } else {
            setSharing(minimal);
        }
        setPrivacyOpen(true);
    };

    const friend = data?.rows.find((r) => r.id === person && !r.mine);
    const peers = useMemo(() => (data?.rows || []).filter((r) => !r.mine), [data?.rows]);
    const currentEventObj = data?.events?.find((e) => e.id === data.event);

    if (friend && !paused && !data.sharing.paused && focused && state.isOnline !== false) {
        return (
            <FriendSubjects
                key={friend.id}
                circleName={data.name}
                member={friend}
                peers={peers}
                mySubjects={state.subjects}
                publishedCodes={data.sharing?.published || []}
                defaultTarget={defaultTarget}
                eventLabel={currentEventObj?.code || ''}
                load={loadSubjects}
                onSelectPeer={(id) => openPerson(id)}
                onUnhideSubject={handleUnhideSubject}
                close={() => openPerson(null)}
            />
        );
    }

    const choices = goals.map((g) => ({
        ...g,
        name: state.subjects.find((s) => s.code === g.code)?.name,
    }));

    const showPollDock = !!(
        data &&
        data.event &&
        !paused &&
        !data.sharing?.paused &&
        !creatingOrJoining &&
        !pending
    );

    const myRow = data?.rows?.find((r) => r.mine) || null;
    const dockBottomPadding =
        Platform.OS === 'web'
            ? 'calc(var(--tabbar-height, 60px) + var(--tabbar-inset-bottom, 16px) + 10px)'
            : Platform.OS === 'ios'
                ? tabBarHeight + 10
                : 10;

    return (
        <SafeAreaView edges={['left', 'right']} style={[styles.container, { backgroundColor: PAPER.canvas }]}>
            <TabScrollView
                key={mode || selected || 'index'}
                keyboardShouldPersistTaps="handled"
                style={{ flex: 1, backgroundColor: PAPER.canvas }}
                contentContainerStyle={{
                    paddingTop: topPad,
                    paddingBottom: showPollDock ? 24 : 48,
                }}
            >
                <View style={styles.content}>
                    {/* Refined R2 Top Header */}
                    {creatingOrJoining ? (
                        <View style={{ gap: 2 }}>
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Go back"
                                hitSlop={6}
                                onPress={() => {
                                    setMode('');
                                    setReview(null);
                                }}
                                style={({ pressed }) => [
                                    styles.backPill,
                                    PAPER.isDark ? null : SHADOWS.small,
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
                            <Text accessibilityRole="header" style={[styles.headerTitle, { color: PAPER.ink }]}>
                                {joining ? 'Join privately' : 'New Circle'}
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.headerRow}>
                            <Text accessibilityRole="header" style={[styles.headerTitle, { color: PAPER.ink }]}>
                                Circles
                            </Text>
                            <View style={styles.headerActions}>
                                {index && !paused && circles.length < 3 && (
                                    <CircleIconButton
                                        icon="plus"
                                        label="Add circle"
                                        onPress={() => {
                                            setSharing(minimal);
                                            setReview(null);
                                            setMode('create');
                                        }}
                                    />
                                )}
                                {index && (
                                    <CircleIconButton
                                        icon="lock"
                                        label="Privacy"
                                        onPress={openPrivacy}
                                    />
                                )}
                            </View>
                        </View>
                    )}

                    {/* Multi-group switcher (hidden cleanly when circles.length <= 1) */}
                    {!creatingOrJoining && !paused && (
                        <CircleSwitcher
                            circles={circles}
                            selectedId={selected}
                            onSelect={(id) => open(id)}
                        />
                    )}

                    {notice ? <Note>{notice}</Note> : null}
                    {busy && <Note>Saving choices…</Note>}
                    {!busy &&
                        !notice &&
                        !pending &&
                        focused &&
                        state.isOnline !== false &&
                        (!index || (selected && !data && !paused)) && (
                            <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                                <ActivityIndicator accessibilityLabel="Loading circles" color={PAPER.ink} />
                            </View>
                        )}
                    {((!index && notice) || index?.request || pending) && (
                        <Button
                            plain
                            disabled={busy}
                            onPress={() => {
                                tell('');
                                refresh();
                            }}
                        >
                            Refresh
                        </Button>
                    )}

                    {pending || state.isOnline === false ? (
                        <Note>
                            {pending
                                ? 'Pause pending until you reconnect. Friends may still see earlier results.'
                                : 'Offline. Friends’ results are hidden.'}
                        </Note>
                    ) : null}

                    {/* Global paused state */}
                    {!creatingOrJoining && paused && (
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
                                disabled={busy || pending}
                                onPress={() => send('pause', { paused: false })}
                                style={({ pressed }) => [
                                    styles.pausedBtn,
                                    { borderColor: PAPER.sepStrong, opacity: busy || pending ? 0.5 : pressed ? 0.72 : 1 },
                                ]}
                            >
                                <Text style={[GROTESK_FONT.semibold, { fontSize: 12.5, color: PAPER.ink }]}>
                                    Resume sharing
                                </Text>
                            </Pressable>
                        </View>
                    )}

                    {/* Empty state when user has 0 circles */}
                    {index && !circles.length && !creatingOrJoining && !paused && (
                        <>
                            {index.request && (
                                <Panel>
                                    <Title>{index.request.name}</Title>
                                    <Note>
                                        Waiting for every member to approve. Requests expire in 24 hours.
                                    </Note>
                                    <Button danger onPress={() => send('cancel', { id: index.request.id })}>
                                        Cancel request
                                    </Button>
                                </Panel>
                            )}
                            {!index.request && (
                                <View
                                    style={[
                                        styles.pausedHero,
                                        PAPER.isDark ? {} : SHADOWS.small,
                                        {
                                            backgroundColor: PAPER.surface,
                                            borderColor: PAPER.cardBorder || PAPER.line,
                                            gap: 10,
                                        },
                                    ]}
                                >
                                    <Svg aria-hidden width={76} height={50} viewBox="0 0 90 60">
                                        <Circle cx={29} cy={30} r={24} fill={PAPER.safeBg} stroke={PAPER.safe} strokeWidth={2} />
                                        <Circle cx={59} cy={30} r={24} fill={PAPER.skipBg} fillOpacity={0.85} stroke={PAPER.skip} strokeWidth={2} />
                                    </Svg>
                                    <Text style={[styles.pausedTitle, { color: PAPER.ink }]}>
                                        Start with a <Text style={styles.pausedTitleEm}>duo</Text>
                                    </Text>
                                    <Text style={[GROTESK_FONT.regular, { fontSize: 13.5, lineHeight: 20, color: PAPER.muted }]}>
                                        Compare your next class with a friend. Tap any name to see the subjects they share with you.
                                    </Text>
                                </View>
                            )}
                            <Line>
                                <Button
                                    active
                                    onPress={() => {
                                        setSharing(minimal);
                                        setMode('create');
                                        setReview(null);
                                    }}
                                >
                                    Create a Circle
                                </Button>
                                <Button
                                    onPress={() => {
                                        setSharing(minimal);
                                        setMode('join');
                                        setReview(null);
                                    }}
                                >
                                    Join by code
                                </Button>
                            </Line>
                            <Note>Your subject list starts private. You can pause sharing at any time.</Note>
                            {state.settings?.isAdmin && (
                                <Button plain onPress={showSample}>
                                    Try sample circles
                                </Button>
                            )}
                        </>
                    )}

                    {/* Create or Join flow */}
                    {index && creatingOrJoining && (
                        <Panel>
                            <Line>
                                <Button
                                    active={mode === 'create'}
                                    onPress={() => {
                                        setMode('create');
                                        setReview(null);
                                    }}
                                >
                                    Create a Circle
                                </Button>
                                <Button
                                    active={mode === 'join'}
                                    onPress={() => {
                                        setMode('join');
                                        setReview(null);
                                    }}
                                >
                                    Join by code
                                </Button>
                            </Line>

                            {joining ? (
                                <>
                                    <Input
                                        label="Private code or link"
                                        value={code}
                                        max={200}
                                        change={(v) => {
                                            setCode(v);
                                            setReview(null);
                                        }}
                                    />
                                    <Button disabled={busy} onPress={() => send('review', { code: inviteCode(code) })}>
                                        Review invitation
                                    </Button>
                                    {review && (
                                        <Note>
                                            {review.name} · {review.aliases.join(', ')}
                                        </Note>
                                    )}
                                </>
                            ) : (
                                <>
                                    <Input label="Circle name" value={name} change={setName} />
                                    <Line>
                                        {['lilac', 'mint', 'peach'].map((c) => (
                                            <Button key={c} active={c === color} onPress={() => setColor(c)}>
                                                {c}
                                            </Button>
                                        ))}
                                    </Line>
                                </>
                            )}

                            {(!joining || review) && (
                                <>
                                    <Input label="Your alias" value={alias} change={setAlias} />
                                    <Sharing value={sharing} set={setSharing} goals={choices} />
                                    <Note>
                                        Members and people reviewing an invite can see your alias. Everyone must approve each new member. Screenshots cannot be recalled.
                                    </Note>
                                    <Button
                                        active
                                        disabled={busy || !alias.trim()}
                                        onPress={() =>
                                            send(mode, {
                                                alias,
                                                name,
                                                color,
                                                sharing,
                                                code: inviteCode(code),
                                                revision: review?.revision,
                                                accept: true,
                                            })
                                        }
                                    >
                                        {joining ? 'Agree and request to join' : 'Create with these choices'}
                                    </Button>
                                </>
                            )}
                        </Panel>
                    )}

                    {/* Active Circle View */}
                    {data && !pending && !creatingOrJoining && !paused && (
                        <>
                            {data.sharing?.paused ? (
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
                                        Paused in <Text style={styles.pausedTitleEm}>{data.name}</Text>
                                    </Text>
                                    <Text style={[GROTESK_FONT.regular, { fontSize: 12.5, lineHeight: 18, color: PAPER.muted }]}>
                                        Decisions are hidden in this circle until you resume.
                                    </Text>
                                    <Pressable
                                        accessibilityRole="button"
                                        disabled={busy}
                                        onPress={() =>
                                            send('sharing', {
                                                revision: data.revision,
                                                sharing: { ...data.sharing, paused: false },
                                            })
                                        }
                                        style={[styles.pausedBtn, { borderColor: PAPER.sepStrong }]}
                                    >
                                        <Text style={[GROTESK_FONT.semibold, { fontSize: 12.5, color: PAPER.ink }]}>
                                            Resume here
                                        </Text>
                                    </Pressable>
                                </View>
                            ) : (
                                <Comparison
                                    data={data}
                                    choose={choose}
                                    onOpenMember={(id) => openPerson(id)}
                                    onOpenPrivacy={openPrivacy}
                                    sync={async () => {
                                        await triggerErpSync(true, false, true);
                                        refresh();
                                    }}
                                />
                            )}

                            {/* Pending member admission */}
                            {data.pending && (
                                <Panel>
                                    <Title>Admit {data.pending.alias}?</Title>
                                    <Note>
                                        {data.pending.count} of {data.count} approved. Everyone must confirm subject list sharing again after a new member joins.
                                    </Note>
                                    <Line>
                                        {!data.pending.approved && (
                                            <Button
                                                active
                                                onPress={() => send('approve', { member: data.pending.id })}
                                            >
                                                Approve
                                            </Button>
                                        )}
                                        <Button
                                            danger
                                            onPress={() => send('decline', { member: data.pending.id })}
                                        >
                                            Decline
                                        </Button>
                                    </Line>
                                </Panel>
                            )}

                            {/* Private Invite QR / Link (kept intact, NO comparison share button) */}
                            {data.invitation ? (
                                <Invitation invite={data.invitation} revoke={() => send('revoke')} />
                            ) : (
                                data.owner &&
                                !data.pending &&
                                data.count < 8 && (
                                    <Button active onPress={() => send('invite')}>
                                        Invite a friend
                                    </Button>
                                )
                            )}

                            {/* Manage members disclosure */}
                            <Disclosure label="Manage members">
                                {data.rows.map((r) => (
                                    <Line key={r.id}>
                                        <Note>
                                            {r.alias}
                                            {r.owner ? ' · Owner' : ''}
                                        </Note>
                                        {data.owner && !r.mine && (
                                            <>
                                                <Button
                                                    onPress={() =>
                                                        confirm(`Make ${r.alias} owner?`, 'transfer', r.id)
                                                    }
                                                >
                                                    Transfer
                                                </Button>
                                                <Button
                                                    danger
                                                    onPress={() => confirm(`Remove ${r.alias}?`, 'remove', r.id)}
                                                >
                                                    Remove
                                                </Button>
                                            </>
                                        )}
                                    </Line>
                                ))}
                                <Button
                                    danger
                                    onPress={() =>
                                        confirm(
                                            data.owner ? 'Delete Circle for everyone?' : 'Leave Circle?',
                                            data.owner ? 'delete' : 'leave'
                                        )
                                    }
                                >
                                    {data.owner ? 'Delete Circle' : 'Leave Circle'}
                                </Button>
                            </Disclosure>

                            {state.settings?.isAdmin && (
                                <Button plain onPress={showSample}>
                                    Try sample circles
                                </Button>
                            )}
                        </>
                    )}
                </View>
            </TabScrollView>

            {/* Floating Ivory Thumb-Zone Poll Dock (above bottom tab bar) */}
            {showPollDock && (
                <PollDock
                    vote={myRow?.vote}
                    eventLabel={currentEventObj?.label || currentEventObj?.code || ''}
                    onVote={(choice) => castVote(choice)}
                    disabled={busy}
                    supportsNotes={!!data?.supportsNotes}
                    bottomPadding={dockBottomPadding}
                />
            )}

            {/* Floating Undo Toast */}
            <ToastPill
                message={toastState.message}
                onUndo={toastState.onUndo}
                bottomOffset={
                    Platform.OS === 'web'
                        ? showPollDock
                            ? 174
                            : 102
                        : showPollDock
                            ? 96
                            : 20
                }
            />

            {/* Draggable Privacy Bottom Sheet */}
            <PrivacySheet
                visible={privacyOpen}
                sharing={sharing}
                setSharing={setSharing}
                goals={choices}
                myRow={myRow}
                paused={!!paused}
                circlePaused={!!data?.sharing?.paused}
                busy={busy}
                onTogglePauseAll={() => send('pause', { paused: !index?.paused })}
                onToggleCirclePause={
                    data
                        ? () =>
                              send('sharing', {
                                  revision: data.revision,
                                  sharing: { ...data.sharing, paused: !data.sharing.paused },
                              })
                        : undefined
                }
                onSave={
                    data
                        ? () => send('sharing', { sharing, revision: audience ?? data.revision })
                        : () => setPrivacyOpen(false)
                }
                onClose={() => setPrivacyOpen(false)}
            />
        </SafeAreaView>
    );
}
