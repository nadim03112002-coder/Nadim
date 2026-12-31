import { rtdb } from "../firebase";
import { ref, set } from "firebase/database";
import { authFetch } from "./authFetch";

export interface LinkedStudentPushPayload {
  id: string;
  schoolId: string;
  schoolName?: string;
  classId?: string;
  className?: string;
  name: string;
  rollNo?: string;
  admissionNo?: string;
  pendingDues?: number;
  monthlyFee?: number;
}

const PUSH_ENABLED_KEY = (uid: string) => `nst_school_push_enabled_${uid || "guest"}`;
const PUSH_DEVICE_ID_KEY = "nst_push_device_id";
const PUSH_ENDPOINT_KEY = "nst_webpush_endpoint";

export function getOrCreatePushDeviceId(): string {
  if (typeof window === "undefined") return "";
  try {
    let existing = localStorage.getItem(PUSH_DEVICE_ID_KEY);
    if (!existing) {
      existing = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(PUSH_DEVICE_ID_KEY, existing);
    }
    return existing;
  } catch {
    return "";
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function isSchoolPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export function getSchoolPushEnabledState(uid?: string): boolean {
  if (typeof window === "undefined") return false;
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return false;
  }
  try {
    return (
      localStorage.getItem(PUSH_ENABLED_KEY(uid || "guest")) === "true" ||
      localStorage.getItem("nst_school_push_enabled_any") === "true"
    );
  } catch {
    return false;
  }
}

async function getPushServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    throw new Error("ServiceWorker not supported in this environment");
  }

  try {
    const existing = await navigator.serviceWorker.getRegistrations();
    const activeRoot = existing.find(
      (r) => r.active && (r.scope === window.location.origin + "/" || r.scope.endsWith("/"))
    );
    if (activeRoot) return activeRoot;
    if (existing.length > 0 && existing[0].active) {
      return existing[0];
    }
  } catch (_) {}

  // Prefer the unified root service worker /sw.js so WebAPK attributes notifications to NSTA
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    await navigator.serviceWorker.ready;
    return reg;
  } catch {
    const fallbackReg = await navigator.serviceWorker.register("/firebase-messaging-sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    await navigator.serviceWorker.ready;
    return fallbackReg;
  }
}

export async function enableSchoolPushForUser(params: {
  userId: string;
  schoolId?: string;
  students: LinkedStudentPushPayload[];
  replaceStudents?: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSchoolPushSupported()) {
    return {
      ok: false,
      error: "Is browser me Push Notification supported nahi hai (iPhone par Home Screen par Add karein).",
    };
  }

  try {
    let permission = Notification.permission;
    if (permission !== "granted") {
      permission = await Notification.requestPermission();
    }
    if (permission !== "granted") {
      return {
        ok: false,
        error: "Notification permission allow nahi hui. Browser settings me Notification Allow karein.",
      };
    }

    const keyRes = await fetch("/api/school-push/vapid-public-key");
    if (!keyRes.ok) {
      return { ok: false, error: "Push server se connect nahi ho paya." };
    }
    const { publicKey } = await keyRes.json();
    if (!publicKey) {
      return { ok: false, error: "Server VAPID key uplabdh nahi hai." };
    }

    const expectedAppKey = urlBase64ToUint8Array(publicKey);
    const swReg = await getPushServiceWorkerRegistration();
    let sub = await swReg.pushManager.getSubscription();

    // Auto-recover from stale VAPID subscription mismatches across server restarts/deployments
    if (sub && sub.options?.applicationServerKey) {
      try {
        const existingKeyBytes = new Uint8Array(sub.options.applicationServerKey);
        if (!uint8ArraysEqual(existingKeyBytes, expectedAppKey)) {
          await sub.unsubscribe().catch(() => {});
          sub = null;
        }
      } catch {
        // Ignore comparison errors if browser blocks applicationServerKey reading
      }
    }

    if (!sub) {
      sub = await swReg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: expectedAppKey as unknown as BufferSource,
      });
    }

    const resolvedSchoolId =
      params.schoolId ||
      params.students?.[0]?.schoolId ||
      (typeof localStorage !== "undefined" ? localStorage.getItem("nst_active_school_id") || "" : "");

    const deviceId = getOrCreatePushDeviceId();
    const saveRes = await authFetch(
      "/api/school-push/subscribe",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: params.userId || "guest",
          schoolId: resolvedSchoolId || undefined,
          deviceId: deviceId || undefined,
          subscription: sub.toJSON(),
          students: params.students,
          autoMonthlyEnabled: true,
          replaceStudents: Boolean(params.replaceStudents),
        }),
      },
      { allowAnonymous: true }
    );

    if (!saveRes.ok) {
      return { ok: false, error: "Push subscription save karne me samasya aayi." };
    }

    try {
      localStorage.setItem(PUSH_ENABLED_KEY(params.userId || "guest"), "true");
      localStorage.setItem("nst_school_push_enabled_any", "true");
      if (sub.endpoint) {
        localStorage.setItem(PUSH_ENDPOINT_KEY, sub.endpoint);
      }
    } catch {}

    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Push notification chalu nahi ho saka." };
  }
}

/**
 * Automatically ensures Web Push subscription & linked student/class metadata are synced
 * whenever browser/device Notification.permission is already "granted".
 * Throttled per unique signature in sessionStorage to avoid redundant calls.
 */
export async function autoSyncSchoolPushIfPermitted(params: {
  userId: string;
  schoolId?: string;
  students: LinkedStudentPushPayload[];
}): Promise<boolean> {
  if (typeof window === "undefined" || !isSchoolPushSupported()) return false;
  if (Notification.permission !== "granted") return false;

  const cleanStudents = (params.students || []).filter((s) => s && s.id);
  const sig = `${params.userId || "guest"}|${params.schoolId || ""}|${cleanStudents
    .map((s) => `${s.id}:${s.schoolId}:${s.classId || ""}:${s.className || ""}`)
    .join(",")}`;

  try {
    const prevSig = sessionStorage.getItem("nst_school_push_sync_sig");
    if (prevSig === sig) return true;
  } catch {}

  const res = await enableSchoolPushForUser({
    userId: params.userId || "guest",
    schoolId: params.schoolId,
    students: cleanStudents,
    replaceStudents: cleanStudents.length > 0,
  });

  if (res.ok) {
    try {
      sessionStorage.setItem("nst_school_push_sync_sig", sig);
    } catch {}
  }
  return res.ok;
}

export async function disableSchoolPushForUser(userId: string): Promise<void> {
  try {
    localStorage.setItem(PUSH_ENABLED_KEY(userId || "guest"), "false");
    localStorage.removeItem("nst_school_push_enabled_any");
    sessionStorage.removeItem("nst_school_push_sync_sig");
  } catch {}
  if (!isSchoolPushSupported()) return;
  try {
    const swReg = await navigator.serviceWorker.getRegistration("/");
    const sub = await swReg?.pushManager.getSubscription();
    if (sub) {
      await authFetch(
        "/api/school-push/unsubscribe",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        },
        { allowAnonymous: true }
      ).catch(() => {});
    }
  } catch {}
}

export async function syncLinkedStudentsToPushSubscription(
  userId: string,
  students: LinkedStudentPushPayload[]
): Promise<void> {
  if (!isSchoolPushSupported() || typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    await enableSchoolPushForUser({
      userId,
      students,
      replaceStudents: students.length > 0,
    });
  } catch {}
}

export async function syncStudentFeeDueForPush(item: {
  studentId: string;
  schoolId: string;
  schoolName?: string;
  studentName?: string;
  classId?: string;
  className?: string;
  rollNo?: string;
  pendingDues: number;
  monthlyFee?: number;
}): Promise<void> {
  try {
    await authFetch("/api/school-push/sync-dues", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item),
    });
  } catch {}
}

export async function sendSchoolPushNotification(payload: {
  schoolId?: string;
  classId?: string;
  className?: string;
  studentIds?: string[];
  targetUserIds?: string[];
  userId?: string;
  classBroadcast?: boolean;
  schoolBroadcast?: boolean;
  senderId?: string;
  senderIds?: string[];
  senderDeviceId?: string;
  senderEndpoint?: string;
  senderFcmToken?: string;
  senderName?: string;
  allowSelf?: boolean;
  title: string;
  body: string;
  type?: "MONTHLY_FEE" | "FEE_RECEIPT" | "SCHOOL_NOTICE" | "SCHOOL_HOLIDAY" | "HOMEWORK" | "DEFAULT" | "NSTA_MESSAGE" | "CALL_INCOMING" | "CALL_CANCELLED" | "CALL_ENDED" | "CALL_ACCEPTED" | "WALKIE_VOICE" | "WALKIE_TTS" | "UPI_PAYMENT_PROOF" | "UPI_PROOF_RESOLVED";
  threadType?: "CLASS_GROUP" | "SCHOOL_DESK" | "TEACHER_CHAT" | "STUDENT_CHAT";
  voiceSpeak?: boolean;
  url?: string;
  urgent?: boolean;
  icon?: string;
  senderPhoto?: string;
  walkieAudioBase64?: string;
  walkieMimeType?: string;
  walkieSpeechText?: string;
  extraData?: Record<string, string>;
}): Promise<{ delivered: number; matchedDevices: number; rtdbDispatched?: boolean }> {
  const timestamp = Date.now();
  const notifId = `school_notif_${timestamp}_${Math.random().toString(36).slice(2, 7)}`;
  let rtdbDispatched = false;

  const allowSelf = Boolean(payload.allowSelf);
  let resolvedSenderDeviceId = payload.senderDeviceId || "";
  let resolvedSenderEndpoint = payload.senderEndpoint || "";
  let resolvedSenderFcmToken = payload.senderFcmToken || "";
  const senderIdSet = new Set<string>();

  if (payload.senderId) senderIdSet.add(String(payload.senderId).trim());
  if (Array.isArray(payload.senderIds)) {
    payload.senderIds.forEach((id) => {
      if (id && String(id).trim()) senderIdSet.add(String(id).trim());
    });
  }

  if (!allowSelf && typeof window !== "undefined") {
    if (!resolvedSenderDeviceId) {
      resolvedSenderDeviceId = getOrCreatePushDeviceId();
    }
    try {
      if (!resolvedSenderFcmToken) {
        resolvedSenderFcmToken = localStorage.getItem("nst_fcm_token") || "";
      }
      if (!resolvedSenderEndpoint) {
        resolvedSenderEndpoint = localStorage.getItem(PUSH_ENDPOINT_KEY) || "";
      }
      if (!resolvedSenderEndpoint && "serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration("/").catch(() => undefined);
        const sub = await reg?.pushManager?.getSubscription().catch(() => null);
        if (sub?.endpoint) {
          resolvedSenderEndpoint = sub.endpoint;
          localStorage.setItem(PUSH_ENDPOINT_KEY, sub.endpoint);
        }
      }
      const cuRaw = localStorage.getItem("nst_current_user");
      if (cuRaw) {
        const cu = JSON.parse(cuRaw);
        if (cu?.id) senderIdSet.add(String(cu.id).trim());
        if (cu?.uid) senderIdSet.add(String(cu.uid).trim());
        const cuRole = String(cu?.role || cu?.schoolRole || "").toUpperCase();
        if (["ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "SUPERADMIN", "ACCOUNTANT"].includes(cuRole)) {
          senderIdSet.add("STAFF_ADMIN");
          senderIdSet.add("school_admin");
          senderIdSet.add("accountant_admin");
        }
      }
    } catch {}
  }

  const resolvedSenderIds = Array.from(senderIdSet).filter(Boolean);
  const resolvedPrimarySenderId = String(payload.senderId || resolvedSenderIds[0] || "").trim();
  const resolvedThreadType = payload.threadType || "";
  const shouldVoiceSpeak = payload.voiceSpeak !== false;

  // 1. Dual-write to RTDB for instantaneous in-app & background SW wake up
  try {
    if (rtdb) {
      const targetStudentIds = Array.isArray(payload.studentIds)
        ? Array.from(new Set(payload.studentIds.map((id) => String(id).trim()).filter(Boolean)))
        : [];

      const targetUserIdsList = Array.isArray(payload.targetUserIds)
        ? Array.from(new Set(payload.targetUserIds.map((id) => String(id).trim()).filter(Boolean)))
        : [];
      const sanitizedExtraData =
        payload.extraData && typeof payload.extraData === "object"
          ? Object.fromEntries(
              Object.entries(payload.extraData)
                .filter(([, v]) => v !== undefined && v !== null)
                .map(([k, v]) => [String(k).slice(0, 64), String(v).slice(0, 600)])
            )
          : undefined;

      const notifPayload = {
        id: notifId,
        type: payload.type || "SCHOOL_NOTICE",
        ...(resolvedThreadType ? { threadType: resolvedThreadType } : {}),
        voiceSpeak: shouldVoiceSpeak,
        title: payload.title,
        body: payload.body,
        url: payload.url || "/?schoolPortal=1",
        icon: payload.icon || payload.senderPhoto || "",
        senderPhoto: payload.senderPhoto || payload.icon || "",
        senderId: resolvedPrimarySenderId,
        senderIds: resolvedSenderIds,
        senderDeviceId: allowSelf ? "" : resolvedSenderDeviceId,
        senderName: payload.senderName || "",
        ...(allowSelf ? { allowSelf: true } : {}),
        timestamp,
        status: "UNREAD",
        urgent: payload.urgent !== false,
        schoolId: payload.schoolId || "",
        classId: payload.classId || "",
        className: payload.className || "",
        ...(payload.classBroadcast ? { classBroadcast: true } : {}),
        ...(payload.schoolBroadcast ? { schoolBroadcast: true } : {}),
        ...(payload.walkieAudioBase64 ? { walkieAudioBase64: payload.walkieAudioBase64 } : {}),
        ...(payload.walkieMimeType ? { walkieMimeType: payload.walkieMimeType } : {}),
        ...(payload.walkieSpeechText ? { walkieSpeechText: payload.walkieSpeechText } : {}),
        ...(targetStudentIds.length > 0 ? { studentIds: targetStudentIds } : {}),
        ...(targetUserIdsList.length > 0 ? { targetUserIds: targetUserIdsList } : {}),
        ...(sanitizedExtraData ? { extraData: sanitizedExtraData } : {}),
      };

      const rtdbWrites: Promise<any>[] = [];

      if (targetUserIdsList.length > 0) {
        targetUserIdsList.forEach((uid) => {
          if (!allowSelf && senderIdSet.has(uid)) return;
          const cleanId = uid.replace(/[.#$[\]/]/g, "_");
          if (cleanId) {
            rtdbWrites.push(set(ref(rtdb, `user_notifications/${cleanId}/${notifId}`), notifPayload).catch(() => {}));
          }
        });
      }

      if (targetStudentIds.length > 0) {
        targetStudentIds.forEach((stId) => {
          if (!allowSelf && senderIdSet.has(stId)) return;
          const cleanId = stId.replace(/[.#$[\]/]/g, "_");
          rtdbWrites.push(set(ref(rtdb, `user_notifications/${cleanId}/${notifId}`), notifPayload).catch(() => {}));
        });
      }

      if (payload.userId) {
        const rawTargetUid = String(payload.userId).trim();
        if (allowSelf || !senderIdSet.has(rawTargetUid)) {
          const cleanUid = rawTargetUid.replace(/[.#$[\]/]/g, "_");
          if (cleanUid) {
            rtdbWrites.push(set(ref(rtdb, `user_notifications/${cleanUid}/${notifId}`), notifPayload).catch(() => {}));
          }
        }
      }

      // School-scoped real-time channel for School Broadcasts, Class Broadcasts, or School-wide alerts (never when targetUserIds is specified)
      if (
        payload.schoolId &&
        targetUserIdsList.length === 0 &&
        (payload.schoolBroadcast || payload.classBroadcast || (targetStudentIds.length === 0 && !payload.userId))
      ) {
        const cleanSchoolId = String(payload.schoolId).trim().replace(/[.#$[\]/]/g, "_");
        if (cleanSchoolId) {
          rtdbWrites.push(set(ref(rtdb, `school_notifications/${cleanSchoolId}/${notifId}`), notifPayload).catch(() => {}));
        }
      }

      if (!payload.schoolId && targetStudentIds.length === 0 && targetUserIdsList.length === 0 && !payload.userId) {
        rtdbWrites.push(set(ref(rtdb, `broadcast_notifications/${notifId}`), notifPayload).catch(() => {}));
      }

      await Promise.allSettled(rtdbWrites);
      rtdbDispatched = rtdbWrites.length > 0;
    }
  } catch (_) {}

  // 2. Dispatch server WebPush + Firebase Cloud Messaging (FCM v1)
  try {
    const res = await authFetch(
      "/api/school-push/send",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          ...(resolvedThreadType ? { threadType: resolvedThreadType } : {}),
          voiceSpeak: shouldVoiceSpeak,
          senderId: resolvedPrimarySenderId || payload.senderId,
          senderIds: resolvedSenderIds,
          senderDeviceId: allowSelf ? "" : resolvedSenderDeviceId,
          senderEndpoint: allowSelf ? "" : resolvedSenderEndpoint,
          senderFcmToken: allowSelf ? "" : resolvedSenderFcmToken,
          allowSelf,
          notifId,
        }),
      },
      { allowAnonymous: true }
    );
    if (!res.ok) return { delivered: 0, matchedDevices: 0, rtdbDispatched };
    const data = await res.json();
    return {
      delivered: Number(data?.delivered || 0),
      matchedDevices: Number(data?.matchedDevices || 0),
      rtdbDispatched,
    };
  } catch {
    return { delivered: 0, matchedDevices: 0, rtdbDispatched };
  }
}

export async function triggerMonthlySchoolFeePush(payload: {
  schoolId: string;
  schoolName: string;
  monthLabel: string;
  duesList: Array<{
    studentId: string;
    schoolId: string;
    schoolName?: string;
    studentName: string;
    classId?: string;
    className?: string;
    rollNo?: string;
    pendingDues: number;
    monthlyFee?: number;
  }>;
}): Promise<{ delivered: number; matchedStudents: number }> {
  try {
    const res = await authFetch("/api/school-push/trigger-monthly", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return { delivered: 0, matchedStudents: 0 };
    const data = await res.json();
    return {
      delivered: Number(data?.delivered || 0),
      matchedStudents: Number(data?.matchedStudents || 0),
    };
  } catch {
    return { delivered: 0, matchedStudents: 0 };
  }
}

export async function syncSchoolBillingConfigForPush(payload: {
  schoolId: string;
  schoolOpeningDate?: string;
  classesStartDate?: string;
  monthlyFeeBillingMode?: string;
  monthlyFeeStartMonth?: string;
  monthlyFeeSlipStartDate?: string;
  holdFeeSlipsUntilOpening?: boolean;
}): Promise<void> {
  if (!payload?.schoolId) return;
  try {
    await authFetch("/api/school-push/billing-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {}
}

