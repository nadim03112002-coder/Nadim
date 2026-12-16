/* NSTA unified root PWA & Web Push Service Worker.
 * Handles offline app-shell caching, runtime asset caching, background Web Push & Firebase Messaging.
 * Guarantees offline app opening and Android WebAPK app attribution (SCHOOL+ name and logo).
 */
const SHELL_CACHE = 'nsta-shell-v4';
const PAGE_CACHE = 'nsta-pages-v4';
const ASSET_CACHE = 'nsta-assets-v4';
const CORE_SHELL_URLS = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon-192.png?v=8',
  '/icons/icon-512.png?v=8',
  '/icons/apple-touch-icon.png?v=8',
  '/branding/nsta-logo.png',
  '/branding/schoolplus-splash-logo.png',
  '/branding/lmps-default-logo.png',
];

function isViteDevRequestPath(pathname) {
  return (
    pathname.startsWith('/src/') ||
    pathname.startsWith('/@') ||
    pathname.startsWith('/node_modules/') ||
    pathname.includes('/.vite/')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.allSettled(
        CORE_SHELL_URLS.map((url) =>
          fetch(url, { credentials: 'same-origin' })
            .then((res) => {
              if (res && res.ok) return cache.put(url, res.clone());
            })
            .catch(() => {})
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const keepCaches = new Set([SHELL_CACHE, PAGE_CACHE, ASSET_CACHE, 'nsta-prefs-v1']);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('nsta-') && !keepCaches.has(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(async () => {
        try {
          const assetCache = await caches.open(ASSET_CACHE);
          const reqs = await assetCache.keys();
          await Promise.all(
            reqs
              .filter((req) => {
                try {
                  return isViteDevRequestPath(new URL(req.url).pathname);
                } catch (_) {
                  return false;
                }
              })
              .map((req) => assetCache.delete(req))
          );
        } catch (_) {}
      })
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data === 'SKIP_WAITING' || event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (event.data.type === 'WARM_OFFLINE_URLS' && Array.isArray(event.data.urls)) {
    const urls = event.data.urls
      .filter((u) => typeof u === 'string' && u.length > 0 && u.length < 512)
      .slice(0, 24);
    event.waitUntil(
      caches.open(ASSET_CACHE).then((cache) =>
        Promise.allSettled(
          urls.map((u) =>
            fetch(u, { credentials: 'same-origin' })
              .then((res) => {
                if (res && res.ok) return cache.put(u, res.clone());
              })
              .catch(() => {})
          )
        )
      )
    );
  }
});

function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(request, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (!request || request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (_) {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  const isSameOrigin = url.origin === self.location.origin;

  // Never intercept or cache Vite dev server modules / dependencies — avoids mismatched ?v= React chunks
  if (
    isSameOrigin &&
    (isViteDevRequestPath(url.pathname) ||
      url.searchParams.has('t') ||
      url.searchParams.has('import') ||
      url.searchParams.has('direct'))
  ) {
    return;
  }

  // 1. SPA Navigation requests: NetworkFirst (3.5s timeout) -> cached page -> cached root shell
  if (
    isSameOrigin &&
    request.mode === 'navigate' &&
    !url.pathname.startsWith('/api/') &&
    !url.pathname.startsWith('/.well-known/')
  ) {
    event.respondWith(
      (async () => {
        const pageCache = await caches.open(PAGE_CACHE);
        try {
          const networkResp = await fetchWithTimeout(request, 3500);
          if (networkResp && networkResp.status === 200) {
            const ct = (networkResp.headers.get('content-type') || '').toLowerCase();
            if (ct.includes('text/html')) {
              void pageCache.put(request, networkResp.clone()).catch(() => {});
              if (url.pathname === '/' || url.pathname === '/index.html') {
                void pageCache.put('/', networkResp.clone()).catch(() => {});
              }
              return networkResp;
            }
          }
          if (networkResp) return networkResp;
        } catch (_) {}

        return (
          (await pageCache.match(request)) ||
          (await pageCache.match(url.pathname)) ||
          (await pageCache.match('/')) ||
          (await caches.match('/')) ||
          (await caches.match('/index.html')) ||
          new Response(
            '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>SCHOOL+ Offline</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1120;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center}.card{max-width:340px;background:#111827;border:1px solid #1f2937;border-radius:20px;padding:24px}button{margin-top:16px;padding:10px 20px;border:0;border-radius:12px;background:#4f46e5;color:#fff;font-weight:700;cursor:pointer}</style></head><body><div class="card"><h2>SCHOOL+ Offline</h2><p>कृपया एक बार इंटरनेट से ऐप खोलें ताकि ऑफ़लाइन कैश सेव हो सके।</p><button onclick="location.reload()">Retry</button></div></body></html>',
            { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          )
        );
      })()
    );
    return;
  }

  // 2. PWA Manifest: NetworkFirst with cache fallback
  if (isSameOrigin && (url.pathname === '/api/manifest' || url.pathname === '/manifest.webmanifest')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const resp = await fetchWithTimeout(request, 3000);
          if (resp && resp.status === 200) {
            void cache.put(request, resp.clone()).catch(() => {});
            return resp;
          }
        } catch (_) {}
        return (await cache.match(request)) || (await cache.match('/manifest.webmanifest')) || Response.error();
      })()
    );
    return;
  }

  // 3. Google Fonts: CacheFirst
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSET_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const resp = await fetch(request);
          if (resp && (resp.status === 200 || resp.type === 'opaque')) {
            void cache.put(request, resp.clone()).catch(() => {});
          }
          return resp;
        } catch (_) {
          return cached || Response.error();
        }
      })()
    );
    return;
  }

  // 4. Same-origin production assets, branding & images (never Vite dev /src/, /@, /node_modules/)
  const isCacheableAsset =
    isSameOrigin &&
    !url.pathname.startsWith('/api/') &&
    !isViteDevRequestPath(url.pathname) &&
    (url.pathname.startsWith('/assets/') ||
      url.pathname.startsWith('/icons/') ||
      url.pathname.startsWith('/branding/') ||
      /\.(css|png|jpe?g|webp|svg|woff2?|ico)$/i.test(url.pathname));

  if (isCacheableAsset) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSET_CACHE);
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((resp) => {
            if (resp && resp.status === 200) {
              const ct = (resp.headers.get('content-type') || '').toLowerCase();
              const isCodeReq = request.destination === 'script' || request.destination === 'style';
              if (!isCodeReq || !ct.includes('text/html')) {
                void cache.put(request, resp.clone()).catch(() => {});
              }
            }
            return resp;
          })
          .catch(() => null);

        // For hashed /assets/ files, return cache immediately if available
        if (cached && url.pathname.startsWith('/assets/')) {
          return cached;
        }
        // Otherwise StaleWhileRevalidate: return cached immediately while updating in background
        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const netResp = await networkPromise;
        return netResp || Response.error();
      })()
    );
    return;
  }

  // 5. Verified Telegram media images (NetworkFirst with cache fallback)
  if (isSameOrigin && url.pathname === '/api/telegram/file' && request.destination === 'image') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSET_CACHE);
        try {
          const resp = await fetchWithTimeout(request, 6000);
          if (resp && resp.status === 200 && (resp.headers.get('content-type') || '').toLowerCase().startsWith('image/')) {
            void cache.put(request, resp.clone()).catch(() => {});
          }
          return resp;
        } catch (_) {
          return (await cache.match(request)) || Response.error();
        }
      })()
    );
  }
});

// In-memory cache to prevent duplicate notification banners within 3 seconds
const seenPushMap = new Map();
function isDuplicatePush(id) {
  if (!id) return false;
  const now = Date.now();
  const lastSeen = seenPushMap.get(id);
  if (lastSeen && now - lastSeen < 3000) {
    return true;
  }
  seenPushMap.set(id, now);
  if (seenPushMap.size > 200) {
    for (const [k, v] of seenPushMap.entries()) {
      if (now - v > 60000) seenPushMap.delete(k);
    }
  }
  return false;
}

function toAbsoluteUrl(path) {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  try {
    return new URL(path, self.location.origin).href;
  } catch (_) {
    return path;
  }
}

function displayPushNotification(title, body, data, iconUrl) {
  const notifId = data.id || data.messageId || (title + '_' + (data.timestamp || ''));
  if (isDuplicatePush(notifId)) {
    return Promise.resolve();
  }

  const candidateIcon = (data && (data.senderPhoto || data.icon)) || iconUrl;
  const rawIcon = (candidateIcon && !candidateIcon.endsWith('.svg')) ? candidateIcon : '/icons/icon-512.png?v=4';
  const icon = toAbsoluteUrl(rawIcon);
  const badge = toAbsoluteUrl('/icons/badge-monochrome.png?v=5');
  // Fresh unique tag forces Android to pop up a heads-up banner over other apps instead of silently collapsing
  const tagKey = 'nsta-alert-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);

  const richOptions = {
    body: body || 'New update received!',
    icon: icon,
    badge: badge,
    tag: tagKey,
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [500, 200, 500, 200, 500],
    timestamp: Date.now(),
    data: { url: data.url || '/', title: title || '', body: body || '', ...data },
    actions: [
      { action: 'open', title: 'खोलें (Open)' },
      { action: 'dismiss', title: 'हटाएं' },
    ],
  };

  return self.registration.showNotification(title || 'NSTA Alert', richOptions).catch(() => {
    // Fallback without actions for mobile browsers with strict notification action policies
    return self.registration.showNotification(title || 'NSTA Alert', {
      body: body || 'New update received!',
      icon: icon,
      badge: badge,
      tag: tagKey,
      renotify: true,
      requireInteraction: true,
      silent: false,
      vibrate: [500, 200, 500, 200, 500],
      timestamp: Date.now(),
      data: { url: data.url || '/', title: title || '', body: body || '', ...data },
    });
  });
}

try {
  importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

  firebase.initializeApp({
    apiKey: 'AIzaSyCtjCnVHwFIj9NPWZnVXcm4Ayw5YZJna54',
    authDomain: 'nst2512-6a2e4.firebaseapp.com',
    databaseURL: 'https://nst2512-6a2e4-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'nst2512-6a2e4',
    storageBucket: 'nst2512-6a2e4.firebasestorage.app',
    messagingSenderId: '1041659780014',
    appId: '1:1041659780014:web:26db9e156334f2de87063f',
    measurementId: 'G-VRSSQK3TB0',
  });

  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const data = payload.data || {};
    const notification = payload.notification || {};
    const title = notification.title || data.title || 'NSTA Study App';
    const body = notification.body || data.body || 'New notification received!';
    const icon = notification.icon || data.icon || data.senderPhoto || '/icons/icon-512.png?v=4';

    return displayPushNotification(title, body, { ...data, ...notification }, icon);
  });
} catch (e) {
  console.warn('[SW] Compat messaging init warning:', e);
}

// Native Web Push listener: Guarantees display when device is locked or app is closed,
// regardless of whether FCM compat script has executed or if payload is raw Web Push.
self.addEventListener('push', (event) => {
  let title = 'NSTA Study App';
  let body = 'New notification received!';
  let data = {};
  let icon = '/icons/icon-512.png?v=4';

  if (event.data) {
    try {
      const parsed = event.data.json();
      const notif = parsed.notification || {};
      const payloadData = parsed.data || {};
      title = notif.title || payloadData.title || title;
      body = notif.body || payloadData.body || body;
      icon = notif.icon || payloadData.icon || payloadData.senderPhoto || icon;
      data = { ...payloadData, ...notif };
    } catch (_) {
      try {
        body = event.data.text() || body;
      } catch (_) {}
    }
  }

  event.waitUntil(displayPushNotification(title, body, data, icon));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;
  const notifData = event.notification.data || {};
  const targetUrl = notifData.url || '/';
  const notifTitle = String(event.notification.title || notifData.title || '');
  const notifBody = String(event.notification.body || notifData.body || '');

  const suppressVoice =
    notifData.voiceSpeak === false ||
    notifData.voiceSpeak === '0' ||
    String(notifData.voiceSpeak || '').toLowerCase() === 'false' ||
    notifData.threadType === 'TEACHER_CHAT' ||
    String(targetUrl).includes('subTab=teacher');

  let openTargetUrl = targetUrl;
  try {
    if (!suppressVoice && (notifTitle || notifBody)) {
      const u = new URL(targetUrl, self.location.origin);
      if (notifTitle) u.searchParams.set('speakTitle', notifTitle.slice(0, 140));
      if (notifBody) u.searchParams.set('speakBody', notifBody.slice(0, 260));
      if (notifData.id) u.searchParams.set('speakId', String(notifData.id));
      openTargetUrl = u.pathname + u.search + u.hash;
    }
  } catch (_) {}

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          try {
            client.postMessage({
              type: 'SCHOOL_PUSH_NAVIGATE',
              url: targetUrl,
              id: notifData.id || '',
              title: notifTitle,
              body: notifBody,
              studentId: notifData.studentId || '',
              schoolId: notifData.schoolId || '',
              notifType: notifData.type || notifData.notifType || '',
              tab: notifData.tab || notifData.schoolTab || '',
              schoolTab: notifData.schoolTab || notifData.tab || '',
              threadType: notifData.threadType || '',
              voiceSpeak: suppressVoice ? '0' : '1',
              classId: notifData.classId || '',
              teacherId: notifData.teacherId || '',
            });
          } catch (_) {}
          return client.focus();
        }
      }
      return clients.openWindow ? clients.openWindow(openTargetUrl) : undefined;
    }),
  );
});
