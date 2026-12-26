import { VAPID_KEY, getFirebaseMessaging, db, rtdb, auth } from '../firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { get, ref, set, onValue, remove, update, query as rtdbQuery, orderByChild, limitToLast } from 'firebase/database';
import { playNotificationTone, speakNotification } from '../utils/voiceNotifyEngine';
import {
  formatPrivacySafeFeeNotification,
  isParentFeeAmountVoiceEnabled,
} from '../utils/schoolCallerId';
import { getOrCreatePushDeviceId } from '../utils/schoolPushClient';
import { sbUpsertFcmToken } from '../services/supabaseDbAdapter';
import { authFetch } from '../utils/authFetch';
import { markStudentAppActivated } from '../services/studentPresenceService';

export const NOTIFICATION_CATEGORY_DEFINITIONS = [
  { key: 'DAILY_ROUTINE', label: 'Today’s routine', description: 'Subah ka daily study target' },
  { key: 'ROUTINE_SLOT', label: 'Routine slots', description: 'Aapke selected subject ke time reminders' },
  { key: 'STUDY_PROGRESS', label: 'Study progress', description: '50% / 100% target aur coins milestones' },
  { key: 'STREAK_SAVER', label: 'Streak saver', description: 'Shaam ka pending-target reminder' },
  { key: 'CONTENT', label: 'New content', description: 'Naye notes, MCQs, PDFs aur tests' },
  { key: 'COMMUNITY', label: 'Community updates', description: 'Doubt replies, comments aur notices' },
  { key: 'CHAT', label: 'Private messages', description: 'Direct chat messages' },
  { key: 'FRIEND_REQUEST', label: 'Friend requests', description: 'Friend request aur acceptance alerts' },
  { key: 'LIVE_CLASS', label: 'Live classes', description: 'Live class start alerts' },
  { key: 'STUDY_ROOM', label: 'Study rooms', description: 'Room invites aur live study-room alerts' },
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORY_DEFINITIONS)[number]['key'] | 'DEFAULT';

export type NotificationPreferences = {
  enabled: boolean;
  categories: Record<NotificationCategory, boolean>;
  morningRoutineTime: string;
  streakSaverTime: string;
  routineSlotTimes: Record<string, string>;
  timezone: string;
  updatedAt?: string;
};

const NOTIFICATION_PREFERENCES_KEY = (userId: string) => `nst_notification_preferences_${userId}`;

export const getDefaultNotificationPreferences = (): NotificationPreferences => {
  const categories = {} as Record<NotificationCategory, boolean>;
  for (const item of NOTIFICATION_CATEGORY_DEFINITIONS) categories[item.key] = true;
  categories.DEFAULT = true;
  return {
    enabled: true,
    categories,
    morningRoutineTime: '07:00',
    streakSaverTime: '19:00',
    routineSlotTimes: {},
    timezone: typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
      : 'Asia/Kolkata',
  };
};

export const loadNotificationPreferences = (userId?: string): NotificationPreferences => {
  const defaults = getDefaultNotificationPreferences();
  if (!userId || typeof window === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(NOTIFICATION_PREFERENCES_KEY(userId));
    if (!raw) return defaults;
    const saved = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      ...defaults,
      ...saved,
      categories: { ...defaults.categories, ...(saved.categories || {}) },
      routineSlotTimes: { ...(saved.routineSlotTimes || {}) },
    };
  } catch {
    return defaults;
  }
};

export const saveNotificationPreferences = async (
  userId: string,
  next: Partial<NotificationPreferences>,
): Promise<NotificationPreferences> => {
  const preferences = {
    ...loadNotificationPreferences(userId),
    ...next,
    categories: {
      ...loadNotificationPreferences(userId).categories,
      ...(next.categories || {}),
    },
    routineSlotTimes: {
      ...loadNotificationPreferences(userId).routineSlotTimes,
      ...(next.routineSlotTimes || {}),
    },
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    localStorage.setItem(NOTIFICATION_PREFERENCES_KEY(userId), JSON.stringify(preferences));
  }
  try {
    const payload = { ...preferences, userId };
    await Promise.all([
      set(ref(rtdb, `notification_preferences/${userId}`), payload),
      set(ref(rtdb, `users/${userId}/notificationPreferences`), payload),
    ]);
  } catch (error) {
    console.warn('[NotificationManager] Preference sync failed:', error);
  }
  return preferences;
};

export const hydrateNotificationPreferences = async (
  userId: string,
): Promise<NotificationPreferences> => {
  if (!userId) return getDefaultNotificationPreferences();
  const local = loadNotificationPreferences(userId);
  try {
    const snapshot = await get(ref(rtdb, `notification_preferences/${userId}`));
    if (!snapshot.exists()) return local;
    const remote = snapshot.val() as Partial<NotificationPreferences>;
    const merged: NotificationPreferences = {
      ...local,
      ...remote,
      categories: { ...local.categories, ...(remote.categories || {}) },
      routineSlotTimes: { ...local.routineSlotTimes, ...(remote.routineSlotTimes || {}) },
    };
    if (typeof window !== 'undefined') {
      localStorage.setItem(NOTIFICATION_PREFERENCES_KEY(userId), JSON.stringify(merged));
    }
    return merged;
  } catch {
    return local;
  }
};

export const requestNotificationPermission = async (): Promise<boolean> => {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    console.log('[NotificationManager] This browser does not support notifications');
    return false;
  }

  if (Notification.permission === 'granted') {
    return true;
  }

  if (Notification.permission !== 'denied') {
    try {
      const permission = await Notification.requestPermission();
      return permission === 'granted';
    } catch (e) {
      console.warn('[NotificationManager] Permission request error:', e);
      return false;
    }
  }

  return false;
};

const PRIMARY_SERVICE_WORKER_PATH = '/sw.js';
const FALLBACK_SERVICE_WORKER_PATH = '/firebase-messaging-sw.js';

const getFcmServiceWorkerRegistration = async (): Promise<ServiceWorkerRegistration> => {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    throw new Error('ServiceWorker not supported in this environment');
  }

  const registrations = await navigator.serviceWorker.getRegistrations();
  
  // Prefer the primary active root-scoped service worker (PWA worker),
  // which browser OS push daemons reliably wake up even when the device is locked.
  const activeRoot = registrations.find(
    (r) => (r.active && (r.scope === window.location.origin + '/' || r.scope.endsWith('/')))
  );
  if (activeRoot) return activeRoot;

  if (registrations.length > 0 && registrations[0].active) {
    return registrations[0];
  }

  // Fallback to registering unified /sw.js, then fallback to /firebase-messaging-sw.js
  try {
    const reg = await navigator.serviceWorker.register(PRIMARY_SERVICE_WORKER_PATH, {
      scope: '/',
      updateViaCache: 'none',
    });
    await navigator.serviceWorker.ready;
    return reg;
  } catch (err) {
    try {
      const fallbackReg = await navigator.serviceWorker.register(FALLBACK_SERVICE_WORKER_PATH, {
        scope: '/',
        updateViaCache: 'none',
      });
      await navigator.serviceWorker.ready;
      return fallbackReg;
    } catch {
      return await navigator.serviceWorker.ready;
    }
  }
};

export const subscribeUserToPush = async (userId?: string): Promise<string | null> => {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const isGranted = await requestNotificationPermission();
    if (!isGranted) {
      console.log('[NotificationManager] Notification permission not granted');
      return null;
    }

    // Firebase Messaging uses its dedicated worker, separate from the PWA worker.
    const swReg = await getFcmServiceWorkerRegistration();

    const messaging = await getFirebaseMessaging();
    if (!messaging) {
      console.warn('[NotificationManager] Firebase messaging not available');
      return null;
    }

    const { getToken } = await import('firebase/messaging');
    const currentToken = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: swReg
    });

    if (currentToken) {
      console.log('[NotificationManager] FCM Token acquired:', currentToken.slice(0, 15) + '...');
      localStorage.setItem('nst_fcm_token', currentToken);

      if (userId) {
        await saveFcmToken(userId, currentToken);
        const preferences = loadNotificationPreferences(userId);
        await saveNotificationPreferences(userId, preferences);
      }
      return currentToken;
    } else {
      console.warn('[NotificationManager] No registration token available.');
    }
  } catch (err) {
    console.warn('[NotificationManager] Unable to get FCM token:', err);
  }
  return null;
};

export const saveFcmToken = async (
  userId: string,
  token: string,
  platform: 'pwa' | 'android_native' = 'pwa',
  extraStudentIds?: string[]
) => {
  if (!userId || !token) return;
  try {
    const safeUserId = String(userId).replace(/[.#$[\]/]/g, '_');
    const keySuffix = platform === 'android_native' ? '__android' : '';

    // Save in RTDB
    await Promise.all([
      set(ref(rtdb, `users/${safeUserId}/${platform === 'android_native' ? 'androidFcmToken' : 'fcmToken'}`), token),
      set(ref(rtdb, `users/${safeUserId}/notificationTokenUpdatedAt`), new Date().toISOString()),
    ]).catch(() => {});

    // Extract linked student & school metadata from local cache if present
    let studentId = "";
    let schoolId = "";
    let classId = "";
    let className = "";
    const pickRealSchool = (val?: string | null) => {
      const s = String(val || '').trim();
      return s && s !== 'default' ? s : '';
    };
    const studentIdsToAlias = new Set<string>(
      Array.isArray(extraStudentIds) ? extraStudentIds.map((x) => String(x || '').trim()).filter(Boolean) : []
    );

    try {
      const stRaw = localStorage.getItem('nst_active_student') || localStorage.getItem('nst_cached_student');
      if (stRaw) {
        const parsed = JSON.parse(stRaw);
        if (parsed?.id) {
          studentId = String(parsed.id);
          studentIdsToAlias.add(studentId);
        }
        if (pickRealSchool(parsed?.schoolId)) schoolId = pickRealSchool(parsed?.schoolId);
        if (parsed?.classId) classId = String(parsed.classId);
        if (parsed?.className) className = String(parsed.className);
      }

      const linkedRaw = localStorage.getItem('nst_linked_students');
      if (linkedRaw) {
        const linked = JSON.parse(linkedRaw);
        if (Array.isArray(linked)) {
          for (const ls of linked) {
            if (ls?.id) studentIdsToAlias.add(String(ls.id));
            if (!schoolId && pickRealSchool(ls?.schoolId)) schoolId = pickRealSchool(ls?.schoolId);
            if (!classId && ls?.classId) classId = String(ls.classId);
            if (!className && ls?.className) className = String(ls.className);
          }
          if (!studentId && linked[0]?.id) studentId = String(linked[0].id);
        }
      }

      const activeTeacherId = (localStorage.getItem('nst_active_teacher_id') || '').trim();
      if (activeTeacherId) studentIdsToAlias.add(activeTeacherId);

      const cuRaw = localStorage.getItem('nst_current_user');
      if (cuRaw) {
        const cu = JSON.parse(cuRaw);
        if (!schoolId && pickRealSchool(cu?.schoolId)) schoolId = pickRealSchool(cu?.schoolId);
        if (!studentId && cu?.studentId) {
          studentId = String(cu.studentId);
          studentIdsToAlias.add(studentId);
        }
        const cuRole = String(cu?.role || cu?.schoolRole || '').toUpperCase();
        if (['ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'SUPERADMIN'].includes(cuRole)) {
          studentIdsToAlias.add('STAFF_ADMIN');
          studentIdsToAlias.add('school_admin');
        } else if (cuRole === 'ACCOUNTANT') {
          studentIdsToAlias.add('accountant_admin');
        }
      }

      if (!schoolId) {
        schoolId = pickRealSchool(localStorage.getItem('nst_active_school_id'));
      }
      if (!classId) {
        classId = localStorage.getItem('nst_user_class') || "";
      }
      if (!className) {
        className = localStorage.getItem('nst_user_class') || "";
      }
    } catch (_) {}

    const allStudentIds = Array.from(studentIdsToAlias).filter(Boolean);
    const deviceId = getOrCreatePushDeviceId();
    const safeDev = deviceId ? deviceId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 48) : '';

    const tokenRecord = {
      token,
      updatedAt: new Date().toISOString(),
      platform,
      userId,
      ...(deviceId ? { deviceId } : {}),
      ...(studentId ? { studentId } : {}),
      ...(allStudentIds.length > 0 ? { studentIds: allStudentIds } : {}),
      ...(schoolId ? { schoolId } : {}),
      ...(classId ? { classId } : {}),
      ...(className ? { className } : {}),
    };

    // Save in caller's own primary + device-scoped token keys in RTDB (server endpoint handles verified child/staff alias keys atomically)
    const primaryKey = `${safeUserId}${keySuffix}`;
    await set(ref(rtdb, `fcm_tokens/${primaryKey}`), tokenRecord).catch(() => {});
    if (safeDev) {
      await set(ref(rtdb, `fcm_tokens/${safeUserId}__dev_${safeDev}${keySuffix}`), tokenRecord).catch(() => {});
    }

    void sbUpsertFcmToken({
      tokenKey: primaryKey,
      userId,
      studentId,
      schoolId,
      classId,
      className,
      platform,
      token,
      deviceId,
    }).catch(() => {});

    if (schoolId && allStudentIds.length > 0) {
      void markStudentAppActivated({
        schoolId,
        studentIds: allStudentIds,
        platform,
        hasFcmToken: true,
      }).catch(() => {});
    }

    // Mirror directly through backend API so verified alias keys & device-scoped keys stay synced in RTDB + Supabase
    if (typeof fetch === 'function') {
      void authFetch(
        '/api/fcm/register-token',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            studentId: studentId || allStudentIds[0] || '',
            studentIds: allStudentIds,
            schoolId,
            classId,
            className,
            platform,
            token,
            deviceId,
          }),
        },
        { allowAnonymous: true }
      ).catch(() => {});
    }

    // Save in Firestore
    if (platform === 'pwa') {
      const userDoc = doc(db, 'users', safeUserId);
      await updateDoc(userDoc, { fcmToken: token }).catch(() => {});
    }
  } catch (e) {
    console.warn('[NotificationManager] Token save non-fatal error:', e);
  }
};

export const registerNativeAndroidBridgeToken = async (
  token: string,
  userId?: string
): Promise<boolean> => {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) return false;
  try {
    localStorage.setItem('nst_native_android_fcm_token', cleanToken);
  } catch {}
  let resolvedUid = String(userId || '').trim();
  if (!resolvedUid) {
    try {
      const cuRaw = localStorage.getItem('nst_current_user');
      const cu = cuRaw ? JSON.parse(cuRaw) : null;
      resolvedUid = String(auth?.currentUser?.uid || cu?.uid || cu?.id || localStorage.getItem('nst_user_id') || '').trim();
    } catch {}
  }
  if (!resolvedUid) return false;
  await saveFcmToken(resolvedUid, cleanToken, 'android_native');
  return true;
};

export const syncNativeAndroidIdentity = async (
  explicitUserIdOrOpts?:
    | string
    | { userId?: string; schoolId?: string; extraIds?: string[] }
): Promise<void> => {
  if (typeof window === 'undefined') return;
  const bridge = (window as any).LifeMakerAndroid;

  try {
    const opts =
      typeof explicitUserIdOrOpts === 'string'
        ? { userId: explicitUserIdOrOpts }
        : explicitUserIdOrOpts || {};

    let userId = String(opts.userId || '').trim();
    let schoolId = String(opts.schoolId || '').trim();
    let classId = '';
    let className = '';
    const studentIdSet = new Set<string>(
      Array.isArray(opts.extraIds) ? opts.extraIds.map((x) => String(x || '').trim()).filter(Boolean) : []
    );

    try {
      const cuRaw = localStorage.getItem('nst_current_user');
      const cu = cuRaw ? JSON.parse(cuRaw) : null;
      if (!userId) {
        userId = String(auth?.currentUser?.uid || cu?.uid || cu?.id || localStorage.getItem('nst_user_id') || '').trim();
      }
      if (cu?.studentId) studentIdSet.add(String(cu.studentId).trim());
      if (!schoolId && cu?.schoolId) schoolId = String(cu.schoolId).trim();

      const cuRole = String(cu?.role || '').toUpperCase();
      if (cuRole === 'SCHOOL_ADMIN' || cuRole === 'ADMIN' || cuRole === 'PRINCIPAL' || cuRole === 'SUPERADMIN') {
        studentIdSet.add('STAFF_ADMIN');
        studentIdSet.add('school_admin');
      } else if (cuRole === 'ACCOUNTANT') {
        studentIdSet.add('accountant_admin');
      }
      const activeTeacherId = (localStorage.getItem('nst_active_teacher_id') || '').trim();
      if (activeTeacherId) studentIdSet.add(activeTeacherId);

      const stRaw = localStorage.getItem('nst_active_student') || localStorage.getItem('nst_cached_student');
      if (stRaw) {
        const st = JSON.parse(stRaw);
        if (st?.id) studentIdSet.add(String(st.id).trim());
        if (!schoolId && st?.schoolId) schoolId = String(st.schoolId).trim();
        if (st?.classId) classId = String(st.classId).trim();
        if (st?.className) className = String(st.className).trim();
      }

      const linkedRaw = localStorage.getItem('nst_linked_students');
      if (linkedRaw) {
        const linked = JSON.parse(linkedRaw);
        if (Array.isArray(linked)) {
          for (const ls of linked) {
            if (ls?.id) studentIdSet.add(String(ls.id).trim());
            if (!schoolId && ls?.schoolId) schoolId = String(ls.schoolId).trim();
          }
        }
      }

      if (!schoolId) schoolId = (localStorage.getItem('nst_active_school_id') || '').trim();
      if (!classId) classId = (localStorage.getItem('nst_user_class') || '').trim();
    } catch {}

    const extraList = Array.from(studentIdSet).filter(Boolean);
    let authToken = '';
    try {
      if (auth?.currentUser) {
        authToken = await auth.currentUser.getIdToken().catch(() => '');
      }
    } catch {}

    const messengerVoiceEnabled = isMessengerVoiceAnnounceEnabled();
    const payload = {
      userId,
      schoolId,
      classId,
      className,
      studentIds: extraList,
      parentFeeAmountVoiceEnabled: isParentFeeAmountVoiceEnabled(),
      messengerVoiceEnabled,
      ...(authToken ? { authToken } : {}),
    };

    if (bridge && typeof bridge.syncIdentity === 'function') {
      bridge.syncIdentity(JSON.stringify(payload));
    }
    if (bridge && typeof bridge.setMessengerVoiceEnabled === 'function') {
      bridge.setMessengerVoiceEnabled(messengerVoiceEnabled);
    }
    if (bridge && authToken && typeof bridge.setFirebaseAuthToken === 'function') {
      bridge.setFirebaseAuthToken(authToken);
    }

    if (bridge && typeof bridge.getNativeFcmToken === 'function') {
      const nativeToken = String(bridge.getNativeFcmToken() || '').trim();
      if (nativeToken && userId) {
        await saveFcmToken(userId, nativeToken, 'android_native', extraList);
      }
    }

    // Also sync PWA FCM token aliases whenever studentIds expand after StudentSchoolPanel loads
    try {
      const storedPwaToken = String(localStorage.getItem('nst_fcm_token') || '').trim();
      if (storedPwaToken && userId && extraList.length > 0) {
        await saveFcmToken(userId, storedPwaToken, 'pwa');
      }
    } catch {}
  } catch (err) {
    console.warn('[NotificationManager] Native Android sync warning:', err);
  }
};

export const getStoredFcmToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('nst_fcm_token');
};

export interface PushNotificationRequest {
  recipientIds: string[];
  type: NotificationCategory;
  threadType?: string;
  voiceSpeak?: boolean;
  title: string;
  body: string;
  url?: string;
  senderId?: string;
  senderName?: string;
  senderPhoto?: string;
  icon?: string;
  broadcast?: boolean;
  classLevel?: string;
}

export const isMessengerVoiceAnnounceEnabled = (): boolean => {
  if (typeof window === 'undefined') return true;
  try {
    const saved = localStorage.getItem('nsta_messenger_voice_announcements');
    if (saved === null) return true;
    return JSON.parse(saved) !== false;
  } catch {
    return localStorage.getItem('nsta_messenger_voice_announcements') !== 'false';
  }
};

const shouldSuppressVoiceForNotification = (data?: Record<string, any>): boolean => {
  if (!data) return false;
  const vs = data.voiceSpeak;
  if (
    vs === false ||
    vs === 0 ||
    String(vs).trim() === '0' ||
    String(vs).trim().toLowerCase() === 'false'
  ) {
    return true;
  }
  const nType = String(data.type || '').trim().toUpperCase();
  if ((nType === 'WALKIE_VOICE' || nType === 'WALKIE_TTS') && typeof document !== 'undefined' && !document.hidden) {
    return true;
  }
  if (nType === 'CALL_INCOMING') {
    return false;
  }
  if (nType === 'CALL_CANCELLED' || nType === 'CALL_ENDED' || nType === 'CALL_ACCEPTED') {
    return true;
  }
  const threadType = String(data.threadType || '').trim().toUpperCase();
  const url = String(data.url || '');
  if (
    threadType === 'TEACHER_CHAT' ||
    threadType === 'STUDENT_CHAT' ||
    url.includes('subTab=teacher') ||
    url.includes('subTab=friend')
  ) {
    return !isMessengerVoiceAnnounceEnabled();
  }
  return false;
};

/** Ask the server to send an FCM push, AND directly deliver via Firebase RTDB user inbox for instant background wake-up. */
export const sendPushNotification = async (request: PushNotificationRequest) => {
  const timestamp = Date.now();
  const notifId = `notif_${timestamp}_${Math.random().toString(36).substring(2, 8)}`;
  const suppressVoice = shouldSuppressVoiceForNotification({
    voiceSpeak: request.voiceSpeak,
    threadType: request.threadType,
    url: request.url,
  });
  const notifPayload = {
    id: notifId,
    type: request.type,
    ...(request.threadType ? { threadType: request.threadType } : {}),
    voiceSpeak: !suppressVoice,
    title: request.title,
    body: request.body,
    url: request.url || '/',
    senderId: request.senderId || '',
    senderName: request.senderName || '',
    senderPhoto: request.senderPhoto || '',
    icon: request.icon || request.senderPhoto || '/icons/icon-512.png?v=4',
    timestamp,
    status: 'UNREAD',
    ...(request.classLevel ? { classLevel: String(request.classLevel).trim() } : {}),
  };

  // 1. Direct real-time delivery via Firebase RTDB user inbox
  const cleanRecipients = (request.recipientIds || [])
    .map((id) => String(id).trim().replace(/[.#$[\]/]/g, '_'))
    .filter(Boolean);

  const writePromises: Promise<any>[] = cleanRecipients.map((recId) =>
    set(ref(rtdb, `user_notifications/${recId}/${notifId}`), notifPayload).catch((err) => {
      console.warn('[NotificationManager] RTDB direct deliver error:', err);
    })
  );

  if (request.broadcast) {
    writePromises.push(
      set(ref(rtdb, `broadcast_notifications/${notifId}`), notifPayload).catch(() => {})
    );
  }

  await Promise.allSettled(writePromises);

  // 2. Also try native server push via /api/notifications/push (non-blocking)
  try {
    void authFetch(
      '/api/notifications/push',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...request,
          url: request.url || '/',
        }),
      },
      { allowAnonymous: true }
    ).catch(() => {});
  } catch (_) {}

  return true;
};

export const notifyFriendRequestInBackground = async (request: {
  recipientIds: string[];
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  url?: string;
}) => {
  if (request.recipientIds.length === 0) return false;
  return sendPushNotification({
    ...request,
    type: 'FRIEND_REQUEST',
    title: '🤝 Friend Request',
    body: `${request.senderName} ne aapko friend request bheji hai! Accept karke baat start karein.`,
    senderPhoto: request.senderPhoto,
    icon: request.senderPhoto,
  });
};

export const notifyFriendAcceptedInBackground = async (request: {
  recipientIds: string[];
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  url?: string;
}) => {
  if (request.recipientIds.length === 0) return false;
  return sendPushNotification({
    ...request,
    type: 'FRIEND_REQUEST',
    title: '🤝 Friend Request Sweekar Hui!',
    body: `${request.senderName} ne aapki friend request accept kar li hai. Ab aap live chat kar sakte hain!`,
    senderPhoto: request.senderPhoto,
    icon: request.senderPhoto,
    url: request.url || '/?open=messenger',
  });
};

export const notifyDirectMessageInBackground = async (request: {
  recipientIds: string[];
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  message: string;
  messageType?: string;
  url?: string;
}) => sendPushNotification({
  recipientIds: request.recipientIds,
  senderId: request.senderId,
  senderName: request.senderName,
  senderPhoto: request.senderPhoto,
  icon: request.senderPhoto,
  type: 'CHAT',
  title: `💬 Naya Message: ${request.senderName}`,
  body: request.message.slice(0, 180) ||
    (request.messageType === 'IMAGE' ? 'Aapko ek photo bheji gayi hai.' :
      request.messageType === 'VIDEO' ? 'Aapko ek video bheja gaya hai.' :
        request.messageType === 'AUDIO' || request.messageType === 'VOICE' ? 'Aapko ek voice message mila hai.' :
          'Aapko ek naya private message mila hai.'),
  url: request.url || '/?open=messenger',
});

export const notifyGroupMessageInBackground = async (request: {
  recipientIds: string[];
  groupId: string;
  groupName: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  message: string;
  messageType?: string;
  url?: string;
}) => {
  if (request.recipientIds.length === 0) return false;
  return sendPushNotification({
    recipientIds: request.recipientIds,
    senderId: request.senderId,
    senderName: request.senderName,
    senderPhoto: request.senderPhoto,
    icon: request.senderPhoto,
    type: 'CHAT',
    title: `👥 ${request.groupName}: ${request.senderName}`,
    body: request.message.slice(0, 180) ||
      (request.messageType === 'IMAGE' ? 'Photo bheji gayi.' :
        request.messageType === 'VIDEO' ? 'Video bheja gaya.' :
          request.messageType === 'AUDIO' ? 'Audio message.' :
            'Naya group message.'),
    url: request.url || '/?open=messenger',
  });
};

export const notifyCommunityUpdateInBackground = async (request: {
  recipientIds: string[];
  senderId?: string;
  senderName: string;
  body: string;
  url?: string;
}) => sendPushNotification({
  recipientIds: request.recipientIds,
  senderId: request.senderId,
  senderName: request.senderName,
  type: 'COMMUNITY',
  title: '💬 Community Update',
  body: request.body,
  url: request.url || '/?open=community',
});

export const getNotificationPermissionStatus = (): NotificationPermission | 'unsupported' => {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
};

export const listenToForegroundMessages = async (onMessageReceived?: (payload: any) => void) => {
  try {
    const messaging = await getFirebaseMessaging();
    if (!messaging) return () => {};

    const { onMessage } = await import('firebase/messaging');
    return onMessage(messaging, (payload) => {
      const data = payload?.data || {};
      if (data.allowSelf !== '1') {
        try {
          const myDeviceId = localStorage.getItem('nst_push_device_id') || '';
          if (data.senderDeviceId && myDeviceId && String(data.senderDeviceId) === myDeviceId) {
            return;
          }
          if (data.senderId) {
            const senderStr = String(data.senderId).trim();
            const cuRaw = localStorage.getItem('nst_current_user');
            const cu = cuRaw ? JSON.parse(cuRaw) : null;
            const myIds = new Set<string>(
              [
                auth?.currentUser?.uid,
                cu?.id,
                cu?.uid,
                cu?.studentId,
                localStorage.getItem('nst_user_id'),
              ]
                .filter(Boolean)
                .map((x) => String(x).trim())
            );
            const cuRole = String(cu?.role || cu?.schoolRole || '').toUpperCase();
            if (['ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'SUPERADMIN', 'ACCOUNTANT'].includes(cuRole)) {
              myIds.add('STAFF_ADMIN');
              myIds.add('school_admin');
              myIds.add('accountant_admin');
            }
            if (senderStr && myIds.has(senderStr)) {
              return;
            }
          }
        } catch {}
      }

      console.log('[NotificationManager] Foreground message received:', payload);
      
      // 1. Invoke custom callback
      if (onMessageReceived) {
        try { onMessageReceived(payload); } catch (_) {}
      }

      const fcmType = String(payload?.data?.type || '').trim().toUpperCase();
      if (fcmType === 'UPI_PROOF_RESOLVED') {
        const resolvedId = String(payload?.data?.proofId || '').trim();
        if (resolvedId) {
          try {
            (window as any).LifeMakerAndroid?.markUpiProofHandled?.(resolvedId);
          } catch {}
        }
        return;
      }

      if (fcmType === 'CALL_CANCELLED' || fcmType === 'CALL_ENDED' || fcmType === 'CALL_ACCEPTED') {
        try { (window as any).LifeMakerAndroid?.stopNativeVoice?.(); } catch {}
        window.dispatchEvent(new CustomEvent('nst_foreground_notification', {
          detail: { id: payload?.data?.id || '', type: fcmType, payload, alreadySpoken: true, suppressVoice: true }
        }));
        return;
      }

      // 2. Automatically display visual alert so user sees it even when app is open!
      const rawTitle = payload.notification?.title || payload.data?.title || 'NSTA Study Alert';
      const rawBody = payload.notification?.body || payload.data?.body || 'New update received!';
      const safeFee = formatPrivacySafeFeeNotification({
        type: fcmType,
        title: rawTitle,
        body: rawBody,
        monthLabel: payload?.data?.monthLabel,
        dueDate: payload?.data?.dueDate,
        slipType: payload?.data?.slipType,
        audience: payload?.data?.audience,
        userId: payload?.data?.userId,
      });
      const title = safeFee.title;
      const body = safeFee.body;
      const icon = payload.notification?.icon || payload.data?.icon || '/icons/icon-512.png?v=4';

      const msgDedupeId = String(payload?.data?.id || payload?.messageId || `${title}|${body}`);
      if (fcmType !== 'CALL_INCOMING' && typeof window !== 'undefined') {
        const nativeBridge = (window as any).LifeMakerAndroid;
        if (nativeBridge && typeof nativeBridge.showNativeNotification === 'function') {
          try {
            nativeBridge.showNativeNotification(
              msgDedupeId,
              title,
              body,
              String(payload?.data?.url || '/?schoolPortal=1')
            );
          } catch (_) {}
        } else if ('Notification' in window && Notification.permission === 'granted') {
          try {
            if ('serviceWorker' in navigator) {
              getFcmServiceWorkerRegistration().then((reg) => {
                reg.showNotification(title, {
                  body,
                  icon,
                  badge: '/icons/badge-monochrome.png?v=5',
                  tag: 'fcm-foreground-' + Date.now(),
                  data: payload.data,
                });
              }).catch(() => {
                try { new Notification(title, { body, icon }); } catch (_) {}
              });
            } else {
              try { new Notification(title, { body, icon }); } catch (_) {}
            }
          } catch (_) {}
        }
      }

      // Also trigger chime & custom event for in-app toasts & voice readout
      const suppressVoice = shouldSuppressVoiceForNotification(payload?.data);
      const isIncomingCall = fcmType === 'CALL_INCOMING';
      const spoke = isIncomingCall || suppressVoice
        ? false
        : speakNotification(title, body, { dedupeKey: msgDedupeId, playTone: true });
      if (!isIncomingCall && !spoke) {
        playNotificationTone();
      }

      window.dispatchEvent(new CustomEvent('nst_foreground_notification', {
        detail: {
          id: msgDedupeId,
          type: fcmType,
          title,
          body,
          payload,
          alreadySpoken: isIncomingCall ? false : spoke,
          suppressVoice,
        }
      }));
    });
  } catch (e) {
    console.warn('[NotificationManager] listenToForegroundMessages error:', e);
    return () => {};
  }
};

export interface SmartNotificationPayload {
  title: string;
  body: string;
  category: NotificationCategory;
  url?: string;
  senderId?: string;
  silent?: boolean;
}

// Smart Anti-Fatigue Notification Trigger
export const dispatchSmartNotification = async (payload: SmartNotificationPayload) => {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const { title, body, category, url = '/', senderId } = payload;
  const showNotification = async (
    registration: ServiceWorkerRegistration,
    options: NotificationOptions & { vibrate?: number[]; renotify?: boolean },
  ) => registration.showNotification(title, options);

  // 1. Community & Notes Updates: Silent in-app update only. Never vibrate or spam the phone tray repeatedly.
  if (category === 'COMMUNITY' || category === 'CONTENT') {
    console.log('[SmartNotify] Anti-Fatigue: Silent in-app notification for community/notes:', title);
    // Silent notification without loud vibration
    try {
      if ('serviceWorker' in navigator) {
        const reg = await getFcmServiceWorkerRegistration();
        showNotification(reg, {
          body,
          icon: '/icons/icon-512.png?v=4',
          badge: '/icons/badge-monochrome.png?v=5',
          tag: 'community-silent',
          silent: true,
          data: { url, category }
        });
      }
    } catch {}
    return;
  }

  // 2. Direct Chat & Friend Request: Instant notification with vibration
  if (category === 'CHAT' || category === 'FRIEND_REQUEST') {
    try {
      // Audio chime & mobile hardware vibration
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try { navigator.vibrate([200, 100, 200]); } catch (_) {}
      }

      // Play pleasant Web Audio notification chime
      playNotificationTone();

      if ('serviceWorker' in navigator) {
        const reg = await getFcmServiceWorkerRegistration();
        showNotification(reg, {
          body,
          icon: '/icons/icon-512.png?v=4',
          badge: '/icons/badge-monochrome.png?v=5',
          tag: senderId ? `req-${senderId}` : 'friend-request',
          vibrate: [200, 100, 200],
          data: { url, category, senderId }
        });
      } else {
        new Notification(title, { body, icon: '/icons/icon-512.png?v=4' });
      }
    } catch (e) {
      console.warn('[SmartNotify] Chat notification trigger notice:', e);
    }
    return;
  }

  // 3. Streak & Daily Coins: Gentle reminder
  if (category === 'STREAK_SAVER' || category === 'STUDY_PROGRESS') {
    try {
      if ('serviceWorker' in navigator) {
        const reg = await getFcmServiceWorkerRegistration();
        showNotification(reg, {
          body,
          icon: '/icons/icon-512.png?v=4',
          badge: '/icons/badge-monochrome.png?v=5',
          tag: 'streak-reminder',
          vibrate: [80],
          renotify: false,
          data: { url, category }
        });
      }
    } catch (e) {
      console.warn('[SmartNotify] Streak notification trigger notice:', e);
    }
  }
};

export const testDelayedBackgroundNotification = async (delaySeconds = 5): Promise<boolean> => {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    alert('Aapka browser notifications support nahi karta.');
    return false;
  }

  const isGranted = await requestNotificationPermission();
  if (!isGranted) {
    alert('Pehle browser settings me Notification permission ko "Allow" karein.');
    return false;
  }

  // 1. Immediately trigger in-app floating Heads-Up Pop-Up banner
  try {
    window.dispatchEvent(new CustomEvent('nst_foreground_notification', {
      detail: {
        title: '🎉 Notification Pop-Up Test!',
        body: 'ऐप खुला रहने पर यह फ्लोटिंग बैनर स्क्रीन पर तुरंत दिखाई देगा!',
        payload: { id: 'test_fg_' + Date.now(), type: 'TEST', url: '/' }
      }
    }));
  } catch (_) {}

  // 2. Ask backend server to send a true network push after delaySeconds.
  // When user closes the app or switches to YouTube/WhatsApp, this network push wakes up
  // Android OS / Chrome service worker and displays the heads-up pop-up banner on screen!
  try {
    const currentUid = auth?.currentUser?.uid || localStorage.getItem('nst_user_id') || '';
    void authFetch('/api/notifications/test-background', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        delaySeconds,
        userId: currentUid,
        title: '🔔 NSTA Pop-Up Alert Test',
        body: 'Aap doosra app (YouTube/WhatsApp) chala rahe the tab bhi notification screen par pop-up hua! 🎉',
      }),
    }).catch(() => {});
  } catch (_) {}

  // 3. Also schedule service worker notification as client-side fallback
  try {
    if ('serviceWorker' in navigator) {
      const reg = await getFcmServiceWorkerRegistration();
      setTimeout(() => {
        reg.showNotification('🎉 Background Notification Test!', {
          body: 'Aapki app band hone par bhi notification bilkul sahi kaam kar raha hai! (Lock Screen Test Successful)',
          icon: '/icons/icon-512.png?v=4',
          badge: '/icons/badge-monochrome.png?v=5',
          tag: 'bg-test-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          renotify: true,
          requireInteraction: true,
          silent: false,
          vibrate: [500, 200, 500, 200, 500],
          data: { url: '/' },
        } as any);
      }, Math.max(1, delaySeconds) * 1000);
      return true;
    } else {
      setTimeout(() => {
        new Notification('🎉 Background Notification Test!', {
          body: 'Notifications active hain!',
          icon: '/icons/icon-512.png?v=4',
        });
      }, Math.max(1, delaySeconds) * 1000);
      return true;
    }
  } catch (err) {
    console.warn('[NotificationManager] Test notification failed:', err);
    return false;
  }
};

export const notifyStudyProgressMilestone = async (request: {
  recipientIds: string[];
  senderId?: string;
  milestone: 50 | 100;
  lessonTitle?: string;
  subjectName?: string;
  percentComplete?: number;
}) => {
  const pct = typeof request.percentComplete === 'number' && !isNaN(request.percentComplete)
    ? Math.max(1, Math.min(100, Math.round(request.percentComplete)))
    : request.milestone;

  return sendPushNotification({
    recipientIds: request.recipientIds,
    senderId: request.senderId,
    type: 'STUDY_PROGRESS',
    title: request.milestone === 100
      ? `🎉 Lesson Complete: ${request.lessonTitle || 'Study Target'}`
      : `⚡ 50% Progress: ${request.lessonTitle || 'Lesson'}`,
    body: request.milestone === 100
      ? `Shaandar! Aapka ${pct}% Syllabus complete ho gaya hai 📈. Revision Hub unlock ho gaya hai, abhi revision test karein!`
      : `Aaj ke lesson ka 50% progress complete ho gaya (${pct}% syllabus). Keep going!`,
    url: '/?open=routine',
  });
};

export const notifyStudyRoomChallengeInBackground = async (request: {
  senderId: string;
  senderName: string;
  challengeTitle: string;
  roomId: string;
  roomCode?: string;
  password?: string;
  totalQuestions?: number;
  url?: string;
}) => {
  const displayCode = request.roomCode || request.roomId.slice(-6).toUpperCase();
  const passText = request.password?.trim() ? request.password.trim() : 'Open Entry';
  const qCountText = request.totalQuestions ? ` (${request.totalQuestions} Sawaal)` : '';

  return sendPushNotification({
    recipientIds: [],
    broadcast: true,
    senderId: request.senderId,
    senderName: request.senderName,
    type: 'STUDY_ROOM',
    // NO classLevel here: open to all classes, no class barrier, shows only Challenge in notification!
    title: `⚔️ Study Room Challenge: ${request.challengeTitle}`,
    body: `⚔️ Naya Challenge Shuru! "${request.challengeTitle}"${qCountText} | Room Code: ${displayCode} | PW: ${passText} - Koi bhi class ke students jud sakte hain, abhi compete karein!`,
    url: request.url || `/?open=study-room&room=${encodeURIComponent(request.roomId)}`,
  });
};

export const notifyStudyRoomInviteInBackground = async (request: {
  senderId: string;
  senderName: string;
  roomName: string;
  roomId: string;
  roomCode?: string;
  password?: string;
  classLevel?: string;
  url?: string;
  isChallenge?: boolean;
}) => {
  if (request.isChallenge) {
    return notifyStudyRoomChallengeInBackground({
      senderId: request.senderId,
      senderName: request.senderName,
      challengeTitle: request.roomName,
      roomId: request.roomId,
      roomCode: request.roomCode,
      password: request.password,
      url: request.url,
    });
  }

  const displayCode = request.roomCode || request.roomId.slice(-6).toUpperCase();
  const passText = request.password?.trim() ? request.password.trim() : 'None (Open Entry)';

  return sendPushNotification({
    recipientIds: [],
    broadcast: true,
    senderId: request.senderId,
    senderName: request.senderName,
    type: 'STUDY_ROOM',
    // If challenge or open, do not restrict by class
    title: `⚔️ Live Study Room: ${request.roomName}`,
    body: `Room ID: ${displayCode} | Password: ${passText} - Sabhi classes ke students jud sakte hain! Turant judiye.`,
    url: request.url || `/?open=study-room&room=${encodeURIComponent(request.roomId)}`,
  });
};

export const notifyStudyRoomStartInBackground = async (request: {
  recipientIds: string[];
  senderId: string;
  senderName: string;
  roomName: string;
  classLevel?: string;
  url?: string;
}) => sendPushNotification({
  recipientIds: request.recipientIds.filter((id) => id !== request.senderId),
  senderId: request.senderId,
  senderName: request.senderName,
  type: 'STUDY_ROOM',
  classLevel: request.classLevel,
  title: '🟢 Study room live hai',
  body: `${request.senderName} ne "${request.roomName}" study room start kiya.`,
  url: request.url || '/?open=study-room',
});

// Evening Gentle Streak & Coin Saver Reminder
// Checks if current time is evening (after 6 PM) and reminder not already sent today
export const checkEveningStreakReminder = (user?: { streak?: number; streakClaimedToday?: boolean }) => {
  if (typeof window === 'undefined') return;

  const now = new Date();
  const currentHour = now.getHours();
  // Only trigger between 6 PM (18:00) and 10 PM (22:00)
  if (currentHour < 18 || currentHour > 22) return;

  const todayKey = `nst_streak_reminder_${now.toISOString().split('T')[0]}`;
  if (localStorage.getItem(todayKey)) return;

  // Mark as checked for today
  localStorage.setItem(todayKey, 'true');

  dispatchSmartNotification({
    title: '🔥 Streak Saver & Daily Coins!',
    body: `Aapka ${user?.streak || 1}-day streak tootne se bachayein! Aaj ke free daily coins collect karein.`,
    category: 'STREAK_SAVER',
    url: '/'
  });
};

// Morning Daily Routine & Challenge Reminder
// Checks if current time is morning (between 6 AM and 11 AM) and reminder not already sent today
export const checkMorningRoutineReminder = (user?: { name?: string }) => {
  if (typeof window === 'undefined') return;

  const now = new Date();
  const currentHour = now.getHours();
  // Only trigger between 6 AM (06:00) and 11 AM (11:00)
  if (currentHour < 6 || currentHour > 11) return;

  const todayKey = `nst_morning_routine_${now.toISOString().split('T')[0]}`;
  if (localStorage.getItem(todayKey)) return;

  localStorage.setItem(todayKey, 'true');

  dispatchSmartNotification({
    title: '🌅 Subah Ka Daily Study Target!',
    body: `Namaste ${user?.name ? user.name.split(' ')[0] : ''}! Aaj ke routine ke chapters aur MCQs complete karke study coins aur rank badhayein.`,
    category: 'DAILY_ROUTINE',
    url: '/?open=routine'
  });
};

export const notifyLiveClassStartInBackground = async (request: {
  title: string;
  subject?: string;
  teacherName?: string;
  url?: string;
}) => {
  return sendPushNotification({
    recipientIds: [],
    broadcast: true,
    type: 'LIVE_CLASS',
    title: '🔴 Live Class Shuru Ho Chuki Hai!',
    body: `${request.teacherName || 'Teacher'} ne "${request.title}" live class start kar di hai. Turant judiye!`,
    url: request.url || '/?open=live-class',
  });
};

export const notifyContentPublishedInBackground = async (request: {
  title: string;
  contentType: 'NOTES' | 'MCQ' | 'TEST' | 'SYLLABUS';
  subject?: string;
  classLevel?: string;
  url?: string;
}) => {
  const typeLabel =
    request.contentType === 'NOTES' ? '📖 Naye Notes' :
    request.contentType === 'MCQ' ? '⚡ Naya MCQ Set' :
    request.contentType === 'TEST' ? '📝 Naya Test' : '📚 Syllabus Update';

  return sendPushNotification({
    recipientIds: [],
    broadcast: true,
    type: 'CONTENT',
    title: `${typeLabel} Uplabdh Hai!`,
    body: `${request.subject ? `[${request.subject}] ` : ''}${request.title} app me add ho gaya hai. Abhi padhein!`,
    url: request.url || '/',
  });
};

export const isCategoryEnabled = (prefs: NotificationPreferences | null, type: string): boolean => {
  if (!prefs) return true;
  if (prefs.enabled === false) return false;
  const cats = prefs.categories as Record<string, boolean>;
  return cats?.[type] !== false;
};

/**
 * Real-time User Notification Subscriber (RTDB User Inbox):
 * Runs on every user device/PWA, receives incoming direct messages, friend requests,
 * study room battles, and routine alerts in real time.
 * Automatically wakes up device via Service Worker showNotification, vibrates mobile hardware,
 * plays audio chime, and triggers in-app toast alerts.
 */
export const subscribeToUserNotifications = (
  userId: string,
  onNotificationReceived?: (notification: any) => void,
  options?: { studentId?: string; teacherId?: string; schoolId?: string }
): (() => void) => {
  if (!userId || typeof window === 'undefined') return () => {};

  const sessionStartTime = Date.now();
  const sanitizeKey = (v: string) => String(v).trim().replace(/[.#$[\]/]/g, '_');
  const safeUserId = sanitizeKey(userId);
  const seenIdsKey = `nst_seen_notif_ids_${safeUserId}`;
  const seenIds = new Set<string>();

  // 1. Persistent storage of seen notification IDs so old notifications NEVER re-deliver on app open
  try {
    const raw = localStorage.getItem(seenIdsKey);
    if (raw) {
      JSON.parse(raw).forEach((id: string) => seenIds.add(id));
    }
  } catch {}

  const saveSeenIds = () => {
    try {
      const arr = Array.from(seenIds).slice(-500);
      localStorage.setItem(seenIdsKey, JSON.stringify(arr));
    } catch {}
  };

  const getIdentityContext = () => {
    const myIds = new Set<string>([String(userId).trim(), safeUserId]);
    const studentIds = new Set<string>();
    const inboxAliases = new Set<string>();
    const schoolIds = new Set<string>();
    const classTokens: string[] = [];
    let userRole = '';

    if (options?.studentId) {
      const sid = String(options.studentId).trim();
      if (sid) {
        studentIds.add(sid);
        myIds.add(sid);
        myIds.add(sanitizeKey(sid));
      }
    }
    if (options?.teacherId) {
      const tid = String(options.teacherId).trim();
      if (tid) {
        inboxAliases.add(tid);
        myIds.add(tid);
        myIds.add(sanitizeKey(tid));
      }
    }
    if (options?.schoolId) {
      const sch = String(options.schoolId).trim();
      if (sch) schoolIds.add(sch);
    }

    try {
      const storedTeacherId = (localStorage.getItem('nst_active_teacher_id') || '').trim();
      if (storedTeacherId) {
        inboxAliases.add(storedTeacherId);
        myIds.add(storedTeacherId);
        myIds.add(sanitizeKey(storedTeacherId));
      }

      const uRaw = localStorage.getItem('nst_current_user');
      if (uRaw) {
        const u = JSON.parse(uRaw);
        userRole = String(u.role || u.schoolRole || '').toUpperCase();
        if (u.id) { myIds.add(String(u.id)); myIds.add(sanitizeKey(u.id)); }
        if (u.uid) { myIds.add(String(u.uid)); myIds.add(sanitizeKey(u.uid)); }
        if (u.studentId) { studentIds.add(String(u.studentId)); myIds.add(String(u.studentId)); }
        if (['ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'SUPERADMIN'].includes(userRole)) {
          myIds.add('STAFF_ADMIN');
          myIds.add('school_admin');
          inboxAliases.add('STAFF_ADMIN');
          inboxAliases.add('school_admin');
        }
        if (userRole === 'ACCOUNTANT' || ['ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'SUPERADMIN'].includes(userRole)) {
          myIds.add('accountant_admin');
          inboxAliases.add('accountant_admin');
        }
        if (u.schoolId) schoolIds.add(String(u.schoolId));
        if (u.classId) classTokens.push(String(u.classId));
        if (u.className) classTokens.push(String(u.className));
      }

      const activeSch = (localStorage.getItem('nst_active_school_id') || '').trim();
      if (activeSch) schoolIds.add(activeSch);

      const uCls = (localStorage.getItem('nst_user_class') || localStorage.getItem('nst_session_class') || '').trim();
      if (uCls) classTokens.push(uCls);

      const stRaw = localStorage.getItem('nst_active_student') || localStorage.getItem('nst_cached_student');
      if (stRaw) {
        const st = JSON.parse(stRaw);
        if (st?.id) {
          studentIds.add(String(st.id));
          myIds.add(String(st.id));
          myIds.add(sanitizeKey(st.id));
        }
        if (st?.schoolId) schoolIds.add(String(st.schoolId));
        if (st?.classId) classTokens.push(String(st.classId));
        if (st?.className) classTokens.push(String(st.className));
        if (st?.classLevel) classTokens.push(String(st.classLevel));
      }

      const linkedRaw = localStorage.getItem('nst_linked_students');
      if (linkedRaw) {
        const linked = JSON.parse(linkedRaw);
        if (Array.isArray(linked)) {
          for (const st of linked) {
            if (!st) continue;
            if (st.id) {
              studentIds.add(String(st.id));
              myIds.add(String(st.id));
              myIds.add(sanitizeKey(st.id));
            }
            if (st.schoolId) schoolIds.add(String(st.schoolId));
            if (st.classId) classTokens.push(String(st.classId));
            if (st.className) classTokens.push(String(st.className));
          }
        }
      }
    } catch (_) {}

    return { myIds, studentIds, inboxAliases, schoolIds, classTokens, userRole };
  };

  const normalizeClassStr = (val: string) =>
    String(val || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

  const stripClassPrefix = (norm: string) =>
    norm.replace(/^(cls|class|std|grade)/, '');

  const classesLooselyMatch = (aRaw: string, bRaw: string): boolean => {
    const a = normalizeClassStr(aRaw);
    const b = normalizeClassStr(bRaw);
    if (!a || !b) return false;
    if (a === b) return true;
    const sa = stripClassPrefix(a);
    const sb = stripClassPrefix(b);
    if (sa && sb && sa === sb) return true;
    return a.includes(b) || b.includes(a);
  };

  const handleIncomingNotification = async (
    item: any,
    notifKey?: string,
    inboxOwnerKey?: string // Defined ONLY for user_notifications/<owner>
  ) => {
    if (!item || !item.id) return;

    // A. Already seen / delivered check
    if (seenIds.has(item.id)) {
      if (notifKey && inboxOwnerKey) {
        remove(ref(rtdb, `user_notifications/${inboxOwnerKey}/${notifKey}`)).catch(() => {});
      }
      return;
    }
    seenIds.add(item.id);
    saveSeenIds();

    const ctx = getIdentityContext();

    // Suppress echo notifications on sender's own device or user IDs (unless explicit self-test)
    if (!item.allowSelf) {
      let myDeviceId = '';
      try {
        myDeviceId = localStorage.getItem('nst_push_device_id') || '';
      } catch {}

      const itemSenderIds: string[] = [
        ...(item.senderId ? [String(item.senderId).trim()] : []),
        ...(Array.isArray(item.senderIds) ? item.senderIds.map((x: any) => String(x).trim()) : []),
      ].filter(Boolean);

      const isSelfSender =
        (item.senderDeviceId && myDeviceId && String(item.senderDeviceId) === myDeviceId) ||
        itemSenderIds.some((sid) => ctx.myIds.has(sid) || ctx.myIds.has(sanitizeKey(sid)));

      if (isSelfSender) {
        if (notifKey && inboxOwnerKey) {
          remove(ref(rtdb, `user_notifications/${inboxOwnerKey}/${notifKey}`)).catch(() => {});
        }
        return;
      }
    }

    const notifTimestamp = Number(item.timestamp || 0);

    // B. Old notification suppression:
    // Allow 30 minutes for direct personal user_notifications (inboxOwnerKey) so parents opening the app
    // minutes after attendance is marked still receive unread alerts; use 90s grace for global broadcasts.
    const graceWindowMs = inboxOwnerKey ? 30 * 60 * 1000 : 90000;
    const isHistorical = notifTimestamp > 0 && notifTimestamp < (sessionStartTime - graceWindowMs);
    if (isHistorical) {
      if (notifKey && inboxOwnerKey) {
        remove(ref(rtdb, `user_notifications/${inboxOwnerKey}/${notifKey}`)).catch(() => {});
      }
      return;
    }

    // C. Discard ancient notifications older than 30 minutes
    const now = Date.now();
    if (notifTimestamp > 0 && now - notifTimestamp > 30 * 60 * 1000) {
      if (notifKey && inboxOwnerKey) {
        remove(ref(rtdb, `user_notifications/${inboxOwnerKey}/${notifKey}`)).catch(() => {});
      }
      return;
    }

    // D. School isolation check (if notification is scoped to a school and device has linked schools)
    if (item.schoolId && ctx.schoolIds.size > 0 && !ctx.schoolIds.has(String(item.schoolId).trim())) {
      return;
    }

    // E. Universal Class & Targeted-Student Filter Check:
    // Skip class check if this device's studentId/userId was explicitly targeted
    const explicitRecipients: string[] = Array.isArray(item.studentIds) ? item.studentIds.map(String) : [];
    const singleTargetStudent = String(item.studentId || item.targetStudentId || '').trim();
    if (
      singleTargetStudent &&
      !['all', 'general', 'everyone'].includes(singleTargetStudent.toLowerCase()) &&
      !ctx.myIds.has(singleTargetStudent) &&
      !ctx.myIds.has(sanitizeKey(singleTargetStudent)) &&
      !ctx.studentIds.has(singleTargetStudent)
    ) {
      if (notifKey && inboxOwnerKey) {
        remove(ref(rtdb, `user_notifications/${inboxOwnerKey}/${notifKey}`)).catch(() => {});
      }
      return;
    }

    const explicitlyTargeted =
      Boolean(inboxOwnerKey) ||
      (singleTargetStudent &&
        (ctx.myIds.has(singleTargetStudent) ||
          ctx.myIds.has(sanitizeKey(singleTargetStudent)) ||
          ctx.studentIds.has(singleTargetStudent))) ||
      explicitRecipients.some((rid) => ctx.myIds.has(rid) || ctx.myIds.has(sanitizeKey(rid)));

    // If explicitRecipients is specified for private per-student alerts (NOT classBroadcast/schoolBroadcast), only targeted devices should receive it
    if (
      !explicitlyTargeted &&
      explicitRecipients.length > 0 &&
      !item.classBroadcast &&
      !item.schoolBroadcast
    ) {
      return;
    }

    const targetClassId = String(
      item.classId ||
      item.classLevel ||
      item.targetClass ||
      ''
    ).trim();
    const targetClassName = String(item.className || '').trim();

    if (
      !explicitlyTargeted &&
      (targetClassId || targetClassName) &&
      !['ALL', 'ALL_CLASSES', 'EVERYONE', 'GLOBAL', 'PUBLIC'].includes(targetClassId.toUpperCase())
    ) {
      const isStaff =
        ctx.userRole === 'TEACHER' ||
        ctx.userRole === 'ADMIN' ||
        ctx.userRole === 'SCHOOL_ADMIN' ||
        ctx.userRole === 'SUPERADMIN' ||
        ctx.userRole === 'PRINCIPAL';

      if (!isStaff && ctx.classTokens.length > 0) {
        const isMatch = ctx.classTokens.some(
          (tok) =>
            (targetClassId && classesLooselyMatch(tok, targetClassId)) ||
            (targetClassName && classesLooselyMatch(tok, targetClassName))
        );

        if (!isMatch) {
          console.log(`[NotificationManager] Class filter: Dropping notification for class "${targetClassName || targetClassId}" (user classes: ${ctx.classTokens.join(', ')})`);
          if (notifKey && inboxOwnerKey) {
            remove(ref(rtdb, `user_notifications/${inboxOwnerKey}/${notifKey}`)).catch(() => {});
          }
          return;
        }
      }
    }

    // F. Direct recipient verification (Teacher <-> Student 1-on-1):
    if (item.targetUserId && !ctx.myIds.has(String(item.targetUserId).trim()) && !ctx.myIds.has(sanitizeKey(item.targetUserId))) {
      if (notifKey && inboxOwnerKey) {
        remove(ref(rtdb, `user_notifications/${inboxOwnerKey}/${notifKey}`)).catch(() => {});
      }
      return;
    }

    // G. User category preferences check
    const prefs = loadNotificationPreferences(userId);
    if (item.type && !isCategoryEnabled(prefs, item.type)) {
      if (notifKey && inboxOwnerKey) {
        remove(ref(rtdb, `user_notifications/${inboxOwnerKey}/${notifKey}`)).catch(() => {});
      }
      return;
    }

    if (String(item.type || '').trim().toUpperCase() === 'UPI_PROOF_RESOLVED') {
      const resolvedId = String(item.proofId || '').trim();
      if (resolvedId) {
        try {
          (window as any).LifeMakerAndroid?.markUpiProofHandled?.(resolvedId);
        } catch {}
      }
      if (notifKey && inboxOwnerKey) {
        remove(ref(rtdb, `user_notifications/${inboxOwnerKey}/${notifKey}`)).catch(() => {});
      }
      return;
    }

    const rtdbItemType = String(item.type || '').trim().toUpperCase();
    if (rtdbItemType === 'CALL_CANCELLED' || rtdbItemType === 'CALL_ENDED' || rtdbItemType === 'CALL_ACCEPTED') {
      try { (window as any).LifeMakerAndroid?.stopNativeVoice?.(); } catch {}
      try {
        window.dispatchEvent(
          new CustomEvent('nst_foreground_notification', {
            detail: {
              id: item.id,
              type: rtdbItemType,
              payload: item,
              alreadySpoken: true,
              suppressVoice: true,
            },
          })
        );
      } catch (_) {}
      if (notifKey && inboxOwnerKey) {
        remove(ref(rtdb, `user_notifications/${inboxOwnerKey}/${notifKey}`)).catch(() => {});
      }
      return;
    }

    console.log('[NotificationManager] Delivering new verified notification:', item.title, item.type);

    // 1. Invoke custom callback
    if (onNotificationReceived) {
      try { onNotificationReceived(item); } catch (_) {}
    }

    const itemExtra = (item?.extraData && typeof item.extraData === 'object') ? item.extraData : {};
    const safeRtdbFee = formatPrivacySafeFeeNotification({
      type: rtdbItemType,
      title: item.title || 'स्कूल सूचना',
      body: item.body || '',
      monthLabel: itemExtra.monthLabel || item.monthLabel,
      dueDate: itemExtra.dueDate || item.dueDate,
      slipType: itemExtra.slipType || item.slipType,
      audience: itemExtra.audience || item.audience,
      userId: item.userId || itemExtra.userId,
    });
    const resolvedTitle = safeRtdbFee.title;
    const resolvedBody = safeRtdbFee.body;

    // 2. Voice Notification + Audio Chime (for fresh real-time messages & attendance alerts; skip raw readout for CALL_INCOMING so dedicated caller speech handles it cleanly)
    const suppressVoice = shouldSuppressVoiceForNotification(item);
    const isIncomingCall = rtdbItemType === 'CALL_INCOMING';
    let voiceTriggered = false;
    if (!isIncomingCall && !suppressVoice) {
      try {
        voiceTriggered = speakNotification(resolvedTitle || 'स्कूल सूचना', resolvedBody || '', {
          dedupeKey: item.id,
          playTone: true,
        });
      } catch (_) {}
    }
    if (!isIncomingCall && !voiceTriggered) {
      playNotificationTone();
    }

    try {
      window.dispatchEvent(
        new CustomEvent('nst_foreground_notification', {
          detail: {
            id: item.id,
            type: rtdbItemType,
            title: resolvedTitle,
            body: resolvedBody,
            extraData: itemExtra,
            payload: item,
            alreadySpoken: isIncomingCall ? false : voiceTriggered,
            suppressVoice,
          },
        })
      );
    } catch (_) {}

    // 3. Mobile Hardware Vibration
    const isUrgent =
      item.urgent === true ||
      rtdbItemType === 'GATE_PASS_ESCALATION' ||
      item.type === 'FRIEND_REQUEST' ||
      item.type === 'STUDY_ROOM' ||
      item.type === 'CHAT' ||
      item.type === 'NSTA_MESSAGE' ||
      item.type === 'SCHOOL_NOTICE' ||
      item.type === 'FEE_RECEIPT' ||
      item.type === 'MONTHLY_FEE';
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(isUrgent ? [250, 100, 250] : [100, 50, 100]);
      } catch (_) {}
    }

    // 4. Native OS Notification via Android Bridge or Service Worker
    const isAppHidden = typeof document !== 'undefined' && document.hidden;
    const isSchoolOrMessengerAlert = [
      'NSTA_MESSAGE',
      'SCHOOL_NOTICE',
      'FEE_RECEIPT',
      'MONTHLY_FEE',
      'HOMEWORK',
      'SCHOOL_HOLIDAY',
      'CHAT',
      'FRIEND_REQUEST',
      'GATE_PASS_ESCALATION',
    ].includes(rtdbItemType);
    const allowOsNotification = isAppHidden || item.urgent === true || isSchoolOrMessengerAlert;
    const nativeBridge = typeof window !== 'undefined' ? (window as any).LifeMakerAndroid : null;

    if (!isIncomingCall && allowOsNotification && nativeBridge && typeof nativeBridge.showNativeNotification === 'function') {
      try {
        nativeBridge.showNativeNotification(
          String(item.id || ''),
          resolvedTitle || 'स्कूल सूचना',
          resolvedBody || '',
          String(item.url || '/?schoolPortal=1')
        );
      } catch (_) {}
    } else if (!isIncomingCall && allowOsNotification && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        if ('serviceWorker' in navigator) {
          const getAbsoluteUrl = (path: string) => {
            if (!path) return '';
            if (path.startsWith('http://') || path.startsWith('https://')) return path;
            try {
              return new URL(path, window.location.origin).href;
            } catch {
              return path;
            }
          };
          const rawIcon = item.icon || item.senderPhoto || '/icons/icon-512.png?v=4';
          const resolvedIcon = rawIcon.endsWith('.svg') ? getAbsoluteUrl('/icons/icon-512.png?v=4') : getAbsoluteUrl(rawIcon);
          const resolvedBadge = getAbsoluteUrl('/icons/badge-monochrome.png?v=5');

          const reg = await getFcmServiceWorkerRegistration();
          const swOptions = {
            body: resolvedBody,
            icon: resolvedIcon,
            badge: resolvedBadge,
            tag: `nst-msg-${item.id}`,
            vibrate: isUrgent ? [250, 100, 250] : [100, 50, 100],
            renotify: true,
            requireInteraction: false,
            data: { url: item.url || '/', id: item.id, ...item, title: resolvedTitle, body: resolvedBody },
            actions: [
              { action: 'open', title: 'खोलें (Open)' },
              { action: 'dismiss', title: 'हटाएं' },
            ],
          } as any;
          reg.showNotification(resolvedTitle, swOptions).catch(() => {
            reg.showNotification(resolvedTitle, {
              body: resolvedBody,
              icon: resolvedIcon,
              badge: resolvedBadge,
              tag: `nst-msg-${item.id}`,
              data: { url: item.url || '/', id: item.id, ...item, title: resolvedTitle, body: resolvedBody },
            }).catch(() => {});
          });
        } else {
          const directIcon = item.icon || '/icons/icon-512.png?v=4';
          new Notification(resolvedTitle, { body: resolvedBody, icon: directIcon });
        }
      } catch (err) {
        console.warn('[NotificationManager] Native showNotification warning:', err);
      }
    }

    // 5. Clean up personal user_notifications queue in RTDB so it is NEVER processed again
    if (notifKey && inboxOwnerKey) {
      try {
        await remove(ref(rtdb, `user_notifications/${inboxOwnerKey}/${notifKey}`));
      } catch (_) {}
    }
  };

  // Build unique personal inbox keys (userId + auth.currentUser.uid + linked studentIds + teacherId + role staff aliases)
  const initCtx = getIdentityContext();
  const inboxKeys = Array.from(
    new Set<string>([
      safeUserId,
      ...(auth?.currentUser?.uid ? [sanitizeKey(auth.currentUser.uid)] : []),
      ...Array.from(initCtx.studentIds).map(sanitizeKey),
      ...Array.from(initCtx.inboxAliases).map(sanitizeKey),
    ])
  ).filter(Boolean);
  const unsubs: Array<() => void> = [];

  for (const inboxKey of inboxKeys) {
    const userNotifRef = rtdbQuery(ref(rtdb, `user_notifications/${inboxKey}`), limitToLast(20));
    const unsubUser = onValue(
      userNotifRef,
      (snapshot) => {
        const val = snapshot.val();
        if (!val || typeof val !== 'object') return;
        Object.entries(val).forEach(([key, notif]: [string, any]) => {
          handleIncomingNotification(notif, key, inboxKey);
        });
      },
      (err) => {
        console.warn('[NotificationManager] User notifications listen warning:', err);
      }
    );
    unsubs.push(unsubUser);
  }

  // Subscribe to school-scoped notifications if any schoolId is linked (last 20 only)
  for (const schId of initCtx.schoolIds) {
    const safeSchId = sanitizeKey(schId);
    if (!safeSchId) continue;
    const schoolNotifRef = rtdbQuery(ref(rtdb, `school_notifications/${safeSchId}`), orderByChild('timestamp'), limitToLast(20));
    const unsubSchool = onValue(
      schoolNotifRef,
      (snapshot) => {
        const val = snapshot.val();
        if (!val || typeof val !== 'object') return;
        Object.entries(val).forEach(([key, notif]: [string, any]) => {
          handleIncomingNotification(notif, key, undefined);
        });
      },
      (err) => {
        console.warn('[NotificationManager] School notifications listen warning:', err);
      }
    );
    unsubs.push(unsubSchool);
  }

  // Subscribe to broadcast notifications (last 15 only to prevent full history download)
  const broadcastRef = rtdbQuery(ref(rtdb, 'broadcast_notifications'), orderByChild('timestamp'), limitToLast(15));
  const unsubBroadcast = onValue(
    broadcastRef,
    (snapshot) => {
      const val = snapshot.val();
      if (!val || typeof val !== 'object') return;
      Object.entries(val).forEach(([key, notif]: [string, any]) => {
        handleIncomingNotification(notif, key, undefined);
      });
    },
    (err) => {
      console.warn('[NotificationManager] Broadcast notifications listen warning:', err);
    }
  );
  unsubs.push(unsubBroadcast);

  return () => {
    unsubs.forEach((fn) => {
      try { fn(); } catch {}
    });
  };
};

