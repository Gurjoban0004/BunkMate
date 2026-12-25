import { getDayStatus } from '../planner';
import { getErpCoverageDateForSubject } from '../attendance';
import { mapErpToAppState } from '../erpAttendanceMapper';

const subject = { id:'m', name:'Mathematics', code:'MAT111', initialAttended:24, initialTotal:30 };
const state = {
    subjects:[subject], settings:{dangerThreshold:75, lastSubjectSyncDates:{m:'2026-12-17'}},
    latestErpDate:'2026-12-19',
    timetable:{Monday:['13','14','09','10'].map(hour => ({
        subjectId:'m', customStart:hour+':00', customEnd:hour+':50',
    }))},
};
test('separated pairs spend the same allowance in time order',() => {
    const status = getDayStatus(state,'Monday');
    expect(status.status).toBe('partial');
    expect(status.classes.map(s => [s.startTime,s.safe,s.verdict])).toEqual([['09:00',true,'limit'],['13:00',false,'attend']]);
    expect(status.classes[1].newPercentage).toBeCloseTo(70.6,1);
    expect(getErpCoverageDateForSubject('m',state)).toBe('2026-12-17');
    expect(getDayStatus({...state,settings:{dangerThreshold:80}},'Monday').safeCount).toBe(0);
});
test('same-name lab with distinct code never inherits marks or a hard-coded goal',() => {
    const result = mapErpToAppState([{ name:'Mathematics',code:'MAT112',delivered:10,attended:6 }],[subject]);
    expect(result.matchedUpdates).toHaveLength(0);
    expect(result.newSubjects[0].target).toBeNull();
});
test('an ended unpublished pair still reserves its cost on Today',() => {
    const dated = {...state,settings:{dangerThreshold:75,lastSubjectSyncDates:{m:'2026-12-20'}}};
    const result = getDayStatus(dated,'Monday',75,'2026-12-21',new Date(2026,11,21,12));
    expect(result.classes).toHaveLength(1);
    expect(result.classes[0]).toMatchObject({reserved:2, safe:false, startTime:'13:00'});
});
test('stale portal totals suppress a positive Today result',() => {
    const s = {...state, settings:{...state.settings,erpConnected:true,lastErpSync:'2026-12-01T01:00:00Z'}};
    expect(getDayStatus(s,'Monday',75,'2026-12-21',new Date(2026,11,21,8)).status).toBe('unknown');
});
