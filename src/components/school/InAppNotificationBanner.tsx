import React, { useEffect, useRef, useState } from "react";
import { Bell, Calendar, CheckCircle2, GraduationCap, MessageSquare, Wallet, X } from "lucide-react";

interface ForegroundBannerItem {
  id: string;
  type: string;
  threadType: string;
  title: string;
  body: string;
  url: string;
  icon: string;
  schoolId: string;
  studentId: string;
  classId: string;
  teacherId: string;
  receivedAt: number;
}

const IGNORED_TYPES = new Set([
  "CALL_CANCELLED",
  "CALL_ENDED",
  "CALL_ACCEPTED",
  "UPI_PROOF_RESOLVED",
]);

function normalizeNavPath(rawUrl?: string): string {
  const s = String(rawUrl || "").trim();
  if (!s) return "/?schoolPortal=1";
  if (s.startsWith("/")) return s;
  try {
    const parsed = new URL(s, window.location.origin);
    if (parsed.origin === window.location.origin) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {}
  return "/?schoolPortal=1";
}

function resolveCategoryBadge(type: string, threadType: string) {
  const t = type.toUpperCase();
  const tt = threadType.toUpperCase();
  if (tt || t === "NSTA_MESSAGE" || t === "CHAT" || t === "MESSENGER") {
    return { label: "Message", icon: MessageSquare, accent: "bg-indigo-500/15 text-indigo-300 border-indigo-400/30" };
  }
  if (t.includes("ATTENDANCE") || t === "ABSENTEE") {
    return { label: "Attendance", icon: CheckCircle2, accent: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30" };
  }
  if (t.includes("FEE")) {
    return { label: "Fees", icon: Wallet, accent: "bg-amber-500/15 text-amber-300 border-amber-400/30" };
  }
  if (t === "HOMEWORK" || t.includes("MARK") || t.includes("EXAM")) {
    return { label: "Academic", icon: GraduationCap, accent: "bg-cyan-500/15 text-cyan-300 border-cyan-400/30" };
  }
  if (t.includes("HOLIDAY")) {
    return { label: "Notice", icon: Calendar, accent: "bg-rose-500/15 text-rose-300 border-rose-400/30" };
  }
  return { label: "School Alert", icon: Bell, accent: "bg-amber-500/15 text-amber-300 border-amber-400/30" };
}

export const InAppNotificationBanner: React.FC = () => {
  const [activeItem, setActiveItem] = useState<ForegroundBannerItem | null>(null);
  const [imgBroken, setImgBroken] = useState(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const clearTimer = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const onForegroundNotif = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail || typeof detail !== "object") return;

      const payload = detail.payload?.data || detail.payload || {};
      const notifType = String(detail.type || payload.type || payload.notifType || "").trim().toUpperCase();
      if (IGNORED_TYPES.has(notifType)) return;
      if (notifType === "CALL_INCOMING") return;

      const title = String(detail.title || payload.title || detail.payload?.notification?.title || "").trim();
      const body = String(detail.body || payload.body || detail.payload?.notification?.body || "").trim();
      if (!title && !body) return;

      const itemId = String(detail.id || payload.id || `${notifType}_${title}_${body}`).trim();
      if (seenIdsRef.current.has(itemId)) return;
      seenIdsRef.current.add(itemId);
      if (seenIdsRef.current.size > 60) {
        const first = seenIdsRef.current.values().next().value;
        if (first) seenIdsRef.current.delete(first);
      }

      const rawUrl = normalizeNavPath(detail.url || payload.url);
      let urlThread = "";
      let urlClassId = "";
      let urlTeacherId = "";
      let urlStudentId = "";
      try {
        const u = new URL(rawUrl, window.location.origin);
        urlThread = String(u.searchParams.get("subTab") || u.searchParams.get("thread") || "").trim().toLowerCase();
        urlClassId = String(u.searchParams.get("classId") || "").trim();
        urlTeacherId = String(u.searchParams.get("teacherId") || "").trim();
        urlStudentId = String(u.searchParams.get("studentId") || "").trim();
      } catch {}

      const threadType = String(detail.threadType || payload.threadType || "").trim().toUpperCase();
      const classId = String(detail.classId || payload.classId || urlClassId || "").trim();
      const teacherId = String(detail.teacherId || payload.teacherId || urlTeacherId || "").trim();
      const studentId = String(detail.studentId || payload.studentId || urlStudentId || "").trim();
      const schoolId = String(detail.schoolId || payload.schoolId || "").trim();

      // Suppress ONLY if the user is actively viewing that exact open messenger thread in foreground
      try {
        const activeThread = (window as any).__nstaActiveMessengerThread;
        if (
          document.visibilityState === "visible" &&
          activeThread &&
          activeThread.mobileView === "chat"
        ) {
          const curTab = String(activeThread.activeTab || "").toLowerCase();
          const targetSub =
            urlThread ||
            (threadType === "SCHOOL_DESK"
              ? "school"
              : threadType === "TEACHER_CHAT"
              ? "teacher"
              : threadType === "STUDENT_CHAT"
              ? "friend"
              : threadType === "CLASS_GROUP"
              ? "class"
              : "");
          if (targetSub && curTab === targetSub) {
            if (targetSub === "school") return;
            if (targetSub === "class" && (!classId || classId === activeThread.classId)) return;
            if (targetSub === "teacher" && (!teacherId || teacherId === activeThread.teacherId)) return;
            if (targetSub === "friend" && (!studentId || studentId.includes(String(activeThread.studentId || "")))) return;
          }
        }
      } catch {}

      const icon = String(
        detail.icon ||
          payload.icon ||
          payload.senderPhoto ||
          detail.payload?.notification?.icon ||
          ""
      ).trim();

      clearTimer();
      setImgBroken(false);
      setActiveItem({
        id: itemId,
        type: notifType || "SCHOOL_NOTICE",
        threadType,
        title: title || "स्कूल सूचना",
        body,
        url: rawUrl,
        icon,
        schoolId,
        studentId,
        classId,
        teacherId,
        receivedAt: Date.now(),
      });

      timerRef.current = window.setTimeout(() => {
        setActiveItem(null);
      }, 5500);
    };

    window.addEventListener("nst_foreground_notification", onForegroundNotif);
    return () => {
      clearTimer();
      window.removeEventListener("nst_foreground_notification", onForegroundNotif);
    };
  }, []);

  if (!activeItem) return null;

  const badge = resolveCategoryBadge(activeItem.type, activeItem.threadType);
  const BadgeIcon = badge.icon;

  const handleOpen = () => {
    const target = activeItem;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setActiveItem(null);
    window.dispatchEvent(
      new CustomEvent("school-push-navigate", {
        detail: {
          id: target.id,
          url: target.url,
          title: target.title,
          body: target.body,
          notifType: target.type,
          threadType: target.threadType,
          schoolId: target.schoolId,
          studentId: target.studentId,
          classId: target.classId,
          teacherId: target.teacherId,
          voiceSpeak: "0",
        },
      })
    );
  };

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setActiveItem(null);
  };

  return (
    <div
      className="fixed inset-x-0 top-0 z-[9999] pointer-events-none flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))]"
      role="status"
      aria-live="polite"
    >
      <div
        onClick={handleOpen}
        className="pointer-events-auto w-full max-w-md cursor-pointer rounded-2xl border border-slate-700/80 bg-slate-900/95 text-white shadow-2xl shadow-black/50 backdrop-blur-xl px-3.5 py-3 flex items-start gap-3 transition-all duration-200 hover:border-amber-400/60 active:scale-[0.985]"
      >
        <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700/80 flex items-center justify-center shrink-0 overflow-hidden mt-0.5">
          {activeItem.icon && !imgBroken ? (
            <img
              src={activeItem.icon}
              alt=""
              className="w-full h-full object-cover"
              onError={() => setImgBroken(true)}
            />
          ) : (
            <BadgeIcon className="w-5 h-5 text-amber-400" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold tracking-wide uppercase ${badge.accent}`}>
              {badge.label}
            </span>
            <span className="text-[10px] text-slate-400 font-medium">Tap to open</span>
          </div>
          <p className="text-xs sm:text-sm font-bold text-white truncate">{activeItem.title}</p>
          {activeItem.body && (
            <p className="text-[11px] sm:text-xs text-slate-300 line-clamp-2 leading-snug mt-0.5">
              {activeItem.body}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close notification"
          className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default InAppNotificationBanner;
