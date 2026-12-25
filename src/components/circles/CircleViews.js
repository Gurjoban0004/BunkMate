import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';
import SectionTabs from '../common/SectionTabs';
import Svg, { Circle, Path } from 'react-native-svg';
import { PAPER, COLORS, TABULAR } from '../../theme/theme';

const fields = { current: 'Attendance now', projected: 'If you skip', allowance: 'Spare periods', recovery: 'Periods to recover' };
const verdicts = { safe: 'Can skip', limit: 'At limit', attend: 'Attend', unknown: 'Unavailable' };
const voteLabels = { In: 'Skipping', Attending: 'Attending', Undecided: 'Unsure' };
export const tint = color => ({ lilac: PAPER.lavender, mint: PAPER.sage, peach: PAPER.apricot })[color];
export const kind = n => n < 2 ? 'Just you' : n === 2 ? 'Duo' : n === 3 ? 'Trio' : n + ' friends';
const shortDate = iso => {
    const [, month, day] = iso.split('-');
    return Number(day) + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(month) - 1];
};
const height = Platform.OS === 'android' ? 48 : 44;
const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    wrap: { flexWrap: 'wrap' },
    panel: { padding: 16, gap: 12, borderRadius: 20, borderWidth: 1 },
    title: { fontSize: 19, lineHeight: 24, letterSpacing: -0.5, fontWeight: '700' },
    button: { paddingHorizontal: 14, paddingVertical: 10, minHeight: height, alignItems: 'center', justifyContent: 'center', borderRadius: 13, flexShrink: 1 },
    label: { fontSize: 14, lineHeight: 19, fontWeight: '600', textAlign: 'center' },
    input: { borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 48, fontSize: 16 },
    note: { fontSize: 14, lineHeight: 20 },
    segment: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: height, borderRadius: 11, paddingHorizontal: 3 },
    track: { flexDirection: 'row', padding: 4, borderRadius: 15 },
    rule: { borderTopWidth: StyleSheet.hairlineWidth },
    avatar: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
    name: { fontSize: 16, fontWeight: '600', lineHeight: 21, letterSpacing: -0.25 },
    meta: { fontSize: 13, lineHeight: 18 },
    number: { ...TABULAR, fontWeight: '600', fontSize: 16, letterSpacing: -0.4, lineHeight: 22 },
    hero: { fontWeight: '700', fontSize: 25, lineHeight: 30, letterSpacing: -0.8 },
});
const touch = ({pressed}) => ({ opacity: pressed ? 0.62 : 1 });
export const Line = ({ children }) => <View style={[styles.row, styles.wrap]}>{children}</View>;
export const Panel = ({ children, color }) => <View style={[styles.panel, { backgroundColor: color || PAPER.surface, borderColor: PAPER.line }]}>{children}</View>;
export const Title = ({ children }) => <Text accessibilityRole="header" style={[styles.title, { color: PAPER.ink }]}>{children}</Text>;
export const Note = ({ children }) => <Text selectable style={[styles.note, { color: PAPER.secondary }]}>{children}</Text>;
export function Button({ children, onPress, active, danger, disabled, plain }) {
    return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }}
        onPress={onPress} disabled={disabled} style={({pressed}) => [styles.button, { opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
            backgroundColor: active ? PAPER.ink : plain ? 'transparent' : COLORS.inputBackground }]}>
        <Text style={[styles.label, { color: active ? PAPER.surface : danger ? COLORS.dangerText : PAPER.ink }]}>{children}</Text>
    </Pressable>;
}
export function Input({ label, value, change, max = 32 }) {
    return <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={PAPER.secondary}
        maxLength={max} value={value} onChangeText={change} autoCorrect={false}
        style={[styles.input, { borderColor: PAPER.line, color: PAPER.ink }]} />;
}

export function Segments({ options, value, onChange, solid = false }) {
    return <View style={[styles.track, { backgroundColor: COLORS.inputBackground }]}>
        {options.map(([id,label]) => {
            const selected = value === id;
            return <Pressable key={id} accessibilityRole="button" accessibilityState={{selected}}
                onPress={() => onChange(id)} style={state => [touch(state), styles.segment, {
                    backgroundColor: selected ? (solid ? PAPER.ink : PAPER.surface) : 'transparent',
                }]}>
                <Text style={[styles.label, { color: selected ? (solid ? PAPER.surface : PAPER.ink) : PAPER.secondary }]}>{label}</Text>
            </Pressable>;
        })}
    </View>;
}

export function PrivacyButton({ onPress }) {
    return <Pressable accessibilityRole="button" onPress={onPress} style={s => [touch(s), styles.row, {minHeight:height, paddingHorizontal:6}]}>
        <Svg width={17} height={18} viewBox="0 0 20 22" fill="none" stroke={PAPER.ink} strokeLinecap="round" strokeWidth={1.7} aria-hidden>
            <Path d="M5.5 9V6a4.5 4.5 0 019 0v3M4 9h12a2 2 0 012 2v7a2 2 0 01-2 2H4a2 2 0 01-2-2v-7a2 2 0 012-2M10 13v3" />
        </Svg>
        <Text style={[styles.label,{color:PAPER.ink}]}>Privacy</Text>
    </Pressable>;
}

function Toggle({ label, value, change }) {
    return <View style={[styles.row,styles.rule,{minHeight:height,borderColor:PAPER.line}]}>
        <Text style={{ flex:1, color:PAPER.ink, fontSize:15 }}>{label}</Text>
        <Switch accessibilityLabel={label} value={!!value} onValueChange={change} trackColor={{false: COLORS.textMuted, true: COLORS.successDark}} thumbColor="#fff" />
    </View>;
}
export function Sharing({ value, set, goals }) {
    const visible = goals.filter(g => !value.hidden.includes(g.code));
    const published = value.published || [];
    const all = visible.length > 0 && visible.every(g => published.includes(g.code));
    return <>
        <Title>Subject list</Title>
        <Note>Share subject names, periods attended, totals and percentages with this circle. New subjects stay private.</Note>
        {visible.length > 0 ? <>
            <Toggle label="Share all current subjects" value={all}
                change={on => set({...value, published:on ? visible.map(g=>g.code) : []})} />
            <Disclosure label={'Choose subjects · ' + visible.filter(g => published.includes(g.code)).length + ' shared'}>
                {visible.map(g => <Toggle key={g.code} label={g.name || g.code} value={published.includes(g.code)}
                    change={show => set({...value,published: show ? [...published,g.code] : published.filter(code=>code!==g.code)})}/>)}
            </Disclosure>
        </> : <Note>No eligible subjects. Sync your college account or unhide a class.</Note>}
        <Title>Class comparisons</Title>
        <Note>Friends see your alias, your class verdict and any vote you cast. Choose which numbers to add.</Note>
        <View>{Object.entries(fields).map(([key,label]) => <Toggle key={key} label={label}
            value={value[key]} change={v => set({ ...value, [key]: v })} />)}</View>
        {goals.length > 0 && <>
            <Disclosure label="Visible classes">
            <Note>Turning off a class hides it from both comparisons and your subject list.</Note>
            <View>{goals.map(({code,name}) => <Toggle key={code} label={name || code} value={!value.hidden.includes(code)}
                change={show => set({ ...value, published:published.filter(x => x !== code), hidden: show ? value.hidden.filter(x => x !== code) : [...value.hidden,code] })} />)}</View>
            </Disclosure>
        </>}
    </>;
}

function statusColor(verdict) {
    return ({safe:PAPER.sageInk, attend:PAPER.apricotInk, limit:PAPER.warningInk})[verdict] || PAPER.secondary;
}

// Each arc represents one person. Private or unmatched results stay neutral.
function GroupMark({ rows }) {
    const n = Math.max(1,rows.length);
    const length = Math.PI * 48 / n;
    return <Svg width={60} height={60} viewBox="0 0 60 60" aria-hidden>
        {rows.map((row,i) => <Circle key={row.id} cx={30} cy={30} r={24} fill="none" stroke={statusColor(row.verdict)}
            strokeWidth={5} strokeLinecap="round" strokeDasharray={[length-9,Math.PI*48-length+9]}
            transform={'rotate(' + (i*360/n-80) + ' 30 30)'}/>)}
        <Path d="M18 38c1-8 15-8 16 0M35 31c4 0 7 2 7 6M33 22a4 4 0 010 7M30 25a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0"
            fill="none" stroke={PAPER.ink} strokeWidth={2} strokeLinecap="round" />
    </Svg>;
}

function Member({row, compact, index}) {
    const name = row.mine ? 'You' : row.alias;
    const info = [row.allowance != null && row.allowance + ' spare', row.recovery != null && row.recovery + ' to recover',
        !row.mine && voteLabels[row.vote]].filter(Boolean).join(' · ');
    const status = statusColor(row.verdict);
    const number = (v, label, after) => <Text accessibilityLabel={label + (v == null ? ' hidden' : ' ' + v + '%')}
        style={[styles.number, { textAlign:'right', width:compact ? '26%' : '23%', fontSize:compact ? 14 : 16,
            color:v == null ? PAPER.secondary : after ? status : PAPER.ink }]}>{v == null ? '—' : v + '%'}</Text>;
    return <View style={[styles.rule, { borderColor:PAPER.line, paddingVertical:13 }]}>
        <View style={styles.row}>
            {!compact && <View style={[styles.avatar,{ backgroundColor:[PAPER.lavender,PAPER.sage,PAPER.apricot][index%3] }]}>
                <Text aria-hidden style={[styles.label,{color:PAPER.ink}]}>{Array.from(name || '?')[0].toUpperCase()}</Text>
            </View>}
            <View style={{flex:1}}>
                <Text style={[styles.name,{color:PAPER.ink}]}>{name}</Text>
                <Text style={[styles.meta,{color:status, fontWeight:'500'}]}>{verdicts[row.verdict] || verdicts.unknown}</Text>
            </View>
            {number(row.current,'Now',false)}
            {number(row.projected,'After skipping',true)}
        </View>
        {!!info && <Text style={[styles.meta,{color:PAPER.secondary,marginTop:4,marginLeft:compact ? 0 : 42}]}>{info}</Text>}
    </View>;
}

function Disclosure({label, children}) {
    const [open,set] = useState(false);
    return <View style={[styles.rule,{borderColor:PAPER.line}]}>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={() => set(!open)}
            style={s => [styles.row,touch(s), {minHeight:height}]}>
            <Text style={{fontSize:15,fontWeight:'500',color:PAPER.ink,flex:1}}>{label}</Text>
            <Svg aria-hidden width={18} height={18} viewBox="0 0 20 20"><Path d={open?'M5 12l5-5 5 5':'M5 8l5 5 5-5'}
                stroke={PAPER.secondary} fill="none" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" /></Svg>
        </Pressable>
        {open && <View style={{gap:10,paddingBottom:14}}>{children}</View>}
    </View>;
}
export { Disclosure };

export function Comparison({ data, choose, vote, sync }) {
    const [allClasses, showAll] = useState(false);
    const {width,fontScale} = useWindowDimensions();
    const compact = width < 350 || fontScale > 1.15;
    const event = data.events.find(e => e.id === data.event);
    const next = data.events.find(e => e.id === data.next);
    const many = data.events.length > 3;
    const visibleEvents = many && !allClasses ? [event].filter(Boolean) : data.events;
    const incomplete = !data.rows.length || data.rows.length !== data.count || data.rows.some(r => !['attend','limit','safe'].includes(r.verdict));
    const attend = data.rows.filter(r => r.verdict === 'attend');
    const edge = data.rows.filter(r => r.verdict === 'limit');
    const mine = data.rows.find(r => r.mine);
    const decision = incomplete ? 'Missing attendance' : data.count === 1 ? 'Your projection' : attend.length ? 'Attend together' :
        edge.length ? 'Right at the limit' : 'Everyone can skip';
    const result = attend.length ? attend : edge;
    const who = result.length === 1 ? (result[0].mine ? 'You' : result[0].alias) : result.length + ' members';
    const reason = incomplete ? 'Some results are private or out of date.' : result.length
        ? who + (attend.length ? ' would fall below target.' : ' would land exactly on target.')
        : data.count === 1 ? 'You would stay above target.' : 'You would all stay above target.';
    const col = { ...styles.meta, fontWeight:'500', color:PAPER.secondary, textAlign:'right', width:compact ? '26%' : '23%' };
    return <View style={{gap:18}}>
        {!event ? <Title>No confirmed classes yet</Title> : <>
            <View style={{gap:4}}>
                <View style={[styles.row, styles.wrap, {justifyContent:'space-between'}]}>
                    <Title>{shortDate(event.date)} · {event.units || 1} {event.units > 1 ? 'periods' : 'period'}</Title>
                    {many ? <Pressable accessibilityRole="button" accessibilityState={{expanded:allClasses}}
                        onPress={() => showAll(!allClasses)} style={s => [touch(s),{minHeight:height,justifyContent:'center'}]}>
                        <Text style={[styles.label,{color:PAPER.secondary}]}>{allClasses ? 'Show less' : 'Change class'}</Text>
                    </Pressable> : next && <Pressable accessibilityRole="button" onPress={() => choose(next.id)} style={s => [touch(s),{minHeight:height,justifyContent:'center'}]}>
                        <Text style={[styles.label,{color:PAPER.secondary}]}>Next option →</Text>
                    </Pressable>}
                </View>
                {!many && visibleEvents.length > 1 ? <SectionTabs label="Class" value={data.event} onChange={choose}
                    options={visibleEvents.map(e => [e.id, e.code + ' · ' + (e.date === event.date ? '' : shortDate(e.date)+' · ') + e.start])} /> :
                    visibleEvents.map(e => <Pressable key={e.id} accessibilityRole="button" disabled={!allClasses} accessibilityState={{selected:e.id===data.event}}
                        onPress={() => {showAll(false); choose(e.id);}} style={s => [touch(s),{minHeight:height,justifyContent:'center',
                            borderBottomWidth:1,borderBottomColor:PAPER.line}]}>
                        <Text style={[styles.label,{textAlign:'left',color:e.id===data.event ? PAPER.ink : PAPER.secondary}]}>
                            {e.code} · {e.date === event.date ? '' : shortDate(e.date)+' · '}{e.start}
                        </Text>
                    </Pressable>)}
            </View>
            <View style={[styles.row,{gap:14}]}>
                <GroupMark rows={data.rows}/>
                <View style={{flex:1, gap:3}} accessibilityLiveRegion="polite">
                    <Text style={[styles.hero,{color:PAPER.ink}]}>{decision}</Text>
                    <Note>{reason}</Note>
                </View>
            </View>
            <View style={{backgroundColor:PAPER.surface,borderColor:PAPER.line,borderWidth:1,borderRadius:20,paddingHorizontal:compact?12:16,paddingTop:14}}>
                <View style={[styles.row,{paddingBottom:11}]}>
                    <Text style={[styles.meta,{flex:1,fontWeight:'500',color:PAPER.secondary}]}>Member</Text>
                    <Text style={col}>Now</Text><Text style={col}>If skipped</Text>
                </View>
                {data.rows.map((r,i) => <Member key={r.id} row={r} index={i} compact={compact} />)}
                {data.rows.some(r => r.current == null || r.projected == null) && <View style={{paddingBottom:12}}><Note>—  Private or unavailable</Note></View>}
            </View>
            <View style={{gap:9}}>
                <View style={[styles.row,styles.wrap,{justifyContent:'space-between'}]}>
                    <Title>Your plan</Title><Text style={[styles.meta,{color:PAPER.secondary}]}>Visible to your circle</Text>
                </View>
                <Segments options={Object.entries(voteLabels)} value={mine?.vote} onChange={vote} solid />
                {many && next && <Button onPress={() => choose(next.id)}>Next option · {next.code} · {shortDate(next.date)} at {next.start}</Button>}
            </View>
        </>}
        {(!event || incomplete) && <View style={{gap:10}}>
            <Note>Each member needs a synced timetable and a matching class. Hidden subjects stay private.</Note>
            {sync && <Button onPress={sync}>Sync college data</Button>}
        </View>}
        {event && <View>
            {data.ranges?.length > 0 && <Disclosure label="Compare class days">
                <Note>Only confirmed classes on your timetable count. Friends may have other classes.</Note>
                {data.ranges.map(r => <View key={r.dates.join()} style={styles.row}>
                    <Text style={{color:PAPER.ink,flex:1}}>{r.dates.map(shortDate).join(' + ')} · {r.classes} {r.classes===1?'class':'classes'}</Text>
                    <Text style={{color:statusColor(r.verdict)}}>{verdicts[r.verdict]}</Text>
                </View>)}
            </Disclosure>}
            <Disclosure label="How we calculate this">
                <Note>Each person has their own attendance goal. Votes leave attendance unchanged. Earlier unmarked periods count as missed. Confirm cancellations with your class. Times are in IST.</Note>
            </Disclosure>
        </View>}
    </View>;
}
