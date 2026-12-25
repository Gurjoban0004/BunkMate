import React, { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, Pressable, Text, View } from 'react-native';
import { PAPER, subjectTint, TABULAR } from '../../theme/theme';
import ProgressRing from '../common/ProgressRing';
import PaperScreenHeader from '../common/PaperScreenHeader';
import TabScrollView from '../common/TabScrollView';
import { Button, Note, Panel, Title } from './CircleViews';

const ink = i => [PAPER.sageInk, PAPER.lavenderInk, PAPER.apricotInk][i%3];
const fill = i => [PAPER.sage, PAPER.lavender, PAPER.apricot][i%3];

export function Friends({ rows, open }) {
    const peers = rows.filter(r => !r.mine);
    if (!peers.length) return null;
    return <View style={{gap:10}}>
        <Title>Friends</Title>
        <View style={{flexDirection:'row', flexWrap:'wrap', gap:10}}>
            {peers.map((r,i) => <Pressable key={r.id} accessibilityRole="button"
                accessibilityLabel={'View ' + r.alias + '’s subjects'} onPress={() => open(r.id)}
                style={({pressed}) => ({flexGrow:1,flexBasis:'45%', borderRadius:18, backgroundColor:fill(i),
                    padding:14, gap:12, opacity:pressed?0.7:1})}>
                <View style={{flexDirection:'row', justifyContent:'space-between',alignItems:'center'}}>
                    <View style={{width:36,height:36,borderRadius:18,backgroundColor:ink(i),justifyContent:'center',alignItems:'center'}}>
                        <Text style={{color:fill(i),fontWeight:'700',fontSize:17}}>{Array.from(r.alias)[0].toUpperCase()}</Text>
                    </View>
                    <Text style={{fontSize:21,color:ink(i)}}>↗</Text>
                </View>
                <View style={{gap:3}}>
                    <Text style={{fontWeight:'700',color:ink(i),fontSize:18,letterSpacing:-0.4}}>{r.alias}</Text>
                    <Text style={{fontSize:13,color:ink(i)}}>View subjects</Text>
                </View>
            </Pressable>)}
        </View>
    </View>;
}

function Register({ subjects, cachedAt }) {
    const totals = subjects.reduce((t,s) => [t[0]+s.attended,t[1]+s.delivered],[0,0]);
    const pct = (n,d) => d ? +(100*n/d).toFixed(1) + '%' : '—';
    const roster = subjects.map(s => ({id:s.code}));
    return <>
        <View style={{paddingBottom:10,gap:4}}>
            <Text style={{color:PAPER.secondary,fontSize:14}}>Across {subjects.length} shared {subjects.length===1?'subject':'subjects'}</Text>
            <Text style={[TABULAR,{fontWeight:'700',fontSize:40,letterSpacing:-1.5,lineHeight:48,color:PAPER.ink}]}>{pct(...totals)}</Text>
            <Note>{totals[0]} of {totals[1]} periods attended</Note>
        </View>
        {subjects.map(s => {
            const tint = subjectTint(s.code,roster);
            return <View key={s.code} style={{padding:16,borderRadius:18,backgroundColor:tint.bg,flexDirection:'row',gap:14,alignItems:'center'}}>
                <ProgressRing size={58} percentage={s.delivered ? 100*s.attended/s.delivered : 0} strokeWidth={4}
                    color={tint.accent} trackColor={tint.accent}>
                    <Text style={[TABULAR,{fontWeight:'700',fontSize:12,color:tint.ink}]}>{pct(s.attended,s.delivered)}</Text>
                </ProgressRing>
                <View style={{flex:1,gap:5}}>
                    <Text style={{fontSize:16,fontWeight:'600',lineHeight:21,color:tint.ink}}>{s.name || s.code}</Text>
                    <Text style={{fontSize:14,color:tint.ink}}>{s.delivered ? s.attended+' / '+s.delivered+' attended' : 'No classes recorded'}</Text>
                </View>
            </View>;
        })}
        {!!cachedAt && <Note>Last sync {new Date(cachedAt).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</Note>}
    </>;
}

// This component is mounted only while the corresponding authorized row is visible.
// Clear a stale response even when the next request hangs.
export default function FriendSubjects({ member, circleName, close, load, sample }) {
    const [snapshot,setSnapshot] = useState(null);
    const [retry,setRetry] = useState(0);
    useEffect(() => {
        if (Platform.OS !== 'android') return;
        const sub = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
        return () => sub.remove();
    },[close]);
    useEffect(() => {
        if (sample) return;
        let alive=true, timer;
        let expiry=setTimeout(() => { if(alive) setSnapshot({failed:true}); },15000);
        const refresh=async () => {
            try {
                const next=await load(member.id);
                if (!alive) return;
                setSnapshot(next);
                clearTimeout(expiry);
                expiry=setTimeout(() => setSnapshot({failed:true}),15000);
                timer=setTimeout(refresh,10000);
            } catch { if (alive) setSnapshot({failed:true}); }
        };
        refresh();
        return () => { alive=false; clearTimeout(timer); clearTimeout(expiry); };
    },[member.id,load,retry,sample]);
    const result=sample || snapshot;
    return <TabScrollView style={{flex:1,backgroundColor:PAPER.background}} contentContainerStyle={{paddingBottom:40}}>
        <PaperScreenHeader title={member.alias} subtitle={circleName + (sample ? ' · Sample' : '')} onBack={close}/>
        <View style={{gap:12,paddingHorizontal:20,maxWidth:600,width:'100%',alignSelf:'center'}}>
            {!result ? <ActivityIndicator accessibilityLabel="Loading subjects" color={PAPER.ink}/> :
                result.failed ? <Panel><Title>Couldn’t refresh subjects</Title>
                    <Button onPress={() => {setSnapshot(null);setRetry(n=>n+1);}}>Try again</Button></Panel> :
                result.subjects?.length ? <Register {...result}/> :
                <Panel><Title>No subjects to show</Title><Note>Your friend chooses which subjects to share. Older results stay hidden until they sync.</Note></Panel>}
        </View>
    </TabScrollView>;
}
