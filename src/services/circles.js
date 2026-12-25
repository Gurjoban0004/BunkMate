import AsyncStorage from '@react-native-async-storage/async-storage';
import { getErpToken } from '../storage/erpTokenStorage';
import { apiCall } from './erpService';

export const circlesEnabled = process.env.EXPO_PUBLIC_CIRCLES_ENABLED === 'true';
export const minimal = { hidden: [], paused: false, current: false, projected: false, allowance: false, recovery: false };
export const inviteCode = text => text.trim().split('#join=').pop().toUpperCase();
export const pauseKey = uid => '@presence_pause:' + uid;

export async function circleRequest(action, fields = {}) {
    const token = await getErpToken();
    if (!token) throw new Error('Reconnect your college account first.');
    return apiCall('/api/erp-session', { ...fields, token, action: 'circles', operation: action });
}

// Only a stop request may be queued. Resuming always requires an online action.
export async function retryPause(uid) {
    if (!uid || !(await AsyncStorage.getItem(pauseKey(uid)))) return;
    await circleRequest('pause', { paused: true });
    await AsyncStorage.removeItem(pauseKey(uid));
}

export function goalsFor(state) {
    const goals = state.subjects.filter(s => /^[a-z0-9-]{3,32}$/i.test(s.code || ''))
        .map(s => ({ code: s.code, target: Number(s.target || state.settings?.dangerThreshold || 75) }));
    return goals.filter(g => goals.filter(x => x.code === g.code).length === 1);
}
