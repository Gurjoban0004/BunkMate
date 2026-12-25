const { validApk } = require('../../../shared/androidRelease');
const url = 'https://github.com/Gurjoban0004/presence-releases/releases/download/v2.3.0/presence-latest.apk';
test('only the exact HTTPS release is eligible for a new Android gate', () => {
    expect(validApk('2.3.0',url)).toBe(true);
    expect(validApk('2.2.0',url)).toBe(false);
    expect(validApk('2.3.0',url.replace('https','http'))).toBe(false);
    expect(validApk('2.3.0',url.replace('github.com','example.org'))).toBe(false);
    expect(validApk('2.3.0',url+'?download')).toBe(false);
});
