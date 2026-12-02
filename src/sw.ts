/// <reference lib="webworker" />

import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<unknown>;
};

/*
 * This is the single production service worker for the NSTA PWA.
 * Keeping Firebase Messaging here is important: PWA scanners and installed
 * browsers inspect /sw.js, not a second worker registered on another scope.
 */
precacheAndRoute(self.__WB_MANIFEST, {
  ignoreURLParametersMatching: [/^v$/],
});
self.skipWaiting();
clientsClaim();

// On-demand runtime caching for lazy-loaded JS/CSS chunks (prevents corrupted HTML cache & 16MB boot blast)
registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin &&
    (request.destination === 'script' || request.destination === 'style') &&
    url.pathname.startsWith('/assets/'),
  new StaleWhileRevalidate({
    cacheName: 'nsta-lazy-assets-v2',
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
        maxEntries: 100,
        maxAgeSeconds: 14 * 24 * 60 * 60,
      }),
    ],
  })
);

// Runtime caching for Telegram / Media Vault images: only cache verified 200 image/* responses
registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin &&
    url.pathname === '/api/telegram/file' &&
    request.destination === 'image',
  new NetworkFirst({
    cacheName: 'nsta-tg-images-v1',
    networkTimeoutSeconds: 8,
    plugins: [
      {
        cacheWillUpdate: async ({ response }) => {
          if (!response || response.status !== 200) return null;
          const ct = (response.headers.get('content-type') || '').toLowerCase();
          return ct.startsWith('image/') ? response : null;
        },
      },
      new ExpirationPlugin({
        maxEntries: 120,
        maxAgeSeconds: 14 * 24 * 60 * 60,
      }),
    ],
  })
);

// Runtime caching for static app images & icons (never intercept /api/ endpoints)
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
        maxEntries: 60,
        maxAgeSeconds: 14 * 24 * 60 * 60,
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
          if ('navigate' in client) void client.navigate(targetUrl);
          return client.focus();
        }
      }
      return self.clients.openWindow ? self.clients.openWindow(openTargetUrl) : undefined;
    }),
  );
});