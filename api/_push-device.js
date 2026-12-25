// Validate again at dispatch so older documents never become arbitrary
// outbound destinations. Accept only browser-managed HTTPS push services.
function cleanSubscription(sub) {
    if (typeof sub?.endpoint !== 'string' || sub.endpoint.length > 2048) return null;
    let url;
    try { url = new URL(sub.endpoint); } catch { return null; }
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        url.hash || url.pathname === '/' || url.href !== sub.endpoint) return null;
    const host = url.hostname;
    if (!['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com',
        'push.services.mozilla.com', 'push.apple.com'].includes(host) &&
        !host.endsWith('.notify.windows.com') && !host.endsWith('.push.apple.com')) return null;
    const { p256dh, auth } = sub.keys || {};
    if (typeof p256dh !== 'string' || !/^[\w-]{87}=?$/.test(p256dh) ||
        typeof auth !== 'string' || !/^[\w-]{22}(==)?$/.test(auth)) return null;
    return { endpoint:url.href, keys:{p256dh,auth} };
}
module.exports = { cleanSubscription };
