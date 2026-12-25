/**
 * Presence PWA Service Worker
 * Provides offline support and install capability.
 */

const CACHE_NAME = 'presence-v7';
const STATIC_ASSETS = ['/', '/app', '/icon192.png', '/manifest.json'];

const isImmutableStaticAsset = (url) => (
    url.pathname.startsWith('/_expo/static/')
    || url.pathname.startsWith('/static/')
    || /\.[a-f0-9]{8,}\.(js|css|woff2?|ttf|otf|png|svg|webp)$/i.test(url.pathname)
);

// Install: cache static shell
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
    );
    self.skipWaiting();
});

// Activate: clean up old caches
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys
                    .filter((key) => key.startsWith('presence-') && key !== CACHE_NAME)
                    .map((key) => caches.delete(key))
            )
        )
    );
    self.clients.claim();
});

// Push: show the notification delivered by the server.
self.addEventListener('push', (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch (e) {
        data = { title: '', body: event.data ? event.data.text() : '' };
    }
    // The OS already displays the installed app name (Presence). Keeping the
    // payload title blank avoids the awkward "Presence / Presence" duplicate.
    const title = typeof data.title === 'string' ? data.title : '';
    const options = {
        body: data.body || '',
        icon: '/icon192.png',
        badge: '/icon192.png',
        tag: data.tag || 'presence-reminder',
        data: { url: data.url || '/app' },
    };
    event.waitUntil(self.registration.showNotification(title, options));
});

// Notification click: focus an existing app window or open a new one.
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const target = '/app';
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
            for (const client of clients) {
                if (new URL(client.url).origin === self.location.origin && new URL(client.url).pathname === target && 'focus' in client) return client.focus();
            }
            if (self.clients.openWindow) return self.clients.openWindow(target);
        })
    );
});

// Fetch: network-first for everything — ensures users always get fresh code.
// Falls back to cache only when offline.
self.addEventListener('fetch', (event) => {
    // Only handle GET requests
    if (event.request.method !== 'GET') return;

    // Skip Firebase/external API calls — always go to network
    const url = new URL(event.request.url);
    if (url.origin !== self.location.origin || url.pathname === '/update' || url.pathname === '/update.html') return;
    if (
        url.hostname.includes('firestore.googleapis.com') ||
        url.hostname.includes('firebase') ||
        url.hostname.includes('googleapis.com') ||
        // Vercel Web Analytics — never cache the beacon or its script, or the
        // offline cache would start replaying stale analytics assets.
        url.pathname.startsWith('/_vercel/') ||
        // APK download — must never touch the worker. respondWith() would make
        // the browser stream 60 MB through here (and response.clone() buffers
        // the whole body to cache it), which stalls the download partway. Left
        // alone, Chrome's download manager handles it natively, with range
        // requests, resume, and the off-origin redirect to GitHub Releases.
        url.pathname.startsWith('/releases/') ||
        // API calls carry live/private data and must never be cached in SW storage.
        url.pathname.startsWith('/api/')
    ) {
        return;
    }

    // Content-hashed static JS/CSS/font bundles are immutable — serve from cache immediately.
    if (isImmutableStaticAsset(url) && url.origin === self.location.origin) {
        event.respondWith(
            caches.open(CACHE_NAME).then((cache) => cache.match(event.request).then((cached) => {
                if (cached) return cached;
                return fetch(event.request).then((response) => {
                    if (response.ok && response.type === 'basic') {
                        cache.put(event.request, response.clone());
                    }
                    return response;
                });
            }))
        );
        return;
    }

    event.respondWith(
        fetch(event.request)
            .then((response) => {
                // Cache successful same-origin responses for offline fallback
                if (
                    response.ok &&
                    response.type === 'basic' &&
                    new URL(response.url).origin === self.location.origin &&
                    !response.headers.get('Cache-Control')?.includes('no-store')
                ) {
                    const clone = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(url.pathname === '/app' ? '/app' : event.request, clone));
                }
                return response;
            })
            .catch(() => {
                // Network failed — serve from cache, falling back to app shell on navigation routes like /app?tab=...
                return caches.match(event.request).then((hit) => {
                    if (hit) return hit;
                    if (event.request.mode === 'navigate') {
                        return caches.match('/app').then((app) => app || caches.match('/'));
                    }
                    return undefined;
                });
            })
    );
});
