jest.mock('../../storage/erpTokenStorage', () => ({ getErpToken: async () => 'session' }));
jest.mock('../../config/firebase', () => ({auth:null}));
jest.mock('../firebaseHelpers', () => ({}));
jest.mock('../planner/combinedSkipPlan', () => ({buildCombinedSkipPlan: () => ({subjects:[],warnings:[]})}));

const input = {userId:'sample',subjects:[],timetable:{},settings:{}};
let api, manager, sub, saved;
const original = {};
const names = ['window','navigator','Notification','localStorage','fetch','atob'];
const vapid = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY;
beforeEach(() => {
    jest.resetModules();
    for (const key of names) original[key] = Object.getOwnPropertyDescriptor(global,key);
    process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY = 'AQID';
    saved = new Map();
    sub = {toJSON: () => ({endpoint:'https://web.push.apple.com/sample'}),unsubscribe:jest.fn(async () => true)};
    manager = {getSubscription:jest.fn(async () => null),subscribe:jest.fn(async () => sub)};
    const notification = { permission:'default',requestPermission:jest.fn(async () => {
        notification.permission = 'granted'; return 'granted';
    }) };
    const mocks = {
        window:{Notification:notification,PushManager:{}}, Notification:notification,
        localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},
        navigator:{serviceWorker:{ready:Promise.resolve({pushManager:manager})}},
        fetch:jest.fn(async () => ({ok:true,json:async () => ({ok:true})})),
        atob:s=>Buffer.from(s,'base64').toString('binary'),
    };
    for(const key of names) Object.defineProperty(global,key,{configurable:true,writable:true,value:mocks[key]});
    api = require('../webPush');
});
afterEach(() => {
    for(const key of names) {
        if (original[key]) Object.defineProperty(global,key,original[key]);
        else delete global[key];
    }
    if (vapid) process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY = vapid;
    else delete process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY;
});
test('one tap enrolls, silently renews a lost subscription and respects opt-out and account changes',async () => {
    expect(await api.enableWebPush(input)).toEqual({ok:true});
    const payload = JSON.parse(fetch.mock.calls[0][1].body);
    expect(payload.consentVersion).toBe(2);
    expect(payload.sendTest).toBeUndefined();
    await api.syncWebPushProfile(input);
    expect(manager.subscribe).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledTimes(2);
    await api.syncWebPushProfile({...input,userId:'someone-else'});
    expect(manager.subscribe).toHaveBeenCalledTimes(2);
    manager.getSubscription.mockResolvedValue(sub);
    await api.disableWebPush(input.userId);
    await api.syncWebPushProfile(input);
    expect(sub.unsubscribe).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls.at(-1)[1].body).enabled).toBe(false);
    expect(Notification.requestPermission).toHaveBeenCalledTimes(1);
});
test('permission alone does not enroll a new account and a failed first save is retried',async () => {
    Notification.permission = 'granted';
    await api.syncWebPushProfile(input);
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockRejectedValueOnce(new Error('offline'));
    expect((await api.enableWebPush(input)).ok).toBe(false);
    manager.getSubscription.mockResolvedValue(sub);
    expect(await api.isWebPushEnabled(input.userId)).toBe(false);
    await api.syncWebPushProfile(input);
    expect(await api.isWebPushEnabled(input.userId)).toBe(true);
    expect(Notification.requestPermission).not.toHaveBeenCalled();
});
