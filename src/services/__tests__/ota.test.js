import { checkBundle } from '../ota';

test('automatic updates coalesce, throttle and never interrupt an active session', async () => {
    const api = { isEnabled: true, checkForUpdateAsync: jest.fn(async () => ({})),
        fetchUpdateAsync: jest.fn(async () => ({isNew:true})), reloadAsync: jest.fn() };
    expect(await checkBundle(false, {})).toBe('unsupported');
    await Promise.all([checkBundle(false,api), checkBundle(false,api)]);
    expect(await checkBundle(false,api)).toBe('recent');
    expect(api.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    api.checkForUpdateAsync.mockResolvedValue({ isAvailable:true });
    expect(await checkBundle(true,api)).toBe('ready');
    expect(await checkBundle(true,api)).toBe('ready');
    expect(api.fetchUpdateAsync).toHaveBeenCalledTimes(1);
    expect(api.reloadAsync).not.toHaveBeenCalled();
});
