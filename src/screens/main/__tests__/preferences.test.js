import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { PreferencesHome, Appearance } from '../../../components/settings/Preferences';

test('Settings maps summaries to sections and hides unavailable features', () => {
    const open = jest.fn();
    const sync = jest.fn();
    const ui = render(<PreferencesHome name="Jay" status="Connected" open={open} sync={sync}
        values={{privacy:false,appearance:'Linen',reminders:'On'}}/>);
    expect(ui.queryByText('Circles privacy')).toBeNull();
    fireEvent.press(ui.getByText('Linen'));
    expect(open).toHaveBeenCalledWith('appearance');
    fireEvent.press(ui.getByText('Reminders'));
    expect(open).toHaveBeenCalledWith('reminders');
    fireEvent.press(ui.getByText('Sync'));
    expect(sync).toHaveBeenCalledTimes(1);
});
test('Linen keeps its stored palette id when switching appearance', () => {
    const update = jest.fn();
    const ui = render(<Appearance theme="light" palette="editorial" update={update}/>);
    const linen = ui.getByRole('radio',{name:'Linen'});
    expect(linen.props.accessibilityState.checked).toBe(true);
    fireEvent.press(linen);
    expect(update).toHaveBeenCalledWith('uiPalette','editorial');
    fireEvent.press(ui.getByText('Dark'));
    expect(update).toHaveBeenCalledWith('theme','dark');
});
