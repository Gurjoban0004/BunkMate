import React, { useState } from 'react';
import { View } from 'react-native';
import PaperScreenHeader from '../common/PaperScreenHeader';
import TabScrollView from '../common/TabScrollView';
import { PAPER } from '../../theme/theme';
import FriendSubjects, { Friends } from './FriendSubjects';
import SectionTabs from '../common/SectionTabs';
import { Button, Comparison, PrivacyButton, Note, Panel, Sharing, Title } from './CircleViews';

const events = [
    { id: 'adi', code: 'ADI', date: '2026-12-24', start: '09:00', end: '10:50', units: 2 },
    { id: 'cn', code: 'CN', date: '2026-12-24', start: '11:00', end: '11:55', units: 1 },
];
const samples = {
    adi: [
        { id: 'me', mine: true, current: 82.4, projected: 77.8, verdict: 'safe' },
        { id: 'arsh', alias: 'Arsh', current: 76.5, projected: 72.2, verdict: 'attend' },
        { id: 'sim', alias: 'Simran', current: 79.4, projected: 75, verdict: 'limit' },
    ],
    cn: [
        { id: 'me', mine: true, current: 85, projected: 81, verdict: 'safe' },
        { id: 'arsh', alias: 'Arsh', current: 80, projected: 76.2, verdict: 'safe' },
        { id: 'sim', alias: 'Simran', verdict: 'safe' },
    ],
};
const roster = [
    ['ADI','Algorithm Design & Implementation'], ['CN','Computer Networks'], ['ADI-L','Algorithms Lab'],
    ['DSOOPS','Object Oriented Programming'], ['AOC','Architecture of Computers'], ['SD','Software Design'],
];
const records = {
    arsh: [[26,34],[16,20],[17,20],[21,28],[18,24],[21,24]],
    sim: [[27,34],null,[13,16],[23,30],[18,22],[20,24]],
};
const register = id => ({subjects:roster.flatMap(([code,name],i) => {
    const counts = records[id][i];
    return counts ? [{code,name,attended:counts[0],delivered:counts[1]}] : [];
})});
const initial = { current: false, projected: false, allowance: false, recovery: false, hidden: [] };

// No account, storage, or network dependencies. Leaving the preview discards all choices.
export default function CirclePreview({ exit }) {
    const [person, openPerson] = useState(null);
    const [count, setCount] = useState(3);
    const [event, choose] = useState('adi');
    const [votes, setVotes] = useState({});
    const [paused, pause] = useState(false);
    const [sharing, save] = useState({ 2: initial, 3: initial });
    const [draft, edit] = useState(null);
    const key = count + event;
    const hidden = sharing[count].hidden.includes(events.find(e => e.id === event).code);
    const rows = samples[event].slice(0, count).map(row => row.mine ? { ...row, vote: votes[key] } : row);
    const data = { count, color: count === 3 ? 'lilac' : 'mint', events, event, rows,
        next: event === 'adi' ? 'cn' : null,
        ranges: [{ dates: [events[0].date], classes: events.length, verdict: 'attend' }] };
    const friend = rows.find(r => r.id === person);
    if (friend && !paused) return <FriendSubjects member={friend} circleName={count === 3 ? 'Campus trio' : 'Lab duo'}
        sample={register(friend.id)} close={() => openPerson(null)}/>;
    return <TabScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: PAPER.background }} contentContainerStyle={{ paddingBottom: 36 }}>
        <PaperScreenHeader title="Circles" subtitle="Preview with sample data" onBack={exit}
            right={draft ? <Button plain onPress={() => edit(null)}>Cancel</Button> : <PrivacyButton onPress={() => edit(sharing[count])} />} />
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 18, gap: 14 }}>
            {draft ? <Panel>
                <Note>{count === 3 ? 'Campus trio' : 'Lab duo'} · Preview only</Note>
                <Sharing value={draft} set={edit} goals={roster.map(([code,name])=>({code,name}))} />
                <Button active onPress={() => { save({ ...sharing, [count]: draft }); edit(null); }}>Save preview</Button>
                <Button danger={!paused} onPress={() => { pause(!paused); edit(null); }}>
                    {paused ? 'Resume sharing' : 'Pause all sharing'}
                </Button>
            </Panel> : paused ? <Panel>
                <Title>Sharing paused</Title>
                <Note>Both sample circles are paused. No real attendance is shared in this preview.</Note>
                <Button active onPress={() => pause(false)}>Resume sharing</Button>
            </Panel> : <>
                <SectionTabs label="Circle" options={[[3,'Campus trio'],[2,'Lab duo']]} value={count} onChange={setCount} />
                <Friends rows={rows} open={openPerson} />
                {hidden && <Note>You’ve hidden this subject from your friends.</Note>}
                <Comparison data={data} choose={choose} vote={v => setVotes({ ...votes, [key]: v })} />
                <Note>Preview choices reset when you leave.</Note>
            </>}
        </View>
    </TabScrollView>;
}
