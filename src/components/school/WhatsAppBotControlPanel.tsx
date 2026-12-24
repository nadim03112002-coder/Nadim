import React, { useEffect, useMemo, useState } from "react";
import {
  BellRing,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  ListChecks,
  Loader2,
  MapPin,
  Megaphone,
  MessageSquare,
  Mic,
  Phone,
  PhoneCall,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import type { School, SchoolStudent, UpiPaymentProofRecord } from "../../school-types";
import { saveUpiPaymentProof } from "../../school-firebase";
import { syncSchoolDataToWhatsAppBot } from "../../utils/whatsappBotSync";
import { loadSchoolSubcollection, saveSchoolSubdoc } from "../../utils/schoolCloudSync";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../../services/supabaseClient";

export interface WhatsAppBotLogEntry {
  id: string;
  slotId?: number;
  phone: string;
  senderName?: string;
  senderType: "PARENT" | "VISITOR" | "STAFF";
  queryType: string;
  incomingText: string;
  replyPreview: string;
  needsFollowup?: boolean;
  createdAt: string;
}

export interface WhatsAppBotLeadEntry {
  id: string;
  slotId?: number;
  phone: string;
  senderName?: string;
  details: string;
  status: "NEW" | "CONTACTED";
  createdAt: string;
}

export interface WhatsAppBotActionEntry {
  id: string;
  slotId?: number;
  type: "UPI_PAYMENT" | "LEAVE_REQUEST" | "GATE_PASS" | "COMPLAINT" | "SIR_ALERT" | string;
  status: "NEW" | "RESOLVED";
  phone: string;
  senderName?: string;
  studentId?: string;
  studentName?: string;
  classId?: string;
  className?: string;
  rollNo?: string;
  fatherName?: string;
  amount?: number;
  utrNumber?: string;
  paidTime?: string;
  paymentApp?: string;
  screenshotBase64?: string;
  leaveFromDate?: string;
  leaveToDate?: string;
  leaveReason?: string;
  summary: string;
  createdAt: string;
}

export interface WhatsAppBotFollowupEntry {
  id: string;
  slotId?: number;
  chatKey?: string;
  phone: string;
  senderName?: string;
  senderType?: "PARENT" | "VISITOR" | string;
  lastTopic?: string;
  lastInboundAt?: number;
  followupSentAt?: number;
  followupSentIso?: string;
  followupStatus: "PENDING" | "SENT" | "REPLIED" | "SKIPPED_HUMAN" | string;
  followupReplied?: boolean;
  lastReplyAt?: string;
  createdAt?: string;
}

export interface WhatsAppBotConfigRecord {
  id: string;
  schoolId?: string;
  enabled: boolean;
  replyMode: "SMART_PERSONAL_SAFE" | "ALL_INCOMING";
  autoMenuOnHi?: boolean;
  voiceNoteEnabled?: boolean;
  leadCaptureEnabled?: boolean;
  enableStaffAssistant?: boolean;
  enableAiActions?: boolean;
  autoFollowup24hEnabled?: boolean;
  aiSignatureEnabled?: boolean;
  aiSignatureText?: string;
  humanPauseMinutes: number;
  botServerUrl: string;
  botDashboardPin?: string;
  portalUrl: string;
  schoolLocationUrl?: string;
  escalationAlertPhone?: string;
  liveNotice: string;
  dailyRoutineChart?: string;
  schoolFaqKnowledge?: string;
  sirLiveStatus?: {
    mode: "AUTO" | "DRIVING" | "CLASS" | "MEETING" | "BUSY";
    customText?: string;
    untilMs?: number;
  };
  systemPrompt: string;
  ignorePhones: string[];
  staffPhones?: string[];
  syncParentDirectory: boolean;
  lastDirectorySyncAt?: string;
  syncedParentCount?: number;
  syncedNoticeCount?: number;
  slots: Record<string, { enabled: boolean; label: string; phone?: string }>;
  updatedAt?: string;
}

const MAX_WA_SLOTS = 5;
const ALL_WA_SLOT_KEYS = ["1", "2", "3", "4", "5"] as const;

const buildDefaultSlots = (primaryPhone = ""): Record<string, { enabled: boolean; label: string; phone?: string }> => ({
  "1": { enabled: true, label: "Number 1 (Nadim Sir)", phone: primaryPhone },
  "2": { enabled: true, label: "Number 2 (Bhai / Ehsan Sir)", phone: "" },
  "3": { enabled: false, label: "Number 3 (School Office)", phone: "" },
  "4": { enabled: false, label: "Number 4 (Admission Desk)", phone: "" },
  "5": { enabled: false, label: "Number 5 (Extra Staff)", phone: "" },
});

const mergeSlotsWithDefaults = (
  incoming?: Record<string, { enabled: boolean; label: string; phone?: string }> | null,
  primaryPhone = ""
) => {
  const defaults = buildDefaultSlots(primaryPhone);
  const out: Record<string, { enabled: boolean; label: string; phone?: string }> = {};
  for (const key of ALL_WA_SLOT_KEYS) {
    const inc = incoming?.[key];
    out[key] = {
      enabled: inc ? Boolean(inc.enabled) : defaults[key].enabled,
      label: inc?.label || defaults[key].label,
      phone: inc?.phone || defaults[key].phone || "",
    };
  }
  return out;
};

const normalize10 = (raw?: string | null): string => {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
};

const buildDefaultPrompt = (school: School | null): string => {
  const name = school?.name || "Life Maker Public School";
  const address = school?.address || "Affour, Nagra, Saran";
  const phone = school?.phone || "9525400122, 9835763641";
  return `Tum ${name} (${address}) ke AI WhatsApp Assistant ho.
Tumhara kaam parents aur admission ke liye poochhne wale logon ke sawalon ka vinamrata se seedha, sahi aur poora jawab dena hai (Hindi, Hinglish ya English — jis bhasha me sawaal ho).
- Classes: Nursery se Class 10 tak (CBSE pattern)
- School Contact: ${phone}
Niyam:
1. Hamesha pehle context me di gayi ASLI APP JANKARI (Attendance, Pending/Paid Fee aur Receipt No., Homework, Exam Marks/Result %, Class-wise Fee Chart, Bus Routes, Exam Timetable, Notices, Discount Policy) seedha WhatsApp message me poora likh kar batao — sirf website/portal link mat bhejna.
2. Portal link (https://lmps27.vercel.app) sirf tabhi aakhir me do jab user online admission form bharna chahe ya PDF receipt download maange (lekin usse pehle saari jankari yahin likh do).
3. Agar koi visitor pooche ki kisi class me abhi kitne bachhe hain (strength/seat), to kisi student ka private data mat batao aur KABHI ye mat likhna ki "aapka number hamare database me unknown/new visitor ke roop me darj hai" — balki vinamrata se kaho ki limited batch size hai, admissions khule hain, aur exact seat availability ke liye office (${phone}) me call ya visit karein.
4. Agar koi fee discount ya sibling (2-3 bachchon) ke concession ke baare me pooche, to context ki Discount Policy batayein aur final approval ke liye office (${phone}) me call/visit karne ko kahein.
5. Kabhi khud se nakli fee, date ya result mat banao. Greeting me kabhi "Namaste" mat bolo — hamesha samay ke hisab se "Good Morning", "Good Afternoon" ya "Good Evening" bolo.`;
};

interface Props {
  school: School | null;
  students?: SchoolStudent[];
  onOpenNstaMessenger?: () => void;
}

export const WhatsAppBotControlPanel: React.FC<Props> = ({
  school,
  students = [],
  onOpenNstaMessenger,
}) => {
  const schoolId = school?.id || "SCH-001";
  const storageKey = `school_whatsapp_bot_cfg_${schoolId}`;

  const [config, setConfig] = useState<WhatsAppBotConfigRecord>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        const doc = Array.isArray(parsed) ? parsed.find((x) => x.id === "main") || parsed[0] : parsed;
        if (doc && typeof doc === "object") return doc;
      }
    } catch {}
    return {
      id: "main",
      schoolId,
      enabled: true,
      replyMode: "SMART_PERSONAL_SAFE",
      autoMenuOnHi: true,
      voiceNoteEnabled: true,
      leadCaptureEnabled: true,
      enableStaffAssistant: true,
      enableAiActions: true,
      autoFollowup24hEnabled: true,
      aiSignatureEnabled: true,
      aiSignatureText: "✨ _Message generated by NSTA AI_",
      humanPauseMinutes: 120,
      botServerUrl: "",
      botDashboardPin: "",
      portalUrl: "https://lmps27.vercel.app",
      schoolLocationUrl: "",
      escalationAlertPhone: "",
      liveNotice: "",
      dailyRoutineChart: "",
      schoolFaqKnowledge: "",
      sirLiveStatus: { mode: "AUTO", customText: "", untilMs: 0 },
      systemPrompt: buildDefaultPrompt(school),
      ignorePhones: [],
      staffPhones: [],
      syncParentDirectory: true,
      slots: buildDefaultSlots(school?.phone || ""),
    };
  });

  const [ignoreInput, setIgnoreInput] = useState(() => (config.ignorePhones || []).join(", "));
  const [staffInput, setStaffInput] = useState(() => (config.staffPhones || []).join(", "));
  const [showExtraSlots, setShowExtraSlots] = useState(() =>
    Boolean(config.slots?.["3"]?.enabled || config.slots?.["4"]?.enabled || config.slots?.["5"]?.enabled)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncingParents, setIsSyncingParents] = useState(false);
  const [isCheckingLive, setIsCheckingLive] = useState(false);
  const [isRefreshingInsights, setIsRefreshingInsights] = useState(false);
  const [liveServerStatus, setLiveServerStatus] = useState<any>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [chatLogs, setChatLogs] = useState<WhatsAppBotLogEntry[]>([]);
  const [admissionLeads, setAdmissionLeads] = useState<WhatsAppBotLeadEntry[]>([]);
  const [botActions, setBotActions] = useState<WhatsAppBotActionEntry[]>([]);
  const [botFollowups, setBotFollowups] = useState<WhatsAppBotFollowupEntry[]>([]);
  const [importingActionId, setImportingActionId] = useState<string | null>(null);
  const [activeInsightTab, setActiveInsightTab] = useState<"leads" | "actions" | "followups" | "logs">("leads");

  const loadLogsAndLeads = async (sid: string, forceRefresh = false) => {
    setIsRefreshingInsights(true);
    try {
      const [logsDocs, leadsDocs, actionsDocs, followupsDocs] = await Promise.all([
        loadSchoolSubcollection<any>(sid, "whatsapp_bot_logs", `school_whatsapp_bot_logs_${sid}`, forceRefresh).catch(() => []),
        loadSchoolSubcollection<any>(sid, "whatsapp_bot_leads", `school_whatsapp_bot_leads_${sid}`, forceRefresh).catch(() => []),
        loadSchoolSubcollection<any>(sid, "whatsapp_bot_actions", `school_whatsapp_bot_actions_${sid}`, forceRefresh).catch(() => []),
        loadSchoolSubcollection<any>(sid, "whatsapp_bot_followups", `school_whatsapp_bot_followups_${sid}`, forceRefresh).catch(() => []),
      ]);
      const logsMain = Array.isArray(logsDocs) ? logsDocs.find((d) => d.id === "main") || logsDocs[0] : null;
      const leadsMain = Array.isArray(leadsDocs) ? leadsDocs.find((d) => d.id === "main") || leadsDocs[0] : null;
      const actionsMain = Array.isArray(actionsDocs) ? actionsDocs.find((d) => d.id === "main") || actionsDocs[0] : null;
      const followupsMain = Array.isArray(followupsDocs) ? followupsDocs.find((d) => d.id === "main") || followupsDocs[0] : null;
      if (Array.isArray(logsMain?.logs)) setChatLogs(logsMain.logs);
      if (Array.isArray(leadsMain?.leads)) setAdmissionLeads(leadsMain.leads);
      if (Array.isArray(actionsMain?.actions)) setBotActions(actionsMain.actions);
      if (Array.isArray(followupsMain?.followups)) setBotFollowups(followupsMain.followups);
    } catch {} finally {
      setIsRefreshingInsights(false);
    }
  };

  useEffect(() => {
    if (!school?.id) return;
    let active = true;
    loadSchoolSubcollection<WhatsAppBotConfigRecord>(school.id, "whatsapp_bot_config", storageKey, true)
      .then((docs) => {
        if (!active || !Array.isArray(docs) || docs.length === 0) return;
        const main = docs.find((d) => d.id === "main") || docs[0];
        if (main) {
          const mergedSlots = mergeSlotsWithDefaults(main.slots, school?.phone || "");
          setConfig((prev) => ({
            ...prev,
            ...main,
            slots: mergedSlots,
            dailyRoutineChart: main.dailyRoutineChart ?? prev.dailyRoutineChart ?? "",
            schoolFaqKnowledge: main.schoolFaqKnowledge ?? prev.schoolFaqKnowledge ?? "",
            escalationAlertPhone: main.escalationAlertPhone ?? prev.escalationAlertPhone ?? "",
            schoolLocationUrl: main.schoolLocationUrl ?? prev.schoolLocationUrl ?? "",
            aiSignatureText: main.aiSignatureText || prev.aiSignatureText || "✨ _Message generated by NSTA AI_",
            sirLiveStatus: main.sirLiveStatus || prev.sirLiveStatus || { mode: "AUTO", customText: "", untilMs: 0 },
            autoMenuOnHi: main.autoMenuOnHi !== false,
            voiceNoteEnabled: main.voiceNoteEnabled !== false,
            leadCaptureEnabled: main.leadCaptureEnabled !== false,
            enableStaffAssistant: main.enableStaffAssistant !== false,
            enableAiActions: main.enableAiActions !== false,
            autoFollowup24hEnabled: main.autoFollowup24hEnabled !== false,
            aiSignatureEnabled: main.aiSignatureEnabled !== false,
          }));
          if (mergedSlots["3"]?.enabled || mergedSlots["4"]?.enabled || mergedSlots["5"]?.enabled) {
            setShowExtraSlots(true);
          }
          setIgnoreInput((main.ignorePhones || []).join(", "));
          setStaffInput((main.staffPhones || []).join(", "));
        }
      })
      .catch(() => {});
    void loadLogsAndLeads(school.id, true);
    return () => {
      active = false;
    };
  }, [school?.id, storageKey]);

  // Automatically sync App data once if directory is currently empty & students are loaded
  useEffect(() => {
    if (!school?.id || students.length === 0) return;
    if ((config.syncedParentCount || 0) > 0 && config.lastDirectorySyncAt) {
      const ageMs = Date.now() - new Date(config.lastDirectorySyncAt).getTime();
      if (Number.isFinite(ageMs) && ageMs < 15 * 60 * 1000) return;
    }
    const t = setTimeout(() => {
      void handleSyncParentDirectory(true);
    }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [school?.id, students.length]);

  const cleanBotUrl = useMemo(() => String(config.botServerUrl || "").trim().replace(/\/+$/, ""), [config.botServerUrl]);

  const parentStats = useMemo(() => {
    const phones = new Set<string>();
    for (const s of students) {
      const candidates = [
        s.phone,
        (s as any).whatsappNo,
        (s as any).parentPhone,
        (s as any).mobile,
        (s as any).fatherWhatsapp,
        (s as any).motherPhone,
        (s as any).emergencyPhone,
      ];
      for (const c of candidates) {
        const p10 = normalize10(c);
        if (p10.length === 10) phones.add(p10);
      }
    }
    return { uniquePhones: phones.size, totalStudents: students.length };
  }, [students]);

  const handleSaveConfig = async (overrideCfg?: WhatsAppBotConfigRecord) => {
    setIsSaving(true);
    try {
      const parsedIgnores = ignoreInput
        .split(/[\s,;]+/)
        .map((s) => normalize10(s))
        .filter((s) => s.length === 10);

      const parsedStaff = staffInput
        .split(/[\s,;]+/)
        .map((s) => normalize10(s))
        .filter((s) => s.length === 10);

      const nextCfg: WhatsAppBotConfigRecord = {
        ...(overrideCfg || config),
        id: "main",
        schoolId,
        escalationAlertPhone: normalize10((overrideCfg || config).escalationAlertPhone) || "",
        schoolLocationUrl: String((overrideCfg || config).schoolLocationUrl || "").trim(),
        aiSignatureText:
          String((overrideCfg || config).aiSignatureText || "").trim() || "✨ _Message generated by NSTA AI_",
        ignorePhones: Array.from(new Set(parsedIgnores)),
        staffPhones: Array.from(new Set(parsedStaff)),
        updatedAt: new Date().toISOString(),
      };
      setConfig(nextCfg);
      try {
        localStorage.setItem(storageKey, JSON.stringify([nextCfg]));
      } catch {}
      await saveSchoolSubdoc(school?.id, "whatsapp_bot_config", nextCfg);
      toast.success("✅ WhatsApp AI Bot सेटिंग्स क्लाउड पर सेव हो गईं (45 सेकंड में लाइव बोट अपडेट हो जाएगा)!");
    } catch {
      toast.error("सेटिंग्स सेव करने में त्रुटि आई।");
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateLeadStatus = async (leadId: string, nextStatus: "CONTACTED" | "DELETE") => {
    if (!school?.id) return;
    const nextLeads =
      nextStatus === "DELETE"
        ? admissionLeads.filter((l) => l.id !== leadId)
        : admissionLeads.map((l) => (l.id === leadId ? { ...l, status: nextStatus } : l));
    setAdmissionLeads(nextLeads);
    try {
      await saveSchoolSubdoc(school.id, "whatsapp_bot_leads", {
        id: "main",
        schoolId: school.id,
        leads: nextLeads,
        updatedAt: new Date().toISOString(),
      });
      toast.success(nextStatus === "DELETE" ? "Lead हटाया गया" : "Lead को Contacted मार्क किया गया ✓");
    } catch {
      toast.error("Lead अपडेट करने में त्रुटि आई।");
    }
  };

  const handleUpdateActionStatus = async (actionId: string, nextStatus: "RESOLVED" | "DELETE") => {
    if (!school?.id) return;
    const nextActions =
      nextStatus === "DELETE"
        ? botActions.filter((a) => a.id !== actionId)
        : botActions.map((a) => (a.id === actionId ? { ...a, status: nextStatus } : a));
    setBotActions(nextActions);
    try {
      await saveSchoolSubdoc(school.id, "whatsapp_bot_actions", {
        id: "main",
        schoolId: school.id,
        actions: nextActions,
        updatedAt: new Date().toISOString(),
      });
      toast.success(nextStatus === "DELETE" ? "Action हटाया गया" : "Action को Resolved मार्क किया गया ✓");
    } catch {
      toast.error("Action अपडेट करने में त्रुटि आई।");
    }
  };

  const handleSendUpiToPendingQueue = async (action: WhatsAppBotActionEntry) => {
    if (!school?.id) return;
    const cleanUtr = String(action.utrNumber || "").replace(/[^a-zA-Z0-9]/g, "");
    if (cleanUtr.length < 6 && !action.screenshotBase64) {
      toast.error("इस UPI प्रविष्टि में न तो 6+ अंकों का UTR है और न ही Screenshot उपलब्ध है।");
      return;
    }
    setImportingActionId(action.id);
    try {
      const now = new Date();
      const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const monthLabel = now.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
      const proof: UpiPaymentProofRecord = {
        id: `wa_upi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        schoolId: school.id,
        studentId: action.studentId || `wa_${action.phone || "parent"}`,
        studentName: action.studentName || action.senderName || "WhatsApp Parent",
        fatherName: action.fatherName || action.senderName || "",
        classId: action.classId || "",
        className: action.className || "",
        rollNo: action.rollNo || "",
        phone: action.phone || "",
        month: monthKey,
        monthLabel,
        amount: Number(action.amount || 0),
        paidTime: action.paidTime || now.toLocaleString("en-IN"),
        utrNumber: cleanUtr || `WA${Date.now().toString().slice(-8)}`,
        screenshotUrl: action.screenshotBase64 || "",
        note: `WhatsApp Bot (${action.paymentApp || "UPI"}): ${action.summary}`,
        status: "PENDING",
        submittedAt: now.toISOString(),
      };
      await saveUpiPaymentProof(proof);
      await handleUpdateActionStatus(action.id, "RESOLVED");
      toast.success("✅ Payment Proof 'Fees → Pending UPI Approvals' में भेज दिया गया! अब आप वहाँ से Approve कर सकते हैं।");
    } catch (err: any) {
      toast.error(err?.message || "Pending UPI में भेजने में त्रुटि आई।");
    } finally {
      setImportingActionId(null);
    }
  };

  const handleSyncParentDirectory = async (silent = false) => {
    if (!school?.id) {
      if (!silent) toast.error("School ID उपलब्ध नहीं है।");
      return;
    }
    setIsSyncingParents(true);
    try {
      const result = await syncSchoolDataToWhatsAppBot(school, students);
      const updatedCfg: WhatsAppBotConfigRecord = {
        ...config,
        lastDirectorySyncAt: result.syncedAt,
        syncedParentCount: result.parentCount,
        syncedNoticeCount: result.noticeCount,
      };
      setConfig(updatedCfg);
      try {
        localStorage.setItem(storageKey, JSON.stringify([updatedCfg]));
      } catch {}
      await saveSchoolSubdoc(school.id, "whatsapp_bot_config", {
        ...updatedCfg,
        id: "main",
        schoolId,
        updatedAt: result.syncedAt,
      });
      if (!silent) {
        toast.success(
          `✅ ${result.parentCount} Parents (Attendance, Fees, Receipts, Homework, Exam Results), ${result.feeChartCount} Class Fees, ${result.busRouteCount} Bus Routes व ${result.noticeCount} नोटिस सिंक हो गए!`
        );
      }
    } catch {
      if (!silent) toast.error("Live App Data सिंक नहीं हो सका।");
    } finally {
      setIsSyncingParents(false);
    }
  };

  const handleCheckBotStatus = async () => {
    if (!cleanBotUrl) {
      toast.error("कृपया पहले अपना Hosted Bot Server URL (Render/Koyeb URL) भरें।");
      return;
    }
    setIsCheckingLive(true);
    try {
      const res = await fetch(`${cleanBotUrl}/`, { method: "GET" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setLiveServerStatus(json);
      toast.success("✓ Bot Server ऑनलाइन है!");
    } catch {
      setLiveServerStatus(null);
      toast.error("Bot Server से कनेक्ट नहीं हो सका। सुनिश्चित करें कि Render/Koyeb URL सही है और चालू है।");
    } finally {
      setIsCheckingLive(false);
    }
  };

  const copyValue = (key: string, value: string) => {
    try {
      navigator.clipboard?.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
      toast.success(`${key} कॉपी हो गया!`);
    } catch {}
  };

  const pinQuery = config.botDashboardPin ? `?pin=${encodeURIComponent(config.botDashboardPin)}` : "";

  return (
    <div className="space-y-4">
      {/* Top Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-black text-white flex items-center gap-2 flex-wrap">
              <span>Up to 5-Number Smart WhatsApp AI Assistant (Gemini + Routine)</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                  config.enabled
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    : "bg-slate-800 text-slate-400 border-slate-700"
                }`}
              >
                {config.enabled ? "ACTIVE" : "PAUSED"}
              </span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              यह AI Bot आपके <strong className="text-slate-200">अधिकतम 5 WhatsApp नंबरों</strong> पर आने वाले संदेशों का अपने आप जवाब देगा।{" "}
              <strong className="text-amber-300">Bulk Messages हमेशा NSTA Messenger से ही जाएंगे</strong> (0% WhatsApp Ban Risk).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenNstaMessenger && (
            <button
              type="button"
              onClick={onOpenNstaMessenger}
              className="px-3.5 py-2 rounded-xl bg-indigo-600/90 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>NSTA Messenger (Bulk)</span>
            </button>
          )}
          <a
            href="/api/download-whatsapp-bot-zip"
            download="lmps-whatsapp-bot.zip"
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow-lg shadow-emerald-600/20"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Bot Code ZIP डाउनलोड करें</span>
          </a>
        </div>
      </div>

      <div className="p-3 rounded-xl bg-amber-950/35 border border-amber-500/35 text-[11px] text-amber-200 leading-relaxed">
        <strong>💡 WhatsApp Business Tip (v3.0.1):</strong> अगर आप <strong>WhatsApp Business</strong> नंबर लिंक कर रहे हैं, तो अपने फोन के WhatsApp Business → Business Tools में जाकर <em>Away Message (&quot;We&apos;re unavailable right now&quot;)</em> और <em>Greeting Message</em> बंद रखें ताकि Visitor को दोहरे मैसेज न जाएँ। नया <strong>Bot v3.0.1</strong> हर AI रिप्लाई के नीचे <em>Message generated by NSTA AI</em> टैग, Safe 24h Auto Follow-Up (दिन 9:30 AM – 7:30 PM, max 1 बार) और Step-by-Step Verification को अपने-आप संभालता है।
      </div>

      {/* Master Toggle & Bot URL Connection */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Up to 5 Number Slots Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-sky-400" />
              <h4 className="text-sm font-black text-white">WhatsApp Number कनेक्शन (Max {MAX_WA_SLOTS})</h4>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-500"
              />
              <span>Master AI Reply चालू</span>
            </label>
          </div>

          <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-0.5">
            {(showExtraSlots ? ALL_WA_SLOT_KEYS : (["1", "2"] as const)).map((slotKey) => {
              const slot = config.slots?.[slotKey] || { enabled: false, label: `Number ${slotKey}`, phone: "" };
              const liveSlot = liveServerStatus?.slots?.[slotKey];
              return (
                <div
                  key={slotKey}
                  className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-sky-300 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" />
                      <span>WhatsApp Slot #{slotKey}</span>
                      {liveSlot?.status && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            liveSlot.status === "CONNECTED"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {liveSlot.status}
                        </span>
                      )}
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={slot.enabled}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            slots: {
                              ...config.slots,
                              [slotKey]: { ...slot, enabled: e.target.checked },
                            },
                          })
                        }
                        className="accent-emerald-500"
                      />
                      <span>Active</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <input
                      type="text"
                      value={slot.label}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          slots: {
                            ...config.slots,
                            [slotKey]: { ...slot, label: e.target.value },
                          },
                        })
                      }
                      placeholder={`नाम (जैसे: Sir ${slotKey})`}
                      className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white"
                    />
                    <input
                      type="tel"
                      value={slot.phone || ""}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          slots: {
                            ...config.slots,
                            [slotKey]: { ...slot, phone: e.target.value },
                          },
                        })
                      }
                      placeholder="10-अंकीय WhatsApp नंबर"
                      className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white"
                    />
                  </div>

                  {cleanBotUrl && (
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-400">
                        {liveSlot?.phone
                          ? `Connected: +91 ${liveSlot.phone} (${liveSlot.repliedCount || 0} replies)`
                          : "QR / 8-Digit Code से जोड़ने के लिए दाईं ओर क्लिक करें"}
                      </span>
                      <a
                        href={`${cleanBotUrl}/qr/${slotKey}${pinQuery}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <QrCode className="w-3 h-3" />
                        <span>QR #{slotKey} स्कैन करें</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowExtraSlots((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/30 text-sky-300 text-[11px] font-bold cursor-pointer"
            >
              {showExtraSlots ? "▲ Slot 3–5 छुपाएँ" : "+ Slot 3, 4, 5 जोड़ें (Max 5 WhatsApp)"}
            </button>
            <span className="text-[10px] text-slate-400">
              Free Render (512MB) पर 2–4 active रखें; 5 के लिए unused slots Active बंद रखें।
            </span>
          </div>

          {/* Hosted Server URL + Live Check */}
          <div className="space-y-2 pt-1 text-xs">
            <label className="block font-bold text-slate-300">Hosted Bot Server URL (Render / Koyeb)</label>
            <div className="flex gap-2">
              <input
                type="url"
                value={config.botServerUrl}
                onChange={(e) => setConfig({ ...config, botServerUrl: e.target.value })}
                placeholder="https://lmps-whatsapp-bot.onrender.com"
                className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <button
                type="button"
                onClick={handleCheckBotStatus}
                disabled={isCheckingLive}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {isCheckingLive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                <span>Status</span>
              </button>
            </div>
            {cleanBotUrl && (
              <a
                href={`${cleanBotUrl}/qr${pinQuery}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-400 hover:underline pt-0.5"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>सभी Slots (1–5) का Combined QR पेज खोलें →</span>
              </a>
            )}
          </div>
        </div>

        {/* Smart Personal Protection + Parent Lookup */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <h4 className="text-sm font-black text-white">Personal Number Safety &amp; Parent Auto-Detect</h4>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-300 mb-1">Auto-Reply व्यवहार (Reply Mode)</label>
              <select
                value={config.replyMode}
                onChange={(e) => setConfig({ ...config, replyMode: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
              >
                <option value="SMART_PERSONAL_SAFE">
                  Smart Personal-Safe (Recommended: अज्ञात नंबर + केवल स्कूल सवालों पर जवाब)
                </option>
                <option value="ALL_INCOMING">
                  All Incoming (Dedicated Office SIM: हर आने वाले मैसेज पर जवाब)
                </option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <p className="font-bold text-slate-200">Hi / Hello Option Menu (1–5)</p>
                  <p className="text-[10px] text-slate-400">5️⃣ चुनने पर Bot शांत हो जाएगा (#on से फिर चालू)</p>
                </div>
                <input
                  type="checkbox"
                  checked={config.autoMenuOnHi !== false}
                  onChange={(e) => setConfig({ ...config, autoMenuOnHi: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500 shrink-0"
                />
              </label>

              <label className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <p className="font-bold text-slate-200 flex items-center gap-1">
                    <Mic className="w-3.5 h-3.5 text-amber-400" />
                    <span>Voice Note Reply (Hindi/Bhojpuri)</span>
                  </p>
                  <p className="text-[10px] text-slate-400">Gemini ऑडियो सुनकर खुद जवाब देगा</p>
                </div>
                <input
                  type="checkbox"
                  checked={config.voiceNoteEnabled !== false}
                  onChange={(e) => setConfig({ ...config, voiceNoteEnabled: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500 shrink-0"
                />
              </label>

              <label className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <p className="font-bold text-slate-200 flex items-center gap-1">
                    <UserPlus className="w-3.5 h-3.5 text-sky-400" />
                    <span>Admission Lead Capture</span>
                  </p>
                  <p className="text-[10px] text-slate-400">Visitor 1️⃣ के बाद नाम/क्लास/गाँव सेव करे</p>
                </div>
                <input
                  type="checkbox"
                  checked={config.leadCaptureEnabled !== false}
                  onChange={(e) => setConfig({ ...config, leadCaptureEnabled: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500 shrink-0"
                />
              </label>

              <label className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <p className="font-bold text-slate-200">Principal / Staff Assistant Mode</p>
                  <p className="text-[10px] text-slate-400">&quot;Class 8 attendance&quot; / &quot;Today fee&quot; रिपोर्ट</p>
                </div>
                <input
                  type="checkbox"
                  checked={config.enableStaffAssistant !== false}
                  onChange={(e) => setConfig({ ...config, enableStaffAssistant: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500 shrink-0"
                />
              </label>

              <label className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <p className="font-bold text-slate-200 flex items-center gap-1">
                    <BellRing className="w-3.5 h-3.5 text-emerald-400" />
                    <span>2-Way AI Actions (Leave / UPI OCR)</span>
                  </p>
                  <p className="text-[10px] text-slate-400">Payment Screenshot पढ़ें, Leave सेव व Sir Alert भेजें</p>
                </div>
                <input
                  type="checkbox"
                  checked={config.enableAiActions !== false}
                  onChange={(e) => setConfig({ ...config, enableAiActions: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500 shrink-0"
                />
              </label>

              <label className="p-2.5 rounded-xl bg-slate-950 border border-emerald-500/35 flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <p className="font-bold text-emerald-300 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-emerald-400" />
                    <span>24h Safe Auto Follow-Up</span>
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Anti-Ban: केवल inbound chats, 9:30 AM–7:30 PM, max 1 बार
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={config.autoFollowup24hEnabled !== false}
                  onChange={(e) => setConfig({ ...config, autoFollowup24hEnabled: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500 shrink-0"
                />
              </label>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-sky-500/35 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-sky-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>Auto-Reply Footer Branding (NSTA AI Tag)</span>
                  </p>
                  <p className="text-[10px] text-slate-400">
                    हर बॉट रिप्लाई और 24h फॉलो-अप के नीचे अपने-आप जुड़कर जाएगा
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={config.aiSignatureEnabled !== false}
                  onChange={(e) => setConfig({ ...config, aiSignatureEnabled: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500 shrink-0 cursor-pointer"
                />
              </div>
              {config.aiSignatureEnabled !== false && (
                <input
                  type="text"
                  value={config.aiSignatureText ?? "✨ _Message generated by NSTA AI_"}
                  onChange={(e) => setConfig({ ...config, aiSignatureText: e.target.value })}
                  placeholder="✨ _Message generated by NSTA AI_"
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-[11px]"
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Human Takeover Auto-Pause</label>
                <select
                  value={config.humanPauseMinutes}
                  onChange={(e) => setConfig({ ...config, humanPauseMinutes: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                >
                  <option value={30}>30 मिनट (हाथ से रिप्लाई करने पर)</option>
                  <option value={120}>2 घंटे (चैट में #on लिखें = तुरंत चालू)</option>
                  <option value={360}>6 घंटे</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Online Portal Link</label>
                <input
                  type="url"
                  value={config.portalUrl}
                  onChange={(e) => setConfig({ ...config, portalUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-emerald-300 mb-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>School Google Maps Location Link</span>
                </label>
                <input
                  type="url"
                  value={config.schoolLocationUrl || ""}
                  onChange={(e) => setConfig({ ...config, schoolLocationUrl: e.target.value })}
                  placeholder="https://maps.google.com/?q=Life+Maker+Public+School"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-amber-300 mb-1 flex items-center gap-1">
                  <BellRing className="w-3.5 h-3.5" />
                  <span>Sir / Admin Alert Phone (UPI / Leave Alerts)</span>
                </label>
                <input
                  type="tel"
                  value={config.escalationAlertPhone || ""}
                  onChange={(e) => setConfig({ ...config, escalationAlertPhone: e.target.value })}
                  placeholder="10-अंकीय Alert नंबर (जैसे: 9525400122)"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  Family / Friend Ignore List (Bot कभी नहीं बोलेगा)
                </label>
                <input
                  type="text"
                  value={ignoreInput}
                  onChange={(e) => setIgnoreInput(e.target.value)}
                  placeholder="जैसे: 9876543210, 9123456789"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-amber-300 mb-1">
                  Principal / Director / Staff Report Whitelist
                </label>
                <input
                  type="text"
                  value={staffInput}
                  onChange={(e) => setStaffInput(e.target.value)}
                  placeholder="जैसे: 9525400122, 9835763641"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            </div>

            {/* Registered Parent + Live App Sync Box */}
            <div className="p-3.5 rounded-xl bg-indigo-950/35 border border-indigo-500/35 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-indigo-200 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-indigo-400" />
                  <span>Live App Data &amp; Parent Auto-Detect</span>
                </span>
                <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-200 text-[10px] font-bold">
                  {parentStats.uniquePhones} Parents ({parentStats.totalStudents} Students)
                </span>
              </div>
              <p className="text-[11px] text-slate-300">
                सिंक करने पर Bot को <strong>अभिभावकों के नंबर, आज की Attendance, Pending Fee, Homework और Notice Board</strong> की लाइव जानकारी मिल जाएगी। अज्ञात व्यक्ति को केवल पब्लिक एडमिशन जानकारी मिलेगी।
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[10px] text-slate-400">
                  {config.lastDirectorySyncAt
                    ? `अंतिम सिंक: ${config.syncedParentCount || 0} Parents, ${config.syncedNoticeCount ?? 0} Notices (${new Date(
                        config.lastDirectorySyncAt
                      ).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })})`
                    : "अभी सिंक नहीं हुआ है"}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSyncParentDirectory(false)}
                  disabled={isSyncingParents}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-black text-[11px] flex items-center gap-1.5 cursor-pointer"
                >
                  {isSyncingParents ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Sync Live App Data &amp; Parent List</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sir Live Status & Daily Life Routine Chart */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h4 className="text-sm font-black text-white">
              Sir Live Status &amp; Daily Life Routine Chart (AI इसे देखकर जवाब देगा)
            </h4>
            <p className="text-[11px] text-slate-400 mt-0.5">
              WhatsApp से भी बदल सकते हैं: <code className="text-emerald-300">#routine ...</code>,{" "}
              <code className="text-amber-300">#drive</code>, <code className="text-sky-300">#class</code>,{" "}
              <code className="text-rose-300">#busy 30</code>, <code className="text-emerald-400">#free</code>,{" "}
              <code className="text-slate-300">#mychart</code>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { mode: "AUTO", label: "🟢 Auto / Free", cls: "bg-emerald-600/20 text-emerald-300 border-emerald-500/40" },
                { mode: "CLASS", label: "🏫 Class Me", cls: "bg-sky-600/20 text-sky-300 border-sky-500/40" },
                { mode: "DRIVING", label: "🚗 Driving", cls: "bg-amber-600/20 text-amber-300 border-amber-500/40" },
                { mode: "MEETING", label: "🤝 Meeting / Busy", cls: "bg-rose-600/20 text-rose-300 border-rose-500/40" },
              ] as const
            ).map((btn) => {
              const active = (config.sirLiveStatus?.mode || "AUTO") === btn.mode;
              return (
                <button
                  key={btn.mode}
                  type="button"
                  onClick={() => {
                    const nextStatus = {
                      mode: btn.mode,
                      customText: "",
                      untilMs: btn.mode === "AUTO" ? 0 : Date.now() + 60 * 60 * 1000,
                    };
                    const nextCfg = { ...config, sirLiveStatus: nextStatus };
                    void handleSaveConfig(nextCfg);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer transition ${
                    active ? `${btn.cls} ring-2 ring-white/40` : "bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block font-bold text-slate-300 mb-1">
            आपका Daily Life Routine Chart (AI अभी का India Time देखकर यही बताएगा)
          </label>
          <textarea
            rows={4}
            value={config.dailyRoutineChart || ""}
            onChange={(e) => setConfig({ ...config, dailyRoutineChart: e.target.value })}
            placeholder={`उदाहरण:\n7:00-8:00 AM: Ready & Walk\n8:00-8:30 AM: School ke liye Driving\n8:30-10:30 AM: Office & Assembly\n10:30-1:00 PM: Class 8 & 9 Teaching\n2:00-2:30 PM: Ghar Driving\n4:00-8:00 PM: Free / Call Back`}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white leading-relaxed"
          />
        </div>
      </div>

      {/* Live Notice & AI System Prompt */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h4 className="text-sm font-black text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>Live Notice &amp; AI Prompt (बोट को सिखाएँ)</span>
          </h4>
          <button
            type="button"
            onClick={() => handleSaveConfig()}
            disabled={isSaving}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 shadow cursor-pointer"
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>सेटिंग्स Save &amp; Publish करें</span>
          </button>
        </div>

        <div>
          <label className="block font-bold text-amber-300 mb-1 flex items-center gap-1.5">
            <Megaphone className="w-3.5 h-3.5" />
            <span>आज का विशेष नोटिस (Live Notice — Bot इसे प्राथमिकता से बताएगा)</span>
          </label>
          <input
            type="text"
            value={config.liveNotice}
            onChange={(e) => setConfig({ ...config, liveNotice: e.target.value })}
            placeholder="जैसे: कल बारिश के कारण स्कूल बंद रहेगा, या एडमिशन फॉर्म 30 मार्च तक खुले हैं..."
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="block font-bold text-sky-300 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              <span>School FAQ Knowledge Base (Timings, Admission Documents, Uniform, Books &amp; Rules)</span>
            </label>
            <button
              type="button"
              onClick={() =>
                setConfig((prev) => ({
                  ...prev,
                  schoolFaqKnowledge:
                    prev.schoolFaqKnowledge?.trim() ||
                    `School Timing (Summer): 7:30 AM se 1:00 PM\nSchool Timing (Winter): 8:30 AM se 2:15 PM\nAdmission Documents: Aadhar Card (Child & Parents), Birth Certificate, 2 Passport Photos, Pichhle school ki TC / Marksheet\nUniform: School ke office ya authorized shop par uplabdh hai (Mon-Tue, Thu-Fri Regular; Wed-Sat House/PT Dress)\nAge Criteria: Nursery ke liye 3+ saal\nHostel / Coaching: Morning + Evening extra doubt class uplabdh hai`,
                }))
              }
              className="px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 font-bold text-[10px] cursor-pointer"
            >
              Sample FAQ Template भरें
            </button>
          </div>
          <textarea
            rows={4}
            value={config.schoolFaqKnowledge || ""}
            onChange={(e) => setConfig({ ...config, schoolFaqKnowledge: e.target.value })}
            placeholder="स्कूल का समय, एडमिशन डॉक्यूमेंट (आधार, जन्म प्रमाण पत्र, TC), ड्रेस कोड, बुक सेट आदि लिखें — AI इसी से जवाब देगा..."
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white leading-relaxed"
          />
        </div>

        <div>
          <label className="block font-bold text-slate-300 mb-1">स्कूल AI निर्देश (System Prompt)</label>
          <textarea
            rows={5}
            value={config.systemPrompt}
            onChange={(e) => setConfig({ ...config, systemPrompt: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white leading-relaxed"
          />
        </div>
      </div>

      {/* Live Admission Leads, AI Actions, 24h Follow-Ups & Chat Logs */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-sky-400" />
            <h4 className="text-sm font-black text-white">WhatsApp Leads, AI Actions, 24h Follow-Ups &amp; Logs</h4>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveInsightTab("leads")}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                activeInsightTab === "leads"
                  ? "bg-sky-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              Leads ({admissionLeads.filter((l) => l.status !== "CONTACTED").length} New)
            </button>
            <button
              type="button"
              onClick={() => setActiveInsightTab("actions")}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                activeInsightTab === "actions"
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              AI Actions &amp; UPI ({botActions.filter((a) => a.status !== "RESOLVED").length} New)
            </button>
            <button
              type="button"
              onClick={() => setActiveInsightTab("followups")}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                activeInsightTab === "followups"
                  ? "bg-amber-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              24h Follow-Ups ({botFollowups.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveInsightTab("logs")}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                activeInsightTab === "logs"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              Chat Logs ({chatLogs.length})
            </button>
            <button
              type="button"
              onClick={() => school?.id && void loadLogsAndLeads(school.id, true)}
              disabled={isRefreshingInsights}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
              title="Refresh Cloud Insights"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingInsights ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {activeInsightTab === "leads" ? (
          admissionLeads.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 text-center">
              अभी कोई WhatsApp Admission Lead नहीं आया है। जब कोई नया Visitor 1️⃣ चुनकर अपना नाम/क्लास भेजेगा, तो यहाँ दिखेगा।
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {admissionLeads.map((lead) => (
                <div
                  key={lead.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-white">+91 {lead.phone}</span>
                      <span className="text-slate-300">({lead.senderName || "Visitor"})</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          lead.status === "CONTACTED"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {lead.status || "NEW"}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {lead.createdAt
                          ? new Date(lead.createdAt).toLocaleString("en-IN", {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : ""}
                      </span>
                    </div>
                    <p className="text-slate-200">{lead.details}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={`tel:${lead.phone}`}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 font-bold inline-flex items-center gap-1"
                    >
                      <PhoneCall className="w-3 h-3" />
                      <span>Call</span>
                    </a>
                    {lead.status !== "CONTACTED" && (
                      <button
                        type="button"
                        onClick={() => void handleUpdateLeadStatus(lead.id, "CONTACTED")}
                        className="px-2.5 py-1 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 text-sky-200 font-bold cursor-pointer"
                      >
                        ✓ Done
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleUpdateLeadStatus(lead.id, "DELETE")}
                      className="p-1.5 rounded-lg bg-rose-600/15 hover:bg-rose-600/30 text-rose-300 cursor-pointer"
                      title="Delete Lead"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : activeInsightTab === "actions" ? (
          botActions.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 text-center">
              अभी कोई AI Action (UPI Screenshot OCR, Leave Application, Gate Pass या Complaint) रिकॉर्ड नहीं हुआ है।
            </div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {botActions.map((act) => (
                <div
                  key={act.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {act.screenshotBase64 && (
                      <img
                        src={act.screenshotBase64}
                        alt="Payment Proof"
                        className="w-16 h-20 object-cover rounded-lg border border-slate-700 shrink-0"
                      />
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-black">
                          {act.type}
                        </span>
                        <span className="font-black text-white">+91 {act.phone}</span>
                        {act.senderName && <span className="text-slate-300">({act.senderName})</span>}
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            act.status === "RESOLVED"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {act.status || "NEW"}
                        </span>
                        {act.createdAt && (
                          <span className="text-[10px] text-slate-500">
                            {new Date(act.createdAt).toLocaleString("en-IN", {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-200 font-medium">{act.summary}</p>
                      {act.type === "UPI_PAYMENT" && (
                        <div className="flex flex-wrap gap-2 text-[11px] text-emerald-300">
                          {Number(act.amount || 0) > 0 && <span>Amount: ₹{act.amount}</span>}
                          {act.paymentApp && <span>App: {act.paymentApp}</span>}
                          {act.utrNumber && <span>UTR: {act.utrNumber}</span>}
                          {act.studentName && <span>Student: {act.studentName} ({act.className || ""})</span>}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    {act.type === "UPI_PAYMENT" && act.status !== "RESOLVED" && (
                      <button
                        type="button"
                        onClick={() => void handleSendUpiToPendingQueue(act)}
                        disabled={importingActionId === act.id}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {importingActionId === act.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        <span>Pending UPI में भेजें</span>
                      </button>
                    )}
                    <a
                      href={`tel:${act.phone}`}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold inline-flex items-center gap-1"
                    >
                      <PhoneCall className="w-3 h-3" />
                      <span>Call</span>
                    </a>
                    {act.status !== "RESOLVED" && (
                      <button
                        type="button"
                        onClick={() => void handleUpdateActionStatus(act.id, "RESOLVED")}
                        className="px-2.5 py-1 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 text-sky-200 font-bold cursor-pointer"
                      >
                        ✓ Done
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleUpdateActionStatus(act.id, "DELETE")}
                      className="p-1.5 rounded-lg bg-rose-600/15 hover:bg-rose-600/30 text-rose-300 cursor-pointer"
                      title="Delete Action"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : activeInsightTab === "followups" ? (
          botFollowups.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 text-center">
              अभी कोई 24-Hour Safe Auto Follow-Up कतार में नहीं है। जब कोई Parent/Visitor पहली बार स्कूल के बारे में मैसेज करेगा, तो 24 घंटे बाद दिन में (9:30 AM – 7:30 PM) सिर्फ 1 बार सुरक्षित चेक-इन अपने-आप जाएगा।
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {botFollowups.map((fup) => (
                <div
                  key={fup.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-white">+91 {fup.phone || "Unknown"}</span>
                      {fup.senderName && <span className="text-slate-300">({fup.senderName})</span>}
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          fup.followupStatus === "REPLIED"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : fup.followupStatus === "SENT"
                            ? "bg-sky-500/20 text-sky-300"
                            : fup.followupStatus === "SKIPPED_HUMAN"
                            ? "bg-slate-700 text-slate-300"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {fup.followupStatus}
                      </span>
                      <span className="text-[10px] text-slate-400">{fup.senderType || "VISITOR"}</span>
                    </div>
                    <p className="text-slate-300 truncate">Topic: {fup.lastTopic || "School Enquiry"}</p>
                  </div>
                  <div className="text-[10px] text-slate-400 shrink-0 text-right">
                    {fup.followupSentIso
                      ? `Sent: ${new Date(fup.followupSentIso).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}`
                      : fup.lastInboundAt
                      ? `Due after: ${new Date(Number(fup.lastInboundAt) + 86400000).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}`
                      : ""}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : chatLogs.length === 0 ? (
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 text-center">
            अभी कोई WhatsApp Chat Log रिकॉर्ड नहीं है। Bot चालू होने के बाद सभी सवाल और फॉलो-अप यहाँ दिखेंगे।
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {chatLogs.map((log) => (
              <div key={log.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-white">+91 {log.phone}</span>
                    {log.senderName && <span className="text-slate-300">({log.senderName})</span>}
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 text-[10px] font-bold">
                      {log.senderType} · {log.queryType}
                    </span>
                    {log.needsFollowup && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                        Follow-up Needed
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500">
                    Slot #{log.slotId || 1} ·{" "}
                    {log.createdAt
                      ? new Date(log.createdAt).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : ""}
                  </span>
                </div>
                <p className="text-slate-200">
                  <span className="text-slate-400">Q:</span> {log.incomingText}
                </p>
                <p className="text-emerald-300/90 text-[11px] truncate">
                  <span className="text-slate-400">Bot:</span> {log.replyPreview}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Render / Koyeb Environment Keys Quick Copy */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
        <h4 className="text-sm font-black text-white">Render.com / Koyeb.com Hosting Keys (1-Click Copy)</h4>
        <p className="text-[11px] text-slate-400">
          ऊपर से <strong>Bot Code ZIP</strong> डाउनलोड करके GitHub repo में डालें, फिर Render Environment Variables में नीचे की keys +{" "}
          <code className="text-amber-300">GEMINI_API_KEY</code> डाल दें। <strong className="text-emerald-300">Free Limit 5x बढ़ाने के लिए:</strong>{" "}
          <code className="text-amber-300">GEMINI_API_KEYS</code> में 1–2 अलग Gmail की keys comma (,) से डाल सकते हैं — एक key भरते ही bot अपने-आप अगली key + <code className="text-sky-300">gemini-3.5-flash-lite</code> / active model पर shift हो जाएगा!
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {[
            { k: "SCHOOL_ID", v: schoolId },
            { k: "SUPABASE_URL", v: SUPABASE_URL },
            { k: "SUPABASE_ANON_KEY", v: SUPABASE_ANON_KEY },
          ].map((item) => (
            <div
              key={item.k}
              className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-[10px] font-black text-sky-400">{item.k}</p>
                <p className="text-[11px] font-mono text-slate-300 truncate">{item.v}</p>
              </div>
              <button
                type="button"
                onClick={() => copyValue(item.k, item.v)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer shrink-0"
                title={`Copy ${item.k}`}
              >
                {copiedKey === item.k ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
