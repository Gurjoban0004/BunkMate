import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import CirclesScreen from '../CirclesScreen';
import { circleRequest, minimal } from '../../../services/circles';

let mockState;
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ state: mockState }) }));
jest.mock('../../../services/circles', () => ({
    circleRequest: jest.fn(),
    goalsFor: () => [{ code: 'MAT111', target: 75 }],
    inviteCode: (s) => s,
    minimal: { hidden: [], published: [], paused: false, current: false, projected: false, allowance: false, recovery: false },
    retryPause: jest.fn(),
    pauseKey: () => 'pause',
}));

const page = () => (
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}>
        <CirclesScreen navigation={{}} />
    </SafeAreaInsetsContext.Provider>
);

beforeEach(() => {
    mockState = { userId: 'a', isOnline: true, settings: {}, subjects: [] };
    circleRequest.mockReset();
});

test('the join flow requires review and an explicit accept', async () => {
    circleRequest.mockImplementation(async (action) =>
        action === 'review' ? { name: 'Lunch', aliases: ['Amar'], revision: 'rev' } : { circles: [] }
    );
    const ui = render(page());
    fireEvent.press(await ui.findByText('Join by code'));
    fireEvent.changeText(ui.getByPlaceholderText('Private code or link'), 'ABC');
    fireEvent.press(ui.getByText('Review invitation'));
    await ui.findByText('Lunch · Amar');
    expect(circleRequest).not.toHaveBeenCalledWith('join', expect.anything());
    fireEvent.changeText(ui.getByPlaceholderText('Your alias'), 'Jay');
    fireEvent.press(ui.getByText('Agree and request to join'));
    await waitFor(() =>
        expect(circleRequest).toHaveBeenCalledWith(
            'join',
            expect.objectContaining({
                accept: true,
                alias: 'Jay',
                revision: 'rev',
                sharing: minimal,
            })
        )
    );
    await ui.findByText(/Request sent/);
});

test('single-group auto-opens without switcher and clears comparison on loss of connectivity', async () => {
    const circle = { id: 'c', count: 2, name: 'Lunch', color: 'mint' };
    circleRequest.mockImplementation(async (action) =>
        action === 'list'
            ? { circles: [circle] }
            : {
                  ...circle,
                  sharing: minimal,
                  events: [{ id: 'e', date: '2026-12-25', code: 'MAT111', start: '09:00', units: 2 }],
                  event: 'e',
                  rows: [
                      { id: '1', alias: 'Jay', mine: true, verdict: 'safe', current: 82, projected: 78 },
                      { id: '2', alias: 'Amar', verdict: 'attend', current: 76, projected: 72 },
                  ],
              }
    );
    const ui = render(page());
    await ui.findByText('Amar needs this one to stay above 75%.');
    // Single group hides group-switcher tabs cleanly
    expect(ui.queryByRole('tab')).toBeNull();
    expect(ui.getAllByText('Amar').length).toBeGreaterThan(0);

    mockState = { ...mockState, isOnline: false };
    ui.rerender(page());
    await waitFor(() => expect(ui.queryAllByText('Amar')).toHaveLength(0));
    expect(ui.queryByText('Amar needs this one to stay above 75%.')).toBeNull();
});

test('multi-group shows circle switcher tabs cleanly', async () => {
    const circles = [
        { id: 'c1', count: 4, name: 'Squad', color: 'lilac' },
        { id: 'c2', count: 2, name: 'Duo', color: 'mint' },
    ];
    circleRequest.mockImplementation(async (action) =>
        action === 'list'
            ? { circles }
            : {
                  ...circles[0],
                  sharing: minimal,
                  events: [{ id: 'e', date: '2026-12-25', code: 'ADI', start: '09:00', units: 2 }],
                  event: 'e',
                  rows: [
                      { id: '1', alias: 'Jay', mine: true, verdict: 'safe', current: 82, projected: 78 },
                      { id: '2', alias: 'Amar', verdict: 'safe', current: 86, projected: 83 },
                  ],
              }
    );
    const ui = render(page());
    await ui.findByRole('tab', { name: /Squad/ });
    expect(ui.getByRole('tab', { name: /Duo/ })).toBeTruthy();
});

test('admin sample controls stay local, compare friends, unhide subjects, and pause both groups', async () => {
    const ui = render(
        <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}>
            <CirclesScreen preview />
        </SafeAreaInsetsContext.Provider>
    );
    const press = (text) => fireEvent.press(ui.getByText(text));

    // Open Dev directly from the member row (no Friends -> All feed)
    fireEvent.press(ui.getByRole('button', { name: 'View Dev’s subjects' }));
    expect(ui.getByText(/5 shared subjects/)).toBeTruthy();
    expect(ui.getByText('3 shared skips: ADI, CN, SD')).toBeTruthy();
    expect(ui.getByText(/Your DSOOPS is hidden/)).toBeTruthy();

    // Live Unhide on DSOOPS
    fireEvent.press(ui.getByRole('button', { name: 'Unhide DSOOPS' }));
    await waitFor(() => expect(ui.queryByText(/Your DSOOPS is hidden/)).toBeNull());

    // Switch directly to Meera (private) via friend switcher rail
    fireEvent.press(ui.getByText('Meera'));
    expect(ui.getByText(/Subjects kept/)).toBeTruthy();

    // Pop back to Circles
    fireEvent.press(ui.getByRole('button', { name: 'Go back' }));

    // Switch group Squad -> Trio
    fireEvent.press(ui.getByText(/Trio/));
    expect(ui.queryByText('Dev')).toBeNull();
    expect(ui.getByText('Simran')).toBeTruthy();

    // Select CN (Best skip -> All 3 safe)
    press('CN');
    expect(ui.getByText('Best skip')).toBeTruthy();
    expect(ui.getByText(/All 3/)).toBeTruthy();

    // Vote Class in floating poll dock
    fireEvent.press(ui.getByRole('button', { name: 'Vote Class' }));
    expect(ui.getByText('81.0%')).toBeTruthy();
    expect(ui.getByRole('button', { name: 'Vote Class' }).props.accessibilityState.selected).toBe(true);

    // Open draggable Privacy sheet & Pause all
    fireEvent.press(ui.getByRole('button', { name: 'Privacy' }));
    expect(ui.getByText('What friends see')).toBeTruthy();
    press('Pause all');
    expect(ui.queryByText('Arsh')).toBeNull();
    press('Resume sharing');
    expect(ui.getByRole('button', { name: 'View Arsh’s subjects' })).toBeTruthy();
    expect(circleRequest).not.toHaveBeenCalled();
});

test('preview preserves hidden numbers and keeps votes scoped to a class', () => {
    const ui = render(
        <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}>
            <CirclesScreen preview />
        </SafeAreaInsetsContext.Provider>
    );
    // Meera has private numbers on Today
    expect(ui.getByText('Numbers private')).toBeTruthy();

    // Vote Class on Today, switch to ADI -> still Unsure, switch back to Today -> Class
    fireEvent.press(ui.getByRole('button', { name: 'Vote Class' }));
    expect(ui.getByRole('button', { name: 'Vote Class' }).props.accessibilityState.selected).toBe(true);
    fireEvent.press(ui.getByText('ADI'));
    expect(ui.getByRole('button', { name: 'Vote Class' }).props.accessibilityState.selected).toBe(false);
    fireEvent.press(ui.getByText('Today'));
    expect(ui.getByRole('button', { name: 'Vote Class' }).props.accessibilityState.selected).toBe(true);
    expect(circleRequest).not.toHaveBeenCalled();
});

test('friend attendance is fetched only on tap and disappears offline', async () => {
    const circle = { id: 'c', count: 2, name: 'Study group', color: 'mint' };
    circleRequest.mockImplementation(async (action) => {
        if (action === 'list') return { circles: [circle] };
        if (action === 'subjects')
            return { subjects: [{ code: 'BIO111', name: 'Biology', attended: 8, delivered: 10 }] };
        return {
            ...circle,
            sharing: minimal,
            events: [],
            rows: [
                { id: '1', alias: 'Jay', mine: true, verdict: 'unknown' },
                { id: '2', alias: 'Amar', verdict: 'unknown' },
            ],
        };
    });
    const ui = render(page());
    const friend = await ui.findByRole('button', { name: 'View Amar’s subjects' });
    expect(circleRequest).not.toHaveBeenCalledWith('subjects', expect.anything());
    fireEvent.press(friend);
    await ui.findByText('BIO111');
    expect(circleRequest).toHaveBeenCalledWith('subjects', { id: 'c', member: '2' });
    mockState = { ...mockState, isOnline: false };
    ui.rerender(page());
    expect(ui.queryByText('BIO111')).toBeNull();
});
