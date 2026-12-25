import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { PALETTES, PAPER, COLORS } from '../../theme/theme';
import SectionTabs from '../common/SectionTabs';

const entries = {
    attendance: ['Attendance','M4 6h16v15H4zM4 10h16M8 3v6M16 3v6M8 15l2 2 5-5'],
    reminders: ['Reminders','M4 17h16l-2-4V9a6 6 0 00-12 0v4l-2 4M10 20q2 3 4 0'],
    appearance: ['Appearance','M12 3a9 9 0 100 18c4 0-1-6 4-6 7 0 6-12-4-12ZM7 11h.2M10 7.5h.2M15 8h.2M17 11h.2'],
    privacy: ['Circles privacy','M12 2l8 3v6q0 6-8 11-8-5-8-11V5zM9 11l2 2 4-4'],
    college: ['College connection','M2 9l10-6 10 6-10 5zM6 12v5q6 5 12 0v-5M21 10v6'],
    history: ['Sync history','M3 5v5h5M3 10a9 9 0 119 11 9 9 0 01-8-5M12 7v6l3 2'],
    account: ['Account & data','M16 7a4 4 0 11-8 0 4 4 0 018 0ZM4 21a8 7 0 0116 0'],
    about: ['About Presence','M21 12a9 9 0 11-18 0 9 9 0 0118 0ZM12 11v5M12 7v.5'],
};
export const pageTitle = key => entries[key]?.[0] || 'Settings';
const pressed = ({pressed}) => ({opacity:pressed ? 0.62 : 1});
export function PreferencesHome({ open, name, status, sync, syncing, values }) {
    const groups = [['attendance','reminders','appearance','privacy'],['college','history','account','about']];
    return <View style={{gap:20,paddingHorizontal:20}}>
        <View style={{backgroundColor:PAPER.sage,borderRadius:21,flexDirection:'row',alignItems:'center',padding:16,gap:12}}>
            <View style={{flex:1,gap:4}}>
                <Text style={{fontSize:22,lineHeight:27,fontWeight:'700',color:PAPER.sageInk,letterSpacing:-0.5}}>{name || 'My account'}</Text>
                <Text style={{fontSize:14,lineHeight:19,color:PAPER.sageInk}}>{status}</Text>
            </View>
            <Pressable onPress={sync || (() => open('college'))} disabled={syncing} accessibilityRole="button"
                style={s => [pressed(s), {minHeight:48,paddingHorizontal:14,justifyContent:'center',backgroundColor:PAPER.surface,borderRadius:14}]}>
                <Text style={{fontWeight:'600',fontSize:14,color:PAPER.ink}}>{syncing ? 'Syncing…' : sync ? 'Sync' : 'Connect'}</Text>
            </Pressable>
        </View>
        {groups.map(group => <View key={group[0]} style={{borderRadius:20,borderWidth:1,borderColor:PAPER.line,backgroundColor:PAPER.surface}}>
            {group.filter(k => values[k] !== false).map((key,i) => {
                const [title,path] = entries[key];
                return <Pressable key={key} accessibilityRole="button" onPress={() => open(key)}
                    style={s=>[pressed(s), {flexDirection:'row',alignItems:'center',paddingHorizontal:14,gap:12}]}>
                    <Svg width={21} height={21} viewBox="0 0 24 24" aria-hidden>
                        <Path d={path} stroke={PAPER.secondary} strokeLinecap="round" strokeLinejoin="round" fill="none" strokeWidth={1.7}/>
                    </Svg>
                    <View style={{flex:1, minHeight:57, paddingVertical:12, flexDirection:'row',alignItems:'center',
                        gap:8, borderColor:PAPER.line, borderTopWidth:i?1:0}}>
                        <Text style={{fontSize:16,lineHeight:21,flex:1,fontWeight:'500',color:PAPER.ink}}>{title}</Text>
                        {!!values[key] && <Text style={{maxWidth:'42%',fontSize:14,color:PAPER.secondary,textAlign:'right'}}>{values[key]}</Text>}
                        <Svg width={13} height={18} viewBox="0 0 13 18" aria-hidden>
                            <Path d="M3 3l6 6-6 6" stroke={PAPER.secondary} strokeWidth={1.6} fill="none" strokeLinecap="round"/>
                        </Svg>
                    </View>
                </Pressable>;
            })}
        </View>)}
    </View>;
}

export function Appearance({theme, palette, update}) {
    return <View style={{paddingHorizontal:20,gap:16}}>
        <SectionTabs label="Appearance" value={theme} onChange={v=>update('theme',v)} options={[[ 'light','Light' ],[ 'dark','Dark' ]]}/>
        <Text style={{fontSize:15,lineHeight:21,color:PAPER.secondary}}>Choose your subject colours. The same colours follow each class across the app.</Text>
        <View accessibilityRole="radiogroup" style={{backgroundColor:PAPER.surface,borderRadius:20,borderWidth:1,borderColor:PAPER.line,paddingHorizontal:16}}>
            {Object.values(PALETTES).map((item,i) => {
                const selected = palette === item.id;
                const colors = item[theme]?.subjectPalette || item.swatches;
                return <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{checked:selected}} accessibilityLabel={item.name}
                    onPress={()=>update('uiPalette', item.id)} style={s=>[pressed(s),{minHeight:62,borderTopWidth:i?1:0,
                        borderColor:PAPER.line,flexDirection:'row',alignItems:'center',gap:12,paddingVertical:10}]}>
                    <View style={{flex:1,gap:3}}>
                        <Text style={{fontSize:16,fontWeight:'600',color:PAPER.ink}}>{item.name}</Text>
                        <Text style={{fontSize:13,lineHeight:18,color:PAPER.secondary}}>{item.description}</Text>
                    </View>
                    <View style={{flexDirection:'row'}}>{colors.slice(0,4).map((bg,j)=>
                        <View key={j} style={{width:22,height:22,borderRadius:11,marginLeft:-5,backgroundColor:bg,borderWidth:2,borderColor:PAPER.surface}}/>)}</View>
                    <View style={{width:20,height:20,borderRadius:10,borderWidth:selected?6:1.5,borderColor:selected?PAPER.ink:COLORS.textMuted}}/>
                </Pressable>;
            })}
        </View>
    </View>;
}
