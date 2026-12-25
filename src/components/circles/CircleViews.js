import React from 'react';
import { StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { PAPER, SERIF_FONT, COLORS } from '../../theme/theme';

const fields = { current: 'Current percentage', projected: 'Projected percentage', allowance: 'Spare periods', recovery: 'Recovery periods' };
const shortDate = iso => {
    const [, month, day] = iso.split('-');
    return Number(day) + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(month) - 1];
};
const verdicts = { safe: 'Safe', limit: 'At limit', attend: 'Attend', unknown: 'Unavailable' };
export const tint = color => ({ lilac: PAPER.lavender, mint: PAPER.sage, peach: PAPER.apricot })[color];
export const kind = n => n < 2 ? 'Just you' : n === 2 ? 'Duo' : n === 3 ? 'Trio' : 'Squad';
const styles = StyleSheet.create({
    line: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    panel: { padding: 16, gap: 12, borderRadius: 20 },
    title: { fontFamily: SERIF_FONT, fontSize: 22, fontWeight: '600' },
    button: { paddingHorizontal: 12, minHeight: 44, justifyContent: 'center', borderRadius: 23 },
    input: { borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 48, fontSize: 16 },
});
export const Line = ({ children }) => <View style={styles.line}>{children}</View>;
export const Panel = ({ children, color }) => <View style={[styles.panel, { backgroundColor: color || PAPER.surface }]}>{children}</View>;
export const Title = ({ children }) => <Text style={[styles.title, { color: PAPER.ink }]}>{children}</Text>;
export const Note = ({ children }) => <Text selectable style={{ color: PAPER.muted, fontSize: 14, lineHeight: 20 }}>{children}</Text>;
export function Button({ children, onPress, active, danger, disabled }) {
    return <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: !!active, disabled: !!disabled }}
        onPress={onPress} disabled={disabled} style={[styles.button, { opacity: disabled ? 0.45 : 1, backgroundColor: active ? PAPER.ink : PAPER.stone }]}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: active ? PAPER.surface : danger ? COLORS.dangerText : PAPER.ink }}>{children}</Text>
    </TouchableOpacity>;
}
export function Input({ label, value, change, max = 32 }) {
    return <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={PAPER.muted}
        maxLength={max} value={value} onChangeText={change} autoCorrect={false}
        style={[styles.input, { borderColor: COLORS.border, color: PAPER.ink }]} />;
}
function Toggle({ label, value, change }) {
    return <View style={styles.line}><Text style={{ flex: 1, color: PAPER.ink }}>{label}</Text>
        <Switch accessibilityLabel={label} value={value} onValueChange={change} /></View>;
}
export function Sharing({ value, set, goals }) {
    return <>
        <Title>What friends can see</Title>
        <Note>Your alias and a verdict for matching classes. Percentages and details start hidden. A vote is visible when you cast it.</Note>
        {Object.entries(fields).map(([key,label]) => <Toggle key={key} label={label}
            value={value[key]} change={v => set({ ...value, [key]: v })} />)}
        <Note>Tap a subject to hide it. New subjects follow these sharing choices.</Note>
        <Line>{goals.map(({code}) => {
            const hidden = value.hidden.includes(code);
            return <Button key={code} active={hidden} onPress={() => set({ ...value,
                hidden: hidden ? value.hidden.filter(x => x !== code) : [...value.hidden,code] })}>
                {hidden ? 'Hidden · ' : ''}{code}
            </Button>;
        })}</Line>
        <Note>{value.paused ? 'Paused' : ['Alias','Verdict',...Object.keys(fields).filter(k => value[k]).map(k => fields[k])].join(' · ')}</Note>
    </>;
}
export function Comparison({ data, choose, vote, sync }) {
    const event = data.events.find(e => e.id === data.event);
    const next = data.events.find(e => e.id === data.next);
    const incomplete = data.rows.some(r => r.verdict === 'unknown');
    const attend = data.rows.some(r => r.verdict === 'attend');
    const edge = data.rows.some(r => r.verdict === 'limit');
    const headline = incomplete ? 'Comparison incomplete' : attend ? 'Attend together' :
        edge ? 'At least one at the limit' : data.count > 1 ? 'Everyone meets their goal' : 'Your projection';
    return <Panel color={tint(data.color)}>
        <Title>{event ? headline : 'No confirmed classes yet'}</Title>
        {event && <>
            <Line>{data.events.map(e => <Button key={e.id} active={data.event === e.id} onPress={() => choose(e.id)}>
                {e.code} · {data.events.some(other => other.date !== e.date) ? shortDate(e.date) + ' · ' : ''}{e.start}
            </Button>)}</Line>
            <Note>{shortDate(event.date)} · {event.start}–{event.end} IST · {event.units} {event.units === 1 ? 'period' : 'periods'}</Note>
            <View style={{ backgroundColor: PAPER.surface, borderRadius: 16, paddingHorizontal: 12 }}>
                <Text style={{ fontSize: 14, color: PAPER.muted, paddingTop: 12 }}>Attendance now → if you skip</Text>
                {data.rows.map((row, index) => {
                    const name = row.mine ? 'You' : row.alias;
                    const [bg, ink] = row.verdict === 'safe' ? [PAPER.sage, PAPER.sageInk] :
                        row.verdict === 'attend' ? [PAPER.apricot, PAPER.apricotInk] :
                        row.verdict === 'limit' ? [PAPER.lavender, PAPER.lavenderInk] : [PAPER.stone, PAPER.muted];
                    const percentages = row.current != null && row.projected != null ? row.current + '% → ' + row.projected + '%' :
                        row.current != null ? row.current + '% now' : row.projected != null ? row.projected + '% after' : null;
                    const detail = [percentages,
                        row.allowance != null && row.allowance + ' spare periods', row.recovery != null && row.recovery + ' to recover',
                        row.vote].filter(Boolean).join(' · ');
                    return <View key={row.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 9,
                        paddingVertical: 12, borderTopColor: PAPER.line, borderTopWidth: index ? StyleSheet.hairlineWidth : 0 }}>
                        <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: PAPER.stone }}>
                            <Text style={{ fontSize: 16, color: PAPER.ink }} accessible={false} aria-hidden>{Array.from(name || '')[0]}</Text>
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                            <Text style={{ color: PAPER.ink, fontWeight: '600', fontSize: 17 }}>{name}</Text>
                            {!!detail && <Note>{detail}</Note>}
                        </View>
                        <View style={{ borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: bg }}>
                            <Text style={{ color: ink, fontSize: 13, fontWeight: '600' }}>{verdicts[row.verdict]}</Text>
                        </View>
                    </View>;
                })}
            </View>
            <Note>Earlier unmarked periods count as missed. Confirm cancellations with your class.</Note>
            {next && <Button onPress={() => choose(next.id)}>Next option · {next.code} · {next.date === event.date ? '' : shortDate(next.date) + ' '}{next.start}</Button>}
            {data.ranges?.length > 0 && <Panel>
                <Title>Compare class days</Title>
                <Note>Only confirmed classes on your timetable count. Friends may have extra classes.</Note>
                {data.ranges.map(r => <View key={r.dates.join()} style={styles.line}>
                    <Text style={{ color:PAPER.ink, flex:1 }}>{r.dates.map(shortDate).join(' + ')} · {r.classes} {r.classes === 1 ? 'class' : 'classes'}</Text>
                    <Text style={{ color:PAPER.ink }}>{verdicts[r.verdict]}</Text>
                </View>)}
            </Panel>}
            <Note>Your vote is visible to the group. It won’t change anyone’s projection.</Note>
            <Line>{['In','Attending','Undecided'].map(choice => <Button key={choice} active={data.rows.find(r => r.mine)?.vote === choice}
                onPress={() => vote(choice)}>{choice}</Button>)}</Line>
        </>}
        {(!event || incomplete) && <><Note>Each friend needs to open Circles and sync. Only published, matching schedules qualify. Private classes stay unavailable.</Note>
            <Button onPress={sync}>Sync college data</Button></>}
    </Panel>;
}
