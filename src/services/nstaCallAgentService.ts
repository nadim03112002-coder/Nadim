import { supabase } from "./supabaseClient";
import { sbQueryCollection, sbSetDocument } from "./supabaseDbAdapter";
import { loadSchoolSettingBlob, saveSchoolSettingBlob } from "../utils/schoolCloudSync";
import { saveFeeCallFollowUp, saveNstaMessage, generateId } from "../school-firebase";
import { uploadToCloudinary } from "./cloudinaryService";
import { authFetch } from "../utils/authFetch";
import type { School, SchoolStudent, MonthlyFee } from "../school-types";

export type NstaAgentTriggerCategory =
  | "FEE_REMINDER"
  | "ABSENT_ALERT"
  | "EXAM_NOTICE"
  | "PTM_HOLIDAY"
  | "ADMISSION_DOCS"
  | "GATE_PASS_VERIFY"
  | "CUSTOM";

export interface NstaAgentTrigger {
  id: string;
  category: NstaAgentTriggerCategory;
  title: string;
  description: string;
  scriptTemplate: string;
  language: "hi-IN" | "en-IN";
  isDefault: boolean;
  version: number;
  enabled: boolean;
  autoRecord: boolean;
  sendRecordingToAdmin: boolean;
  geminiAnalyze: boolean;
  retryOnDataOff: boolean;
  retryDelayMinutes: number;
  maxRetries: number;
  ringWaitSeconds: number;
  updatedAt: string;
}

export interface NstaAgentCallMetadata {
  agentCall: true;
  triggerId: string;
  triggerCategory: NstaAgentTriggerCategory;
  triggerTitle: string;
  scriptText: string;
  language: "hi-IN" | "en-IN";
  studentId: string;
  studentName: string;
  className?: string;
  parentPhone?: string;
  dueAmount?: number;
  autoRecord: boolean;
  sendRecordingToAdmin: boolean;
  geminiAnalyze: boolean;
  adminUserId?: string;
  schoolId?: string;
  gatePassId?: string;
  gatePassNumber?: string;
  visitorPhotoUrl?: string;
  visitorName?: string;
  visitorPhone?: string;
  visitorRelation?: string;
  visitorReason?: string;
}

export type NstaAgentQueueStatus =
  | "queued"
  | "dialing"
  | "connected"
  | "completed"
  | "retry_wait"
  | "exhausted"
  | "cancelled";

export interface NstaAgentQueueItem {
  id: string;
  schoolId: string;
  triggerId: string;
  triggerCategory: NstaAgentTriggerCategory;
  triggerTitle: string;
  scriptText: string;
  language: "hi-IN" | "en-IN";
  studentId: string;
  studentName: string;
  className?: string;
  parentPhone?: string;
  dueAmount?: number;
  autoRecord: boolean;
  sendRecordingToAdmin: boolean;
  geminiAnalyze: boolean;
  retryOnDataOff: boolean;
  retryDelayMinutes: number;
  maxRetries: number;
  ringWaitSeconds: number;
  status: NstaAgentQueueStatus;
  attempts: number;
  nextRetryAt: number | null;
  lastAttemptAt: number | null;
  lastOutcomeNote: string;
  activeCallId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NstaAgentCallReport {
  id: string;
  callId: string;
  schoolId: string;
  triggerId: string;
  triggerCategory: NstaAgentTriggerCategory;
  triggerTitle: string;
  studentId: string;
  studentName: string;
  className?: string;
  parentPhone?: string;
  scriptSpoken: string;
  recordingUrl?: string;
  recordingMimeType?: string;
  recordingDurationSec?: number;
  recorderSide: "admin" | "parent" | "none";
  status: "recorded" | "answered_no_audio" | "missed" | "offline_retry" | "offline_exhausted";
  durationSec?: number;
  aiTranscript?: string;
  aiSummary?: string;
  extractedPromiseDate?: string;
  promiseSavedToFeeLedger?: boolean;
  aiStatus?: "idle" | "analyzing" | "done" | "error";
  aiError?: string;
  createdAt: string;
}

export const LATEST_DEFAULT_TRIGGER_VERSION = 2;

export const DEFAULT_NSTA_AGENT_TRIGGERS: NstaAgentTrigger[] = [
  {
    id: "default_fee_due",
    category: "FEE_REMINDER",
    title: "Fee Due & Promise Date Call",
    description: "Pending fees ki jaankari dekar parent se payment date record karna",
    scriptTemplate:
      "Namaste, main {school_name} se bol rahi hoon. {student_name}, Class {class_name} ki ₹{due_amount} school fees pending hai. Kripya batayein ki aap fees kis tarikh tak jama kar denge? Aapka jawab record ho raha hai.",
    language: "hi-IN",
    isDefault: true,
    version: LATEST_DEFAULT_TRIGGER_VERSION,
    enabled: true,
    autoRecord: true,
    sendRecordingToAdmin: true,
    geminiAnalyze: true,
    retryOnDataOff: true,
    retryDelayMinutes: 5,
    maxRetries: 3,
    ringWaitSeconds: 22,
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "default_absent_alert",
    category: "ABSENT_ALERT",
    title: "Absent / Attendance Alert",
    description: "Student ke absent hone par parent ko inform karke kaaran record karna",
    scriptTemplate:
      "Namaste, {school_name} se soochna hai ki {student_name}, Class {class_name} aaj {date} ko school me upasthit nahi hain. Kripya batayein ki kya bacha ghar par surakshit hai aur absent hone ka kya kaaran hai?",
    language: "hi-IN",
    isDefault: true,
    version: LATEST_DEFAULT_TRIGGER_VERSION,
    enabled: true,
    autoRecord: true,
    sendRecordingToAdmin: true,
    geminiAnalyze: true,
    retryOnDataOff: true,
    retryDelayMinutes: 5,
    maxRetries: 3,
    ringWaitSeconds: 22,
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "default_exam_notice",
    category: "EXAM_NOTICE",
    title: "Exam, Admit Card & Result Update",
    description: "Pariksha date, admit card ya result announcement ke liye auto call",
    scriptTemplate:
      "Namaste, {school_name} ki taraf se mahatvapurna soochna hai. {student_name}, Class {class_name} ke aगामी exam aur admit card ki jaankari app par jari ho chuki hai. Kripya apna confirmation ya koi sawaal ho toh bol kar record karwayein.",
    language: "hi-IN",
    isDefault: true,
    version: LATEST_DEFAULT_TRIGGER_VERSION,
    enabled: true,
    autoRecord: true,
    sendRecordingToAdmin: true,
    geminiAnalyze: true,
    retryOnDataOff: true,
    retryDelayMinutes: 5,
    maxRetries: 3,
    ringWaitSeconds: 22,
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "default_ptm_holiday",
    category: "PTM_HOLIDAY",
    title: "PTM & School Holiday Notice",
    description: "Parent-Teacher Meeting ya urgent chhutti ke liye inform karna",
    scriptTemplate:
      "Namaste, {school_name} se {student_name}, Class {class_name} ke abhibhavak ko soochna hai ki {date} ko Parent Teacher Meeting aur school schedule nirdharit hai. Kripya apni upasthiti ke bare me batayein.",
    language: "hi-IN",
    isDefault: true,
    version: LATEST_DEFAULT_TRIGGER_VERSION,
    enabled: true,
    autoRecord: true,
    sendRecordingToAdmin: true,
    geminiAnalyze: false,
    retryOnDataOff: true,
    retryDelayMinutes: 5,
    maxRetries: 3,
    ringWaitSeconds: 22,
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "default_admission_docs",
    category: "ADMISSION_DOCS",
    title: "Admission & Document Pending",
    description: "TC, Aadhaar, Photo ya Re-admission documents reminder",
    scriptTemplate:
      "Namaste, {school_name} office se {student_name}, Class {class_name} ke zaroori documents aur admission verification pending hain. Kripya batayein ki aap office me documents kab tak jama kar payenge?",
    language: "hi-IN",
    isDefault: true,
    version: LATEST_DEFAULT_TRIGGER_VERSION,
    enabled: true,
    autoRecord: true,
    sendRecordingToAdmin: true,
    geminiAnalyze: true,
    retryOnDataOff: true,
    retryDelayMinutes: 5,
    maxRetries: 3,
    ringWaitSeconds: 22,
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
];

const triggersLocalKey = (schoolId: string) => `nsta_agent_triggers_${schoolId}`;
const queueLocalKey = (schoolId: string) => `nsta_agent_queue_${schoolId}`;
const reportsLocalKey = (schoolId: string) => `nsta_agent_reports_${schoolId}`;

export function mergeWithDefaultTriggers(existing: NstaAgentTrigger[]): NstaAgentTrigger[] {
  const byId = new Map<string, NstaAgentTrigger>();
  DEFAULT_NSTA_AGENT_TRIGGERS.forEach((t) => byId.set(t.id, { ...t }));
  (existing || []).forEach((item) => {
    if (!item?.id) return;
    byId.set(item.id, item);
  });
  return Array.from(byId.values());
}

export async function loadAgentTriggers(
  schoolId: string,
  forceRefresh = false
): Promise<NstaAgentTrigger[]> {
  if (!schoolId) return DEFAULT_NSTA_AGENT_TRIGGERS;
  const loaded = await loadSchoolSettingBlob<NstaAgentTrigger[]>(
    schoolId,
    "nsta_call_agent_triggers",
    triggersLocalKey(schoolId),
    DEFAULT_NSTA_AGENT_TRIGGERS,
    forceRefresh
  );
  return mergeWithDefaultTriggers(Array.isArray(loaded) ? loaded : []);
}

export async function saveAgentTriggers(
  schoolId: string,
  triggers: NstaAgentTrigger[]
): Promise<NstaAgentTrigger[]> {
  const merged = mergeWithDefaultTriggers(triggers);
  await saveSchoolSettingBlob(
    schoolId,
    "nsta_call_agent_triggers",
    triggersLocalKey(schoolId),
    merged
  );
  return merged;
}

export async function loadAgentQueue(
  schoolId: string,
  forceRefresh = false
): Promise<NstaAgentQueueItem[]> {
  if (!schoolId) return [];
  const loaded = await loadSchoolSettingBlob<NstaAgentQueueItem[]>(
    schoolId,
    "nsta_call_agent_queue",
    queueLocalKey(schoolId),
    [],
    forceRefresh
  );
  return Array.isArray(loaded) ? loaded : [];
}

export async function saveAgentQueue(
  schoolId: string,
  queue: NstaAgentQueueItem[]
): Promise<void> {
  if (!schoolId) return;
  await saveSchoolSettingBlob(
    schoolId,
    "nsta_call_agent_queue",
    queueLocalKey(schoolId),
    queue.slice(0, 300)
  );
}

export async function loadAgentCallReports(
  schoolId: string,
  forceRefresh = false
): Promise<NstaAgentCallReport[]> {
  if (!schoolId) return [];
  const [blobList, colList] = await Promise.all([
    loadSchoolSettingBlob<NstaAgentCallReport[]>(
      schoolId,
      "nsta_call_agent_reports",
      reportsLocalKey(schoolId),
      [],
      forceRefresh
    ).catch(() => [] as NstaAgentCallReport[]),
    sbQueryCollection<NstaAgentCallReport>(`schools/${schoolId}/agent_call_reports`, {
      schoolId,
    }).catch(() => [] as NstaAgentCallReport[]),
  ]);

  const map = new Map<string, NstaAgentCallReport>();
  (Array.isArray(blobList) ? blobList : []).forEach((r) => {
    if (r?.id) map.set(r.id, r);
  });
  (Array.isArray(colList) ? colList : []).forEach((r) => {
    if (r?.id) {
      const prev = map.get(r.id);
      map.set(r.id, prev ? { ...prev, ...r } : r);
    }
  });

  const sorted = Array.from(map.values())
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
    .slice(0, 200);
  try {
    localStorage.setItem(reportsLocalKey(schoolId), JSON.stringify(sorted));
  } catch {}
  return sorted;
}

export async function saveAgentCallReport(report: NstaAgentCallReport): Promise<void> {
  if (!report?.schoolId || !report?.id) return;
  await sbSetDocument(
    `schools/${report.schoolId}/agent_call_reports/${report.id}`,
    report as any,
    true,
    false
  ).catch(() => {});

  const current = await loadAgentCallReports(report.schoolId, false).catch(() => []);
  const next = [report, ...current.filter((x) => x.id !== report.id)].slice(0, 200);
  await saveSchoolSettingBlob(
    report.schoolId,
    "nsta_call_agent_reports",
    reportsLocalKey(report.schoolId),
    next
  ).catch(() => {});

  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(
        new CustomEvent("nsta-agent-report-updated", { detail: { schoolId: report.schoolId, report } })
      );
    } catch {}
  }
}

export function renderAgentScript(
  template: string,
  params: {
    school?: School | null;
    student?: SchoolStudent | null;
    dueAmount?: number;
    dateLabel?: string;
  }
): string {
  const schoolName = String(params.school?.name || "School").trim();
  const studentName = String(params.student?.name || "Student").trim();
  const className = String(params.student?.className || "General").trim();
  const parentName = String(params.student?.fatherName || params.student?.motherName || "Parent").trim();
  const dueAmt = Math.max(0, Math.round(Number(params.dueAmount ?? 0)));
  const dateStr =
    params.dateLabel ||
    new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });

  return String(template || "")
    .replace(/\{school_name\}/gi, schoolName)
    .replace(/\{student_name\}/gi, studentName)
    .replace(/\{class_name\}/gi, className)
    .replace(/\{parent_name\}/gi, parentName)
    .replace(/\{due_amount\}/gi, String(dueAmt))
    .replace(/\{date\}/gi, dateStr);
}

export function computeStudentDueAmount(
  student: SchoolStudent,
  fees: MonthlyFee[]
): number {
  const sid = String(student?.id || "").trim();
  if (!sid) return 0;
  let pending = 0;
  for (const fee of fees || []) {
    if (String(fee.studentId || "") !== sid) continue;
    const due = Number((fee as any).dueAmount ?? (fee as any).amount ?? 0);
    const paid = Number((fee as any).paidAmount ?? 0);
    const status = String(fee.status || "").toLowerCase();
    if (status === "paid" || status === "settled") continue;
    pending += Math.max(0, due - paid);
  }
  if (pending === 0 && Number((student as any).previousBalance || 0) > 0) {
    pending += Number((student as any).previousBalance || 0);
  }
  return Math.round(pending);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Audio read failed"));
    reader.readAsDataURL(blob);
  });
}

export async function analyzeRecordingWithGemini(params: {
  audioBlob?: Blob | null;
  audioUrl?: string;
  mimeType?: string;
  triggerTitle: string;
  triggerCategory: NstaAgentTriggerCategory;
  scriptSpoken: string;
  studentName: string;
  className?: string;
  dueAmount?: number;
}): Promise<{
  ok: boolean;
  transcript?: string;
  summary?: string;
  promiseDate?: string | null;
  error?: string;
}> {
  try {
    let audioBase64 = "";
    let mimeType = params.mimeType || params.audioBlob?.type || "audio/webm";
    if (params.audioBlob && params.audioBlob.size > 0) {
      if (params.audioBlob.size > 12 * 1024 * 1024) {
        return { ok: false, error: "Audio recording 12MB se badi hai." };
      }
      audioBase64 = await blobToBase64(params.audioBlob);
    }

    const res = await authFetch(
      "/api/nsta-agent/analyze-recording",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64,
          audioUrl: params.audioUrl || "",
          mimeType,
          triggerTitle: params.triggerTitle,
          triggerCategory: params.triggerCategory,
          scriptSpoken: params.scriptSpoken,
          studentName: params.studentName,
          className: params.className || "",
          dueAmount: params.dueAmount || 0,
        }),
      },
      { allowAnonymous: true }
    );

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.ok) {
      return {
        ok: false,
        error: json?.error || `Gemini server returned ${res.status}`,
      };
    }

    return {
      ok: true,
      transcript: json.transcript || "",
      summary: json.summary || "",
      promiseDate: json.promiseDate || null,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || "Gemini analysis request failed.",
    };
  }
}

/**
 * Finalizes an Agent Call recording upon hangup:
 * 1) Uploads recorded audio to Telegram/Cloudinary cloud storage
 * 2) Runs optional Gemini voice transcription & promise date extraction
 * 3) Auto-updates Fee Call Follow-Up promise date if extracted on a FEE_REMINDER
 * 4) Saves Agent Call Report + delivers an Audio Message directly into Admin's NSTA SCHOOL_DESK inbox
 * 5) Emits real-time Supabase broadcast so Admin UI refreshes instantly
 */
export async function finalizeAndSendAgentRecordingToAdmin(params: {
  schoolId: string;
  callId: string;
  agentMeta: NstaAgentCallMetadata;
  audioBlob: Blob | null;
  recordingDurationSec: number;
  callDurationSec: number;
  recorderSide: "admin" | "parent";
  wasConnected: boolean;
}): Promise<NstaAgentCallReport> {
  const reportId = `agrep_${params.callId}_${params.recorderSide}`;
  let recordingUrl = "";
  const mimeType = params.audioBlob?.type || "audio/webm";

  if (params.audioBlob && params.audioBlob.size > 400) {
    try {
      const ext = mimeType.includes("mp4") ? "m4a" : mimeType.includes("wav") ? "wav" : "webm";
      const file = new File(
        [params.audioBlob],
        `nsta_agent_${params.agentMeta.studentId}_${Date.now()}.${ext}`,
        { type: mimeType }
      );
      const uploaded = await uploadToCloudinary(file, "audio", undefined, true);
      recordingUrl = uploaded?.secure_url || uploaded?.url || "";
    } catch (err) {
      console.warn("[NstaCallAgent] Recording upload failed:", err);
    }
  }

  let aiTranscript = "";
  let aiSummary = "";
  let extractedPromiseDate = "";
  let promiseSavedToFeeLedger = false;
  let aiStatus: NstaAgentCallReport["aiStatus"] = "idle";
  let aiError = "";

  if (params.agentMeta.geminiAnalyze && params.audioBlob && params.audioBlob.size > 800) {
    aiStatus = "analyzing";
    const analysis = await analyzeRecordingWithGemini({
      audioBlob: params.audioBlob,
      audioUrl: recordingUrl,
      mimeType,
      triggerTitle: params.agentMeta.triggerTitle,
      triggerCategory: params.agentMeta.triggerCategory,
      scriptSpoken: params.agentMeta.scriptText,
      studentName: params.agentMeta.studentName,
      className: params.agentMeta.className,
      dueAmount: params.agentMeta.dueAmount,
    });
    if (analysis.ok) {
      aiStatus = "done";
      aiTranscript = analysis.transcript || "";
      aiSummary = analysis.summary || "";
      extractedPromiseDate = analysis.promiseDate || "";

      if (
        extractedPromiseDate &&
        params.agentMeta.triggerCategory === "FEE_REMINDER" &&
        params.agentMeta.studentId
      ) {
        try {
          await saveFeeCallFollowUp({
            studentId: params.agentMeta.studentId,
            schoolId: params.schoolId,
            studentName: params.agentMeta.studentName,
            className: params.agentMeta.className || "",
            parentPhone: params.agentMeta.parentPhone || "",
            dueAmount: Number(params.agentMeta.dueAmount || 0),
            promisedDate: extractedPromiseDate,
            lastCalledAt: new Date().toISOString(),
            callOutcome: "PROMISED",
            note: `NSTA Agent AI (${params.agentMeta.triggerTitle}): ${aiSummary || aiTranscript}`.slice(0, 240),
            callCount: 1,
          } as any);
          promiseSavedToFeeLedger = true;
        } catch {}
      }
    } else {
      aiStatus = "error";
      aiError = analysis.error || "";
    }
  }

  const report: NstaAgentCallReport = {
    id: reportId,
    callId: params.callId,
    schoolId: params.schoolId,
    triggerId: params.agentMeta.triggerId,
    triggerCategory: params.agentMeta.triggerCategory,
    triggerTitle: params.agentMeta.triggerTitle,
    studentId: params.agentMeta.studentId,
    studentName: params.agentMeta.studentName,
    className: params.agentMeta.className,
    parentPhone: params.agentMeta.parentPhone,
    scriptSpoken: params.agentMeta.scriptText,
    recordingUrl: recordingUrl || undefined,
    recordingMimeType: mimeType,
    recordingDurationSec: params.recordingDurationSec || params.callDurationSec || 0,
    recorderSide: recordingUrl ? params.recorderSide : "none",
    status: recordingUrl
      ? "recorded"
      : params.wasConnected
      ? "answered_no_audio"
      : "missed",
    durationSec: params.callDurationSec,
    aiTranscript: aiTranscript || undefined,
    aiSummary: aiSummary || undefined,
    extractedPromiseDate: extractedPromiseDate || undefined,
    promiseSavedToFeeLedger,
    aiStatus,
    aiError: aiError || undefined,
    createdAt: new Date().toISOString(),
  };

  await saveAgentCallReport(report);

  // Deliver audio recording bubble into Admin's NSTA SCHOOL_DESK thread for this student
  if (params.agentMeta.sendRecordingToAdmin && recordingUrl) {
    const summaryLine = aiSummary
      ? `\nAI Summary: ${aiSummary}`
      : "";
    const promiseLine = extractedPromiseDate
      ? `\nPromise Date: ${extractedPromiseDate}${promiseSavedToFeeLedger ? " (Fee Tracker updated)" : ""}`
      : "";

    await saveNstaMessage({
      id: generateId(),
      schoolId: params.schoolId,
      threadType: "SCHOOL_DESK",
      studentId: params.agentMeta.studentId,
      studentName: params.agentMeta.studentName,
      className: params.agentMeta.className,
      senderId: `agent_${params.agentMeta.triggerId}`,
      senderName: `NSTA Call Agent · ${params.agentMeta.triggerTitle}`,
      senderRole: "ADMIN",
      text: `Call Recording (${params.agentMeta.triggerTitle}) · ${params.agentMeta.studentName}${summaryLine}${promiseLine}`,
      attachmentUrl: recordingUrl,
      attachmentType: "AUDIO",
      audioDuration: report.recordingDurationSec || 1,
      fileName: `recording_${params.agentMeta.studentName.replace(/\s+/g, "_")}.webm`,
      timestamp: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      status: "sent",
    } as any).catch(() => {});
  }

  // Real-time broadcast to Admin UI
  if (supabase) {
    try {
      const ch = supabase.channel(`nsta_agent_events_${params.schoolId}`, {
        config: { broadcast: { self: true } },
      });
      ch.subscribe((st) => {
        if (st === "SUBSCRIBED") {
          void ch.send({
            type: "broadcast",
            event: "agent_report_ready",
            payload: { report },
          });
          setTimeout(() => {
            try {
              void supabase?.removeChannel(ch);
            } catch {}
          }, 900);
        }
      });
    } catch {}
  }

  return report;
}

export function subscribeToAgentReportsRealtime(
  schoolId: string,
  onReport: (report: NstaAgentCallReport) => void
): () => void {
  if (!schoolId) return () => {};

  const onLocalEvent = (ev: Event) => {
    const detail = (ev as CustomEvent)?.detail;
    if (detail?.schoolId === schoolId && detail?.report) {
      onReport(detail.report);
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("nsta-agent-report-updated", onLocalEvent);
  }

  let ch: any = null;
  if (supabase) {
    ch = supabase.channel(`nsta_agent_events_${schoolId}`, {
      config: { broadcast: { self: true } },
    });
    ch.on("broadcast", { event: "agent_report_ready" }, ({ payload }: any) => {
      if (payload?.report) {
        onReport(payload.report);
      }
    });
    ch.subscribe();
  }

  return () => {
    if (typeof window !== "undefined") {
      window.removeEventListener("nsta-agent-report-updated", onLocalEvent);
    }
    if (ch && supabase) {
      try {
        void supabase.removeChannel(ch);
      } catch {}
    }
  };
}
