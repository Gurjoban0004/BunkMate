import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import CirclesScreen from '../CirclesScreen';
import { circleRequest, minimal } from '../../../services/circles';

let mockState;
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ state:mockState }) }));
jest.mock('../../../services/circles', () => ({
    circleRequest:jest.fn(), goalsFor:() => [{code:'MAT111',target:75}],
    inviteCode:s => s, minimal:{hidden:[]}, retryPause:jest.fn(), pauseKey:()=>'pause',
}));
const page = () => <SafeAreaInsetsContext.Provider value={{top:0,bottom:0,left:0,right:0}}>
    <CirclesScreen navigation={{}} />
</SafeAreaInsetsContext.Provider>;
beforeEach(() => {
    mockState = { userId:'a',isOnline:true,settings:{},subjects:[] };
    circleRequest.mockReset();
});
test('the join flow requires review and an explicit accept',async () => {
    circleRequest.mockImplementation(async action => action === 'review'
        ? {name:'Lunch',aliases:['Amar'],revision:'rev'} : {circles:[]});
    const ui = render(page());
    fireEvent.press(await ui.findByText('Join by code'));
    fireEvent.changeText(ui.getByPlaceholderText('Private code or link'),'ABC');
    fireEvent.press(ui.getByText('Review invitation'));
    await ui.findByText('Lunch · Amar');
    expect(circleRequest).not.toHaveBeenCalledWith('join',expect.anything());
    fireEvent.changeText(ui.getByPlaceholderText('Your alias'),'Jay');
    fireEvent.press(ui.getByText('Agree and request to join'));
    await waitFor(() => expect(circleRequest).toHaveBeenCalledWith('join',expect.objectContaining({
        accept:true,alias:'Jay',revision:'rev',sharing:minimal,
    })));
    await ui.findByText(/Request sent/);
});
test('a visible comparison is cleared on loss of connectivity',async () => {
    const circle = {id:'c',count:2,name:'Lunch',color:'mint'};
    circleRequest.mockImplementation(async action => action === 'list' ? {circles:[circle]} : {
        ...circle,sharing:minimal,events:[{id:'e',date:'2026-12-25',code:'MAT111',start:'09:00'}],event:'e',
        rows:[{id:'1',alias:'Jay',mine:true,verdict:'safe'},{id:'2',alias:'Amar',verdict:'attend'}],
    });
    const ui = render(page());
    fireEvent.press(await ui.findByText('Lunch'));
    await ui.findByText('Attend together');
    expect(ui.getAllByText('Amar').length).toBeGreaterThan(0);
    mockState = {...mockState,isOnline:false};
    ui.rerender(page());
    await waitFor(() => expect(ui.queryAllByText('Amar')).toHaveLength(0));
    expect(ui.queryByText('Attend together')).toBeNull();
});

test('admin sample controls stay local and pause both groups', () => {
    const ui = render(<SafeAreaInsetsContext.Provider value={{top:0,bottom:0,left:0,right:0}}>
        <CirclesScreen preview />
    </SafeAreaInsetsContext.Provider>);
    const press = text => fireEvent.press(ui.getByText(text));
    fireEvent.press(ui.getByRole('button',{name:'View Simran’s subjects'}));
    expect(ui.getByText('Across 5 shared subjects')).toBeTruthy();
    expect(ui.queryByText('Computer Networks')).toBeNull();
    fireEvent.press(ui.getByRole('button',{name:'Go back'}));
    fireEvent.press(ui.getByRole('button',{name:'View Arsh’s subjects'}));
    expect(ui.getByText('Across 6 shared subjects')).toBeTruthy();
    expect(ui.getByText('Computer Networks')).toBeTruthy();
    fireEvent.press(ui.getByRole('button',{name:'Go back'}));
    press('Lab duo');
    expect(ui.queryByText('Simran')).toBeNull();
    press(/Next option/);
    expect(ui.getByText('Everyone can skip')).toBeTruthy();
    press('Attending');
    expect(ui.getByText('81%')).toBeTruthy();
    expect(ui.getByRole('button',{name:'Attending'}).props.accessibilityState.selected).toBe(true);
    press('Privacy');
    press('Pause all sharing');
    expect(ui.queryByText('Arsh')).toBeNull();
    press('Resume sharing');
    expect(ui.getByRole('button',{name:'View Arsh’s subjects'})).toBeTruthy();
    expect(circleRequest).not.toHaveBeenCalled();
});

test('preview preserves hidden numbers and keeps votes scoped to a class', () => {
    const ui = render(<SafeAreaInsetsContext.Provider value={{top:0,bottom:0,left:0,right:0}}>
        <CirclesScreen preview />
    </SafeAreaInsetsContext.Provider>);
    fireEvent.press(ui.getByText('Attending'));
    fireEvent.press(ui.getByText(/Next option/));
    expect(ui.getAllByText('—')).toHaveLength(2);
    expect(ui.queryByText('79.4%')).toBeNull();
    expect(ui.getByRole('button',{name:'Attending'}).props.accessibilityState.selected).toBe(false);
    fireEvent.press(ui.getByText(/ADI ·/));
    expect(ui.getByRole('button',{name:'Attending'}).props.accessibilityState.selected).toBe(true);
    expect(circleRequest).not.toHaveBeenCalled();
});

test('friend attendance is fetched only on tap and disappears offline', async () => {
    const circle = {id:'c', count:2, name:'Study group', color:'mint'};
    circleRequest.mockImplementation(async action => {
        if (action === 'list') return {circles:[circle]};
        if (action === 'subjects') return {subjects:[{code:'BIO111',name:'Biology',attended:8,delivered:10}]};
        return {...circle,sharing:minimal,events:[],rows:[
            {id:'1',alias:'Jay',mine:true,verdict:'unknown'},{id:'2',alias:'Amar',verdict:'unknown'},
        ]};
    });
    const ui = render(page());
    fireEvent.press(await ui.findByText('Study group'));
    const friend = await ui.findByRole('button',{name:'View Amar’s subjects'});
    expect(circleRequest).not.toHaveBeenCalledWith('subjects',expect.anything());
    fireEvent.press(friend);
    await ui.findByText('Biology');
    expect(circleRequest).toHaveBeenCalledWith('subjects',{id:'c',member:'2'});
    mockState = {...mockState,isOnline:false};
    ui.rerender(page());
    expect(ui.queryByText('Biology')).toBeNull();
});
