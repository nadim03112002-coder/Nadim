import type { RealtimeChannel } from "@supabase/supabase-js";
import { get, onDisconnect, onValue, ref, set, update } from "firebase/database";
import { rtdb } from "../firebase";
import { supabase } from "./supabaseClient";
import { sbQueryCollection, sbSetDocument } from "./supabaseDbAdapter";
import type { SchoolStudent } from "../school-types";

export type StudentAppPlatform = "android_native" | "pwa" | "web" | "unknown";

export interface StudentPresenceSnapshot {
  studentId: string;
  schoolId: string;
  isOnline: boolean;
  lastSeen: number | null;
  lastLoginAt: number | null;
  appInstalled: boolean;
  hasFcmToken: boolean;
  platform: StudentAppPlatform;
  activeSurface?: string;
}

const cleanKey = (raw?: string | null): string =>
  String(raw || "").trim().replace(/[.#$[\]/]/g, "_");

export function detectStudentRuntimePlatform(): StudentAppPlatform {
  if (typeof window === "undefined") return "web";
  const w = window as any;
  if (
    w.LifeMakerAndroid ||
    w.Android ||
    w.Capacitor?.isNativePlatform?.() ||
    /LifeMaker|AndroidBridge|wv\)/i.test(navigator.userAgent || "")
  ) {
    return "android_native";
  }
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    (navigator as any).standalone === true;
  if (isStandalone) return "pwa";
  return "web";
}

function dispatchPresenceUpdateEvent(schoolId: string, map: Record<string, StudentPresenceSnapshot>) {
  if (typeof window === "undefined") return;
  try {
    const onlineIds = Object.values(map)
      .filter((entry) => entry.isOnline)
      .map((entry) => entry.studentId);
    window.dispatchEvent(
      new CustomEvent("nsta-student-presence-update", {
        detail: { schoolId, onlineIds, map },
      })
    );
  } catch {}
}

/**
 * Starts real-time presence tracking & app-activation registration for a logged-in student.
 * Writes both Supabase Realtime Presence (for instant live online detection) and Firebase RTDB
 * (with onDisconnect() so data-off / tab-close flips isOnline: false reliably).
 */
export function startStudentPresenceHeartbeat(params: {
  schoolId: string;
  studentId: string;
  studentName?: string;
  classId?: string;
  className?: string;
  userId?: string;
  activeSurface?: string;
}): () => void {
  const schoolId = String(params.schoolId || "").trim();
  const studentId = String(params.studentId || "").trim();
  if (!schoolId || !studentId || schoolId === "demo_school" || schoolId.startsWith("demo_")) {
    return () => {};
  }

  const safeSchoolId = cleanKey(schoolId);
  const safeStudentId = cleanKey(studentId);
  const platform = detectStudentRuntimePlatform();
  const hasLocalFcm = Boolean(
    typeof window !== "undefined" &&
      (localStorage.getItem("nst_native_android_fcm_token") || localStorage.getItem("nst_fcm_token"))
  );
  const now = Date.now();

  const buildPayload = (isOnline: boolean) => ({
    studentId,
    schoolId,
    studentName: params.studentName || "",
    classId: params.classId || "",
    className: params.className || "",
    userId: params.userId || "",
    isOnline,
    lastSeen: Date.now(),
    lastLoginAt: now,
    appInstalled: platform === "android_native" || platform === "pwa" || hasLocalFcm,
    hasFcmToken: hasLocalFcm,
    platform,
    activeSurface: params.activeSurface || "student_portal",
  });

  // Persist durable app-activation summary to Supabase KV + Firebase RTDB
  const persistDurableState = (isOnline: boolean) => {
    const payload = buildPayload(isOnline);
    void sbSetDocument(`schools/${schoolId}/student_presence/${safeStudentId}`, payload, true, true).catch(
      () => {}
    );
    if (rtdb) {
      try {
        const pRef = ref(rtdb, `schools/${safeSchoolId}/student_presence/${safeStudentId}`);
        void set(pRef, payload).catch(() => {});
        if (isOnline) {
          void onDisconnect(pRef)
            .update({
              isOnline: false,
              lastSeen: Date.now(),
            })
            .catch(() => {});
        }
      } catch {}
    }
  };

  let rtChannel: RealtimeChannel | null = null;
  let isChannelReady = false;

  const trackSupabase = (isOnline: boolean) => {
    if (!rtChannel || !isChannelReady) return;
    if (isOnline) {
      void rtChannel.track(buildPayload(true)).catch(() => {});
    } else {
      void rtChannel.untrack().catch(() => {});
    }
  };

  if (supabase) {
    rtChannel = supabase.channel(`nsta_school_presence_${safeSchoolId}`, {
      config: { presence: { key: studentId } },
    });
    rtChannel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        isChannelReady = true;
        const visible = typeof document === "undefined" ? true : document.visibilityState !== "hidden";
        trackSupabase(visible);
      }
    });
  }

  let unsubRtdbConn = () => {};
  if (rtdb) {
    try {
      const connRef = ref(rtdb, ".info/connected");
      unsubRtdbConn = onValue(connRef, (snap) => {
        if (snap.val() === true) {
          const visible = typeof document === "undefined" ? true : document.visibilityState !== "hidden";
          persistDurableState(visible);
        }
      });
    } catch {}
  }

  persistDurableState(true);

  const onVisibilityChange = () => {
    const visible = document.visibilityState !== "hidden";
    persistDurableState(visible);
    trackSupabase(visible);
  };

  const onOnline = () => {
    persistDurableState(true);
    trackSupabase(true);
  };

  const onOffline = () => {
    persistDurableState(false);
    trackSupabase(false);
  };

  const onBeforeUnload = () => {
    persistDurableState(false);
    trackSupabase(false);
  };

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }
  if (typeof window !== "undefined") {
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeunload", onBeforeUnload);
  }

  // Heartbeat every 45s while visible so Admin sees accurate Live status & Last Seen
  const heartbeatTimer = setInterval(() => {
    const visible = typeof document === "undefined" ? true : document.visibilityState !== "hidden";
    if (visible && navigator.onLine !== false) {
      persistDurableState(true);
      trackSupabase(true);
    }
  }, 45_000);

  return () => {
    clearInterval(heartbeatTimer);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeunload", onBeforeUnload);
    }
    try {
      unsubRtdbConn();
    } catch {}
    persistDurableState(false);
    trackSupabase(false);
    if (rtChannel && supabase) {
      try {
        void supabase.removeChannel(rtChannel);
      } catch {}
    }
  };
}

/**
 * Called by NotificationManager when an FCM / Android Push token is saved
 * so the Admin immediately sees the student's App Active status.
 */
export async function markStudentAppActivated(params: {
  schoolId: string;
  studentIds: string[];
  platform: "pwa" | "android_native";
  hasFcmToken: boolean;
}) {
  const schoolId = String(params.schoolId || "").trim();
  if (!schoolId || schoolId === "demo_school" || schoolId.startsWith("demo_")) return;
  const safeSchoolId = cleanKey(schoolId);
  const now = Date.now();

  for (const rawId of params.studentIds) {
    const studentId = String(rawId || "").trim();
    if (!studentId || studentId === "STAFF_ADMIN" || studentId === "school_admin" || studentId === "accountant_admin") {
      continue;
    }
    const safeStudentId = cleanKey(studentId);
    const patch = {
      studentId,
      schoolId,
      appInstalled: true,
      hasFcmToken: params.hasFcmToken,
      platform: params.platform,
      lastLoginAt: now,
      lastSeen: now,
    };
    void sbSetDocument(`schools/${schoolId}/student_presence/${safeStudentId}`, patch, true, false).catch(
      () => {}
    );
    if (rtdb) {
      try {
        void update(ref(rtdb, `schools/${safeSchoolId}/student_presence/${safeStudentId}`), patch).catch(
          () => {}
        );
      } catch {}
    }
  }
}

/**
 * Subscribes Admin UI & NSTA Call Agent Queue to live online/offline + app-installed status
 * for all students in a school.
 */
export function subscribeToSchoolStudentPresence(
  schoolId: string,
  students: SchoolStudent[],
  callback: (presenceMap: Record<string, StudentPresenceSnapshot>) => void
): () => void {
  const cleanSchoolId = String(schoolId || "").trim();
  if (!cleanSchoolId) {
    callback({});
    return () => {};
  }

  const safeSchoolId = cleanKey(cleanSchoolId);
  const durableMap = new Map<string, Partial<StudentPresenceSnapshot>>();
  const liveOnlineMap = new Map<string, Partial<StudentPresenceSnapshot>>();
  const tokenMap = new Map<string, { platform: StudentAppPlatform; updatedAt: number | null }>();

  const emitCombined = () => {
    const out: Record<string, StudentPresenceSnapshot> = {};
    const now = Date.now();
    const allIds = new Set<string>([
      ...students.map((s) => String(s.id)).filter(Boolean),
      ...Array.from(durableMap.keys()),
      ...Array.from(liveOnlineMap.keys()),
    ]);

    for (const sid of allIds) {
      const dur = durableMap.get(sid);
      const live = liveOnlineMap.get(sid);
      const tok = tokenMap.get(sid);

      const lastSeen =
        Math.max(Number(live?.lastSeen || 0), Number(dur?.lastSeen || 0), Number(tok?.updatedAt || 0)) || null;
      const isFreshDurable = Boolean(dur?.isOnline && dur?.lastSeen && now - Number(dur.lastSeen) < 110_000);
      const isOnline = Boolean(live?.isOnline || isFreshDurable);
      const hasFcmToken = Boolean(live?.hasFcmToken || dur?.hasFcmToken || tok);
      const appInstalled = Boolean(
        live?.appInstalled ||
          dur?.appInstalled ||
          hasFcmToken ||
          dur?.platform === "android_native" ||
          dur?.platform === "pwa" ||
          dur?.lastLoginAt
      );
      const platform: StudentAppPlatform =
        live?.platform && live.platform !== "unknown"
          ? live.platform
          : tok?.platform && tok.platform !== "unknown"
          ? tok.platform
          : dur?.platform || "unknown";

      out[sid] = {
        studentId: sid,
        schoolId: cleanSchoolId,
        isOnline,
        lastSeen,
        lastLoginAt: dur?.lastLoginAt || live?.lastLoginAt || tok?.updatedAt || null,
        appInstalled,
        hasFcmToken,
        platform,
        activeSurface: live?.activeSurface || dur?.activeSurface,
      };
    }

    dispatchPresenceUpdateEvent(cleanSchoolId, out);
    callback(out);
  };

  // 1. Load initial durable state from Supabase + check FCM token aliases in RTDB
  void (async () => {
    try {
      const docs = await sbQueryCollection<any>(`schools/${cleanSchoolId}/student_presence`, {
        schoolId: cleanSchoolId,
      });
      if (Array.isArray(docs)) {
        for (const d of docs) {
          if (d?.studentId) {
            durableMap.set(String(d.studentId), d);
          }
        }
        emitCombined();
      }
    } catch {}

    if (rtdb) {
      try {
        const fcmSnap = await get(ref(rtdb, "fcm_tokens")).catch(() => null);
        if (fcmSnap && fcmSnap.exists()) {
          const val = fcmSnap.val();
          if (val && typeof val === "object") {
            Object.values(val).forEach((rec: any) => {
              if (!rec) return;
              if (rec.schoolId && String(rec.schoolId) !== cleanSchoolId) return;
              const ids: string[] = [];
              if (rec.studentId) ids.push(String(rec.studentId));
              if (Array.isArray(rec.studentIds)) {
                rec.studentIds.forEach((x: any) => x && ids.push(String(x)));
              }
              const plat: StudentAppPlatform =
                rec.platform === "android_native" ? "android_native" : rec.platform === "pwa" ? "pwa" : "web";
              const updatedAt = rec.updatedAt ? Date.parse(String(rec.updatedAt)) || null : null;
              ids.forEach((id) => {
                const prev = tokenMap.get(id);
                if (!prev || plat === "android_native" || (updatedAt || 0) > (prev.updatedAt || 0)) {
                  tokenMap.set(id, { platform: plat, updatedAt });
                }
              });
            });
            emitCombined();
          }
        }
      } catch {}
    }
  })();

  // 2. Real-time Firebase RTDB presence listener
  let unsubRtdb = () => {};
  if (rtdb) {
    try {
      const pRef = ref(rtdb, `schools/${safeSchoolId}/student_presence`);
      unsubRtdb = onValue(
        pRef,
        (snap) => {
          const val = snap.val();
          if (val && typeof val === "object") {
            Object.values(val).forEach((item: any) => {
              if (item?.studentId) {
                durableMap.set(String(item.studentId), item);
              }
            });
            emitCombined();
          }
        },
        () => {}
      );
    } catch {}
  }

  // 3. Real-time Supabase Presence channel listener
  let rtChannel: RealtimeChannel | null = null;
  if (supabase) {
    rtChannel = supabase.channel(`nsta_school_presence_${safeSchoolId}`, {
      config: { presence: { key: `admin_observer_${Date.now().toString(36)}` } },
    });

    const syncLiveFromChannel = () => {
      if (!rtChannel) return;
      liveOnlineMap.clear();
      const rawState = rtChannel.presenceState() as Record<string, any[]>;
      Object.entries(rawState || {}).forEach(([presenceKey, metas]) => {
        if (!Array.isArray(metas) || metas.length === 0) return;
        const latest = metas[metas.length - 1];
        const sid = String(latest?.studentId || presenceKey || "").trim();
        if (!sid || sid.startsWith("admin_observer_")) return;
        liveOnlineMap.set(sid, {
          ...latest,
          studentId: sid,
          isOnline: Boolean(latest?.isOnline ?? true),
          lastSeen: latest?.lastSeen || Date.now(),
        });
      });
      emitCombined();
    };

    rtChannel
      .on("presence", { event: "sync" }, syncLiveFromChannel)
      .on("presence", { event: "join" }, syncLiveFromChannel)
      .on("presence", { event: "leave" }, syncLiveFromChannel)
      .subscribe();
  }

  // Periodic stale sweep every 30s so offline transitions show accurately
  const staleSweepTimer = setInterval(emitCombined, 30_000);
  emitCombined();

  return () => {
    clearInterval(staleSweepTimer);
    try {
      unsubRtdb();
    } catch {}
    if (rtChannel && supabase) {
      try {
        void supabase.removeChannel(rtChannel);
      } catch {}
    }
  };
}
