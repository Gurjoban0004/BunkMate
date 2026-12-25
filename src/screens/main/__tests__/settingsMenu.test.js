import React from 'react';
import { Platform } from 'react-native';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import SettingsScreen from '../SettingsScreen';

jest.mock('../../../context/AppContext', () => ({ useApp: () => ({
    state:{userId:'test',userName:'Jay',settings:{erpConnected:true},subjects:[]},
    circlesEnabled:true,dispatch:jest.fn(),triggerErpSync:jest.fn(),
}) }));
jest.mock('../../../config/firebase', () => ({}));
jest.mock('../../../storage/storage', () => ({}));
jest.mock('../../../storage/researchStorage', () => ({}));
jest.mock('../../../services/erpService', () => ({}));
jest.mock('../../../utils/errorCrumbs', () => ({getErrorCrumbs:async()=>['sample']}));
jest.mock('../../../utils/notifications', () => ({androidPermission:async()=>false}));
jest.mock('../../../services/ota', () => ({updatesModule:()=>({isEnabled:true,updateId:'demo1234'})}));
test('Android Settings offers one update action and one diagnostics row, with back navigation',async () => {
    const platform = Platform.OS;
    try {
        Platform.OS = 'android';
        const ui = render(<SafeAreaInsetsContext.Provider value={{top:0,bottom:0,left:0,right:0}}>
            <SettingsScreen navigation={{canGoBack:()=>true,isFocused:()=>true}}/>
        </SafeAreaInsetsContext.Provider>);
        fireEvent.press(ui.getByText('About Presence'));
        await waitFor(()=>expect(ui.getAllByText(/Diagnostics/)).toHaveLength(1));
        expect(ui.getAllByText('Check updates')).toHaveLength(1);
        fireEvent.press(ui.getByRole('button',{name:'Go back'}));
        fireEvent.press(ui.getByText('Reminders'));
        expect(ui.getByText('Morning plan')).toBeTruthy();
        expect(ui.getByText('Goal alerts')).toBeTruthy();
        expect(ui.queryByText('Check updates')).toBeNull();
        ui.unmount();
    } finally { Platform.OS = platform; }
});
