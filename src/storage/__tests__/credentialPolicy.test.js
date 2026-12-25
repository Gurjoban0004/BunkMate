beforeEach(() => jest.resetModules());
test('a failed Android keystore write cannot spill tokens to ordinary storage',async () => {
    jest.doMock('react-native',() => ({ Platform:{OS:'android'} }));
    const secure = require('expo-secure-store');
    const store = require('@react-native-async-storage/async-storage');
    const { saveErpToken, getErpToken } = require('../erpTokenStorage');
    secure.setItemAsync.mockRejectedValueOnce(new Error('Unavailable'));
    await expect(saveErpToken('session','student','credential')).rejects.toThrow();
    expect(store.setItem).not.toHaveBeenCalled();
    expect(await getErpToken()).toBeNull();
});
test('web retains the credential only in memory and clears it on logout',async () => {
    jest.doMock('react-native',() => ({ Platform:{OS:'web'} }));
    const store = require('@react-native-async-storage/async-storage');
    const { saveErpToken, getErpPersistentToken, clearErpToken } = require('../erpTokenStorage');
    await saveErpToken('session','student','credential');
    expect(await getErpPersistentToken()).toBe('credential');
    expect(store.setItem).not.toHaveBeenCalledWith(expect.anything(),'credential');
    expect(store.removeItem).toHaveBeenCalledWith('@presence_erp_persistent_token');
    await clearErpToken();
    expect(await getErpPersistentToken()).toBeNull();
});
