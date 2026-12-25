import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Share, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import QR from 'qrcode/lib/core/qrcode';
import { useApp } from '../../context/AppContext';
import PaperScreenHeader from '../../components/common/PaperScreenHeader';
import TabScrollView from '../../components/common/TabScrollView';
import { PAPER } from '../../theme/theme';
import { showAlert } from '../../utils/alert';
import { circleRequest, goalsFor, inviteCode, minimal, pauseKey, retryPause } from '../../services/circles';

import { Button, Comparison, Disclosure, PrivacyButton, Input, Line, Note, Panel, Sharing, Title, kind } from '../../components/circles/CircleViews';
import CirclePreview from '../../components/circles/CirclePreview';

function Invitation({ invite, revoke }) {
    const link = 'https://presence.runs-on.dev/app?tab=Circles#join=' + invite.code;
    const qr = useMemo(() => {
        const m = QR.create(link).modules;
        let path = '';
        m.data.forEach((v,i) => { if (v) path += 'M' + (i % m.size) + ' ' + Math.floor(i/m.size) + 'h1v1h-1z'; });
        return { path, size: m.size + 8 };
    },[link]);
    const share = async () => {
        try {
            if (Platform.OS === 'web') {
                await navigator.clipboard.writeText(link);
                showAlert('Link copied', 'Share it privately.');
            } else await Share.share({ message: link });
        } catch { showAlert('Copy the code', invite.code); }
    };
    return <Panel>
        <Title>One private invite</Title>
        <View style={{ alignSelf: 'center', backgroundColor: 'white' }}>
            <Svg width={180} height={180} viewBox={[-4,-4,qr.size,qr.size].join(' ')}><Path fill="black" d={qr.path} /></Svg>
        </View>
        <Note>{invite.code}</Note>
        <Note>Single use · expires {new Date(invite.until).toLocaleTimeString()}. Anyone with the link can preview aliases.</Note>
        <Line><Button active onPress={share}>{Platform.OS === 'web' ? 'Copy link' : 'Share'}</Button><Button danger onPress={revoke}>Revoke</Button></Line>
    </Panel>;
}
export default function CirclesScreen({ preview = false, ...props }) {
    return preview ? <CirclePreview /> : <LiveCircles {...props} />;
}

function LiveCircles({ navigation, route }) {
    const { state, triggerErpSync } = useApp();
    const uid = state.userId;
    const [index,setIndex] = useState(null);
    const [selected,select] = useState(null);
    const [event,choose] = useState(null);
    const [data,setData] = useState(null);
    const [mode,setMode] = useState(route?.params?.invite ? 'join' : '');
    const [code,setCode] = useState(route?.params?.invite || '');
    const [alias,setAlias] = useState('');
    const [name,setName] = useState('');
    const [color,setColor] = useState('lilac');
    const [sharing,setSharing] = useState(minimal);
    const [review,setReview] = useState(null);
    const [notice,tell] = useState('');
    const [busy,setBusy] = useState(false);
    const [pending,setPending] = useState(false);
    const [revision,reload] = useState(0);
    const [focused,focus] = useState(() => AppState.currentState !== 'background' && (Platform.OS !== 'web' || !document.hidden));
    const epoch = useRef(0);
    const visible = useRef(true);
    const goals = useMemo(() => goalsFor(state),[state.subjects,state.settings?.dangerThreshold]);
    const refresh = useCallback(() => { epoch.current++; setData(null); reload(x => x + 1); }, []);
    const open = id => { select(id); choose(null); setMode(''); setReview(null); refresh(); };
    useEffect(() => {
        const hide = () => { visible.current = false; epoch.current++; focus(false); setData(null); setReview(null); setIndex(null); };
        const show = () => {
            if (navigation.isFocused?.() === false || AppState.currentState === 'background' || (Platform.OS === 'web' && document.hidden)) return;
            visible.current = true;
            focus(true);
        };
        const visibility = () => document.hidden ? hide() : show();
        if (Platform.OS === 'web') document.addEventListener('visibilitychange',visibility);
        const sub = AppState.addEventListener('change', s => s === 'active' ? show() : hide());
        const blur = navigation.addListener?.('blur', hide);
        const enter = navigation.addListener?.('focus', show);
        return () => {
            if (Platform.OS === 'web') document.removeEventListener('visibilitychange',visibility);
            epoch.current++; sub.remove(); blur?.(); enter?.();
        };
    },[navigation.addListener]);
    useEffect(() => {
        let live = true;
        const ticket = ++epoch.current;
        const current = () => live && epoch.current === ticket;
        let timer, expiry;
        setData(null);
        if (!focused || busy || state.isOnline === false) {
            if (state.isOnline === false) { setIndex(null); setReview(null); }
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
                    if (!selected || !list.circles.some(c => c.id === selected)) {
                        if (selected) setMode('');
                        select(null);
                        return;
                    }
                    if (!list.paused) await circleRequest('goals', { goals });
                }
                if (!current()) return;
                const view = await circleRequest('view', { id: selected, event });
                if (!current()) return;
                setData(view);
                setIndex(prev => ({ ...prev, paused: view.paused }));
                clearTimeout(expiry);
                expiry = setTimeout(() => setData(null), 15000);
                timer = setTimeout(() => load(false), 10000);
            } catch (e) {
                if (current()) { setData(null); setIndex(null); tell(e.message); }
            }
        };
        load(true);
        return () => { live = false; clearTimeout(timer); clearTimeout(expiry); };
    }, [focused, busy, uid, selected, event, state.isOnline, goals, revision]);
    const send = async (action, args = {}) => {
        if (busy) return;
        if (action === 'review') setReview(null);
        epoch.current++;
        setBusy(true); tell(''); setData(null);
        try {
            if (action === 'pause' && args.paused) {
                await AsyncStorage.setItem(pauseKey(uid),'1');
                setPending(true);
                await retryPause(uid);
                setPending(false);
            } else {
                const result = await circleRequest(action,{ id: selected, ...args });
                if (!visible.current) return;
                if (action === 'review') setReview(result);
                if (action === 'create') open(result.id);
                if (action === 'join') { open(null); tell('Request sent. Every member needs to approve. Refresh to check.'); }
                if (['leave','delete'].includes(action)) open(null);
                if (action === 'sharing') setMode('');
                if (action === 'cancel') tell('Request cancelled.');
            }
        } catch (e) { tell(e.message); }
        finally { setBusy(false); }
    };
    const confirm = (text,action,member) => showAlert(text, 'This changes who can see shared decisions.',[
        { text: 'Cancel', style: 'cancel' },{ text: 'Confirm', style: 'destructive', onPress: () => send(action,{ member }) },
    ]);
    const paused = pending || index?.paused;
    const joining = mode === 'join';
    const editPrivacy = () => { setSharing(data.sharing); setMode('edit'); };
    const pauseAll = <Button danger={!index?.paused} disabled={busy || pending}
        onPress={() => send('pause',{paused:!index?.paused})}>
        {index?.paused ? 'Resume sharing' : 'Pause all sharing'}
    </Button>;
    return <SafeAreaView edges={['left','right']} style={{ flex: 1, backgroundColor: PAPER.background }}>
        <TabScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 48 }}>
            <PaperScreenHeader title={mode === 'edit' ? 'Privacy' : 'Circles'}
                subtitle={selected && data ? data.name + ' · ' + kind(data.count) : 'Plan a class with friends'}
                right={data && !mode ? <PrivacyButton onPress={editPrivacy} /> : null} />
            <View style={{ paddingHorizontal: 20, gap: 14, width: '100%', maxWidth: 680, alignSelf: 'center' }}>
                {notice ? <Note>{notice}</Note> : null}
                {busy && <Note>Saving choices…</Note>}
                {!busy && !notice && !pending && focused && state.isOnline !== false && (!index || (selected && !data)) &&
                    <ActivityIndicator accessibilityLabel="Loading circles" color={PAPER.ink} />}
                {!mode && (!selected || !data || paused) && <Line>
                    {(index?.circles?.length > 0 || paused || !index) ? pauseAll : null}
                    <Button plain disabled={busy} onPress={() => { tell(''); refresh(); }}>Refresh</Button>
                </Line>}
                {pending || state.isOnline === false ? <Note>{pending ? 'Pause pending until you reconnect. Friends may still see earlier results.' : 'Offline. Friends’ results are hidden.'}</Note> : null}
                {index && !selected && !mode && <>
                    {index.request && <Panel>
                        <Title>{index.request.name}</Title>
                        <Note>Waiting for every member to approve. Requests expire in 24 hours.</Note>
                        <Button danger onPress={() => send('cancel',{ id: index.request.id })}>Cancel request</Button>
                    </Panel>}
                    {!index.circles.length && !index.request && <Panel>
                        <Title>Start with a duo</Title>
                        <Note>Invite a friend to compare a shared class. You decide which numbers to show. You can stop at any time.</Note>
                    </Panel>}
                    {index.circles.map(c => <Panel key={c.id}>
                        <Title>{c.name}</Title><Note>{kind(c.count)} · {c.count} of 8</Note>
                        <Button onPress={() => open(c.id)}>Open Circle</Button>
                    </Panel>)}
                    {index.circles.length < 3 && <Line>{['create','join'].map(m => <Button key={m} active={m === 'create'} onPress={() => {
                        setSharing(minimal); setMode(m); setReview(null);
                    }}>{m === 'create' ? 'Create a Circle' : 'Join by code'}</Button>)}</Line>}
                </>}
                {(selected || mode) && <Line><Button plain onPress={() => open(null)}>‹ All Circles</Button>
                    {selected && !mode && data && !paused && pauseAll}
                </Line>}
                {index && (joining || mode === 'create') && <Panel>
                    <Title>{joining ? 'Join privately' : 'New Circle'}</Title>
                    {joining ? <>
                        <Input label="Private code or link" value={code} max={200} change={v => { setCode(v); setReview(null); }} />
                        <Button disabled={busy} onPress={() => send('review',{ code: inviteCode(code) })}>Review invitation</Button>
                        {review && <Note>{review.name} · {review.aliases.join(', ')}</Note>}
                    </> : <>
                        <Input label="Circle name" value={name} change={setName} />
                        <Line>{['lilac','mint','peach'].map(c => <Button key={c} active={c === color} onPress={() => setColor(c)}>{c}</Button>)}</Line>
                    </>}
                    {(!joining || review) && <>
                        <Input label="Your alias" value={alias} change={setAlias} />
                        <Sharing value={sharing} set={setSharing} goals={goals} />
                        <Note>Members and people reviewing an invite can see your alias. Everyone must approve each new member. Screenshots cannot be recalled.</Note>
                        <Button active disabled={busy || !alias.trim()} onPress={() => send(mode,{ alias, name, color, sharing,
                            code: inviteCode(code), revision: review?.revision, accept: true })}>{joining ? 'Agree and request to join' : 'Create with these choices'}</Button>
                    </>}
                </Panel>}
                {data && !pending && <>

                    {mode === 'edit' ? <Panel><Sharing value={sharing} set={setSharing} goals={goals} />
                        <Button active onPress={() => send('sharing',{ sharing })}>Save sharing choices</Button>
                        <Button onPress={() => setMode('')}>Cancel</Button>
                        <Button onPress={() => send('sharing',{ sharing: { ...data.sharing, paused: !data.sharing.paused } })}>
                            {data.sharing.paused ? 'Resume here' : 'Pause here'}
                        </Button>
                        {pauseAll}</Panel> : <>
                        {paused || data.sharing.paused ? <Note>Sharing is paused. Decisions are hidden.</Note> :
                            <Comparison data={data} choose={choose} vote={choice => send('vote',{ event: data.event, choice })}
                                sync={async () => { await triggerErpSync(true,false,true); refresh(); }} />}
                        {data.pending && <Panel><Title>Admit {data.pending.alias}?</Title>
                            <Note>{data.pending.count} of {data.count} approved. This expands your audience.</Note>
                            <Line>{!data.pending.approved && <Button active onPress={() => send('approve',{member:data.pending.id})}>Approve</Button>}
                                <Button danger onPress={() => send('decline',{member:data.pending.id})}>Decline</Button></Line>
                        </Panel>}
                        {data.invitation ? <Invitation invite={data.invitation} revoke={() => send('revoke')} /> :
                            data.owner && !data.pending && data.count < 8 && <Button active onPress={() => send('invite')}>Invite a friend</Button>}
                        <Disclosure label="Manage members">
                            {data.rows.map(r => <Line key={r.id}><Note>{r.alias}{r.owner ? ' · Owner' : ''}</Note>
                                {data.owner && !r.mine && <>
                                    <Button onPress={() => confirm('Make ' + r.alias + ' owner?', 'transfer',r.id)}>Transfer</Button>
                                    <Button danger onPress={() => confirm('Remove ' + r.alias + '?','remove',r.id)}>Remove</Button>
                                </>}</Line>)}
                            <Button danger onPress={() => confirm(data.owner ? 'Delete Circle for everyone?' : 'Leave Circle?',data.owner ? 'delete' : 'leave')}>
                                {data.owner ? 'Delete Circle' : 'Leave Circle'}</Button>
                        </Disclosure>
                    </>}
                </>}
                {selected && !mode && <Note>Results refresh every 10 seconds. Pause sharing in Privacy at any time.</Note>}
            </View>
        </TabScrollView>
    </SafeAreaView>;
}
