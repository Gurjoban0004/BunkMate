const {cleanSubscription} = require('../_push-device');
const keys = {p256dh:'a'.repeat(87),auth:'b'.repeat(22)};
test.each(['https://web.push.apple.com/device','https://fcm.googleapis.com/fcm/send/device','https://updates.push.services.mozilla.com/wpush/v2/abc'])('supports browser provider %s',endpoint => {
    expect(cleanSubscription({endpoint,keys,extra:'ignore'})).toEqual({endpoint,keys});
});
test.each(['https://example.com/push','http://web.push.apple.com/device','https://fcm.googleapis.com.example.com/device','https://web.push.apple.com:1234/device'])('rejects unapproved endpoint %s',endpoint => {
    expect(cleanSubscription({endpoint,keys})).toBeNull();
});
