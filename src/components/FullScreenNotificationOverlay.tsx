import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Phone,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { authFetch } from "../utils/authFetch";
import { useBackHandler } from "../utils/backNavigation";
import {
  speakNotification,
  stopVoiceNotification,
} from "../utils/voiceNotifyEngine";

export interface FullScreenNoticePayload {
  id: string;
  title: string;
  body: string;
  type: string;
  schoolName?: string;
  imageUrl?: string;
  url?: string;
  receivedAt: number;
  extraData?: Record<string, any>;
}

function sanitizeDisplayUrl(raw?: string): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.startsWith("/")) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {}
  return "";
}

function isTruthyFlag(val: unknown): boolean {
  if (val === true || val === 1) return true;
  const s = String(val ?? "").trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes";
}

function shouldOpenFullScreenFromDetail(detail: any, urlStr: string): boolean {
  if (!detail || typeof detail !== "object") return false;
  const payload = detail.payload?.data || detail.payload || {};
  const extra = detail.extraData || payload.extraData || {};
  const type = String(
    detail.type || detail.notifType || payload.type || payload.notifType || ""
  )
    .trim()
    .toUpperCase();

  if (
    isTruthyFlag(detail.fullScreen) ||
    isTruthyFlag(payload.fullScreen) ||
    isTruthyFlag(extra.fullScreen) ||
    type === "FULL_SCREEN_NOTICE" ||
    type === "URGENT_FULL_SCREEN" ||
    type === "GATE_PASS_ESCALATION"
  ) {
    return true;
  }

  try {
    const u = new URL(urlStr || "/", window.location.origin);
    if (
      u.searchParams.get("fullScreen") === "1" ||
      u.searchParams.get("notifView") === "fullscreen"
    ) {
      return true;
    }
  } catch {}

  return false;
}

export const FullScreenNotificationOverlay: React.FC = () => {
  const [notice, setNotice] = useState<FullScreenNoticePayload | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);
  const [gatePassDecisionBusy, setGatePassDecisionBusy] = useState<"APPROVED" | "REJECTED" | null>(null);

  const handleClose = useCallback(() => {
    stopVoiceNotification();
    setIsSpeaking(false);
    setNotice(null);
  }, []);

  useBackHandler(Boolean(notice), handleClose, 100);

  useEffect(() => {
    const onSpeakState = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      setIsSpeaking(Boolean(detail?.speaking));
    };
    window.addEventListener("nst_voice_speaking_state", onSpeakState);
    return () => {
      window.removeEventListener("nst_voice_speaking_state", onSpeakState);
    };
  }, []);

  const showNotice = useCallback((next: FullScreenNoticePayload) => {
    setImageBroken(false);
    setNotice(next);
  }, []);

  // 1. Check URL search params on cold launch / notification tap
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const isFs =
        url.searchParams.get("fullScreen") === "1" ||
        url.searchParams.get("notifView") === "fullscreen";
      if (!isFs) return;

      const title =
        url.searchParams.get("notifTitle") ||
        url.searchParams.get("title") ||
        "स्कूल सूचना";
      const body =
        url.searchParams.get("notifBody") ||
        url.searchParams.get("body") ||
        "";
      const imageUrl = sanitizeDisplayUrl(
        url.searchParams.get("notifImage") || url.searchParams.get("image") || ""
      );
      const type = String(
        url.searchParams.get("notifType") || "FULL_SCREEN_NOTICE"
      ).toUpperCase();
      const schoolName = url.searchParams.get("schoolName") || "";
      const targetUrl = url.searchParams.get("targetUrl") || "";

      if (title || body) {
        showNotice({
          id: `fs_url_${Date.now()}`,
          title,
          body,
          type,
          schoolName,
          imageUrl,
          url: targetUrl,
          receivedAt: Date.now(),
        });
      }

      [
        "fullScreen",
        "notifView",
        "notifTitle",
        "notifBody",
        "notifImage",
        "notifType",
        "schoolName",
        "targetUrl",
      ].forEach((k) => url.searchParams.delete(k));
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`
      );
    } catch {}
  }, [showNotice]);

  // 2. Listen for foreground / banner / native push events
  useEffect(() => {
    const onDirectOpen = (ev: Event) => {
      const d = (ev as CustomEvent)?.detail;
      if (!d || typeof d !== "object") return;
      const title = String(d.title || "स्कूल सूचना").trim();
      const body = String(d.body || "").trim();
      if (!title && !body) return;
      showNotice({
        id: String(d.id || `fs_open_${Date.now()}`),
        title,
        body,
        type: String(d.type || d.notifType || "FULL_SCREEN_NOTICE").toUpperCase(),
        schoolName: String(d.schoolName || "").trim() || undefined,
        imageUrl: sanitizeDisplayUrl(d.imageUrl || d.icon || ""),
        url: String(d.url || "").trim() || undefined,
        receivedAt: Number(d.receivedAt || Date.now()),
        extraData:
          d.extraData && typeof d.extraData === "object" ? d.extraData : undefined,
      });
    };

    const onForegroundOrNavigate = (ev: Event) => {
      const d = (ev as CustomEvent)?.detail;
      if (!d || typeof d !== "object") return;
      const payload = d.payload?.data || d.payload || {};
      const extra = d.extraData || payload.extraData || {};
      const rawUrl = String(d.url || payload.url || "").trim();

      if (!shouldOpenFullScreenFromDetail(d, rawUrl)) return;

      const notifType = String(
        d.type || d.notifType || payload.type || payload.notifType || ""
      )
        .trim()
        .toUpperCase();
      if (
        [
          "CALL_INCOMING",
          "CALL_CANCELLED",
          "CALL_ENDED",
          "CALL_ACCEPTED",
          "UPI_PROOF_RESOLVED",
        ].includes(notifType)
      ) {
        return;
      }

      let title = String(
        d.title || payload.title || d.payload?.notification?.title || ""
      ).trim();
      let body = String(
        d.body || payload.body || d.payload?.notification?.body || ""
      ).trim();
      let imageUrl = sanitizeDisplayUrl(
        d.imageUrl ||
          payload.imageUrl ||
          payload.image ||
          extra.visitorPhotoUrl ||
          payload.visitorPhotoUrl ||
          extra.imageUrl ||
          d.icon ||
          ""
      );

      if ((!title || !body) && rawUrl) {
        try {
          const parsed = new URL(rawUrl, window.location.origin);
          if (!title) title = parsed.searchParams.get("notifTitle") || "स्कूल सूचना";
          if (!body) body = parsed.searchParams.get("notifBody") || "";
          if (!imageUrl) {
            imageUrl = sanitizeDisplayUrl(
              parsed.searchParams.get("notifImage") || ""
            );
          }
        } catch {}
      }

      if (!title && !body) return;

      showNotice({
        id: String(d.id || payload.id || `fs_${Date.now()}`),
        title: title || "स्कूल सूचना",
        body,
        type: notifType || "FULL_SCREEN_NOTICE",
        schoolName:
          String(d.schoolName || payload.schoolName || extra.schoolName || "").trim() ||
          undefined,
        imageUrl,
        url: rawUrl || undefined,
        receivedAt: Date.now(),
        extraData: extra && typeof extra === "object" ? extra : undefined,
      });
    };

    window.addEventListener("open-fullscreen-notification", onDirectOpen);
    window.addEventListener("nst_foreground_notification", onForegroundOrNavigate);
    window.addEventListener("android-push-navigate", onForegroundOrNavigate);
    window.addEventListener("school-push-navigate", onForegroundOrNavigate);

    return () => {
      window.removeEventListener("open-fullscreen-notification", onDirectOpen);
      window.removeEventListener("nst_foreground_notification", onForegroundOrNavigate);
      window.removeEventListener("android-push-navigate", onForegroundOrNavigate);
      window.removeEventListener("school-push-navigate", onForegroundOrNavigate);
    };
  }, [showNotice]);

  if (!notice) return null;

  const formattedTime = new Date(notice.receivedAt).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  const handleToggleSpeak = () => {
    if (isSpeaking) {
      stopVoiceNotification();
      setIsSpeaking(false);
      return;
    }
    const ok = speakNotification(notice.title, notice.body, {
      force: true,
      dedupeKey: `fs_manual_${notice.id}_${Date.now()}`,
    });
    if (ok) setIsSpeaking(true);
  };

  const cleanTargetUrl = (() => {
    if (!notice.url) return "";
    try {
      const u = new URL(notice.url, window.location.origin);
      u.searchParams.delete("fullScreen");
      u.searchParams.delete("notifView");
      u.searchParams.delete("notifTitle");
      u.searchParams.delete("notifBody");
      u.searchParams.delete("notifImage");
      return `${u.pathname}${u.search}${u.hash}`;
    } catch {
      return "";
    }
  })();

  const hasSafeActionUrl =
    Boolean(cleanTargetUrl) &&
    cleanTargetUrl !== "/" &&
    cleanTargetUrl !== "/?";

  const metaEntries: Array<{ label: string; value: string }> = [];
  if (notice.extraData) {
    if (notice.extraData.studentName) {
      metaEntries.push({
        label: "Student",
        value: String(notice.extraData.studentName),
      });
    }
    if (notice.extraData.className) {
      metaEntries.push({
        label: "Class",
        value: String(notice.extraData.className),
      });
    }
    if (notice.extraData.visitorName) {
      metaEntries.push({
        label: "Visitor",
        value: String(notice.extraData.visitorName),
      });
    }
    if (notice.extraData.visitorRelation) {
      metaEntries.push({
        label: "Relation",
        value: String(notice.extraData.visitorRelation),
      });
    }
    if (notice.extraData.parentPhone) {
      metaEntries.push({
        label: "Parent Phone",
        value: String(notice.extraData.parentPhone),
      });
    }
    if (notice.extraData.monthLabel) {
      metaEntries.push({
        label: "Period",
        value: String(notice.extraData.monthLabel),
      });
    }
    if (notice.extraData.dueDate) {
      metaEntries.push({
        label: "Due Date",
        value: String(notice.extraData.dueDate),
      });
    }
  }

  const isGatePassEscalation = notice.type === "GATE_PASS_ESCALATION";
  const escalationGatePassId = String(notice.extraData?.gatePassId || "").trim();
  const escalationSchoolId = String(notice.extraData?.schoolId || "").trim();
  const escalationParentPhone = String(notice.extraData?.parentPhone || "").trim();

  const handleEscalationDecision = async (decision: "APPROVED" | "REJECTED") => {
    if (!escalationGatePassId || !escalationSchoolId || gatePassDecisionBusy) return;
    setGatePassDecisionBusy(decision);
    try {
      const res = await authFetch("/api/gate-pass/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId: escalationSchoolId,
          passId: escalationGatePassId,
          decision,
          rejectedReason: decision === "REJECTED" ? "School Staff / Admin ne reject kiya" : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        toast.error(json?.error || "Gate Pass update nahi ho saka");
        setGatePassDecisionBusy(null);
        return;
      }
      toast.success(
        decision === "APPROVED"
          ? `✅ Gate Pass Approved! OTP: ${json.otpCode || ""} gate screen par update ho gaya.`
          : "❌ Gate Pass Reject kar diya gaya."
      );
      try {
        window.dispatchEvent(new CustomEvent("nst-gate-pass-updated", { detail: { passId: escalationGatePassId, status: decision } }));
      } catch {}
      handleClose();
    } catch {
      toast.error("Network error: Gate Pass update nahi ho saka.");
    } finally {
      setGatePassDecisionBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[99999] bg-slate-950 text-white flex flex-col overflow-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label={notice.title}
    >
      {/* Solid Top Header (Completely opaque — hides underlying app) */}
      <header className="shrink-0 bg-slate-900 border-b border-slate-800 px-4 sm:px-6 pt-[max(0.85rem,env(safe-area-inset-top))] pb-3.5">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300 truncate">
                {notice.schoolName || "Official Notice"} · {formattedTime}
              </p>
              <p className="text-xs text-slate-400 truncate">
                {notice.type.replace(/_/g, " ")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleSpeak}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                isSpeaking
                  ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                  : "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200"
              }`}
              title={isSpeaking ? "Stop Voice" : "Padh Kar Sunein"}
            >
              {isSpeaking ? (
                <VolumeX className="w-4 h-4 shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {isSpeaking ? "Stop" : "Sunein"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Close Full-Screen Notice"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Scrollable Notice Card */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 flex flex-col justify-center">
        <div className="w-full max-w-2xl mx-auto rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-8 shadow-2xl space-y-5">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white leading-snug">
            {notice.title}
          </h1>

          {notice.imageUrl && !imageBroken && (
            <div className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 max-h-[320px] flex items-center justify-center">
              <img
                src={notice.imageUrl}
                alt={notice.title}
                referrerPolicy="no-referrer"
                onError={() => setImageBroken(true)}
                className="w-full max-h-[320px] object-contain"
              />
            </div>
          )}

          {notice.body && (
            <div className="rounded-2xl bg-slate-950/75 border border-slate-800/80 p-4 sm:p-5 text-sm sm:text-base text-slate-100 leading-relaxed whitespace-pre-wrap">
              {notice.body}
            </div>
          )}

          {metaEntries.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              {metaEntries.map((item) => (
                <div
                  key={item.label}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800"
                >
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                    {item.label}
                  </span>
                  <span className="block text-xs sm:text-sm font-bold text-white mt-0.5 truncate">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          {isGatePassEscalation && (
            <div className="space-y-3 pt-2 border-t border-slate-800">
              {escalationParentPhone && (
                <a
                  href={`tel:${escalationParentPhone.replace(/[^0-9+]/g, "")}`}
                  className="w-full py-3 px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg transition"
                >
                  <Phone className="w-4 h-4 shrink-0" />
                  <span>Call Parent Now: {escalationParentPhone}</span>
                </a>
              )}
              {escalationGatePassId && escalationSchoolId && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(gatePassDecisionBusy)}
                    onClick={() => void handleEscalationDecision("APPROVED")}
                    className="py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-black text-sm flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
                  >
                    {gatePassDecisionBusy === "APPROVED" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>Approve Gate Pass</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(gatePassDecisionBusy)}
                    onClick={() => void handleEscalationDecision("REJECTED")}
                    className="py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
                  >
                    {gatePassDecisionBusy === "REJECTED" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <XCircle className="w-4 h-4" />
                    )}
                    <span>Reject</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Bottom Sticky Close & Navigation Bar */}
      <footer className="shrink-0 bg-slate-900 border-t border-slate-800 px-4 sm:px-6 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 min-h-[48px] px-5 rounded-2xl bg-white hover:bg-slate-100 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition active:scale-[0.985] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Close · Back to App</span>
          </button>

          {hasSafeActionUrl && (
            <button
              type="button"
              onClick={() => {
                const navUrl = cleanTargetUrl;
                handleClose();
                window.dispatchEvent(
                  new CustomEvent("school-push-navigate", {
                    detail: { url: navUrl, voiceSpeak: "0" },
                  })
                );
              }}
              className="min-h-[48px] px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition active:scale-[0.985] cursor-pointer shrink-0"
            >
              <span>Open</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};

export default FullScreenNotificationOverlay;
