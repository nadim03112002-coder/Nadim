import type {
  AttendanceRecord,
  FeeCallFollowUpRecord,
  SchoolPublicInquiry,
  SimCallLogRecord,
} from "../school-types";
import { saveMatchedSimCallLogsBatch } from "../school-firebase";
import { loadSchoolSubcollection } from "./schoolCloudSync";

/**
 * Smart Caller Name Announcement & Offline School Caller ID Bridge
 * - Option A: Online pre-call voice announcement + NSTA Voice/Video Call spoken caller ID
 * - Option B: Syncs School / Teacher / Staff / Accountant + Reverse Parent & Enquiry Directory to Android APK
 *             for 100% offline CallScreeningService (Incoming + Outgoing), Truecaller-style Floating Overlay & Call Log Sync.
 */

export const CALLER_VOICE_ANNOUNCE_KEY = "nst_caller_voice_announce_v1";
export const PARENT_CALLER_ID_ENABLED_KEY = "nst_parent_caller_id_enabled_v1";
export const PARENT_CALLER_DUE_VOICE_KEY = "nst_parent_caller_due_voice_v1";
export const PARENT_CALLER_SCHEDULE_VOICE_KEY = "nst_parent_caller_schedule_voice_v1";
export const PARENT_CALLER_CARD_POPUP_KEY = "nst_parent_caller_card_popup_v1";
export const PARENT_CALLER_OVERLAY_KEY = "nst_parent_caller_overlay_v1";
export const PARENT_OUTGOING_CALL_ID_KEY = "nst_parent_outgoing_call_id_v1";
export const PARENT_AUTO_CALL_LOG_SYNC_KEY = "nst_parent_auto_call_log_sync_v1";
export const PARENT_CALLER_STAFF_PRIVACY_KEY = "nst_parent_caller_staff_privacy_v1";
export const PARENT_FEE_AMOUNT_VOICE_KEY = "nst_parent_fee_amount_voice_enabled";
export const CACHED_PARENT_CALLER_DIR_KEY = "nst_cached_parent_caller_dir_v1";
export const CACHED_ENQUIRY_CALLER_DIR_KEY = "nst_cached_enquiry_caller_dir_v1";

export interface ParentCallerIdOptions {
  parentCallerEnabled: boolean;
  dueVoiceEnabled: boolean;
  scheduleVoiceEnabled: boolean;
  cardPopupEnabled: boolean;
  overlayEnabled: boolean;
  outgoingCallEnabled: boolean;
  autoCallLogSyncEnabled: boolean;
  staffPrivacyMode: boolean;
}

export interface ParentCallerChildSummary {
  id: string;
  name: string;
  classLabel: string;
  dueAmount: number;
  paidAmount?: number;
  unpaidMonthsCount: number;
}

export interface CallerDirectoryEntry {
  phone: string;
  name: string;
  role: string;
  schoolName?: string;
  kind?: "STAFF" | "PARENT" | "ENQUIRY";
  studentSummary?: string;
  relationLabel?: string;
  fatherName?: string;
  primaryStudentId?: string;
  studentIds?: string[];
  classNames?: string[];
  dueAmount?: number;
  paidAmount?: number;
  unpaidMonthsCount?: number;
  promiseDate?: string;
  promisedAmount?: number;
  nextCallDate?: string;
  solvedToday?: boolean;
  settled?: boolean;
  settledAt?: string;
  lastCallAt?: string;
  lastCallOutcome?: string;
  lastNote?: string;
  absentToday?: boolean;
  enquiryId?: string;
  enquiryStage?: string;
  enquiryFollowUpDate?: string;
  enquiryVisitDate?: string;
  enquiryNote?: string;
  counsellorName?: string;
}

export interface CachedParentCallerInfo {
  phone: string;
  name: string;
  schoolName: string;
  kind?: "PARENT" | "ENQUIRY";
  studentSummary: string;
  relationLabel: string;
  fatherName?: string;
  primaryStudentId?: string;
  studentIds: string[];
  classNames: string[];
  dueAmount: number;
  paidAmount?: number;
  unpaidMonthsCount: number;
  promiseDate?: string;
  promisedAmount?: number;
  nextCallDate?: string;
  solvedToday: boolean;
  resolvedTodayDate?: string;
  resolvedNote?: string;
  settled: boolean;
  settledAt?: string;
  lastCallAt?: string;
  lastCallOutcome?: string;
  lastNote?: string;
  absentToday?: boolean;
  enquiryId?: string;
  enquiryStage?: string;
  enquiryFollowUpDate?: string;
  enquiryVisitDate?: string;
  enquiryNote?: string;
  counsellorName?: string;
  postCall?: boolean;
  direction?: "INCOMING" | "OUTGOING";
  durationSec?: number;
  callType?: "INCOMING" | "OUTGOING" | "MISSED" | "REJECTED";
  children: ParentCallerChildSummary[];
  isTestSample?: boolean;
  isUnknownCaller?: boolean;
}

export interface NativeCallerIdStatus {
  isNativeApp: boolean;
  supported: boolean;
  isRoleHeld: boolean;
  hasPhonePerms: boolean;
  hasCallLogPerm?: boolean;
  isReady: boolean;
  cachedCount: number;
  schoolName: string;
  voiceEnabled: boolean;
  batteryUnrestricted: boolean;
  parentCallerEnabled: boolean;
  parentDueVoiceEnabled: boolean;
  parentScheduleVoiceEnabled: boolean;
  parentCardPopupEnabled: boolean;
  parentOverlayEnabled: boolean;
  outgoingCallEnabled: boolean;
  autoCallLogSyncEnabled: boolean;
  canDrawOverlays: boolean;
}

interface CallerIdAndroidBridge {
  isNativeApp?: () => boolean;
  syncSchoolCallerDirectory?: (jsonStr: string) => number;
  isCallerVoiceAnnounceEnabled?: () => boolean;
  setCallerVoiceAnnounceEnabled?: (enabled: boolean) => void;
  setParentCallerIdOptions?: (jsonStr: string) => void;
  getLastIncomingParentCall?: () => string;
  clearLastIncomingParentCall?: () => void;
  getCallerIdStatus?: () => string;
  requestOfflineCallerIdPermission?: () => void;
  hasAutoCallLogPermission?: () => boolean;
  requestAutoCallLogPermission?: () => void;
  getMatchedSchoolCallLogs?: (sinceMs: number) => string;
  hasOverlayPermission?: () => boolean;
  requestOverlayPermission?: () => void;
  previewVerifiedSchoolCallOverlay?: (
    schoolName: string,
    staffName: string,
    staffRole: string,
    phone: string
  ) => boolean;
  isIgnoringBatteryOptimizations?: () => boolean;
  openBatteryOptimizationSettings?: () => void;
  speakNativeIncomingCall?: (text: string, dedupeKey: string) => void;
  speakNativeVoice?: (text: string, dedupeKey: string) => void;
  stopNativeVoice?: () => void;
  getAppVersionInfo?: () => string;
  getMissedSchoolCalls?: () => string;
  dismissMissedSchoolCall?: (phone: string, callDateMs: number) => void;
  clearAllMissedSchoolCalls?: () => void;
  isParentFeeAmountVoiceEnabled?: () => boolean;
  setParentFeeAmountVoiceEnabled?: (enabled: boolean) => void;
  setSimMissedCallBotConfig?: (jsonStr: string) => void;
  getSimMissedCallBotStatus?: () => string;
}

export interface SimMissedCallBotConfigPayload {
  enabled: boolean;
  botServerUrl: string;
  botDashboardPin?: string;
  slotId?: number;
  includeUnknownCallers?: boolean;
}

export interface NativeSimMissedCallBotStatus {
  supported: boolean;
  enabled: boolean;
  botServerUrl: string;
  slotId: number;
  includeUnknownCallers: boolean;
  pendingQueueCount?: number;
  lastDispatch?: {
    phone: string;
    callerName?: string;
    status: string;
    reason?: string;
    atMs: number;
  };
}

function getBridge(): CallerIdAndroidBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { LifeMakerAndroid?: CallerIdAndroidBridge }).LifeMakerAndroid;
}

function readBoolPref(key: string, defaultValue: boolean): boolean {
  if (typeof window === "undefined") return defaultValue;
  try {
    const raw = localStorage.getItem(key);
    if (raw === "false") return false;
    if (raw === "true") return true;
  } catch {}
  return defaultValue;
}

export function getTodayLocalYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Extracts student IDs marked ABSENT (or LEAVE) today from attendance logs,
 * supporting both modern `students` map and legacy `records` array formats.
 */
export function extractTodayAbsentStudentIds(
  attendanceLogs: Array<AttendanceRecord | Record<string, any>>,
  todayYmd = getTodayLocalYmd()
): string[] {
  const absentIds = new Set<string>();
  for (const log of attendanceLogs || []) {
    if (!log || String((log as any).date || "") !== todayYmd) continue;
    const studentsMap = (log as AttendanceRecord).students;
    if (studentsMap && typeof studentsMap === "object" && !Array.isArray(studentsMap)) {
      Object.entries(studentsMap).forEach(([stuId, entry]) => {
        if (!entry) return;
        const stStr = String(entry.status || "").toLowerCase();
        if (entry.present === false || stStr === "absent" || stStr === "leave") {
          if (stuId) absentIds.add(stuId);
        }
      });
    }
    const legacyRecords = (log as any).records;
    if (Array.isArray(legacyRecords)) {
      for (const rec of legacyRecords) {
        if (!rec) continue;
        const stStr = String(rec.status || "").toUpperCase();
        const sid = String(rec.studentId || rec.id || "").trim();
        if (sid && (stStr === "ABSENT" || stStr === "LEAVE" || rec.present === false)) {
          absentIds.add(sid);
        }
      }
    }
  }
  return Array.from(absentIds);
}

export function getParentCallerIdOptions(): ParentCallerIdOptions {
  return {
    parentCallerEnabled: readBoolPref(PARENT_CALLER_ID_ENABLED_KEY, true),
    dueVoiceEnabled: readBoolPref(PARENT_CALLER_DUE_VOICE_KEY, true),
    scheduleVoiceEnabled: readBoolPref(PARENT_CALLER_SCHEDULE_VOICE_KEY, false),
    cardPopupEnabled: readBoolPref(PARENT_CALLER_CARD_POPUP_KEY, true),
    overlayEnabled: readBoolPref(PARENT_CALLER_OVERLAY_KEY, true),
    outgoingCallEnabled: readBoolPref(PARENT_OUTGOING_CALL_ID_KEY, true),
    autoCallLogSyncEnabled: readBoolPref(PARENT_AUTO_CALL_LOG_SYNC_KEY, true),
    staffPrivacyMode: readBoolPref(PARENT_CALLER_STAFF_PRIVACY_KEY, false),
  };
}

export function syncParentCallerOptionsToAndroid(opts?: ParentCallerIdOptions): void {
  if (typeof window === "undefined") return;
  const resolved = opts || getParentCallerIdOptions();
  try {
    const bridge = getBridge();
    if (bridge && typeof bridge.setParentCallerIdOptions === "function") {
      bridge.setParentCallerIdOptions(JSON.stringify(resolved));
    }
  } catch {}
}

export function syncSimMissedCallBotToAndroid(payload: SimMissedCallBotConfigPayload): boolean {
  if (typeof window === "undefined") return false;
  const cleanUrl = String(payload.botServerUrl || "").trim().replace(/\/+$/, "");
  const hasValidUrl = /^https?:\/\/.+/i.test(cleanUrl);
  const normalized: SimMissedCallBotConfigPayload = {
    enabled: Boolean(payload.enabled && hasValidUrl),
    botServerUrl: hasValidUrl ? cleanUrl : "",
    botDashboardPin: String(payload.botDashboardPin || "").trim(),
    slotId: Math.min(5, Math.max(1, Number(payload.slotId) || 1)),
    includeUnknownCallers: payload.includeUnknownCallers !== false,
  };
  try {
    const bridge = getBridge();
    if (bridge && typeof bridge.setSimMissedCallBotConfig === "function") {
      bridge.setSimMissedCallBotConfig(JSON.stringify(normalized));
      return true;
    }
  } catch {}
  return false;
}

export function getNativeSimMissedCallBotStatus(): NativeSimMissedCallBotStatus {
  const fallback: NativeSimMissedCallBotStatus = {
    supported: false,
    enabled: false,
    botServerUrl: "",
    slotId: 1,
    includeUnknownCallers: true,
    pendingQueueCount: 0,
  };
  if (typeof window === "undefined") return fallback;
  try {
    const bridge = getBridge();
    if (bridge && typeof bridge.getSimMissedCallBotStatus === "function") {
      const raw = bridge.getSimMissedCallBotStatus();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return {
            supported: Boolean(parsed.supported),
            enabled: Boolean(parsed.enabled),
            botServerUrl: String(parsed.botServerUrl || ""),
            slotId: Number(parsed.slotId) || 1,
            includeUnknownCallers: parsed.includeUnknownCallers !== false,
            pendingQueueCount: Number(parsed.pendingQueueCount || 0),
            lastDispatch:
              parsed.lastDispatch && typeof parsed.lastDispatch === "object"
                ? {
                    phone: String(parsed.lastDispatch.phone || ""),
                    callerName: String(parsed.lastDispatch.callerName || ""),
                    status: String(parsed.lastDispatch.status || ""),
                    reason: String(parsed.lastDispatch.reason || ""),
                    atMs: Number(parsed.lastDispatch.atMs || 0),
                  }
                : undefined,
          };
        }
      }
    }
  } catch {}
  return fallback;
}

export async function syncStoredWhatsAppMissedCallBotToAndroid(
  schoolId?: string | null
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const sid = String(schoolId || "").trim();
  if (!sid) return false;
  const storageKey = `school_whatsapp_bot_cfg_${sid}`;
  const applyDoc = (doc: Record<string, any> | null | undefined): boolean => {
    if (!doc || typeof doc !== "object") return false;
    const rawUrl = String(doc.botServerUrl || "").trim();
    const simEnabled =
      doc.simMissedCallReplyEnabled !== undefined
        ? Boolean(doc.simMissedCallReplyEnabled)
        : Boolean(rawUrl);
    return syncSimMissedCallBotToAndroid({
      enabled: Boolean(doc.enabled !== false && simEnabled),
      botServerUrl: rawUrl,
      botDashboardPin: String(doc.botDashboardPin || ""),
      slotId: Number(doc.simMissedCallSlotId || doc.outboundSlotId || 1),
      includeUnknownCallers: doc.simMissedCallIncludeUnknown !== false,
    });
  };
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      const localDoc = Array.isArray(parsed)
        ? parsed.find((x) => x?.id === "main") || parsed[0]
        : parsed;
      if (localDoc) applyDoc(localDoc);
    }
  } catch {}
  try {
    const docs = await loadSchoolSubcollection<{ id: string } & Record<string, any>>(
      sid,
      "whatsapp_bot_config",
      storageKey,
      false
    );
    const main = Array.isArray(docs) ? docs.find((d) => d.id === "main") || docs[0] : null;
    if (main) return applyDoc(main);
  } catch {}
  return false;
}

export function setParentCallerIdOptions(
  partial: Partial<ParentCallerIdOptions>
): ParentCallerIdOptions {
  const current = getParentCallerIdOptions();
  const next: ParentCallerIdOptions = {
    parentCallerEnabled:
      typeof partial.parentCallerEnabled === "boolean"
        ? partial.parentCallerEnabled
        : current.parentCallerEnabled,
    dueVoiceEnabled:
      typeof partial.dueVoiceEnabled === "boolean"
        ? partial.dueVoiceEnabled
        : current.dueVoiceEnabled,
    scheduleVoiceEnabled:
      typeof partial.scheduleVoiceEnabled === "boolean"
        ? partial.scheduleVoiceEnabled
        : current.scheduleVoiceEnabled,
    cardPopupEnabled:
      typeof partial.cardPopupEnabled === "boolean"
        ? partial.cardPopupEnabled
        : current.cardPopupEnabled,
    overlayEnabled:
      typeof partial.overlayEnabled === "boolean"
        ? partial.overlayEnabled
        : current.overlayEnabled,
    outgoingCallEnabled:
      typeof partial.outgoingCallEnabled === "boolean"
        ? partial.outgoingCallEnabled
        : current.outgoingCallEnabled,
    autoCallLogSyncEnabled:
      typeof partial.autoCallLogSyncEnabled === "boolean"
        ? partial.autoCallLogSyncEnabled
        : current.autoCallLogSyncEnabled,
    staffPrivacyMode:
      typeof partial.staffPrivacyMode === "boolean"
        ? partial.staffPrivacyMode
        : current.staffPrivacyMode,
  };

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(
        PARENT_CALLER_ID_ENABLED_KEY,
        next.parentCallerEnabled ? "true" : "false"
      );
      localStorage.setItem(
        PARENT_CALLER_DUE_VOICE_KEY,
        next.dueVoiceEnabled ? "true" : "false"
      );
      localStorage.setItem(
        PARENT_CALLER_SCHEDULE_VOICE_KEY,
        next.scheduleVoiceEnabled ? "true" : "false"
      );
      localStorage.setItem(
        PARENT_CALLER_CARD_POPUP_KEY,
        next.cardPopupEnabled ? "true" : "false"
      );
      localStorage.setItem(
        PARENT_CALLER_OVERLAY_KEY,
        next.overlayEnabled ? "true" : "false"
      );
      localStorage.setItem(
        PARENT_OUTGOING_CALL_ID_KEY,
        next.outgoingCallEnabled ? "true" : "false"
      );
      localStorage.setItem(
        PARENT_AUTO_CALL_LOG_SYNC_KEY,
        next.autoCallLogSyncEnabled ? "true" : "false"
      );
      localStorage.setItem(
        PARENT_CALLER_STAFF_PRIVACY_KEY,
        next.staffPrivacyMode ? "true" : "false"
      );
    } catch {}
    syncParentCallerOptionsToAndroid(next);
    try {
      window.dispatchEvent(
        new CustomEvent("nst-parent-caller-options-changed", { detail: next })
      );
    } catch {}
  }

  return next;
}

export function isCallerVoiceAnnounceEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const stored = localStorage.getItem(CALLER_VOICE_ANNOUNCE_KEY);
    if (stored === "false") return false;
    if (stored === "true") return true;
    const bridge = getBridge();
    if (bridge && typeof bridge.isCallerVoiceAnnounceEnabled === "function") {
      return Boolean(bridge.isCallerVoiceAnnounceEnabled());
    }
  } catch {}
  return true;
}

export function setCallerVoiceAnnounceEnabled(enabled: boolean): boolean {
  if (typeof window === "undefined") return enabled;
  try {
    localStorage.setItem(CALLER_VOICE_ANNOUNCE_KEY, enabled ? "true" : "false");
  } catch {}
  try {
    const bridge = getBridge();
    if (bridge && typeof bridge.setCallerVoiceAnnounceEnabled === "function") {
      bridge.setCallerVoiceAnnounceEnabled(enabled);
    }
    if (!enabled) {
      stopIncomingVoiceCallerSpeech();
    }
  } catch {}
  try {
    window.dispatchEvent(
      new CustomEvent("nst-caller-voice-setting-changed", { detail: { enabled } })
    );
  } catch {}
  return enabled;
}

const FEE_PRIVACY_SW_CACHE_NAME = "nsta-prefs-v1";
const FEE_PRIVACY_SW_CACHE_URL = "/__nsta_fee_privacy__";

export function syncFeePrivacyToSwCache(enabled: boolean): void {
  if (typeof window === "undefined" || typeof caches === "undefined") return;
  try {
    void caches
      .open(FEE_PRIVACY_SW_CACHE_NAME)
      .then((cache) =>
        cache.put(
          FEE_PRIVACY_SW_CACHE_URL,
          new Response(JSON.stringify({ showAmount: Boolean(enabled) }), {
            headers: { "Content-Type": "application/json" },
          })
        )
      )
      .catch(() => {});
  } catch {}
}

export function isParentFeeAmountVoiceEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const stored = localStorage.getItem(PARENT_FEE_AMOUNT_VOICE_KEY);
    if (stored === "true") return true;
    if (stored === "false") return false;
    const bridge = getBridge();
    if (bridge && typeof bridge.isParentFeeAmountVoiceEnabled === "function") {
      return Boolean(bridge.isParentFeeAmountVoiceEnabled());
    }
  } catch {}
  return false;
}

export function setParentFeeAmountVoiceEnabled(enabled: boolean): boolean {
  const next = Boolean(enabled);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(PARENT_FEE_AMOUNT_VOICE_KEY, next ? "true" : "false");
    } catch {}
    syncFeePrivacyToSwCache(next);
    try {
      const bridge = getBridge();
      if (bridge && typeof bridge.setParentFeeAmountVoiceEnabled === "function") {
        bridge.setParentFeeAmountVoiceEnabled(next);
      }
    } catch {}
    try {
      window.dispatchEvent(
        new CustomEvent("nst-fee-privacy-setting-changed", { detail: { enabled: next } })
      );
    } catch {}
  }
  return next;
}

function resolvePrivacyDueDatePhrase(dueDate?: string, rawBody?: string): string {
  const candidates = [String(dueDate || "").trim(), String(rawBody || "").trim()];
  for (const src of candidates) {
    if (!src) continue;
    const tarikhMatch = src.match(/(\d{1,2})\s*(?:तारीख|tarikh|tareekh)/i);
    if (tarikhMatch) {
      const day = Number(tarikhMatch[1]);
      if (day >= 1 && day <= 31) return `${day} तारीख तक`;
    }
    const nthMatch = src.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+of\s+month/i);
    if (nthMatch) {
      const day = Number(nthMatch[1]);
      if (day >= 1 && day <= 31) return `${day} तारीख तक`;
    }
  }
  return "5 तारीख तक";
}

export function formatPrivacySafeFeeNotification(params: {
  type?: string;
  title?: string;
  body?: string;
  monthLabel?: string;
  dueDate?: string;
  slipType?: string;
  audience?: string;
  userId?: string;
}): { title: string; body: string; isFeeAlert: boolean; masked: boolean } {
  const rawTitle = String(params.title || "");
  const rawBody = String(params.body || "");
  const upperType = String(params.type || "").trim().toUpperCase();
  const isFeeType = upperType === "MONTHLY_FEE" || upperType === "FEE_RECEIPT";

  if (!isFeeType) {
    return { title: rawTitle, body: rawBody, isFeeAlert: false, masked: false };
  }

  const upperAudience = String(params.audience || "").trim().toUpperCase();
  const upperUser = String(params.userId || "").trim().toUpperCase();
  if (upperAudience === "STAFF" || upperUser === "STAFF_ADMIN") {
    return { title: rawTitle, body: rawBody, isFeeAlert: true, masked: false };
  }

  if (isParentFeeAmountVoiceEnabled()) {
    return { title: rawTitle, body: rawBody, isFeeAlert: true, masked: false };
  }

  const combinedLower = `${rawTitle} ${rawBody}`.toLowerCase();
  const isRejectedAlert =
    combinedLower.includes("अस्वीकृत") ||
    combinedLower.includes("अस्वीकार") ||
    combinedLower.includes("reject");

  if (isRejectedAlert) {
    return {
      title: "⚠️ स्कूल फीस पेमेंट अपडेट",
      body: "आपकी फीस पेमेंट से जुड़ा ज़रूरी अपडेट आया है। कृपया ऐप खोलकर विवरण देखें।",
      isFeeAlert: true,
      masked: true,
    };
  }

  const monthClean = String(params.monthLabel || "").trim();
  const upperSlip = String(params.slipType || "").trim().toUpperCase();
  const isReceipt =
    upperSlip === "FEE_RECEIPT" ||
    (upperType === "FEE_RECEIPT" && upperSlip !== "A6_DEMAND_SLIP" && upperSlip !== "FEE_REMINDER");

  if (isReceipt) {
    const monthPart = monthClean ? `${monthClean} की ` : "";
    return {
      title: "✅ स्कूल फीस रसीद",
      body: `${monthPart}फीस रसीद आ गई है। पूरा विवरण ऐप में देखें।`,
      isFeeAlert: true,
      masked: true,
    };
  }

  const duePhrase = resolvePrivacyDueDatePhrase(params.dueDate, rawBody);
  const monthPart = monthClean ? `${monthClean} का ` : "";
  return {
    title: "📄 स्कूल फीस सूचना",
    body: `${monthPart}फीस स्लिप आ गया है, कृपया ${duePhrase} पैसा जमा करें। पूरी राशि ऐप में देखें।`,
    isFeeAlert: true,
    masked: true,
  };
}

if (typeof window !== "undefined") {
  try {
    const currentEnabled = isParentFeeAmountVoiceEnabled();
    syncFeePrivacyToSwCache(currentEnabled);
    const bridge = getBridge();
    if (bridge && typeof bridge.setParentFeeAmountVoiceEnabled === "function") {
      bridge.setParentFeeAmountVoiceEnabled(currentEnabled);
    }
  } catch {}
}

export function getNativeCallerIdStatus(): NativeCallerIdStatus {
  const bridge = getBridge();
  const isNativeApp = Boolean(bridge?.isNativeApp?.());
  const localVoiceEnabled = isCallerVoiceAnnounceEnabled();
  const localParentOpts = getParentCallerIdOptions();

  if (!bridge || typeof bridge.getCallerIdStatus !== "function") {
    return {
      isNativeApp,
      supported: false,
      isRoleHeld: false,
      hasPhonePerms: false,
      hasCallLogPerm: false,
      isReady: false,
      cachedCount: 0,
      schoolName: "",
      voiceEnabled: localVoiceEnabled,
      batteryUnrestricted: false,
      parentCallerEnabled: localParentOpts.parentCallerEnabled,
      parentDueVoiceEnabled: localParentOpts.dueVoiceEnabled,
      parentScheduleVoiceEnabled: localParentOpts.scheduleVoiceEnabled,
      parentCardPopupEnabled: localParentOpts.cardPopupEnabled,
      parentOverlayEnabled: localParentOpts.overlayEnabled,
      outgoingCallEnabled: localParentOpts.outgoingCallEnabled,
      autoCallLogSyncEnabled: localParentOpts.autoCallLogSyncEnabled,
      canDrawOverlays: false,
    };
  }

  try {
    const raw = bridge.getCallerIdStatus();
    const parsed = raw ? JSON.parse(raw) : {};
    const batteryFlag =
      typeof parsed?.batteryUnrestricted === "boolean"
        ? parsed.batteryUnrestricted
        : typeof bridge.isIgnoringBatteryOptimizations === "function"
          ? Boolean(bridge.isIgnoringBatteryOptimizations())
          : false;
    const overlayPerm =
      typeof parsed?.canDrawOverlays === "boolean"
        ? parsed.canDrawOverlays
        : typeof bridge.hasOverlayPermission === "function"
          ? Boolean(bridge.hasOverlayPermission())
          : false;
    const callLogPerm =
      typeof parsed?.hasCallLogPerm === "boolean"
        ? parsed.hasCallLogPerm
        : typeof bridge.hasAutoCallLogPermission === "function"
          ? Boolean(bridge.hasAutoCallLogPermission())
          : Boolean(parsed?.hasPhonePerms);

    return {
      isNativeApp: true,
      supported: Boolean(parsed?.supported),
      isRoleHeld: Boolean(parsed?.isRoleHeld),
      hasPhonePerms: Boolean(parsed?.hasPhonePerms),
      hasCallLogPerm: callLogPerm,
      isReady: Boolean(parsed?.isReady),
      cachedCount: Number(parsed?.cachedCount || 0),
      schoolName: String(parsed?.schoolName || ""),
      voiceEnabled:
        typeof parsed?.voiceEnabled === "boolean" ? parsed.voiceEnabled : localVoiceEnabled,
      batteryUnrestricted: batteryFlag,
      parentCallerEnabled:
        typeof parsed?.parentCallerEnabled === "boolean"
          ? parsed.parentCallerEnabled
          : localParentOpts.parentCallerEnabled,
      parentDueVoiceEnabled:
        typeof parsed?.parentDueVoiceEnabled === "boolean"
          ? parsed.parentDueVoiceEnabled
          : localParentOpts.dueVoiceEnabled,
      parentScheduleVoiceEnabled:
        typeof parsed?.parentScheduleVoiceEnabled === "boolean"
          ? parsed.parentScheduleVoiceEnabled
          : localParentOpts.scheduleVoiceEnabled,
      parentCardPopupEnabled:
        typeof parsed?.parentCardPopupEnabled === "boolean"
          ? parsed.parentCardPopupEnabled
          : localParentOpts.cardPopupEnabled,
      parentOverlayEnabled:
        typeof parsed?.parentOverlayEnabled === "boolean"
          ? parsed.parentOverlayEnabled
          : localParentOpts.overlayEnabled,
      outgoingCallEnabled:
        typeof parsed?.outgoingCallEnabled === "boolean"
          ? parsed.outgoingCallEnabled
          : localParentOpts.outgoingCallEnabled,
      autoCallLogSyncEnabled:
        typeof parsed?.autoCallLogSyncEnabled === "boolean"
          ? parsed.autoCallLogSyncEnabled
          : localParentOpts.autoCallLogSyncEnabled,
      canDrawOverlays: overlayPerm,
    };
  } catch {
    return {
      isNativeApp,
      supported: false,
      isRoleHeld: false,
      hasPhonePerms: false,
      hasCallLogPerm: false,
      isReady: false,
      cachedCount: 0,
      schoolName: "",
      voiceEnabled: localVoiceEnabled,
      batteryUnrestricted: false,
      parentCallerEnabled: localParentOpts.parentCallerEnabled,
      parentDueVoiceEnabled: localParentOpts.dueVoiceEnabled,
      parentScheduleVoiceEnabled: localParentOpts.scheduleVoiceEnabled,
      parentCardPopupEnabled: localParentOpts.cardPopupEnabled,
      parentOverlayEnabled: localParentOpts.overlayEnabled,
      outgoingCallEnabled: localParentOpts.outgoingCallEnabled,
      autoCallLogSyncEnabled: localParentOpts.autoCallLogSyncEnabled,
      canDrawOverlays: false,
    };
  }
}

export function requestNativeAutoCallLogPermission(): boolean {
  const bridge = getBridge();
  if (!bridge || typeof bridge.requestAutoCallLogPermission !== "function") {
    return false;
  }
  try {
    bridge.requestAutoCallLogPermission();
    return true;
  } catch {
    return false;
  }
}

export interface RawNativeMatchedCallLog {
  phone: string;
  direction: "INCOMING" | "OUTGOING";
  callType: "INCOMING" | "OUTGOING" | "MISSED" | "REJECTED";
  durationSec: number;
  callDateMs: number;
  kind: "PARENT" | "ENQUIRY";
  name: string;
  studentSummary: string;
  relationLabel?: string;
  fatherName?: string;
  primaryStudentId?: string;
  dueAmount?: number;
  absentToday?: boolean;
  enquiryId?: string;
}

export function getNativeMatchedSchoolCallLogs(sinceMs?: number): RawNativeMatchedCallLog[] {
  const bridge = getBridge();
  if (!bridge || typeof bridge.getMatchedSchoolCallLogs !== "function") return [];
  try {
    const resolvedSince = sinceMs ?? Date.now() - 7 * 24 * 60 * 60 * 1000;
    const raw = bridge.getMatchedSchoolCallLogs(resolvedSince);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => Boolean(item?.phone && item?.callDateMs))
      .map((item) => ({
        phone: String(item.phone || ""),
        direction: item.direction === "OUTGOING" ? "OUTGOING" : "INCOMING",
        callType:
          item.callType === "OUTGOING" ||
          item.callType === "MISSED" ||
          item.callType === "REJECTED"
            ? item.callType
            : "INCOMING",
        durationSec: Number(item.durationSec || 0),
        callDateMs: Number(item.callDateMs || 0),
        kind: item.kind === "ENQUIRY" ? "ENQUIRY" : "PARENT",
        name: String(item.name || "Parent"),
        studentSummary: String(item.studentSummary || ""),
        relationLabel: item.relationLabel ? String(item.relationLabel) : undefined,
        fatherName: item.fatherName ? String(item.fatherName) : undefined,
        primaryStudentId: item.primaryStudentId ? String(item.primaryStudentId) : undefined,
        dueAmount: Number(item.dueAmount || 0),
        absentToday: Boolean(item.absentToday),
        enquiryId: item.enquiryId ? String(item.enquiryId) : undefined,
      }));
  } catch {
    return [];
  }
}

export async function syncNativeSimCallLogsToSchool(params: {
  schoolId: string;
  recordedByUserId?: string;
  recordedByName?: string;
  recordedByRole?: string;
  sinceMs?: number;
}): Promise<number> {
  if (!params.schoolId) return 0;
  const opts = getParentCallerIdOptions();
  if (!opts.parentCallerEnabled || !opts.autoCallLogSyncEnabled) return 0;

  const rawLogs = getNativeMatchedSchoolCallLogs(params.sinceMs);
  if (rawLogs.length === 0) return 0;

  const staffTag = (params.recordedByUserId || params.recordedByName || "staff")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 16);
  const nowIso = new Date().toISOString();

  const records: SimCallLogRecord[] = rawLogs.map((item) => {
    const bucket = Math.round(item.callDateMs / 5000);
    const id = `sim_${item.phone}_${bucket}_${staffTag || "dev"}`;
    return {
      id,
      schoolId: params.schoolId,
      phone: item.phone,
      direction: item.direction,
      callType: item.callType,
      durationSec: item.durationSec,
      callDateMs: item.callDateMs,
      callTimeIso: new Date(item.callDateMs).toISOString(),
      kind: item.kind,
      callerName: item.name,
      studentSummary: item.studentSummary,
      relationLabel: item.relationLabel,
      fatherName: item.fatherName,
      primaryStudentId: item.primaryStudentId,
      dueAmount: item.dueAmount,
      absentToday: item.absentToday,
      enquiryId: item.enquiryId,
      recordedByUserId: params.recordedByUserId,
      recordedByName: params.recordedByName,
      recordedByRole: params.recordedByRole,
      syncedAt: nowIso,
    };
  });

  return saveMatchedSimCallLogsBatch(params.schoolId, records);
}

export function getLastNativeIncomingParentCall(): Partial<CachedParentCallerInfo> & {
  phone: string;
  receivedAtMs?: number;
} | null {
  const bridge = getBridge();
  if (!bridge || typeof bridge.getLastIncomingParentCall !== "function") return null;
  try {
    const raw = bridge.getLastIncomingParentCall();
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.phone) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearLastNativeIncomingParentCall(): void {
  const bridge = getBridge();
  if (!bridge || typeof bridge.clearLastIncomingParentCall !== "function") return;
  try {
    bridge.clearLastIncomingParentCall();
  } catch {}
}

export function hasAndroidOverlayPermission(): boolean {
  const bridge = getBridge();
  if (!bridge) return false;
  if (typeof bridge.hasOverlayPermission === "function") {
    try {
      return Boolean(bridge.hasOverlayPermission());
    } catch {
      return false;
    }
  }
  return getNativeCallerIdStatus().canDrawOverlays;
}

export function requestAndroidOverlayPermission(): boolean {
  const bridge = getBridge();
  if (!bridge || typeof bridge.requestOverlayPermission !== "function") {
    return false;
  }
  try {
    bridge.requestOverlayPermission();
    return true;
  } catch {
    return false;
  }
}

export function previewNativeVerifiedSchoolCallOverlay(params?: {
  schoolName?: string;
  staffName?: string;
  staffRole?: string;
  phone?: string;
}): boolean {
  const bridge = getBridge();
  if (!bridge || typeof bridge.previewVerifiedSchoolCallOverlay !== "function") {
    return false;
  }
  try {
    return Boolean(
      bridge.previewVerifiedSchoolCallOverlay(
        String(params?.schoolName || "School"),
        String(params?.staffName || "Rajesh Sir"),
        String(params?.staffRole || "Class Teacher"),
        String(params?.phone || "9876543210")
      )
    );
  } catch {
    return false;
  }
}

export function isAndroidBatteryUnrestricted(): boolean {
  const bridge = getBridge();
  if (!bridge) return false;
  if (typeof bridge.isIgnoringBatteryOptimizations === "function") {
    try {
      return Boolean(bridge.isIgnoringBatteryOptimizations());
    } catch {
      return false;
    }
  }
  return getNativeCallerIdStatus().batteryUnrestricted;
}

export function openAndroidBatteryOptimizationSettings(): boolean {
  const bridge = getBridge();
  if (!bridge || typeof bridge.openBatteryOptimizationSettings !== "function") {
    return false;
  }
  try {
    bridge.openBatteryOptimizationSettings();
    return true;
  } catch {
    return false;
  }
}

export function requestNativeOfflineCallerIdPermission(): boolean {
  const bridge = getBridge();
  if (!bridge || typeof bridge.requestOfflineCallerIdPermission !== "function") {
    return false;
  }
  try {
    bridge.requestOfflineCallerIdPermission();
    return true;
  } catch {
    return false;
  }
}

export interface NativeAppVersionInfo {
  supported: boolean;
  versionCode: number;
  versionName: string;
}

export function getNativeAppVersionInfo(): NativeAppVersionInfo {
  const bridge = getBridge();
  if (!bridge || typeof bridge.getAppVersionInfo !== "function") {
    return { supported: false, versionCode: 0, versionName: "" };
  }
  try {
    const raw = bridge.getAppVersionInfo();
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      supported: Boolean(parsed?.supported),
      versionCode: Number(parsed?.versionCode || 0),
      versionName: String(parsed?.versionName || ""),
    };
  } catch {
    return { supported: false, versionCode: 0, versionName: "" };
  }
}

export interface MissedSchoolCallRecord {
  phone: string;
  name: string;
  role: string;
  schoolName: string;
  callDateMs: number;
}

export function getNativeMissedSchoolCalls(): MissedSchoolCallRecord[] {
  const bridge = getBridge();
  if (!bridge || typeof bridge.getMissedSchoolCalls !== "function") {
    return [];
  }
  try {
    const raw = bridge.getMissedSchoolCalls();
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => Boolean(item?.phone && item?.callDateMs))
      .map((item) => ({
        phone: String(item.phone || ""),
        name: String(item.name || "School Staff"),
        role: String(item.role || "School Staff"),
        schoolName: String(item.schoolName || "School"),
        callDateMs: Number(item.callDateMs || 0),
      }));
  } catch {
    return [];
  }
}

export function dismissNativeMissedSchoolCall(phone: string, callDateMs: number): void {
  const bridge = getBridge();
  if (!bridge || typeof bridge.dismissMissedSchoolCall !== "function") return;
  try {
    bridge.dismissMissedSchoolCall(phone, callDateMs);
  } catch {}
}

export function clearAllNativeMissedSchoolCalls(): void {
  const bridge = getBridge();
  if (!bridge || typeof bridge.clearAllMissedSchoolCalls !== "function") return;
  try {
    bridge.clearAllMissedSchoolCalls();
  } catch {}
}

const INVALID_DUMMY_PHONES = new Set([
  "1234567890",
  "9876543210",
  "0123456789",
  "9999999999",
  "8888888888",
  "7777777777",
  "6666666666",
  "0000000000",
  "1111111111",
]);

export function normalizePhoneLast10(raw?: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length >= 10) {
    const last10 = digits.slice(-10);
    if (INVALID_DUMMY_PHONES.has(last10) || /^(\d)\1{9}$/.test(last10)) {
      return "";
    }
    return last10;
  }
  if (digits.length >= 6 && !/^(\d)\1+$/.test(digits)) {
    return digits;
  }
  return "";
}

const HINDI_SPOKEN_MONTHS = [
  "जनवरी",
  "फरवरी",
  "मार्च",
  "अप्रैल",
  "मई",
  "जून",
  "जुलाई",
  "अगस्त",
  "सितंबर",
  "अक्टूबर",
  "नवंबर",
  "दिसंबर",
];

function formatShortSpokenDate(ymd?: string): string {
  if (!ymd) return "";
  const clean = ymd.trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return clean;
  const monthIdx = Number(match[2]) - 1;
  const dayNum = Number(match[3]);
  const dateObj = new Date(Number(match[1]), monthIdx, dayNum);
  if (Number.isNaN(dateObj.getTime())) return clean;
  const today = getTodayLocalYmd();
  if (clean === today) return "आज";
  const monthName = HINDI_SPOKEN_MONTHS[monthIdx];
  return monthName ? `${dayNum} ${monthName}` : dateObj.toLocaleDateString("hi-IN", { day: "numeric", month: "short" });
}

function normalizeHindiConnectorsForSpeech(raw?: string): string {
  let text = String(raw || "").trim();
  if (!text) return "";
  text = text
    .replace(/\s*[•·—–|]+\s*/g, ", ")
    .replace(/\s*\/\s*/g, ", ")
    .replace(/[()[\]]/g, " ")
    .replace(/\bke\b/gi, "के")
    .replace(/\bki\b/gi, "की")
    .replace(/\bka\b/gi, "का")
    .replace(/\baur\b/gi, "और")
    .replace(/\bji\b/gi, "जी")
    .replace(/\bse\b/gi, "से")
    .replace(/\baaj\b/gi, "आज")
    .replace(/\bSir\b/g, "सर")
    .replace(/\bMadam\b/gi, "मैडम")
    .replace(/\bClass Teacher\b/gi, "क्लास टीचर")
    .replace(/\bSchool Admin\b/gi, "स्कूल एडमिन")
    .replace(/\bVice Principal\b/gi, "वाइस प्रिंसिपल")
    .replace(/\bPrincipal\b/gi, "प्रिंसिपल")
    .replace(/\bDirector\b/gi, "डायरेक्टर")
    .replace(/\bManager\b/gi, "मैनेजर")
    .replace(/\bAccountant\b/gi, "अकाउंटेंट")
    .replace(/\bSchool Staff\b/gi, "स्कूल स्टाफ")
    .replace(/\bTeacher\b/gi, "टीचर")
    .replace(/\bStudent\b/gi, "स्टूडेंट")
    .replace(/\bFather\b/gi, "पिता")
    .replace(/\bMother\b/gi, "माता")
    .replace(/\bParent\b/gi, "पेरेंट")
    .replace(/\bClass\b/gi, "क्लास")
    .replace(/\s+/g, " ")
    .trim();
  return text;
}

let lastSyncedDirectorySignature = "";

export function syncSchoolDirectoryToAndroid(params: {
  school?: {
    id?: string;
    code?: string;
    name?: string;
    phone?: string;
    adminName?: string;
    adminPhone?: string;
    principalName?: string;
    principalPhone?: string;
    directorName?: string;
    directorPhone?: string;
    managerName?: string;
    managerPhone?: string;
    activeAdminProfileId?: string;
    adminProfiles?: Array<{
      id?: string;
      name?: string;
      role?: string;
      designation?: string;
      phone?: string;
      active?: boolean;
      isPrimaryHead?: boolean;
    }>;
  } | null;
  schoolName?: string;
  teachers?: Array<{
    name?: string;
    phone?: string;
    designation?: string;
    subject?: string;
    hidePhoneFromParentCallerId?: boolean;
  }>;
  accountants?: Array<{
    name?: string;
    phone?: string;
    designation?: string;
    hidePhoneFromParentCallerId?: boolean;
  }>;
  staffEmployees?: Array<{
    name?: string;
    phone?: string;
    designation?: string;
    role?: string;
    hidePhoneFromParentCallerId?: boolean;
  }>;
  respectTeacherPrivacy?: boolean;
  students?: Array<{
    id?: string;
    name?: string;
    fatherName?: string;
    motherName?: string;
    classId?: string;
    className?: string;
    phone?: string;
    fatherPhone?: string;
    motherPhone?: string;
    parentPhone?: string;
    mobile?: string;
    whatsapp?: string;
  }>;
  classes?: Array<{ id?: string; name?: string; section?: string }>;
  fees?: Array<{
    studentId?: string;
    paid?: boolean;
    status?: string;
    monthlyAmount?: number;
    amount?: number;
    paidAmount?: number;
    balanceDue?: number;
    isPreAdmission?: boolean;
    isUpcoming?: boolean;
    cancelled?: boolean;
  }>;
  feeCallFollowUps?: FeeCallFollowUpRecord[];
  absentStudentIds?: string[];
  inquiries?: SchoolPublicInquiry[];
}): number {
  const resolvedSchoolName = String(
    params.school?.name || params.schoolName || "School"
  ).trim();

  const hiddenTeacherPhones = new Set<string>();
  if (params.respectTeacherPrivacy) {
    for (const t of params.teachers || []) {
      if (t?.hidePhoneFromParentCallerId === true && t?.phone) {
        const key = normalizePhoneLast10(t.phone);
        if (key) hiddenTeacherPhones.add(key);
      }
    }
    for (const a of params.accountants || []) {
      if (a?.hidePhoneFromParentCallerId === true && a?.phone) {
        const key = normalizePhoneLast10(a.phone);
        if (key) hiddenTeacherPhones.add(key);
      }
    }
    for (const s of params.staffEmployees || []) {
      if (s?.hidePhoneFromParentCallerId === true && s?.phone) {
        const key = normalizePhoneLast10(s.phone);
        if (key) hiddenTeacherPhones.add(key);
      }
    }
  }

  const seenStaff = new Set<string>();
  const seenParentPhones = new Set<string>();
  const entries: CallerDirectoryEntry[] = [];
  const cachedParents: CachedParentCallerInfo[] = [];
  const cachedEnquiries: CachedParentCallerInfo[] = [];

  const pushStaffEntry = (
    rawPhone: string | undefined,
    rawName: string | undefined,
    rawRole: string,
    allowPrivateBypass = false
  ) => {
    const key = normalizePhoneLast10(rawPhone);
    const name = String(rawName || "").trim();
    if (!key || !name || seenStaff.has(key)) return;
    if (!allowPrivateBypass && hiddenTeacherPhones.has(key)) return;
    seenStaff.add(key);
    entries.push({
      phone: key,
      name,
      role: rawRole.trim(),
      schoolName: resolvedSchoolName,
      kind: "STAFF",
    });
  };

  const adminProfiles = Array.isArray(params.school?.adminProfiles)
    ? params.school!.adminProfiles!.filter((p) => p && p.active !== false)
    : [];
  const activeAdminProf =
    (params.school?.activeAdminProfileId
      ? adminProfiles.find((p) => p.id === params.school?.activeAdminProfileId)
      : undefined) ||
    adminProfiles.find((p) => p.isPrimaryHead) ||
    adminProfiles[0];

  const mainAdminPhone = params.school?.adminPhone || params.school?.phone;
  if (mainAdminPhone) {
    const isLmpsDefault =
      params.school?.id === "MySyHGP5AguNdisdPKRu" ||
      String(params.school?.code || "").trim().toUpperCase() === "LMPS";
    const mainName =
      activeAdminProf?.name?.trim() ||
      params.school?.adminName?.trim() ||
      (isLmpsDefault ? "Nadim Sir" : resolvedSchoolName);
    const mainRole = activeAdminProf
      ? String(activeAdminProf.designation || activeAdminProf.role || "School Admin").trim()
      : "School Admin";
    for (const part of String(mainAdminPhone).split(/[,;/]+/)) {
      if (part.trim()) pushStaffEntry(part.trim(), mainName, mainRole, true);
    }
  }

  for (const prof of adminProfiles) {
    if (!prof?.phone) continue;
    const roleLbl = String(prof.designation || prof.role || "School Admin").trim();
    pushStaffEntry(prof.phone, prof.name || roleLbl, roleLbl, true);
  }

  if (params.school?.principalPhone && params.school?.principalName?.trim()) {
    pushStaffEntry(params.school.principalPhone, params.school.principalName.trim(), "Principal", true);
  }
  if (params.school?.directorPhone && params.school?.directorName?.trim()) {
    pushStaffEntry(params.school.directorPhone, params.school.directorName.trim(), "Director", true);
  }
  if (params.school?.managerPhone && params.school?.managerName?.trim()) {
    pushStaffEntry(params.school.managerPhone, params.school.managerName.trim(), "Manager", true);
  }

  for (const t of params.teachers || []) {
    if (!t?.phone) continue;
    const baseRole = String(t.designation || "").trim() || "Teacher";
    const subjectStr = String(t.subject || "").trim();
    const roleLabel =
      subjectStr && !baseRole.toLowerCase().includes(subjectStr.toLowerCase())
        ? `${baseRole} · ${subjectStr}`
        : baseRole;
    pushStaffEntry(t.phone, t.name, roleLabel);
  }

  for (const a of params.accountants || []) {
    if (!a?.phone) continue;
    pushStaffEntry(a.phone, a.name, a.designation || "Accountant");
  }

  for (const s of params.staffEmployees || []) {
    if (!s?.phone) continue;
    pushStaffEntry(s.phone, s.name, s.designation || s.role || "School Staff");
  }

  const absentSet = new Set(params.absentStudentIds || []);

  // Reverse Parent Caller ID (ONLY when caller passes students list — never on student devices)
  if (params.students && params.students.length > 0) {
    const todayYmd = getTodayLocalYmd();
    const classLabelMap = new Map<string, string>();
    for (const cls of params.classes || []) {
      if (!cls?.id) continue;
      const lbl = `${cls.name || ""}${cls.section ? ` ${cls.section}` : ""}`.trim();
      if (lbl) classLabelMap.set(cls.id, lbl);
    }

    const dueByStudentId = new Map<string, { amount: number; months: number }>();
    const paidByStudentId = new Map<string, number>();
    for (const fee of params.fees || []) {
      if (!fee?.studentId) continue;
      if (
        fee.isPreAdmission ||
        fee.status === "pre_admission" ||
        fee.isUpcoming ||
        fee.status === "upcoming"
      ) {
        continue;
      }
      const isCancelled = String(fee.status || "").toUpperCase() === "CANCELLED" || fee.cancelled === true;
      if (isCancelled) continue;
      const isPaid = typeof fee.paid === "boolean" ? fee.paid : fee.status === "paid";
      const billed = Number(fee.monthlyAmount ?? fee.amount ?? 0);
      const paidAmt = Number(fee.paidAmount ?? (isPaid ? billed : 0) ?? 0);
      if (paidAmt > 0) {
        paidByStudentId.set(fee.studentId, (paidByStudentId.get(fee.studentId) || 0) + paidAmt);
      }
      if (isPaid) continue;
      const rem = Number(
        fee.balanceDue !== undefined ? fee.balanceDue : Math.max(0, billed - paidAmt)
      );
      if (rem > 0) {
        const prev = dueByStudentId.get(fee.studentId) || { amount: 0, months: 0 };
        prev.amount += rem;
        prev.months += 1;
        dueByStudentId.set(fee.studentId, prev);
      }
    }

    const followUpByStudentId = new Map<string, FeeCallFollowUpRecord>();
    const followUpByPhone = new Map<string, FeeCallFollowUpRecord>();
    for (const fu of params.feeCallFollowUps || []) {
      if (!fu) continue;
      if (fu.studentId) {
        followUpByStudentId.set(fu.studentId, fu);
      }
      const fPhone = normalizePhoneLast10(fu.phone);
      if (fPhone) {
        followUpByPhone.set(fPhone, fu);
      }
    }

    const parentGroups = new Map<
      string,
      {
        fatherName: string;
        onlyMotherNumber: boolean;
        hasNonMotherNumber: boolean;
        children: ParentCallerChildSummary[];
        studentIds: string[];
        seenStudentIds: Set<string>;
      }
    >();

    for (const st of params.students) {
      if (!st) continue;
      const stName = String(st.name || "").trim();
      if (!stName) continue;

      const clsLabel =
        String(st.className || "").trim() ||
        (st.classId ? classLabelMap.get(st.classId) || "" : "");
      const dueStats = st.id
        ? dueByStudentId.get(st.id) || { amount: 0, months: 0 }
        : { amount: 0, months: 0 };
      const paidTotal = st.id ? paidByStudentId.get(st.id) || 0 : 0;
      const stId = String(st.id || `${stName}_${clsLabel}`).trim();

      const phoneCandidates: Array<{ raw?: string; isMother: boolean }> = [
        { raw: st.fatherPhone, isMother: false },
        { raw: st.phone, isMother: false },
        { raw: st.parentPhone, isMother: false },
        { raw: st.mobile, isMother: false },
        { raw: st.whatsapp, isMother: false },
        { raw: st.motherPhone, isMother: true },
      ];

      const studentKeysSeen = new Set<string>();
      for (const candidate of phoneCandidates) {
        const key = normalizePhoneLast10(candidate.raw);
        if (!key || seenStaff.has(key) || studentKeysSeen.has(key)) continue;
        studentKeysSeen.add(key);

        const existing = parentGroups.get(key) || {
          fatherName: String(st.fatherName || "").trim(),
          onlyMotherNumber: candidate.isMother,
          hasNonMotherNumber: !candidate.isMother,
          children: [],
          studentIds: [],
          seenStudentIds: new Set<string>(),
        };

        if (!candidate.isMother) {
          existing.hasNonMotherNumber = true;
          existing.onlyMotherNumber = false;
        }
        if (!existing.fatherName && st.fatherName) {
          existing.fatherName = String(st.fatherName).trim();
        }
        if (!existing.seenStudentIds.has(stId)) {
          existing.seenStudentIds.add(stId);
          existing.studentIds.push(stId);
          existing.children.push({
            id: stId,
            name: stName,
            classLabel: clsLabel,
            dueAmount: dueStats.amount,
            paidAmount: paidTotal,
            unpaidMonthsCount: dueStats.months,
          });
        }
        parentGroups.set(key, existing);
      }
    }

    parentGroups.forEach((grp, key) => {
      if (grp.children.length === 0) return;
      seenParentPhones.add(key);
      const firstChild = grp.children[0];
      const relationLabel =
        grp.onlyMotherNumber && !grp.hasNonMotherNumber
          ? "Mother"
          : grp.fatherName
            ? "Father"
            : "Parent";

      const displayName = grp.fatherName
        ? `${grp.fatherName} ji (${relationLabel})`
        : `${firstChild.name} ke ${relationLabel}`;

      let studentSummary = "";
      if (grp.children.length === 1) {
        studentSummary = firstChild.classLabel
          ? `${firstChild.classLabel} ke ${firstChild.name}`
          : firstChild.name;
      } else {
        const firstPart = firstChild.classLabel
          ? `${firstChild.classLabel} ke ${firstChild.name}`
          : firstChild.name;
        const secondChild = grp.children[1];
        const secondPart = secondChild.classLabel
          ? `${secondChild.name} (${secondChild.classLabel})`
          : secondChild.name;
        const extra = grp.children.length > 2 ? ` +${grp.children.length - 2}` : "";
        studentSummary = `${firstPart} aur ${secondPart}${extra}`;
      }

      const totalDue = grp.children.reduce((sum, c) => sum + c.dueAmount, 0);
      const totalPaid = grp.children.reduce((sum, c) => sum + Number(c.paidAmount || 0), 0);
      const totalUnpaidMonths = grp.children.reduce((sum, c) => sum + c.unpaidMonthsCount, 0);
      const classNames = Array.from(
        new Set(grp.children.map((c) => c.classLabel).filter(Boolean))
      );
      const absentToday = grp.studentIds.some((id) => absentSet.has(id));

      const familyFollowUps: FeeCallFollowUpRecord[] = [];
      for (const sid of grp.studentIds) {
        const fu = followUpByStudentId.get(sid);
        if (fu) familyFollowUps.push(fu);
      }
      const phoneFu = followUpByPhone.get(key);
      if (phoneFu && !familyFollowUps.includes(phoneFu)) {
        familyFollowUps.push(phoneFu);
      }

      let promiseDate = "";
      let promisedAmount = 0;
      let nextCallDate = "";
      let resolvedTodayDate = "";
      let resolvedNote = "";
      let settled = false;
      let settledAt = "";
      let lastCallAt = "";
      let lastCallOutcome = "";
      let lastNote = "";

      for (const fu of familyFollowUps) {
        if (fu.promiseDate && (!promiseDate || fu.promiseDate < promiseDate)) {
          promiseDate = fu.promiseDate;
        }
        if (fu.promisedAmount && fu.promisedAmount > promisedAmount) {
          promisedAmount = Number(fu.promisedAmount);
        }
        if (fu.nextCallDate && (!nextCallDate || fu.nextCallDate < nextCallDate)) {
          nextCallDate = fu.nextCallDate;
        }
        if (fu.resolvedTodayDate === todayYmd) {
          resolvedTodayDate = todayYmd;
          if (fu.resolvedNote) resolvedNote = fu.resolvedNote;
        }
        if (fu.settled) {
          settled = true;
          if (fu.settledAt && fu.settledAt > settledAt) settledAt = fu.settledAt;
        }
        if (fu.lastCallAt && (!lastCallAt || fu.lastCallAt > lastCallAt)) {
          lastCallAt = fu.lastCallAt;
          lastCallOutcome = fu.lastCallOutcome || "";
        }
        if (fu.lastNote && !lastNote) {
          lastNote = fu.lastNote;
        }
      }

      const solvedToday =
        resolvedTodayDate === todayYmd ||
        (settled && totalDue <= 0) ||
        (Boolean(settledAt) && settledAt.slice(0, 10) === todayYmd);

      const childCompact = grp.children
        .slice(0, 2)
        .map((c) => (c.classLabel ? `${c.name} (${c.classLabel})` : c.name))
        .join(" & ");
      const extraTag = grp.children.length > 2 ? ` +${grp.children.length - 2}` : "";
      const dueTag =
        totalDue > 0 ? `, ₹${totalDue.toLocaleString("en-IN")} fee baki` : ", Fee clear";
      const absentTag = absentToday ? "Aaj Absent · " : "";
      const roleDesc = `${absentTag}${childCompact}${extraTag}${dueTag}`.trim();

      entries.push({
        phone: key,
        name: displayName,
        role: roleDesc,
        schoolName: resolvedSchoolName,
        kind: "PARENT",
        studentSummary,
        relationLabel,
        fatherName: grp.fatherName || undefined,
        primaryStudentId: firstChild.id,
        studentIds: grp.studentIds,
        classNames,
        dueAmount: totalDue,
        paidAmount: totalPaid,
        unpaidMonthsCount: totalUnpaidMonths,
        promiseDate: promiseDate || undefined,
        promisedAmount: promisedAmount || undefined,
        nextCallDate: nextCallDate || undefined,
        solvedToday,
        settled,
        settledAt: settledAt || undefined,
        lastCallAt: lastCallAt || undefined,
        lastCallOutcome: lastCallOutcome || undefined,
        lastNote: lastNote || undefined,
        absentToday,
      });

      cachedParents.push({
        phone: key,
        name: displayName,
        schoolName: resolvedSchoolName,
        kind: "PARENT",
        studentSummary,
        relationLabel,
        fatherName: grp.fatherName || undefined,
        primaryStudentId: firstChild.id,
        studentIds: grp.studentIds,
        classNames,
        dueAmount: totalDue,
        paidAmount: totalPaid,
        unpaidMonthsCount: totalUnpaidMonths,
        promiseDate: promiseDate || undefined,
        promisedAmount: promisedAmount || undefined,
        nextCallDate: nextCallDate || undefined,
        solvedToday,
        resolvedTodayDate: resolvedTodayDate || undefined,
        resolvedNote: resolvedNote || undefined,
        settled,
        settledAt: settledAt || undefined,
        lastCallAt: lastCallAt || undefined,
        lastCallOutcome: lastCallOutcome || undefined,
        lastNote: lastNote || undefined,
        absentToday,
        children: grp.children,
      });
    });
  }

  // Open Admission Enquiries Caller ID (ONLY on Admin/Accountant/Teacher devices when inquiries passed)
  const seenEnquiryPhones = new Set<string>();
  if (params.inquiries && params.inquiries.length > 0) {
    for (const inq of params.inquiries) {
      if (!inq) continue;
      if (inq.status === "lost" || inq.status === "admitted" || inq.status === "resolved") {
        continue;
      }
      const key = normalizePhoneLast10(inq.phone);
      if (!key || seenStaff.has(key) || seenParentPhones.has(key) || seenEnquiryPhones.has(key)) {
        continue;
      }
      const callerName = String(inq.name || "").trim();
      if (!callerName) continue;
      seenEnquiryPhones.add(key);

      const childPart = String(inq.studentName || "").trim();
      const classPart = String(inq.studentClass || "").trim();
      const studentSummary =
        classPart && childPart
          ? `${classPart} (${childPart})`
          : classPart || childPart || "Admission";

      const stageLabel = inq.status || "new";
      const noteText = String(inq.remarks || inq.message || "").trim();

      entries.push({
        phone: key,
        name: callerName,
        role: `Admission Enquiry · ${studentSummary}`,
        schoolName: resolvedSchoolName,
        kind: "ENQUIRY",
        studentSummary,
        relationLabel: "Enquiry",
        dueAmount: 0,
        unpaidMonthsCount: 0,
        enquiryId: inq.id,
        enquiryStage: stageLabel,
        enquiryFollowUpDate: inq.followUpDate || undefined,
        enquiryVisitDate: inq.visitDate || undefined,
        enquiryNote: noteText || undefined,
        counsellorName: inq.counsellorName || undefined,
        nextCallDate: inq.followUpDate || inq.visitDate || undefined,
        lastNote: noteText || undefined,
      });

      cachedEnquiries.push({
        phone: key,
        name: callerName,
        schoolName: resolvedSchoolName,
        kind: "ENQUIRY",
        studentSummary,
        relationLabel: "Enquiry",
        studentIds: [],
        classNames: classPart ? [classPart] : [],
        dueAmount: 0,
        unpaidMonthsCount: 0,
        solvedToday: false,
        settled: false,
        enquiryId: inq.id,
        enquiryStage: stageLabel,
        enquiryFollowUpDate: inq.followUpDate || undefined,
        enquiryVisitDate: inq.visitDate || undefined,
        enquiryNote: noteText || undefined,
        counsellorName: inq.counsellorName || undefined,
        nextCallDate: inq.followUpDate || inq.visitDate || undefined,
        lastNote: noteText || undefined,
        children: [],
      });
    }
  }

  // Always cache normalized directory locally so Web UI & IncomingParentCallModal work seamlessly
  try {
    localStorage.setItem(
      "nst_cached_school_caller_dir_meta",
      JSON.stringify({
        schoolName: resolvedSchoolName,
        count: entries.length,
        staffCount: entries.filter((e) => e.kind === "STAFF").length,
        parentCount: cachedParents.length,
        enquiryCount: cachedEnquiries.length,
      })
    );
    if (params.students && params.students.length > 0) {
      localStorage.setItem(
        CACHED_PARENT_CALLER_DIR_KEY,
        JSON.stringify({
          schoolName: resolvedSchoolName,
          updatedAt: Date.now(),
          parents: cachedParents,
        })
      );
    }
    if (params.inquiries) {
      localStorage.setItem(
        CACHED_ENQUIRY_CALLER_DIR_KEY,
        JSON.stringify({
          schoolName: resolvedSchoolName,
          updatedAt: Date.now(),
          enquiries: cachedEnquiries,
        })
      );
    }
  } catch {}

  const bridge = getBridge();
  if (!bridge || typeof bridge.syncSchoolCallerDirectory !== "function" || entries.length === 0) {
    return entries.length;
  }

  const privacySig = params.respectTeacherPrivacy
    ? `priv:${Array.from(hiddenTeacherPhones).sort().join(",")}`
    : "staff";
  const sig = `${resolvedSchoolName}|${privacySig}|${entries
    .map(
      (e) =>
        `${e.phone}:${e.kind || "STAFF"}:${e.name}:${e.dueAmount ?? 0}:${e.promiseDate || ""}:${e.nextCallDate || ""}:${e.solvedToday ? 1 : 0}:${e.absentToday ? 1 : 0}:${e.enquiryStage || ""}:${e.lastNote || ""}`
    )
    .join("|")}`;
  if (sig === lastSyncedDirectorySignature) {
    return entries.length;
  }

  try {
    const savedCount = bridge.syncSchoolCallerDirectory(
      JSON.stringify({
        schoolName: resolvedSchoolName,
        entries,
      })
    );
    lastSyncedDirectorySignature = sig;
    if (typeof bridge.setCallerVoiceAnnounceEnabled === "function") {
      bridge.setCallerVoiceAnnounceEnabled(isCallerVoiceAnnounceEnabled());
    }
    syncParentCallerOptionsToAndroid();
    return savedCount || entries.length;
  } catch {
    return 0;
  }
}

export function getCachedDirectoryMeta(): {
  schoolName: string;
  count: number;
  staffCount: number;
  parentCount: number;
  enquiryCount: number;
} {
  if (typeof window === "undefined") {
    return { schoolName: "", count: 0, staffCount: 0, parentCount: 0, enquiryCount: 0 };
  }
  try {
    const raw = localStorage.getItem("nst_cached_school_caller_dir_meta");
    if (!raw) {
      return { schoolName: "", count: 0, staffCount: 0, parentCount: 0, enquiryCount: 0 };
    }
    const parsed = JSON.parse(raw);
    return {
      schoolName: String(parsed?.schoolName || ""),
      count: Number(parsed?.count || 0),
      staffCount: Number(parsed?.staffCount || 0),
      parentCount: Number(parsed?.parentCount || 0),
      enquiryCount: Number(parsed?.enquiryCount || 0),
    };
  } catch {
    return { schoolName: "", count: 0, staffCount: 0, parentCount: 0, enquiryCount: 0 };
  }
}

export function getAllCachedParentCallers(): CachedParentCallerInfo[] {
  if (typeof window === "undefined") return [];
  const results: CachedParentCallerInfo[] = [];
  try {
    const raw = localStorage.getItem(CACHED_PARENT_CALLER_DIR_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.parents)) {
        results.push(...parsed.parents);
      }
    }
  } catch {}
  try {
    const rawEnq = localStorage.getItem(CACHED_ENQUIRY_CALLER_DIR_KEY);
    if (rawEnq) {
      const parsedEnq = JSON.parse(rawEnq);
      if (Array.isArray(parsedEnq?.enquiries)) {
        results.push(...parsedEnq.enquiries);
      }
    }
  } catch {}
  return results;
}

export function findCachedParentCallerByPhone(rawPhone?: string): CachedParentCallerInfo | null {
  const key = normalizePhoneLast10(rawPhone);
  if (!key) return null;
  const all = getAllCachedParentCallers();
  return (
    all.find(
      (p) =>
        p.phone === key ||
        (key.length >= 7 && (p.phone.endsWith(key) || key.endsWith(p.phone)))
    ) || null
  );
}

export function buildIncomingParentCallerSpeechText(
  info: {
    kind?: "PARENT" | "ENQUIRY";
    studentSummary?: string;
    relationLabel?: string;
    name?: string;
    dueAmount?: number;
    promiseDate?: string;
    nextCallDate?: string;
    solvedToday?: boolean;
    absentToday?: boolean;
  },
  opts?: Partial<ParentCallerIdOptions>
): string {
  const resolvedOpts = { ...getParentCallerIdOptions(), ...opts };

  if (info.kind === "ENQUIRY") {
    const summary = normalizeHindiConnectorsForSpeech(info.studentSummary);
    const caller = normalizeHindiConnectorsForSpeech(info.name || "अभिभावक") || "अभिभावक";
    return summary
      ? `नया एडमिशन इन्क्वायरी, ${summary} के लिए ${caller} कॉल कर रहे हैं।`
      : `नया एडमिशन इन्क्वायरी, ${caller} कॉल कर रहे हैं।`;
  }

  const summary = normalizeHindiConnectorsForSpeech(info.studentSummary);
  const rel = normalizeHindiConnectorsForSpeech(info.relationLabel || "पेरेंट") || "पेरेंट";
  const callerName = normalizeHindiConnectorsForSpeech(info.name || "पेरेंट") || "पेरेंट";
  const absentPrefix =
    info.absentToday && summary
      ? `ध्यान दें, आज ${summary} स्कूल में अनुपस्थित हैं। `
      : "";
  const callerPhrase = summary
    ? `${summary} के ${rel} कॉल कर रहे हैं`
    : `${callerName} कॉल कर रहे हैं`;

  const due = Number(info.dueAmount || 0);
  const dueClause = resolvedOpts.staffPrivacyMode
    ? ", फीस विवरण स्क्रीन पर देखें"
    : resolvedOpts.dueVoiceEnabled
      ? due > 0
        ? `, ${due.toLocaleString("en-IN")} रुपये फीस बाकी है`
        : ", सभी फीस जमा है"
      : "";

  const extraParts: string[] = [];
  if (resolvedOpts.scheduleVoiceEnabled && !resolvedOpts.staffPrivacyMode) {
    if (info.promiseDate) {
      extraParts.push(`प्रॉमिस तारीख ${formatShortSpokenDate(info.promiseDate)}`);
    }
    if (info.nextCallDate) {
      extraParts.push(`अगली कॉल ${formatShortSpokenDate(info.nextCallDate)}`);
    }
    if (info.solvedToday) {
      extraParts.push("आज का मामला सुलझ गया है");
    }
  }
  const extraClause = extraParts.length > 0 ? `। ${extraParts.join(", ")}` : "";
  return `${absentPrefix}${callerPhrase}${dueClause}${extraClause}।`;
}

export function buildFormalParentFeeReminderSpeech(params: {
  schoolName?: string;
  childName?: string;
  dueAmount?: number;
  promiseDate?: string;
}): string {
  const school = String(params.schoolName || "").trim() || "स्कूल";
  const child = String(params.childName || "").trim() || "आरव शर्मा";
  const amt = Math.max(0, Number(params.dueAmount ?? 2400));
  const todayYmd = getTodayLocalYmd();
  const pDate = String(params.promiseDate || "").trim();
  let datePhrase = "आज निर्धारित है";
  if (pDate && pDate !== todayYmd) {
    datePhrase = `${formatShortSpokenDate(pDate)} निर्धारित है`;
  }
  return `नमस्कार, ${school} से सूचना है। आपके बच्चे ${child} की ${amt.toLocaleString("en-IN")} रुपये फीस बाकी है। आपकी पिछली बातचीत के अनुसार फीस जमा करने की तारीख ${datePhrase}।`;
}

export function announceParentHindiReminder(params: {
  schoolName?: string;
  childName?: string;
  dueAmount?: number;
  promiseDate?: string;
  force?: boolean;
}): boolean {
  const speechText = buildFormalParentFeeReminderSpeech(params);
  return speakRawTextWithNativeOrBrowser(
    speechText,
    `parent_hindi_reminder_${Date.now()}`,
    params.force ?? true
  );
}

const recentParentAnnouncementMap = new Map<string, number>();

function cleanSpeechOutputText(raw: string): string {
  return String(raw || "")
    .replace(/₹\s*([0-9,]+)/g, "$1 रुपये")
    .replace(/Rs\.?\s*([0-9,]+)/gi, "$1 रुपये")
    .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1F018}-\u{1F0F5}\u{1F200}-\u{1F270}]/gu, " ")
    .replace(/\s*[•·—–|]+\s*/g, ", ")
    .replace(/\(\s*/g, ", ")
    .replace(/\s*\)/g, " ")
    .replace(/[*_#~`[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function speakRawTextWithNativeOrBrowser(
  speechText: string,
  dedupeKey?: string,
  force = false
): boolean {
  if (typeof window === "undefined") return false;
  if (!force && !isCallerVoiceAnnounceEnabled()) return false;
  const cleanText = cleanSpeechOutputText(speechText);
  if (!cleanText) return false;

  const dKey = dedupeKey || `caller_${Date.now()}`;
  const bridge = getBridge();
  if (bridge && typeof bridge.speakNativeIncomingCall === "function") {
    try {
      bridge.speakNativeIncomingCall(cleanText, dKey);
      return true;
    } catch {}
  }
  if (bridge && typeof bridge.speakNativeVoice === "function") {
    try {
      bridge.speakNativeVoice(cleanText, dKey);
      return true;
    } catch {}
  }

  if (!("speechSynthesis" in window)) return false;
  try {
    window.speechSynthesis.cancel();
    if (window.speechSynthesis.paused) {
      try {
        window.speechSynthesis.resume();
      } catch {}
    }
    const utter = new SpeechSynthesisUtterance(cleanText);
    utter.rate = 0.95;
    utter.pitch = 1.0;
    utter.volume = 1.0;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => (v.lang === "hi-IN" || v.lang.startsWith("hi")) && v.name.toLowerCase().includes("google")) ||
      voices.find((v) => v.lang === "hi-IN" || v.lang.startsWith("hi")) ||
      voices.find((v) => v.lang === "en-IN") ||
      voices[0];
    if (preferred) {
      utter.voice = preferred;
      utter.lang = preferred.lang;
    } else {
      utter.lang = "hi-IN";
    }
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function announceIncomingParentCall(params: {
  info: CachedParentCallerInfo;
  dedupeKey?: string;
  force?: boolean;
}): boolean {
  const opts = getParentCallerIdOptions();
  if (!params.force && (!isCallerVoiceAnnounceEnabled() || !opts.parentCallerEnabled)) {
    return false;
  }
  const phoneKey = normalizePhoneLast10(params.info.phone) || params.info.phone;
  const now = Date.now();
  if (!params.force && phoneKey) {
    const lastTs = recentParentAnnouncementMap.get(phoneKey) || 0;
    if (now - lastTs < 4000) {
      return false;
    }
    recentParentAnnouncementMap.set(phoneKey, now);
  }
  const speechText = buildIncomingParentCallerSpeechText(params.info, opts);
  return speakRawTextWithNativeOrBrowser(
    speechText,
    params.dedupeKey || `parent_call_${params.info.phone}_${now}`,
    params.force
  );
}

export function triggerTestParentCallerPreview(
  sampleOverride?: Partial<CachedParentCallerInfo>
): CachedParentCallerInfo {
  const cachedList = getAllCachedParentCallers();
  const realCandidate =
    cachedList.find((p) => p.kind !== "ENQUIRY" && p.dueAmount > 0) || cachedList[0] || null;

  const baseSample: CachedParentCallerInfo = sampleOverride?.studentSummary
    ? {
        phone: sampleOverride.phone || "9876543210",
        name: sampleOverride.name || "Ramesh Sharma ji (Father)",
        schoolName: sampleOverride.schoolName || "School",
        kind: sampleOverride.kind || "PARENT",
        studentSummary: sampleOverride.studentSummary,
        relationLabel: sampleOverride.relationLabel || "Father",
        fatherName: sampleOverride.fatherName || "Ramesh Sharma",
        primaryStudentId: sampleOverride.primaryStudentId,
        studentIds: sampleOverride.studentIds || [],
        classNames: sampleOverride.classNames || ["Class 5"],
        dueAmount: sampleOverride.dueAmount ?? 2400,
        paidAmount: sampleOverride.paidAmount ?? 4800,
        unpaidMonthsCount: sampleOverride.unpaidMonthsCount ?? 2,
        promiseDate: sampleOverride.promiseDate,
        promisedAmount: sampleOverride.promisedAmount,
        nextCallDate: sampleOverride.nextCallDate,
        solvedToday: Boolean(sampleOverride.solvedToday),
        settled: Boolean(sampleOverride.settled),
        lastCallAt: sampleOverride.lastCallAt,
        lastCallOutcome: sampleOverride.lastCallOutcome,
        lastNote: sampleOverride.lastNote,
        absentToday: Boolean(sampleOverride.absentToday),
        enquiryId: sampleOverride.enquiryId,
        enquiryStage: sampleOverride.enquiryStage,
        enquiryFollowUpDate: sampleOverride.enquiryFollowUpDate,
        enquiryVisitDate: sampleOverride.enquiryVisitDate,
        enquiryNote: sampleOverride.enquiryNote,
        counsellorName: sampleOverride.counsellorName,
        postCall: sampleOverride.postCall,
        direction: sampleOverride.direction,
        durationSec: sampleOverride.durationSec,
        callType: sampleOverride.callType,
        children: sampleOverride.children || [
          {
            id: sampleOverride.primaryStudentId || "sample_student",
            name: "Aarav Sharma",
            classLabel: "Class 5",
            dueAmount: sampleOverride.dueAmount ?? 2400,
            paidAmount: sampleOverride.paidAmount ?? 4800,
            unpaidMonthsCount: sampleOverride.unpaidMonthsCount ?? 2,
          },
        ],
        isTestSample: sampleOverride.isTestSample,
        isUnknownCaller: sampleOverride.isUnknownCaller,
      }
    : realCandidate
      ? {
          ...realCandidate,
          isTestSample: false,
          direction: sampleOverride?.direction,
          postCall: sampleOverride?.postCall,
          durationSec: sampleOverride?.durationSec,
        }
      : {
          phone: "9876500001",
          name: "Rajesh Sharma ji (Father)",
          schoolName: getCachedDirectoryMeta().schoolName || "School",
          kind: "PARENT",
          studentSummary: "Class 5 ke Aarav Sharma",
          relationLabel: "Father",
          fatherName: "Rajesh Sharma",
          studentIds: [],
          classNames: ["Class 5"],
          dueAmount: 2400,
          paidAmount: 4800,
          unpaidMonthsCount: 2,
          promiseDate: getTodayLocalYmd(),
          promisedAmount: 2400,
          nextCallDate: getTodayLocalYmd(),
          solvedToday: false,
          settled: false,
          absentToday: false,
          direction: sampleOverride?.direction,
          postCall: sampleOverride?.postCall,
          durationSec: sampleOverride?.durationSec,
          lastNote: "Parent ne salary aate hi fee dene ka promise kiya hai.",
          children: [
            {
              id: "demo_aarav",
              name: "Aarav Sharma",
              classLabel: "Class 5",
              dueAmount: 2400,
              paidAmount: 4800,
              unpaidMonthsCount: 2,
            },
          ],
          isTestSample: true,
        };

  if (baseSample.direction !== "OUTGOING" && !baseSample.isUnknownCaller) {
    announceIncomingParentCall({
      info: baseSample,
      dedupeKey: `test_parent_call_${Date.now()}`,
      force: true,
    });
  }

  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(
        new CustomEvent("nsta-test-incoming-parent-call", { detail: baseSample })
      );
    } catch {}
  }

  return baseSample;
}

const recentHandledCallVoiceMap = new Map<string, number>();

export function markCallVoiceHandled(callId?: string): void {
  const clean = String(callId || "").trim();
  if (!clean) return;
  const now = Date.now();
  recentHandledCallVoiceMap.set(clean, now);
  if (recentHandledCallVoiceMap.size > 40) {
    for (const [k, ts] of recentHandledCallVoiceMap.entries()) {
      if (now - ts > 60_000) recentHandledCallVoiceMap.delete(k);
    }
  }
}

export function wasCallVoiceRecentlyHandled(callId?: string, windowMs = 6000): boolean {
  const clean = String(callId || "").trim();
  if (!clean) return false;
  const prev = recentHandledCallVoiceMap.get(clean);
  if (!prev) return false;
  return Date.now() - prev < windowMs;
}

export function buildIncomingCallerSpeechText(params: {
  callerName: string;
  callerRole?: string;
  schoolName?: string;
  callType?: "voice" | "video" | "sim";
}): string {
  const school = String(params.schoolName || "").trim() || "स्कूल";
  const rawCaller = String(params.callerName || "").trim() || "स्कूल स्टाफ";
  const caller = normalizeHindiConnectorsForSpeech(rawCaller) || rawCaller;
  const roleClean = normalizeHindiConnectorsForSpeech(params.callerRole);
  const roleSuffix =
    roleClean &&
    !caller.toLowerCase().includes(roleClean.toLowerCase()) &&
    !rawCaller.toLowerCase().includes(String(params.callerRole || "").trim().toLowerCase())
      ? `, ${roleClean}`
      : "";

  if (params.callType === "video") {
    return `ध्यान दें, ${school} से ${caller}${roleSuffix} आपको वीडियो कॉल कर रहे हैं।`;
  }
  if (params.callType === "sim") {
    return `ध्यान दें, ${school} से ${caller}${roleSuffix} आपको कॉल कर रहे हैं।`;
  }
  return `ध्यान दें, ${school} से ${caller}${roleSuffix} आपको वॉइस कॉल कर रहे हैं।`;
}

export function announceIncomingVoiceCaller(params: {
  callerName: string;
  callerRole?: string;
  schoolName?: string;
  callType?: "voice" | "video" | "sim";
  dedupeKey?: string;
  force?: boolean;
}): boolean {
  const speechText = buildIncomingCallerSpeechText(params);
  return speakRawTextWithNativeOrBrowser(speechText, params.dedupeKey, params.force);
}

export function stopIncomingVoiceCallerSpeech(): void {
  if (typeof window === "undefined") return;
  try {
    const bridge = getBridge();
    if (bridge && typeof bridge.stopNativeVoice === "function") {
      bridge.stopNativeVoice();
    }
  } catch {}
  try {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  } catch {}
}
