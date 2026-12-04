/// <reference lib="webworker" />

import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<unknown>;
};

/*
 * Single production service worker for the SCHOOL+ / NSTA PWA.
 * Combines full offline app-shell launch, runtime caching, and background push.
 */
precacheAndRoute(self.__WB_MANIFEST, {
  ignoreURLParametersMatching: [/^v$/, /^utm_/, /^fbclid$/],
});
cleanupOutdatedCaches();
self.skipWaiting();
clientsClaim();

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data === 'SKIP_WAITING' || event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (event.data?.type === 'WARM_OFFLINE_URLS' && Array.isArray(event.data.urls)) {
    const urls = (event.data.urls as string[])
      .filter((u) => typeof u === 'string' && u.length > 0 && u.length < 512)
      .slice(0, 24);
    event.waitUntil(
      caches.open('nsta-images-v1').then((cache) =>
        Promise.allSettled(
          urls.map((u) =>
            fetch(u, { credentials: 'same-origin' })
              .then((resp) => {
                if (resp && resp.ok) return cache.put(u, resp.clone());
              })
              .catch(() => {})
          )
        )
      )
    );
  }
});

// 1. Offline-capable SPA Navigation Handler (NetworkFirst with 3.5s timeout -> cached page -> precached index.html)
const PAGE_CACHE_NAME = 'nsta-pages-v2';

const fetchWithTimeout = async (request: Request, timeoutMs: number): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

registerRoute(
  ({ request, url }) =>
    request.mode === 'navigate' &&
    url.origin === self.location.origin &&
    !url.pathname.startsWith('/api/') &&
    !url.pathname.startsWith('/.well-known/'),
  async ({ request, url }) => {
    const pageCache = await caches.open(PAGE_CACHE_NAME);
    try {
      const networkResp = await fetchWithTimeout(request, 3500);
      if (networkResp && networkResp.status === 200) {
        const ct = (networkResp.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('text/html')) {
          const cloneA = networkResp.clone();
          const cloneB = networkResp.clone();
          void pageCache.put(request, cloneA).catch(() => {});
          if (url.pathname === '/' || url.pathname === '/index.html') {
            void pageCache.put('/', cloneB).catch(() => {});
          }
          return networkResp;
        }
      }
      if (networkResp) return networkResp;
    } catch {
      // Offline or timed out — serve cached app shell immediately
    }

    const exactCached = await pageCache.match(request);
    if (exactCached) return exactCached;

    const pathCached = await pageCache.match(url.pathname);
    if (pathCached) return pathCached;

    const rootCached = await pageCache.match('/');
    if (rootCached) return rootCached;

    const precachedIndex =
      (await matchPrecache('/index.html')) ||
      (await matchPrecache('index.html')) ||
      (await caches.match('/index.html')) ||
      (await caches.match('/'));
    if (precachedIndex) return precachedIndex;

    return new Response(
      '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>SCHOOL+ Offline</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1120;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center}.card{max-width:340px;background:#111827;border:1px solid #1f2937;border-radius:20px;padding:24px}button{margin-top:16px;padding:10px 20px;border:0;border-radius:12px;background:#4f46e5;color:#fff;font-weight:700;cursor:pointer}</style></head><body><div class="card"><h2>SCHOOL+ Offline</h2><p>App shell cache तैयार नहीं है। कृपया एक बार इंटरनेट से ऐप खोलें, उसके बाद ऑफ़लाइन भी खुलेगा।</p><button onclick="location.reload()">Retry</button></div></body></html>',
      { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
);

// 2. Dynamic PWA Manifest caching so installed web apps resolve manifest offline
registerRoute(
  ({ url }) =>
    url.origin === self.location.origin &&
    (url.pathname === '/api/manifest' || url.pathname === '/manifest.webmanifest'),
  new NetworkFirst({
    cacheName: 'nsta-manifest-v1',
    networkTimeoutSeconds: 3,
    plugins: [
      {
        cacheWillUpdate: async ({ response }) =>
          response && response.status === 200 ? response : null,
      },
      new ExpirationPlugin({
        maxEntries: 12,
        maxAgeSeconds: 30 * 24 * 60 * 60,
      }),
    ],
  })
);

// 3. CacheFirst for immutable hashed Vite JS/CSS/font bundles (instant offline & repeat loads)
registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin &&
    (request.destination === 'script' ||
      request.destination === 'style' ||
      request.destination === 'font' ||
      request.destination === 'worker') &&
    url.pathname.startsWith('/assets/'),
  new CacheFirst({
    cacheName: 'nsta-lazy-assets-v3',
    plugins: [
      {
        cacheWillUpdate: async ({ response }) => {
          if (!response || response.status !== 200) return null;
          const ct = (response.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('text/html')) return null;
          return response;
        },
      },
      new ExpirationPlugin({
        maxEntries: 180,
        maxAgeSeconds: 30 * 24 * 60 * 60,
      }),
    ],
  })
);

// 4. Google Fonts stylesheets & font files for crisp offline typography
registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com',
  new StaleWhileRevalidate({
    cacheName: 'nsta-google-fonts-css-v1',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 30 * 24 * 60 * 60,
      }),
    ],
  })
);

registerRoute(
  ({ url }) => url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'nsta-google-fonts-webfonts-v1',
    plugins: [
      {
        cacheWillUpdate: async ({ response }) =>
          response && (response.status === 200 || response.type === 'opaque') ? response : null,
      },
      new ExpirationPlugin({
        maxEntries: 40,
        maxAgeSeconds: 365 * 24 * 60 * 60,
      }),
    ],
  })
);

// 5. Runtime caching for Telegram / Media Vault images: only cache verified 200 image/* responses
registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin &&
    url.pathname === '/api/telegram/file' &&
    request.destination === 'image',
  new NetworkFirst({
    cacheName: 'nsta-tg-images-v1',
    networkTimeoutSeconds: 6,
    plugins: [
      {
        cacheWillUpdate: async ({ response }) => {
          if (!response || response.status !== 200) return null;
          const ct = (response.headers.get('content-type') || '').toLowerCase();
          return ct.startsWith('image/') ? response : null;
        },
      },
      new ExpirationPlugin({
        maxEntries: 150,
        maxAgeSeconds: 30 * 24 * 60 * 60,
      }),
    ],
  })
);

// 6. Runtime caching for static app images, branding & icons (never intercept /api/ endpoints)
registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin &&
    request.destination === 'image' &&
    !url.pathname.startsWith('/api/'),
  new StaleWhileRevalidate({
    cacheName: 'nsta-images-v1',
    plugins: [
      {
        cacheWillUpdate: async ({ response }) =>
          response && response.status === 200 ? response : null,
      },
      new ExpirationPlugin({
        maxEntries: 100,
        maxAgeSeconds: 30 * 24 * 60 * 60,
      }),
    ],
  })
);


type NstaPushPayload = {
  data?: Record<string, string>;
  notification?: { title?: string; body?: string; icon?: string };
  from?: string;
  messageId?: string;
  collapse_key?: string;
  fcmOptions?: unknown;
};

const extractCallId = (data: Record<string, string>) => {
  if (data.callId) return String(data.callId).trim();
  const rawUrl = String(data.url || '');
  const match = rawUrl.match(/[?&]callId=([^&]+)/i);
  return match ? decodeURIComponent(match[1]) : '';
};

const closeCallNotifications = async (callId: string) => {
  try {
    const list = await self.registration.getNotifications();
    for (const notif of list) {
      const nData = (notif.data || {}) as Record<string, string>;
      const nCallId = extractCallId(nData);
      if (
        (callId && (notif.tag === `nsta-call-${callId}` || nCallId === callId)) ||
        (!callId && String(nData.type || '').toUpperCase() === 'CALL_INCOMING')
      ) {
        notif.close();
      }
    }
  } catch {}
};

const readShowFeeAmountPref = async (): Promise<boolean> => {
  try {
    const cache = await caches.open('nsta-prefs-v1');
    const resp = await cache.match('/__nsta_fee_privacy__');
    if (!resp) return false;
    const parsed = (await resp.json()) as { showAmount?: boolean } | null;
    return parsed?.showAmount === true;
  } catch {
    return false;
  }
};

const resolveDuePhraseSw = (dueDate?: string, rawBody?: string): string => {
  for (const src of [String(dueDate || '').trim(), String(rawBody || '').trim()]) {
    if (!src) continue;
    const tm = src.match(/(\d{1,2})\s*(?:तारीख|tarikh|tareekh)/i);
    if (tm) {
      const d = Number(tm[1]);
      if (d >= 1 && d <= 31) return `${d} तारीख तक`;
    }
    const nm = src.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+of\s+month/i);
    if (nm) {
      const d = Number(nm[1]);
      if (d >= 1 && d <= 31) return `${d} तारीख तक`;
    }
  }
  return '5 तारीख तक';
};

const applyFeePrivacySw = async (
  type: string,
  data: Record<string, string>,
  rawTitle: string,
  rawBody: string
): Promise<{ title: string; body: string }> => {
  if (type !== 'MONTHLY_FEE' && type !== 'FEE_RECEIPT') {
    return { title: rawTitle, body: rawBody };
  }
  const aud = String(data.audience || '').trim().toUpperCase();
  const uid = String(data.userId || '').trim().toUpperCase();
  if (aud === 'STAFF' || uid === 'STAFF_ADMIN') {
    return { title: rawTitle, body: rawBody };
  }
  const showAmount = await readShowFeeAmountPref();
  if (showAmount) {
    return { title: rawTitle, body: rawBody };
  }
  const combined = `${rawTitle} ${rawBody}`.toLowerCase();
  if (combined.includes('अस्वीकृत') || combined.includes('अस्वीकार') || combined.includes('reject')) {
    return {
      title: '⚠️ स्कूल फीस पेमेंट अपडेट',
      body: 'आपकी फीस पेमेंट से जुड़ा ज़रूरी अपडेट आया है। कृपया ऐप खोलकर विवरण देखें।',
    };
  }
  const monthClean = String(data.monthLabel || '').trim();
  const upperSlip = String(data.slipType || '').trim().toUpperCase();
  const isReceipt =
    upperSlip === 'FEE_RECEIPT' ||
    (type === 'FEE_RECEIPT' && upperSlip !== 'A6_DEMAND_SLIP' && upperSlip !== 'FEE_REMINDER');
  if (isReceipt) {
    const monthPart = monthClean ? `${monthClean} की ` : '';
    return {
      title: '✅ स्कूल फीस रसीद',
      body: `${monthPart}फीस रसीद आ गई है। पूरा विवरण ऐप में देखें।`,
    };
  }
  const duePhrase = resolveDuePhraseSw(data.dueDate, rawBody);
  const monthPart = monthClean ? `${monthClean} का ` : '';
  return {
    title: '📄 स्कूल फीस सूचना',
    body: `${monthPart}फीस स्लिप आ गया है, कृपया ${duePhrase} पैसा जमा करें। पूरी राशि ऐप में देखें।`,
  };
};

const showNstaNotification = async (payload: NstaPushPayload) => {
  const data = payload.data || {};
  const notification = payload.notification || {};
  const rawTitle = notification.title || data.title || 'NSTA Study App';
  const rawBody = notification.body || data.body || 'New notification received!';
  const type = String(data.type || 'DEFAULT').toUpperCase();
  const url = data.url || '/';
  const callId = extractCallId(data);

  if (type === 'CALL_CANCELLED' || type === 'CALL_ENDED' || type === 'CALL_ACCEPTED' || type === 'UPI_PROOF_RESOLVED') {
    return closeCallNotifications(callId);
  }

  const { title, body } = await applyFeePrivacySw(type, data, rawTitle, rawBody);

  const toAbsoluteUrl = (path: string) => {
    if (!path) return '';
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    try {
      return new URL(path, self.location.origin).href;
    } catch {
      return path;
    }
  };

  const rawIcon = notification.icon || data.icon || data.senderPhoto;
  const icon = toAbsoluteUrl((rawIcon && !rawIcon.endsWith('.svg')) ? rawIcon : '/icons/icon-512.png?v=4');
  const badge = toAbsoluteUrl('/icons/badge-monochrome.png?v=5');

  // Use deterministic tag for incoming calls so cancellation/answer dismisses cleanly
  const tagKey =
    type === 'CALL_INCOMING' && callId
      ? `nsta-call-${callId}`
      : data.messageId
      ? `nsta-${type}-${data.messageId}`
      : data.senderId
      ? `nsta-${type}-${data.senderId}-${Date.now()}`
      : `nsta-${type}-${Date.now()}`;

  const options: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
    silent?: boolean;
    timestamp?: number;
  } = {
    body,
    icon,
    badge,
    tag: tagKey,
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [300, 150, 300, 150, 300],
    data: { url, title, body, ...data, ...(callId ? { callId } : {}) },
    actions: [
      { action: 'open', title: 'Open App' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  };

  return self.registration.showNotification(title, options).catch(() => {
    // Graceful fallback for mobile browsers that reject actions/vibrate
    return self.registration.showNotification(title, {
      body,
      icon,
      badge,
      tag: tagKey,
      renotify: true,
      requireInteraction: true,
      silent: false,
      data: { url, title, body, ...data, ...(callId ? { callId } : {}) },
    });
  });
};

// Handle all background push notifications (Web Push + Firebase Cloud Messaging)
// Displays alert banner and sound/vibration even when app is closed or device is locked
self.addEventListener('push', (event: PushEvent) => {
  if (!event.data) return;

  let payload: NstaPushPayload;
  try {
    payload = event.data.json() as NstaPushPayload;
  } catch {
    payload = { data: { body: event.data.text() } };
  }

  event.waitUntil(showNstaNotification(payload));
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
    notifData.threadType === 'STUDENT_CHAT' ||
    String(targetUrl).includes('subTab=teacher') ||
    String(targetUrl).includes('subTab=friend');

  let openTargetUrl = targetUrl;
  try {
    if (!suppressVoice && (notifTitle || notifBody)) {
      const u = new URL(targetUrl, self.location.origin);
      if (notifTitle) u.searchParams.set('speakTitle', notifTitle.slice(0, 140));
      if (notifBody) u.searchParams.set('speakBody', notifBody.slice(0, 260));
      if (notifData.id) u.searchParams.set('speakId', String(notifData.id));
      if (notifData.type || notifData.notifType) {
        u.searchParams.set('notifType', String(notifData.type || notifData.notifType));
      }
      openTargetUrl = u.pathname + u.search + u.hash;
    }
  } catch (_) {}

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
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
      return self.clients.openWindow ? self.clients.openWindow(openTargetUrl) : undefined;
    }),
  );
});