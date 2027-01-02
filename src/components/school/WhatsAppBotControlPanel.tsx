import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  BookOpen,
  Bot,
  CalendarCheck2,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  KeyRound,
  ListChecks,
  Loader2,
  MapPin,
  Megaphone,
  MessageSquare,
  Mic,
  Pause,
  Phone,
  PhoneCall,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { School, SchoolStudent, UpiPaymentProofRecord } from "../../school-types";
import { saveFeeCallFollowUp, saveUpiPaymentProof, updateSchool } from "../../school-firebase";
import { scheduleInstantWhatsAppBotSync, syncSchoolDataToWhatsAppBot } from "../../utils/whatsappBotSync";
import { loadSchoolSubcollection, saveSchoolSubdoc } from "../../utils/schoolCloudSync";
import { formatYearMonthLabel, resolveSchoolBillingSchedule } from "../../utils/feeBillingGate";
import { syncSchoolBillingConfigForPush } from "../../utils/schoolPushClient";
import {
  getNativeSimMissedCallBotStatus,
  syncSimMissedCallBotToAndroid,
  type NativeSimMissedCallBotStatus,
} from "../../utils/schoolCallerId";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../../services/supabaseClient";
import { authFetch } from "../../utils/authFetch";
import {
  loadWhatsAppOutboxDoc,
  updateOutboxItemPromiseConfirmation,
  updateWhatsAppOutboxControl,
  type WhatsAppOutboxDoc,
  type WhatsAppOutboxItem,
} from "../../utils/whatsappOutbox";
import { WelcomeLetter2027PreviewModal } from "./WelcomeLetter2027PreviewModal";

export interface WhatsAppBotLogEntry {
  id: string;
  slotId?: number;
  slotLabel?: string;
  chatKey?: string;
  phone: string;
  senderName?: string;
  studentLabel?: string;
  senderType: "PARENT" | "VISITOR" | "STAFF";
  queryType: string;
  senderRole?: "BOT" | "SIR" | "PARENT_ONLY";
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
  type: "UPI_PAYMENT" | "LEAVE_REQUEST" | "GATE_PASS" | "COMPLAINT" | "SIR_ALERT" | "FEE_PROMISE" | string;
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
  promisedDate?: string;
  suggestedDate?: string;
  promiseConfidence?: "EXACT" | "AMBIGUOUS" | "NONE";
  needsDateReview?: boolean;
  outboxItemId?: string;
  reviewedAt?: string;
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
  followupDeliveryStatus?: string;
  followupDeliveryCode?: number;
  followupDeliveredAt?: string;
  followupReadAt?: string;
  followupReplied?: boolean;
  lastReplyAt?: string;
  createdAt?: string;
}

export interface GeminiKeyStatusEntry {
  slot: number;
  label: string;
  envName: string;
  keyMask: string;
  status: "ACTIVE" | "STANDBY" | "COOLDOWN" | "LIMIT_EXHAUSTED" | "INVALID_KEY" | string;
  isActive: boolean;
  requestsToday: number;
  successToday: number;
  rateLimitsToday: number;
  cooldownRemainingSec?: number;
  cooldownReason?: string;
  lastUsedAt?: string;
  lastModel?: string;
  lastError?: string;
}

export interface GeminiStatusPayload {
  dateStr?: string;
  mode?: string;
  activeKeyIndex: number;
  activeKeyLabel?: string;
  totalKeys: number;
  workingModel?: string;
  fallbackModel?: string;
  updatedAt?: string;
  keys: GeminiKeyStatusEntry[];
}

export interface WhatsAppBotConfigRecord {
  id: string;
  schoolId?: string;
  enabled: boolean;
  replyMode: "SMART_PERSONAL_SAFE" | "ALL_INCOMING";
  autoMenuOnHi?: boolean;
  pollMenuEnabled?: boolean;
  voiceNoteEnabled?: boolean;
  leadCaptureEnabled?: boolean;
  enableStaffAssistant?: boolean;
  enableAiActions?: boolean;
  autoFollowup24hEnabled?: boolean;
  aiSignatureEnabled?: boolean;
  aiSignatureText?: string;
  humanPauseMinutes: number;
  replyEveryoneOnlyStopOnCmd?: boolean;
  welcomeLetterOnFirstAnyMsg?: boolean;
  botServerUrl: string;
  botDashboardPin?: string;
  portalUrl: string;
  appDownloadUrl?: string;
  schoolLocationUrl?: string;
  escalationAlertPhone?: string;
  liveNotice: string;
  dailyRoutineChart?: string;
  adminSlotId?: number;
  adminPersonalAssistantEnabled?: boolean;
  adminSmartWaitSec?: number;
  adminBusyInstantReply?: boolean;
  adminLiveNote?: {
    text: string;
    summary?: string;
    setAt?: number;
    expiresAt?: number;
    isBusyNow?: boolean;
    source?: string;
  };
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
  outboxEnabled?: boolean;
  outboundSlotId?: number;
  outboxMinDelaySec?: number;
  outboxMaxDelaySec?: number;
  outboxStartMinutes?: number;
  outboxEndMinutes?: number;
  outboxDailyCap?: number;
  autoWhatsappReceiptEnabled?: boolean;
  autoWhatsappAttendanceEnabled?: boolean;
  attendanceWhatsappScope?: "NON_NSTA_ONLY" | "ALL";
  autoLastChanceRemindersEnabled?: boolean;
  autoPromiseRemindersEnabled?: boolean;
  schoolOpeningDate?: string;
  classesStartDate?: string;
  schoolOpeningNote?: string;
  openingDateActiveForBot?: boolean;
  classesStartDateActiveForBot?: boolean;
  monthlyFeeBillingMode?: "POST_STUDY_NEXT_MONTH" | "SAME_OPENING_MONTH" | "CUSTOM_MONTH";
  monthlyFeeStartMonth?: string;
  monthlyFeeSlipStartDate?: string;
  holdFeeSlipsUntilOpening?: boolean;
  monthlyFeeSlipAutoMode?: "OFF" | "SAFE_4_DAY_30_31_1_2" | "FAST_2_DAY_30_31_1";
  monthlySlipAppPushAtMidnight?: boolean;
  allowedOutboxPhones?: string[];
  primarySchoolOutboxPhone?: string;
  primarySchoolDailyCap?: number;
  outboxPerSlotDailyCap?: number;
  simMissedCallReplyEnabled?: boolean;
  simMissedCallIncludeUnknown?: boolean;
  simMissedCallSlotId?: number;
  replyLanguageMode?: "AUTO" | "BILINGUAL_INLINE" | "BILINGUAL_PAIRED" | "HINDI_ONLY" | "ENGLISH_ONLY";
  slots: Record<string, { enabled: boolean; label: string; ownerName?: string; phone?: string; hasAdminPower?: boolean }>;
  updatedAt?: string;
}

const DEDICATED_SCHOOL_OUTBOX_PHONE = "9835763641";
const DEFAULT_SAFE_FEE_SLIP_PHONES = ["9835763641", "9525400122", "8227070298"];
const MAX_WA_SLOTS = 5;
const ALL_WA_SLOT_KEYS = ["1", "2", "3", "4", "5"] as const;

const inferOwnerNameFromSlotLabel = (slotKey: string, label = ""): string => {
  const clean = String(label || "").trim();
  const paren = clean.match(/\(([^)]+)\)/);
  const inside = paren?.[1]?.split(/[•|]/)[0]?.trim() || clean;
  if (inside && !/^number\s*\d+$/i.test(inside) && !/^reply-only/i.test(inside) && !/^school dedicated/i.test(inside)) {
    return inside;
  }
  if (slotKey === "1") return "Nadim Sir";
  if (slotKey === "2") return "Ehsan Sir";
  if (slotKey === "3") return "Shahid Sir";
  if (slotKey === "4") return "Admin";
  if (slotKey === "5") return "Staff 5";
  return "";
};

const buildDefaultSlots = (
  primaryPhone = ""
): Record<string, { enabled: boolean; label: string; ownerName?: string; phone?: string; hasAdminPower?: boolean }> => ({
  "1": { enabled: true, label: "Number 1 (Nadim Sir)", ownerName: "Nadim Sir", phone: primaryPhone || "8227070298", hasAdminPower: true },
  "2": { enabled: true, label: "Number 2 (Ehsan Sir)", ownerName: "Ehsan Sir", phone: "9525400122", hasAdminPower: true },
  "3": { enabled: true, label: "Number 3 (Shahid Sir)", ownerName: "Shahid Sir", phone: "9835763641", hasAdminPower: true },
  "4": { enabled: true, label: "Number 4 (Admin)", ownerName: "Admin", phone: "", hasAdminPower: true },
  "5": { enabled: true, label: "Number 5 (Staff / Office)", ownerName: "Staff 5", phone: "", hasAdminPower: true },
});

const mergeSlotsWithDefaults = (
  incoming?: Record<string, { enabled: boolean; label: string; ownerName?: string; phone?: string; hasAdminPower?: boolean }> | null,
  primaryPhone = ""
) => {
  const defaults = buildDefaultSlots(primaryPhone);
  const out: Record<string, { enabled: boolean; label: string; ownerName?: string; phone?: string; hasAdminPower?: boolean }> = {};
  for (const key of ALL_WA_SLOT_KEYS) {
    const inc = incoming?.[key];
    const isLegacyDisabledSlot5 =
      key === "5" &&
      Boolean(inc) &&
      inc?.enabled === false &&
      !String(inc?.phone || "").trim() &&
      !String(inc?.ownerName || "").trim();
    const resolvedLabel = (isLegacyDisabledSlot5 ? "" : inc?.label) || defaults[key].label;
    out[key] = {
      enabled: inc ? (isLegacyDisabledSlot5 ? true : Boolean(inc.enabled)) : defaults[key].enabled,
      label: resolvedLabel,
      ownerName:
        typeof inc?.ownerName === "string" && inc.ownerName.trim()
          ? inc.ownerName.trim()
          : defaults[key].ownerName || inferOwnerNameFromSlotLabel(key, resolvedLabel),
      phone: inc?.phone ?? defaults[key].phone ?? "",
      hasAdminPower:
        typeof inc?.hasAdminPower === "boolean"
          ? (isLegacyDisabledSlot5 ? true : inc.hasAdminPower)
          : defaults[key].hasAdminPower,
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
        if (doc && typeof doc === "object") {
          return {
            ...doc,
            slots: mergeSlotsWithDefaults(doc.slots, school?.phone || ""),
          };
        }
      }
    } catch {}
    return {
      id: "main",
      schoolId,
      enabled: true,
      replyMode: "SMART_PERSONAL_SAFE",
      autoMenuOnHi: true,
      pollMenuEnabled: false,
      voiceNoteEnabled: true,
      leadCaptureEnabled: true,
      enableStaffAssistant: false,
      enableAiActions: true,
      autoFollowup24hEnabled: true,
      aiSignatureEnabled: true,
      aiSignatureText: "✨ _Message generated by NSTA AI_",
      humanPauseMinutes: 5,
      replyEveryoneOnlyStopOnCmd: true,
      welcomeLetterOnFirstAnyMsg: true,
      botServerUrl: "",
      botDashboardPin: "",
      portalUrl: "https://lmps27.vercel.app",
      appDownloadUrl: "",
      schoolLocationUrl: "",
      escalationAlertPhone: "",
      liveNotice: "",
      dailyRoutineChart: "",
      adminSlotId: 4,
      adminPersonalAssistantEnabled: true,
      adminSmartWaitSec: 35,
      adminBusyInstantReply: true,
      adminLiveNote: { text: "", summary: "", setAt: 0, expiresAt: 0, isBusyNow: false, source: "" },
      schoolFaqKnowledge: "",
      sirLiveStatus: { mode: "AUTO", customText: "", untilMs: 0 },
      systemPrompt: buildDefaultPrompt(school),
      ignorePhones: [],
      staffPhones: [],
      syncParentDirectory: true,
      outboxEnabled: true,
      outboundSlotId: 3,
      outboxMinDelaySec: 80,
      outboxMaxDelaySec: 130,
      outboxStartMinutes: 510,
      outboxEndMinutes: 1170,
      outboxDailyCap: 155,
      autoWhatsappReceiptEnabled: true,
      autoWhatsappAttendanceEnabled: true,
      attendanceWhatsappScope: "NON_NSTA_ONLY",
      autoLastChanceRemindersEnabled: true,
      autoPromiseRemindersEnabled: true,
      schoolOpeningDate: String(school?.schoolOpeningDate || "").trim(),
      classesStartDate: String(school?.classesStartDate || "").trim(),
      schoolOpeningNote: String(school?.schoolOpeningNote || "").trim(),
      openingDateActiveForBot: school?.openingDateActiveForBot === true,
      classesStartDateActiveForBot: school?.classesStartDateActiveForBot === true,
      monthlyFeeBillingMode: school?.monthlyFeeBillingMode || "POST_STUDY_NEXT_MONTH",
      monthlyFeeStartMonth: String(school?.monthlyFeeStartMonth || "").trim(),
      monthlyFeeSlipStartDate: String(school?.monthlyFeeSlipStartDate || "").trim(),
      holdFeeSlipsUntilOpening: school?.holdFeeSlipsUntilOpening !== false,
      monthlyFeeSlipAutoMode: "SAFE_4_DAY_30_31_1_2",
      monthlySlipAppPushAtMidnight: true,
      allowedOutboxPhones: DEFAULT_SAFE_FEE_SLIP_PHONES,
      primarySchoolOutboxPhone: DEDICATED_SCHOOL_OUTBOX_PHONE,
      primarySchoolDailyCap: 85,
      outboxPerSlotDailyCap: 35,
      simMissedCallReplyEnabled: true,
      simMissedCallIncludeUnknown: true,
      simMissedCallSlotId: 1,
      replyLanguageMode: "BILINGUAL_PAIRED",
      slots: buildDefaultSlots(school?.phone || ""),
    };
  });

  const [ignoreInput, setIgnoreInput] = useState(() => (config.ignorePhones || []).join(", "));
  const [staffInput, setStaffInput] = useState(() => (config.staffPhones || []).join(", "));
  const [allowedPhonesInput, setAllowedPhonesInput] = useState(() =>
    (Array.isArray(config.allowedOutboxPhones) && config.allowedOutboxPhones.length > 0
      ? config.allowedOutboxPhones
      : DEFAULT_SAFE_FEE_SLIP_PHONES
    ).join(", ")
  );
  const [linkingSlotKey, setLinkingSlotKey] = useState<string | null>(null);
  const [liveQrSlotsMap, setLiveQrSlotsMap] = useState<Record<string, any>>({});
  const [pairPhoneInput, setPairPhoneInput] = useState("");
  const [pairingBusy, setPairingBusy] = useState(false);
  const [slotActionBusy, setSlotActionBusy] = useState(false);
  const [slotModalError, setSlotModalError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncingParents, setIsSyncingParents] = useState(false);
  const [isCheckingLive, setIsCheckingLive] = useState(false);
  const [isRefreshingInsights, setIsRefreshingInsights] = useState(false);
  const [liveServerStatus, setLiveServerStatus] = useState<any>(null);
  const [geminiStats, setGeminiStats] = useState<GeminiStatusPayload | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [chatLogs, setChatLogs] = useState<WhatsAppBotLogEntry[]>([]);
  const [admissionLeads, setAdmissionLeads] = useState<WhatsAppBotLeadEntry[]>([]);
  const [botActions, setBotActions] = useState<WhatsAppBotActionEntry[]>([]);
  const [botFollowups, setBotFollowups] = useState<WhatsAppBotFollowupEntry[]>([]);
  const [outboxDoc, setOutboxDoc] = useState<WhatsAppOutboxDoc | null>(null);
  const [outboxActionBusy, setOutboxActionBusy] = useState(false);
  const [importingActionId, setImportingActionId] = useState<string | null>(null);
  const [activeInsightTab, setActiveInsightTab] = useState<
    "outbox" | "replied" | "leads" | "actions" | "followups" | "logs"
  >("outbox");
  const [outboxFilter, setOutboxFilter] = useState<
    "ALL" | "PENDING" | "SENT" | "DELIVERED" | "READ" | "SKIPPED" | "FAILED"
  >("ALL");
  const [promiseDraftDates, setPromiseDraftDates] = useState<Record<string, string>>({});
  const [confirmingPromiseKey, setConfirmingPromiseKey] = useState<string | null>(null);
  const [selectedChatSlot, setSelectedChatSlot] = useState<"ALL" | "1" | "2" | "3" | "4" | "5">("ALL");
  const [selectedChatContactKey, setSelectedChatContactKey] = useState<string | null>(null);
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [chatSchoolOnly, setChatSchoolOnly] = useState(true);
  const [nativeMissedCallStatus, setNativeMissedCallStatus] = useState<NativeSimMissedCallBotStatus>(() =>
    getNativeSimMissedCallBotStatus()
  );
  const [simMissedCallTestPhone, setSimMissedCallTestPhone] = useState("");
  const [isTestingSimMissedCall, setIsTestingSimMissedCall] = useState(false);
  const [pollTestPhone, setPollTestPhone] = useState("");
  const [isTestingPoll, setIsTestingPoll] = useState(false);
  const [groqKeysList, setGroqKeysList] = useState<Array<{ keyMask: string; source: string; status: string; cooldownSec?: number; lastError?: string; requestCount?: number }>>([]);
  const [groqInput, setGroqInput] = useState("");
  const [isLoadingGroq, setIsLoadingGroq] = useState(false);
  const [isSavingGroq, setIsSavingGroq] = useState(false);
  const [isTestingGroq, setIsTestingGroq] = useState(false);
  const [groqTestMsg, setGroqTestMsg] = useState<string | null>(null);
  const [showWelcomeLetter2027Preview, setShowWelcomeLetter2027Preview] = useState(false);

  const loadGroqKeysStatus = async () => {
    setIsLoadingGroq(true);
    try {
      const resp = await authFetch("/api/nsta-ai/keys");
      if (!resp.ok) return;
      const data = await resp.json().catch(() => null);
      if (data?.ok && Array.isArray(data.keys)) {
        setGroqKeysList(data.keys);
      }
    } catch {} finally {
      setIsLoadingGroq(false);
    }
  };

  const handleSaveGroqKeys = async () => {
    const clean = groqInput.trim();
    if (!clean) {
      toast.error("कम से कम 1 Groq API Key (gsk_...) पेस्ट करें।");
      return;
    }
    setIsSavingGroq(true);
    setGroqTestMsg(null);
    try {
      const resp = await authFetch("/api/nsta-ai/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", keys: clean }),
      });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.ok) {
        setGroqKeysList(Array.isArray(data.keys) ? data.keys : []);
        setGroqInput("");
        toast.success(`✅ ${data.savedCount || 0} Groq Key(s) सेव हो गईं!`);
      } else {
        toast.error(data?.error || "Groq Key सेव नहीं हो सकी (SuperAdmin लॉगिन ज़रूरी)।");
      }
    } catch {
      toast.error("नेटवर्क त्रुटि: Groq Key सेव नहीं हो सकी।");
    } finally {
      setIsSavingGroq(false);
    }
  };

  const handleTestGroqKeys = async () => {
    setIsTestingGroq(true);
    setGroqTestMsg(null);
    try {
      const resp = await authFetch("/api/nsta-ai/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test" }),
      });
      const data = await resp.json().catch(() => null);
      if (Array.isArray(data?.keys)) {
        setGroqKeysList(data.keys);
      }
      if (data?.ok) {
        const msg = `✅ Groq AI चालू है! Key: ${data.keyMask || "Env"} (${data.latencyMs || 0}ms, Model: ${data.model || "llama-3.3-70b"})`;
        setGroqTestMsg(msg);
        toast.success(msg);
      } else {
        const msg = `❌ Groq टेस्ट फेल: ${data?.error || "कोई मान्य Key नहीं मिली"}`;
        setGroqTestMsg(msg);
        toast.error(msg);
      }
    } catch {
      setGroqTestMsg("❌ नेटवर्क त्रुटि: Groq टेस्ट नहीं हो सका।");
    } finally {
      setIsTestingGroq(false);
    }
  };

  const loadLogsAndLeads = async (sid: string, forceRefresh = false) => {
    setIsRefreshingInsights(true);
    try {
      const [logsDocs, leadsDocs, actionsDocs, followupsDocs, geminiDocs, fetchedOutbox] = await Promise.all([
        loadSchoolSubcollection<any>(sid, "whatsapp_bot_logs", `school_whatsapp_bot_logs_${sid}`, forceRefresh).catch(() => []),
        loadSchoolSubcollection<any>(sid, "whatsapp_bot_leads", `school_whatsapp_bot_leads_${sid}`, forceRefresh).catch(() => []),
        loadSchoolSubcollection<any>(sid, "whatsapp_bot_actions", `school_whatsapp_bot_actions_${sid}`, forceRefresh).catch(() => []),
        loadSchoolSubcollection<any>(sid, "whatsapp_bot_followups", `school_whatsapp_bot_followups_${sid}`, forceRefresh).catch(() => []),
        loadSchoolSubcollection<any>(sid, "whatsapp_bot_gemini_stats", `school_whatsapp_bot_gemini_${sid}`, forceRefresh).catch(() => []),
        loadWhatsAppOutboxDoc(sid, forceRefresh).catch(() => null),
      ]);
      const logsMain = Array.isArray(logsDocs) ? logsDocs.find((d) => d.id === "main") || logsDocs[0] : null;
      const leadsMain = Array.isArray(leadsDocs) ? leadsDocs.find((d) => d.id === "main") || leadsDocs[0] : null;
      const actionsMain = Array.isArray(actionsDocs) ? actionsDocs.find((d) => d.id === "main") || actionsDocs[0] : null;
      const followupsMain = Array.isArray(followupsDocs) ? followupsDocs.find((d) => d.id === "main") || followupsDocs[0] : null;
      const geminiMain = Array.isArray(geminiDocs) ? geminiDocs.find((d) => d.id === "main") || geminiDocs[0] : null;
      if (Array.isArray(logsMain?.logs)) setChatLogs(logsMain.logs);
      if (Array.isArray(leadsMain?.leads)) setAdmissionLeads(leadsMain.leads);
      if (Array.isArray(actionsMain?.actions)) setBotActions(actionsMain.actions);
      if (Array.isArray(followupsMain?.followups)) setBotFollowups(followupsMain.followups);
      if (geminiMain && Array.isArray(geminiMain.keys)) setGeminiStats(geminiMain as GeminiStatusPayload);
      if (fetchedOutbox) setOutboxDoc(fetchedOutbox);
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
            adminSlotId:
              Number(main.adminSlotId) >= 1 && Number(main.adminSlotId) <= 5
                ? Math.round(Number(main.adminSlotId))
                : prev.adminSlotId || 4,
            adminPersonalAssistantEnabled: main.adminPersonalAssistantEnabled !== false,
            adminSmartWaitSec:
              Number(main.adminSmartWaitSec) >= 10 && Number(main.adminSmartWaitSec) <= 120
                ? Math.round(Number(main.adminSmartWaitSec))
                : prev.adminSmartWaitSec || 35,
            adminBusyInstantReply: main.adminBusyInstantReply !== false,
            adminLiveNote:
              main.adminLiveNote && typeof main.adminLiveNote === "object"
                ? main.adminLiveNote
                : prev.adminLiveNote || { text: "", summary: "", setAt: 0, expiresAt: 0, isBusyNow: false, source: "" },
            schoolFaqKnowledge: main.schoolFaqKnowledge ?? prev.schoolFaqKnowledge ?? "",
            escalationAlertPhone: main.escalationAlertPhone ?? prev.escalationAlertPhone ?? "",
            appDownloadUrl: main.appDownloadUrl ?? prev.appDownloadUrl ?? "",
            schoolLocationUrl: main.schoolLocationUrl ?? prev.schoolLocationUrl ?? "",
            aiSignatureText: main.aiSignatureText || prev.aiSignatureText || "✨ _Message generated by NSTA AI_",
            sirLiveStatus: main.sirLiveStatus || prev.sirLiveStatus || { mode: "AUTO", customText: "", untilMs: 0 },
            autoMenuOnHi: main.autoMenuOnHi !== false,
            pollMenuEnabled: main.pollMenuEnabled === true,
            voiceNoteEnabled: main.voiceNoteEnabled !== false,
            leadCaptureEnabled: main.leadCaptureEnabled !== false,
            enableStaffAssistant: main.enableStaffAssistant === true,
            enableAiActions: main.enableAiActions !== false,
            autoFollowup24hEnabled: main.autoFollowup24hEnabled !== false,
            aiSignatureEnabled: main.aiSignatureEnabled !== false,
            humanPauseMinutes:
              main.humanPauseMinutes !== undefined &&
              main.humanPauseMinutes !== null &&
              Number.isFinite(Number(main.humanPauseMinutes)) &&
              Number(main.humanPauseMinutes) >= 0
                ? Math.min(1440, Math.round(Number(main.humanPauseMinutes)))
                : 5,
            replyEveryoneOnlyStopOnCmd: main.replyEveryoneOnlyStopOnCmd !== false,
            welcomeLetterOnFirstAnyMsg: main.welcomeLetterOnFirstAnyMsg !== false,
            outboxEnabled: main.outboxEnabled !== false,
            outboundSlotId: Number(main.outboundSlotId) || prev.outboundSlotId || 2,
            outboxMinDelaySec: Number(main.outboxMinDelaySec) || prev.outboxMinDelaySec || 55,
            outboxMaxDelaySec: Number(main.outboxMaxDelaySec) || prev.outboxMaxDelaySec || 95,
            outboxStartMinutes: main.outboxStartMinutes ?? prev.outboxStartMinutes ?? 510,
            outboxEndMinutes: main.outboxEndMinutes ?? prev.outboxEndMinutes ?? 1170,
            outboxDailyCap: Number(main.outboxDailyCap) || prev.outboxDailyCap || 80,
            autoWhatsappReceiptEnabled: main.autoWhatsappReceiptEnabled !== false,
            autoWhatsappAttendanceEnabled: main.autoWhatsappAttendanceEnabled !== false,
            attendanceWhatsappScope: main.attendanceWhatsappScope === "ALL" ? "ALL" : "NON_NSTA_ONLY",
            autoLastChanceRemindersEnabled: main.autoLastChanceRemindersEnabled !== false,
            autoPromiseRemindersEnabled: main.autoPromiseRemindersEnabled !== false,
            schoolOpeningDate: String(main.schoolOpeningDate || school?.schoolOpeningDate || "").trim(),
            classesStartDate: String(main.classesStartDate || school?.classesStartDate || "").trim(),
            schoolOpeningNote: String(main.schoolOpeningNote || school?.schoolOpeningNote || "").trim(),
            openingDateActiveForBot: main.openingDateActiveForBot === true,
            classesStartDateActiveForBot: main.classesStartDateActiveForBot === true,
            monthlyFeeBillingMode:
              main.monthlyFeeBillingMode === "SAME_OPENING_MONTH" || main.monthlyFeeBillingMode === "CUSTOM_MONTH"
                ? main.monthlyFeeBillingMode
                : school?.monthlyFeeBillingMode || "POST_STUDY_NEXT_MONTH",
            monthlyFeeStartMonth: String(main.monthlyFeeStartMonth || school?.monthlyFeeStartMonth || "").trim(),
            monthlyFeeSlipStartDate: String(main.monthlyFeeSlipStartDate || school?.monthlyFeeSlipStartDate || "").trim(),
            holdFeeSlipsUntilOpening: main.holdFeeSlipsUntilOpening !== false,
            monthlyFeeSlipAutoMode:
              main.monthlyFeeSlipAutoMode === "OFF" || main.monthlyFeeSlipAutoMode === "FAST_2_DAY_30_31_1"
                ? main.monthlyFeeSlipAutoMode
                : "SAFE_4_DAY_30_31_1_2",
            monthlySlipAppPushAtMidnight: main.monthlySlipAppPushAtMidnight !== false,
            allowedOutboxPhones:
              Array.isArray(main.allowedOutboxPhones) && main.allowedOutboxPhones.length > 0
                ? main.allowedOutboxPhones
                : DEFAULT_SAFE_FEE_SLIP_PHONES,
            primarySchoolOutboxPhone: normalize10(main.primarySchoolOutboxPhone) || DEDICATED_SCHOOL_OUTBOX_PHONE,
            primarySchoolDailyCap: Number(main.primarySchoolDailyCap) || prev.primarySchoolDailyCap || 85,
            outboxPerSlotDailyCap: Number(main.outboxPerSlotDailyCap) || prev.outboxPerSlotDailyCap || 35,
            simMissedCallReplyEnabled:
              main.simMissedCallReplyEnabled !== undefined
                ? Boolean(main.simMissedCallReplyEnabled)
                : Boolean(String(main.botServerUrl || "").trim() || prev.simMissedCallReplyEnabled),
            simMissedCallIncludeUnknown: main.simMissedCallIncludeUnknown !== false,
            simMissedCallSlotId: Math.min(5, Math.max(1, Number(main.simMissedCallSlotId || 1))),
            replyLanguageMode:
              main.replyLanguageMode === "AUTO" ||
              main.replyLanguageMode === "BILINGUAL_INLINE" ||
              main.replyLanguageMode === "HINDI_ONLY" ||
              main.replyLanguageMode === "ENGLISH_ONLY"
                ? main.replyLanguageMode
                : "BILINGUAL_PAIRED",
          }));
          setIgnoreInput((main.ignorePhones || []).join(", "));
          setStaffInput((main.staffPhones || []).join(", "));
          setAllowedPhonesInput(
            (Array.isArray(main.allowedOutboxPhones) && main.allowedOutboxPhones.length > 0
              ? main.allowedOutboxPhones
              : DEFAULT_SAFE_FEE_SLIP_PHONES
            ).join(", ")
          );
        }
      })
      .catch(() => {});
    void loadLogsAndLeads(school.id, true);
    void loadGroqKeysStatus();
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

  const normalizeHostedBotUrl = (raw: string) => {
    const trimmed = String(raw || "").trim();
    if (!trimmed) return "";
    const withProto = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed.replace(/^\/+/, "")}`;
    try {
      const u = new URL(withProto);
      const isLocal = /^(localhost|127\.0\.0\.1)$/i.test(u.hostname);
      if (!isLocal && u.protocol === "http:") u.protocol = "https:";
      return u.origin;
    } catch {
      return withProto.replace(/\/(qr|health|status)(\/.*)?$/i, "").replace(/\/+$/, "");
    }
  };

  const cleanBotUrl = useMemo(() => normalizeHostedBotUrl(config.botServerUrl || ""), [config.botServerUrl]);

  useEffect(() => {
    syncSimMissedCallBotToAndroid({
      enabled: Boolean(config.enabled !== false && config.simMissedCallReplyEnabled),
      botServerUrl: cleanBotUrl,
      botDashboardPin: config.botDashboardPin || "",
      slotId: Number(config.simMissedCallSlotId || 1),
      includeUnknownCallers: config.simMissedCallIncludeUnknown !== false,
    });
    setNativeMissedCallStatus(getNativeSimMissedCallBotStatus());
  }, [
    config.enabled,
    config.simMissedCallReplyEnabled,
    cleanBotUrl,
    config.botDashboardPin,
    config.simMissedCallSlotId,
    config.simMissedCallIncludeUnknown,
  ]);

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

  const phoneToStudentInfoMap = useMemo(() => {
    const map = new Map<string, { parentName: string; studentLabels: string[] }>();
    for (const s of students) {
      const stuTag = `${s.name}${s.className ? ` (${s.className})` : ""}`;
      const pName = String((s as any).fatherName || (s as any).motherName || "").trim();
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
        if (p10.length !== 10) continue;
        const prev = map.get(p10);
        if (!prev) {
          map.set(p10, { parentName: pName, studentLabels: [stuTag] });
        } else {
          if (!prev.parentName && pName) prev.parentName = pName;
          if (!prev.studentLabels.includes(stuTag)) prev.studentLabels.push(stuTag);
        }
      }
    }
    return map;
  }, [students]);

  interface WhatsAppChatContactThread {
    contactKey: string;
    slotId: number;
    slotLabel: string;
    phone: string;
    displayName: string;
    studentLabel: string;
    senderType: string;
    messages: WhatsAppBotLogEntry[];
    lastMessageAt: string;
    lastSnippet: string;
    hasPausedPersonal: boolean;
  }

  const chatThreadDirectory = useMemo(() => {
    const grouped = new Map<string, WhatsAppChatContactThread>();
    for (const log of chatLogs) {
      if (chatSchoolOnly && log.queryType === "PERSONAL_PAUSED") continue;
      const slotNum = Number(log.slotId || 1);
      const slotKeyStr = String(slotNum);
      const cleanPhone = normalize10(log.phone) || String(log.phone || "Unknown");
      const dirInfo = cleanPhone.length === 10 ? phoneToStudentInfoMap.get(cleanPhone) : undefined;
      const contactKey = `${slotNum}:${cleanPhone}`;
      const cfgSlotLabel = config.slots?.[slotKeyStr]?.label || log.slotLabel || `Number ${slotNum}`;
      const resolvedStudentLabel =
        log.studentLabel || (dirInfo ? dirInfo.studentLabels.slice(0, 2).join(", ") : "");
      const candidateName =
        log.senderName && log.senderName !== "Sir (Manual)"
          ? log.senderName
          : dirInfo?.parentName || "";

      let thread = grouped.get(contactKey);
      if (!thread) {
        thread = {
          contactKey,
          slotId: slotNum,
          slotLabel: cfgSlotLabel,
          phone: cleanPhone,
          displayName: candidateName || (cleanPhone !== "Unknown" ? `+91 ${cleanPhone}` : "WhatsApp User"),
          studentLabel: resolvedStudentLabel,
          senderType: log.senderType || (dirInfo ? "PARENT" : "VISITOR"),
          messages: [],
          lastMessageAt: log.createdAt || "",
          lastSnippet: "",
          hasPausedPersonal: false,
        };
        grouped.set(contactKey, thread);
      } else {
        if (
          candidateName &&
          (thread.displayName.startsWith("+91 ") || thread.displayName === "WhatsApp User")
        ) {
          thread.displayName = candidateName;
        }
        if (!thread.studentLabel && resolvedStudentLabel) {
          thread.studentLabel = resolvedStudentLabel;
        }
        if (thread.senderType === "VISITOR" && log.senderType && log.senderType !== "VISITOR") {
          thread.senderType = log.senderType;
        }
      }

      if (log.queryType === "PERSONAL_PAUSED") thread.hasPausedPersonal = true;
      thread.messages.push(log);
      if (String(log.createdAt || "") >= String(thread.lastMessageAt || "")) {
        thread.lastMessageAt = log.createdAt || thread.lastMessageAt;
        thread.lastSnippet = String(log.incomingText || log.replyPreview || "").trim();
      }
    }

    const allThreads = Array.from(grouped.values()).map((t) => ({
      ...t,
      messages: [...t.messages].sort((a, b) =>
        String(a.createdAt || "").localeCompare(String(b.createdAt || ""))
      ),
    }));
    allThreads.sort((a, b) => String(b.lastMessageAt || "").localeCompare(String(a.lastMessageAt || "")));

    const countsBySlot: Record<"ALL" | "1" | "2" | "3" | "4" | "5", number> = {
      ALL: allThreads.length,
      "1": 0,
      "2": 0,
      "3": 0,
      "4": 0,
      "5": 0,
    };
    for (const t of allThreads) {
      const k = String(t.slotId) as "1" | "2" | "3" | "4" | "5";
      if (k in countsBySlot) countsBySlot[k] += 1;
    }

    const q = chatSearchQuery.trim().toLowerCase();
    const filtered = allThreads.filter((t) => {
      if (selectedChatSlot !== "ALL" && String(t.slotId) !== selectedChatSlot) return false;
      if (!q) return true;
      const hay = `${t.displayName} ${t.phone} ${t.studentLabel} ${t.lastSnippet}`.toLowerCase();
      if (hay.includes(q)) return true;
      return t.messages.some(
        (m) =>
          String(m.incomingText || "").toLowerCase().includes(q) ||
          String(m.replyPreview || "").toLowerCase().includes(q)
      );
    });

    return { allThreads, filtered, countsBySlot };
  }, [chatLogs, chatSchoolOnly, phoneToStudentInfoMap, config.slots, chatSearchQuery, selectedChatSlot]);

  const activeSelectedThread = useMemo(() => {
    if (chatThreadDirectory.filtered.length === 0) return null;
    if (selectedChatContactKey) {
      const found = chatThreadDirectory.filtered.find((t) => t.contactKey === selectedChatContactKey);
      if (found) return found;
    }
    return null;
  }, [chatThreadDirectory.filtered, selectedChatContactKey]);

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

      const parsedAllowedOutbox = allowedPhonesInput
        .split(/[\s,;]+/)
        .map((s) => normalize10(s))
        .filter((s) => s.length === 10);

      const baseCfg = overrideCfg || config;
      const resolvedSchedule = resolveSchoolBillingSchedule({ school, botConfig: baseCfg });
      const nextCfg: WhatsAppBotConfigRecord = {
        ...baseCfg,
        id: "main",
        schoolId,
        escalationAlertPhone: normalize10(baseCfg.escalationAlertPhone) || "",
        botServerUrl: normalizeHostedBotUrl(baseCfg.botServerUrl || ""),
        appDownloadUrl: String(baseCfg.appDownloadUrl || "").trim(),
        schoolLocationUrl: String(baseCfg.schoolLocationUrl || "").trim(),
        schoolOpeningDate: resolvedSchedule.schoolOpeningDate,
        classesStartDate: resolvedSchedule.classesStartDate,
        schoolOpeningNote: resolvedSchedule.schoolOpeningNote,
        openingDateActiveForBot: resolvedSchedule.openingDateActiveForBot === true,
        classesStartDateActiveForBot: resolvedSchedule.classesStartDateActiveForBot === true,
        monthlyFeeBillingMode: resolvedSchedule.monthlyFeeBillingMode,
        monthlyFeeStartMonth: resolvedSchedule.monthlyFeeStartMonth,
        monthlyFeeSlipStartDate: resolvedSchedule.monthlyFeeSlipStartDate,
        holdFeeSlipsUntilOpening: resolvedSchedule.holdFeeSlipsUntilOpening,
        monthlyFeeSlipAutoMode: baseCfg.monthlyFeeSlipAutoMode || "SAFE_4_DAY_30_31_1_2",
        monthlySlipAppPushAtMidnight: baseCfg.monthlySlipAppPushAtMidnight !== false,
        allowedOutboxPhones:
          parsedAllowedOutbox.length > 0 ? Array.from(new Set(parsedAllowedOutbox)) : DEFAULT_SAFE_FEE_SLIP_PHONES,
        primarySchoolOutboxPhone: normalize10(baseCfg.primarySchoolOutboxPhone) || DEDICATED_SCHOOL_OUTBOX_PHONE,
        primarySchoolDailyCap: Math.max(20, Math.min(180, Number(baseCfg.primarySchoolDailyCap || 85))),
        outboxPerSlotDailyCap: Math.max(10, Math.min(80, Number(baseCfg.outboxPerSlotDailyCap || 35))),
        aiSignatureText:
          String(baseCfg.aiSignatureText || "").trim() || "✨ _Message generated by NSTA AI_",
        ignorePhones: Array.from(new Set(parsedIgnores)),
        staffPhones: Array.from(new Set(parsedStaff)),
        simMissedCallReplyEnabled: Boolean(baseCfg.simMissedCallReplyEnabled),
        simMissedCallIncludeUnknown: baseCfg.simMissedCallIncludeUnknown !== false,
        simMissedCallSlotId: Math.min(5, Math.max(1, Number(baseCfg.simMissedCallSlotId || 1))),
        pollMenuEnabled: baseCfg.pollMenuEnabled === true,
        enableStaffAssistant: baseCfg.enableStaffAssistant === true,
        replyLanguageMode: baseCfg.replyLanguageMode || "BILINGUAL_PAIRED",
        adminSlotId: Math.min(5, Math.max(1, Math.round(Number(baseCfg.adminSlotId || 4)))),
        adminPersonalAssistantEnabled: baseCfg.adminPersonalAssistantEnabled !== false,
        adminSmartWaitSec: Math.min(120, Math.max(10, Math.round(Number(baseCfg.adminSmartWaitSec || 35)))),
        adminBusyInstantReply: baseCfg.adminBusyInstantReply !== false,
        humanPauseMinutes:
          baseCfg.humanPauseMinutes !== undefined &&
          baseCfg.humanPauseMinutes !== null &&
          Number.isFinite(Number(baseCfg.humanPauseMinutes)) &&
          Number(baseCfg.humanPauseMinutes) >= 0
            ? Math.min(1440, Math.round(Number(baseCfg.humanPauseMinutes)))
            : 5,
        replyEveryoneOnlyStopOnCmd: baseCfg.replyEveryoneOnlyStopOnCmd !== false,
        welcomeLetterOnFirstAnyMsg: baseCfg.welcomeLetterOnFirstAnyMsg !== false,
        adminLiveNote:
          baseCfg.adminLiveNote && typeof baseCfg.adminLiveNote === "object"
            ? baseCfg.adminLiveNote
            : { text: "", summary: "", setAt: 0, expiresAt: 0, isBusyNow: false, source: "" },
        updatedAt: new Date().toISOString(),
      };
      setConfig(nextCfg);
      try {
        localStorage.setItem(storageKey, JSON.stringify([nextCfg]));
      } catch {}
      syncSimMissedCallBotToAndroid({
        enabled: Boolean(nextCfg.enabled !== false && nextCfg.simMissedCallReplyEnabled),
        botServerUrl: String(nextCfg.botServerUrl || "").trim().replace(/\/+$/, ""),
        botDashboardPin: nextCfg.botDashboardPin || "",
        slotId: Number(nextCfg.simMissedCallSlotId || 1),
        includeUnknownCallers: nextCfg.simMissedCallIncludeUnknown !== false,
      });
      setNativeMissedCallStatus(getNativeSimMissedCallBotStatus());
      await Promise.all([
        saveSchoolSubdoc(school?.id, "whatsapp_bot_config", nextCfg),
        school?.id
          ? updateSchool(school.id, {
              schoolOpeningDate: resolvedSchedule.schoolOpeningDate,
              classesStartDate: resolvedSchedule.classesStartDate,
              schoolOpeningNote: resolvedSchedule.schoolOpeningNote,
              openingDateActiveForBot: resolvedSchedule.openingDateActiveForBot === true,
              classesStartDateActiveForBot: resolvedSchedule.classesStartDateActiveForBot === true,
              monthlyFeeBillingMode: resolvedSchedule.monthlyFeeBillingMode,
              monthlyFeeStartMonth: resolvedSchedule.monthlyFeeStartMonth,
              monthlyFeeSlipStartDate: resolvedSchedule.monthlyFeeSlipStartDate,
              holdFeeSlipsUntilOpening: resolvedSchedule.holdFeeSlipsUntilOpening,
            }).catch(() => {})
          : Promise.resolve(),
      ]);
      if (school?.id) {
        void syncSchoolBillingConfigForPush({
          schoolId: school.id,
          schoolOpeningDate: resolvedSchedule.schoolOpeningDate,
          classesStartDate: resolvedSchedule.classesStartDate,
          monthlyFeeBillingMode: resolvedSchedule.monthlyFeeBillingMode,
          monthlyFeeStartMonth: resolvedSchedule.monthlyFeeStartMonth,
          monthlyFeeSlipStartDate: resolvedSchedule.monthlyFeeSlipStartDate,
          holdFeeSlipsUntilOpening: resolvedSchedule.holdFeeSlipsUntilOpening,
        });
        scheduleInstantWhatsAppBotSync(school.id, 400);
      }
      toast.success("✅ WhatsApp AI Bot व School Billing डेट्स क्लाउड पर सेव हो गईं!");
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

  const handleOutboxAction = async (
    action: "PAUSE" | "RESUME" | "RETRY_FAILED" | "CLEAR_DONE" | "CANCEL_PENDING"
  ) => {
    if (!school?.id) return;
    setOutboxActionBusy(true);
    try {
      const updated = await updateWhatsAppOutboxControl(school.id, action);
      setOutboxDoc(updated);
      toast.success(
        action === "PAUSE"
          ? "Outbox Queue pause kar diya gaya."
          : action === "RESUME"
          ? "Outbox Queue resume ho gaya ✓"
          : action === "RETRY_FAILED"
          ? "Failed items dobara queue me daal diye gaye."
          : action === "CLEAR_DONE"
          ? "Completed / Skipped items saaf kar diye gaye."
          : "Sabhi pending items cancel kar diye gaye."
      );
    } catch {
      toast.error("Outbox action me samasya aayi.");
    } finally {
      setOutboxActionBusy(false);
    }
  };

  const outboxStats = useMemo(() => {
    const items = outboxDoc?.items || [];
    return {
      total: items.length,
      pending: items.filter((i) => i.status === "PENDING").length,
      sent: items.filter((i) => i.status === "SENT").length,
      delivered: items.filter((i) => Number(i.deliveryStatusCode || 0) >= 3).length,
      read: items.filter((i) => Number(i.deliveryStatusCode || 0) >= 4).length,
      cleaned: items.filter((i) => Boolean(i.storageCleanedAt)).length,
      skippedPaid: items.filter((i) => i.status === "SKIPPED_ALREADY_PAID").length,
      failed: items.filter((i) => i.status === "FAILED").length,
    };
  }, [outboxDoc]);

  const filteredOutboxItems = useMemo(() => {
    const items = outboxDoc?.items || [];
    if (outboxFilter === "ALL") return items;
    if (outboxFilter === "PENDING") return items.filter((i) => i.status === "PENDING");
    if (outboxFilter === "SENT") return items.filter((i) => i.status === "SENT");
    if (outboxFilter === "DELIVERED") return items.filter((i) => Number(i.deliveryStatusCode || 0) >= 3);
    if (outboxFilter === "READ") return items.filter((i) => Number(i.deliveryStatusCode || 0) >= 4);
    if (outboxFilter === "SKIPPED") {
      return items.filter(
        (i) => i.status === "SKIPPED_ALREADY_PAID" || i.status === "SKIPPED_NO_PHONE" || i.status === "CANCELLED"
      );
    }
    return items.filter((i) => i.status === "FAILED");
  }, [outboxDoc, outboxFilter]);

  interface RepliedPromiseRow {
    rowKey: string;
    phone: string;
    senderName: string;
    studentId: string;
    studentName: string;
    className: string;
    amountDue: number;
    replyText: string;
    replyAt: string;
    promisedDate: string;
    suggestedDate: string;
    confidence: "EXACT" | "AMBIGUOUS" | "NONE";
    needsDateReview: boolean;
    reviewed: boolean;
    notes: string;
    outboxItem?: WhatsAppOutboxItem;
    actionEntry?: WhatsAppBotActionEntry;
  }

  const repliedPromiseRows = useMemo<RepliedPromiseRow[]>(() => {
    const items = outboxDoc?.items || [];
    const promiseActions = botActions.filter((a) => a.type === "FEE_PROMISE");
    const actionByOutboxId = new Map<string, WhatsAppBotActionEntry>();
    for (const act of promiseActions) {
      if (act.outboxItemId && !actionByOutboxId.has(act.outboxItemId)) {
        actionByOutboxId.set(act.outboxItemId, act);
      }
    }

    const rows: RepliedPromiseRow[] = [];
    const consumedActionIds = new Set<string>();

    for (const item of items) {
      const hasReply = Boolean(
        item.lastReplyText || item.promisedDate || item.suggestedPromiseDate || item.needsDateReview
      );
      if (!hasReply) continue;
      const linkedAct = actionByOutboxId.get(item.id);
      if (linkedAct) consumedActionIds.add(linkedAct.id);

      const resolvedDate = item.promisedDate || linkedAct?.promisedDate || "";
      const suggested = item.suggestedPromiseDate || linkedAct?.suggestedDate || "";
      const needsRev =
        Boolean(item.needsDateReview) ||
        (Boolean(linkedAct?.needsDateReview) && linkedAct?.status !== "RESOLVED" && !item.promiseReviewedAt);

      rows.push({
        rowKey: `out_${item.id}`,
        phone: item.phone10,
        senderName: item.parentName || linkedAct?.senderName || "Parent",
        studentId: item.studentId,
        studentName: item.studentName,
        className: item.className || "",
        amountDue: Number(item.balanceDue || item.amount || 0),
        replyText: item.lastReplyText || linkedAct?.summary || "",
        replyAt: item.lastReplyAt || linkedAct?.createdAt || item.updatedAt,
        promisedDate: resolvedDate,
        suggestedDate: suggested,
        confidence: (item.promiseConfidence || linkedAct?.promiseConfidence || (resolvedDate ? "EXACT" : "NONE")) as any,
        needsDateReview: needsRev,
        reviewed: Boolean(item.promiseReviewedAt || (!needsRev && resolvedDate)),
        notes: item.promiseNotes || "",
        outboxItem: item,
        actionEntry: linkedAct,
      });
    }

    for (const act of promiseActions) {
      if (consumedActionIds.has(act.id)) continue;
      rows.push({
        rowKey: `act_${act.id}`,
        phone: act.phone,
        senderName: act.senderName || "Parent",
        studentId: act.studentId || "",
        studentName: act.studentName || "Parent Reply",
        className: act.className || "",
        amountDue: Number(act.amount || 0),
        replyText: act.summary || "",
        replyAt: act.createdAt,
        promisedDate: act.promisedDate || "",
        suggestedDate: act.suggestedDate || "",
        confidence: (act.promiseConfidence || (act.promisedDate ? "EXACT" : "AMBIGUOUS")) as any,
        needsDateReview: Boolean(act.needsDateReview && act.status !== "RESOLVED"),
        reviewed: act.status === "RESOLVED",
        notes: "",
        actionEntry: act,
      });
    }

    return rows.sort((a, b) => {
      if (a.needsDateReview !== b.needsDateReview) return a.needsDateReview ? -1 : 1;
      return String(b.replyAt || "").localeCompare(String(a.replyAt || ""));
    });
  }, [outboxDoc, botActions]);

  const needsDateReviewCount = useMemo(
    () => repliedPromiseRows.filter((r) => r.needsDateReview).length,
    [repliedPromiseRows]
  );

  const handleConfirmPromiseDate = async (row: RepliedPromiseRow) => {
    if (!school?.id) return;
    const chosenDate = (promiseDraftDates[row.rowKey] || row.promisedDate || row.suggestedDate || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(chosenDate)) {
      toast.error("Kripya sahi Promise Date (YYYY-MM-DD) chunein.");
      return;
    }

    setConfirmingPromiseKey(row.rowKey);
    try {
      const nowIso = new Date().toISOString();
      const kidTargets: Array<{ id: string; name: string; className: string; due?: number }> = [];
      if (row.outboxItem?.children && row.outboxItem.children.length > 0) {
        for (const ch of row.outboxItem.children) {
          if (ch.studentId) {
            kidTargets.push({
              id: ch.studentId,
              name: ch.studentName,
              className: ch.className,
              due: Number(ch.balanceDue || 0),
            });
          }
        }
      }
      if (kidTargets.length === 0 && row.studentId) {
        kidTargets.push({
          id: row.studentId,
          name: row.studentName,
          className: row.className,
          due: row.amountDue,
        });
      }

      for (const kid of kidTargets) {
        await saveFeeCallFollowUp({
          id: kid.id,
          schoolId: school.id,
          studentId: kid.id,
          studentName: kid.name || "Student",
          classId: "",
          className: kid.className || "",
          phone: row.phone || "",
          lastCallOutcome: "PROMISED_DATE",
          promiseDate: chosenDate,
          promisedAmount: kid.due || undefined,
          lastNote: `WhatsApp Reply Confirmed (${chosenDate}): "${String(row.replyText || "").slice(0, 120)}"`,
          promiseSource: "admin_review",
          updatedAt: nowIso,
        });
      }

      if (row.outboxItem) {
        const nextDoc = await updateOutboxItemPromiseConfirmation(
          school.id,
          row.outboxItem.id,
          chosenDate,
          "Confirmed by Admin in Replied & Promises tab"
        );
        if (nextDoc) setOutboxDoc(nextDoc);
      }

      const matchingActionIds = new Set<string>();
      if (row.actionEntry?.id) matchingActionIds.add(row.actionEntry.id);
      if (row.outboxItem?.id) {
        botActions
          .filter((a) => a.type === "FEE_PROMISE" && a.outboxItemId === row.outboxItem?.id)
          .forEach((a) => matchingActionIds.add(a.id));
      }
      if (matchingActionIds.size > 0) {
        const nextActions = botActions.map((a) =>
          matchingActionIds.has(a.id)
            ? {
                ...a,
                status: "RESOLVED" as const,
                promisedDate: chosenDate,
                promiseConfidence: "EXACT" as const,
                needsDateReview: false,
                reviewedAt: nowIso,
              }
            : a
        );
        setBotActions(nextActions);
        await saveSchoolSubdoc(school.id, "whatsapp_bot_actions", {
          id: "main",
          schoolId: school.id,
          actions: nextActions,
          updatedAt: nowIso,
        });
      }

      toast.success(`✅ Promise Date ${chosenDate} Fee Follow-Up me save ho gayi!`);
    } catch {
      toast.error("Promise Date save karne me samasya aayi.");
    } finally {
      setConfirmingPromiseKey(null);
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
      if (cleanBotUrl) {
        setTimeout(() => void handleCheckBotStatus(true), 2500);
      }
    } catch {
      if (!silent) toast.error("Live App Data सिंक नहीं हो सका।");
    } finally {
      setIsSyncingParents(false);
    }
  };

  const handleCheckBotStatus = async (silent = false) => {
    if (!cleanBotUrl) {
      if (!silent) toast.error("कृपया पहले अपना Hosted Bot Server URL (Render/Koyeb URL) भरें।");
      return;
    }
    setIsCheckingLive(true);
    try {
      let json: any = null;
      let directErrMsg = "";
      try {
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 32000) : null;
        try {
          const res = await fetch(`${cleanBotUrl}/`, {
            method: "GET",
            ...(ctrl ? { signal: ctrl.signal } : {}),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          json = await res.json();
        } finally {
          if (timer) clearTimeout(timer);
        }
      } catch (directErr: any) {
        directErrMsg = String(directErr?.message || directErr || "");
        if (!silent) {
          toast.info("⏳ Bot Server (Render) sleep mode se jaag raha hai, proxy se dobara connect kar rahe hain...", { duration: 4000 });
        }
        const runProxyCheck = async () => {
          const proxyRes = await authFetch("/api/whatsapp-bot/status-proxy", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: cleanBotUrl }),
          });
          const proxyJson = await proxyRes.json().catch(() => null);
          return { proxyRes, proxyJson };
        };
        let { proxyRes, proxyJson } = await runProxyCheck();
        // Render free tier cold-start retry once if 502/503/504 or timeout
        if ((!proxyRes.ok || !proxyJson?.ok) && [502, 503, 504].includes(proxyRes.status)) {
          await new Promise((r) => setTimeout(r, 3500));
          ({ proxyRes, proxyJson } = await runProxyCheck());
        }
        if (!proxyRes.ok || !proxyJson?.ok) {
          throw new Error(proxyJson?.error || `Proxy HTTP ${proxyRes.status}${directErrMsg ? ` (${directErrMsg})` : ""}`);
        }
        json = proxyJson;
      }
      setLiveServerStatus(json);
      if (json?.geminiStatus && Array.isArray(json.geminiStatus.keys)) {
        setGeminiStats(json.geminiStatus as GeminiStatusPayload);
      }
      if (!silent) toast.success("✓ Bot Server ऑनलाइन है!");
    } catch (err: any) {
      if (!silent) {
        setLiveServerStatus(null);
        const detail = err?.message ? ` (${err.message})` : "";
        toast.error(`Bot Server से कनेक्ट नहीं हो सका। सुनिश्चित करें कि Render/Koyeb URL सही है और चालू है।${detail}`);
      }
    } finally {
      setIsCheckingLive(false);
    }
  };

  const handleTestSimMissedCallBot = async () => {
    const cleanPhone = normalize10(simMissedCallTestPhone);
    if (cleanPhone.length !== 10) {
      toast.error("टेस्ट करने के लिए 10-अंकीय WhatsApp नंबर डालें।");
      return;
    }
    if (!cleanBotUrl) {
      toast.error("कृपया पहले Hosted Bot Server URL भरें।");
      return;
    }
    setIsTestingSimMissedCall(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (config.botDashboardPin?.trim()) {
        headers["x-bot-pin"] = config.botDashboardPin.trim();
      }
      const res = await fetch(`${cleanBotUrl}/api/missed-call`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          phone: cleanPhone,
          callerName: "Test Missed Caller",
          slotId: Number(config.simMissedCallSlotId || 1),
          source: "PHONE_MISSED_CALL",
          force: true,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      if (json?.sent || json?.ok) {
        toast.success(`✅ +91 ${cleanPhone} पर Missed Call WhatsApp मैसेज भेज दिया गया!`);
      } else {
        toast.info(`Bot response: ${json?.reason || "Skipped"}`);
      }
    } catch (err: any) {
      toast.error(`Test fail: ${err?.message || "Bot server ya PIN check karein"}`);
    } finally {
      setIsTestingSimMissedCall(false);
    }
  };

  const handleTestPollMenu = async () => {
    const cleanPhone = normalize10(pollTestPhone);
    if (cleanPhone.length !== 10) {
      toast.error("Poll टेस्ट करने के लिए 10-अंकीय WhatsApp नंबर डालें।");
      return;
    }
    if (!cleanBotUrl) {
      toast.error("कृपया पहले Hosted Bot Server URL (Render / Koyeb) भरें।");
      return;
    }
    setIsTestingPoll(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (config.botDashboardPin?.trim()) {
        headers["x-bot-pin"] = config.botDashboardPin.trim();
      }
      const res = await fetch(`${cleanBotUrl}/api/test-poll-menu`, {
        method: "POST",
        headers,
        body: JSON.stringify({ phone: cleanPhone }),
      });
      if (res.status === 404) {
        toast.error(
          "⚠️ Aapke Render / Koyeb server par abhi OLD bot chal raha hai! Naya Bot Code ZIP download karke redeploy karein."
        );
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      if (json?.mode === "POLL" || json?.ok) {
        toast.success(`✅ +91 ${cleanPhone} par Interactive WhatsApp Poll Menu bhej diya gaya!`);
      } else {
        toast.info(`Poll Fallback: ${json?.mode || "TEXT"} — ${json?.error || "Check /api/debug"}`);
      }
    } catch (err: any) {
      toast.error(`Poll Test fail: ${err?.message || "Bot server ya PIN check karein"}`);
    } finally {
      setIsTestingPoll(false);
    }
  };

  useEffect(() => {
    if (!cleanBotUrl) return;
    const t = setTimeout(() => {
      void handleCheckBotStatus(true);
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanBotUrl]);

  const callBotSlotApi = async (
    action: "qr-state" | "start-slot" | "pair" | "reset" | "logout",
    slotNum: number,
    phone = ""
  ) => {
    if (!cleanBotUrl) {
      throw new Error("Pehle Hosted Bot Server URL bharein.");
    }
    const pinVal = String(config.botDashboardPin || "").trim();
    const headers: Record<string, string> = {};
    if (pinVal) headers["x-bot-pin"] = pinVal;

    let endpointPath = "/api/qr-state";
    let method: "GET" | "POST" = "GET";
    let payloadBody: string | undefined;

    if (action === "start-slot") {
      endpointPath = `/api/start-slot/${slotNum}`;
      method = "POST";
    } else if (action === "pair") {
      endpointPath = `/api/pair/${slotNum}`;
      method = "POST";
      headers["Content-Type"] = "application/json";
      payloadBody = JSON.stringify({ phone });
    } else if (action === "reset") {
      endpointPath = `/api/reset/${slotNum}`;
      method = "POST";
    } else if (action === "logout") {
      endpointPath = `/api/logout/${slotNum}`;
      method = "POST";
    }

    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 32000) : null;
      try {
        const res = await fetch(`${cleanBotUrl}${endpointPath}`, {
          method,
          headers,
          body: payloadBody,
          ...(ctrl ? { signal: ctrl.signal } : {}),
        });
        const json = await res.json().catch(() => null);
        if (json && typeof json === "object") {
          if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
          return json;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch (directErr: any) {
      const msg = String(directErr?.message || "");
      // Don't double-trigger pairing/reset if server returned a clear 4xx business validation error
      if (
        msg &&
        !msg.includes("Failed to fetch") &&
        !msg.includes("NetworkError") &&
        !msg.includes("aborted") &&
        !msg.includes("Load failed")
      ) {
        throw directErr;
      }
    }

    const proxyRes = await authFetch("/api/whatsapp-bot/slot-action-proxy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: cleanBotUrl,
        action,
        slotId: slotNum,
        pin: pinVal,
        phone,
      }),
    });
    const proxyJson = await proxyRes.json().catch(() => null);
    if (!proxyRes.ok || !proxyJson?.ok) {
      throw new Error(proxyJson?.error || `Server error (HTTP ${proxyRes.status})`);
    }
    return proxyJson;
  };

  const pollInlineSlotState = async () => {
    if (!cleanBotUrl) return;
    try {
      const data = await callBotSlotApi("qr-state", Number(linkingSlotKey || 1));
      if (data?.slots && typeof data.slots === "object") {
        setLiveQrSlotsMap(data.slots);
        setLiveServerStatus((prev: any) => {
          const nextSlots: Record<string, any> = { ...(prev?.slots || {}) };
          for (const k of ALL_WA_SLOT_KEYS) {
            const s = data.slots[k];
            if (s) {
              nextSlots[k] = {
                ...(nextSlots[k] || {}),
                enabled: s.enabled,
                label: s.label,
                status: s.status,
                phone: s.connectedPhone || null,
                repliedCount: s.repliedCount || 0,
                voiceCount: s.voiceCount || 0,
              };
            }
          }
          return { ...(prev || {}), ok: true, slots: nextSlots };
        });
      }
    } catch (err: any) {
      setSlotModalError(err?.message || "Bot status fetch nahi ho saka");
    }
  };

  useEffect(() => {
    if (!linkingSlotKey || !cleanBotUrl) return;
    void pollInlineSlotState();
    const iv = setInterval(() => {
      void pollInlineSlotState();
    }, 2500);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkingSlotKey, cleanBotUrl]);

  const handleOpenSlotLinker = async (slotKey: string) => {
    if (!cleanBotUrl) {
      toast.error("Pehle Hosted Bot Server URL (Render / Koyeb) bharein.");
      return;
    }
    const existingSlot = config.slots?.[slotKey] || buildDefaultSlots(school?.phone || "")[slotKey];
    if (!existingSlot.enabled) {
      const updatedCfg: WhatsAppBotConfigRecord = {
        ...config,
        slots: {
          ...config.slots,
          [slotKey]: { ...existingSlot, enabled: true },
        },
        updatedAt: new Date().toISOString(),
      };
      setConfig(updatedCfg);
      try {
        localStorage.setItem(storageKey, JSON.stringify([updatedCfg]));
      } catch {}
      void saveSchoolSubdoc(school?.id, "whatsapp_bot_config", {
        ...updatedCfg,
        id: "main",
        schoolId,
      }).catch(() => {});
    }
    setPairPhoneInput(normalize10(existingSlot?.phone || "") || "");
    setSlotModalError(null);
    setLinkingSlotKey(slotKey);
    try {
      await callBotSlotApi("start-slot", Number(slotKey));
      await pollInlineSlotState();
    } catch (err: any) {
      setSlotModalError(err?.message || "Slot start nahi ho saka — Fresh Reset QR try karein.");
    }
  };

  const handleRequestInlinePairCode = async () => {
    if (!linkingSlotKey) return;
    const digits = normalize10(pairPhoneInput);
    if (digits.length !== 10) {
      toast.error("Sahi 10-digit WhatsApp mobile number daalein.");
      return;
    }
    setPairingBusy(true);
    setSlotModalError(null);
    try {
      const res = await callBotSlotApi("pair", Number(linkingSlotKey), digits);
      if (res?.connected) {
        toast.success(`✅ Slot #${linkingSlotKey} pehle se connected hai!`);
      } else if (res?.code) {
        toast.success(`✅ Slot #${linkingSlotKey} ka 8-Digit Code taiyar hai: ${res.code}`);
      }
      await pollInlineSlotState();
    } catch (err: any) {
      const msg = err?.message || "Pairing code nahi ban paya";
      setSlotModalError(msg);
      toast.error(msg);
    } finally {
      setPairingBusy(false);
    }
  };

  const handleInlineSlotReset = async () => {
    if (!linkingSlotKey) return;
    setSlotActionBusy(true);
    setSlotModalError(null);
    try {
      await callBotSlotApi("reset", Number(linkingSlotKey));
      toast.success(`🔄 Slot #${linkingSlotKey} ka Fresh QR ban raha hai...`);
      setTimeout(() => void pollInlineSlotState(), 900);
    } catch (err: any) {
      setSlotModalError(err?.message || "Reset fail hua");
    } finally {
      setSlotActionBusy(false);
    }
  };

  const handleInlineSlotLogout = async () => {
    if (!linkingSlotKey) return;
    setSlotActionBusy(true);
    setSlotModalError(null);
    try {
      await callBotSlotApi("logout", Number(linkingSlotKey));
      toast.success(`Slot #${linkingSlotKey} disconnect ho gaya.`);
      setTimeout(() => void pollInlineSlotState(), 1100);
    } catch (err: any) {
      setSlotModalError(err?.message || "Disconnect fail hua");
    } finally {
      setSlotActionBusy(false);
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
              {liveServerStatus && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                    String(liveServerStatus.version || "").localeCompare("3.5.2", undefined, { numeric: true }) >= 0
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                      : "bg-amber-500/20 text-amber-300 border-amber-500/40"
                  }`}
                >
                  Live Server: v{liveServerStatus.version || "Old"}
                  {config.pollMenuEnabled === true ? " · Poll Mode" : " · Classic 1–5 Text Menu ✓"}
                </span>
              )}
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
          <button
            type="button"
            onClick={() => setShowWelcomeLetter2027Preview(true)}
            className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black flex items-center gap-1.5 shadow-lg shadow-amber-600/20 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Welcome Letter (2027) PDF</span>
          </button>
          <a
            href="/api/download-whatsapp-bot-zip"
            download="lmps-whatsapp-bot.zip"
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow-lg shadow-emerald-600/20"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Bot Code ZIP डाउनलोड करें (v3.5.2)</span>
          </a>
        </div>
      </div>

      {liveServerStatus &&
        String(liveServerStatus.version || "0").localeCompare("3.5.2", undefined, { numeric: true }) < 0 && (
          <div className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/50 text-xs text-amber-100 leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <strong className="text-amber-300">
                🔄 New Update Ready (v3.5.2 — Live Server v{liveServerStatus.version || "Old"}):
              </strong>{" "}
              Naye{" "}
              <strong className="text-white">v3.5.2</strong> me jab tak aap{" "}
              <strong className="text-emerald-300">Opening Date aur Padhai Start Date</strong> ko{" "}
              <strong className="text-white">Active</strong> nahi karenge, tab tak WhatsApp message / AI reply me opening ya padhai date nahi jayegi (saath me Staff aapasi chat shant aur Classic 1–5 English→Hindi menu).{" "}
              <strong className="text-emerald-300">Bot Code ZIP (v3.5.2)</strong> download karke GitHub/Render par upload &amp;{" "}
              <strong>Redeploy</strong> karein.
            </div>
            <a
              href="/api/download-whatsapp-bot-zip"
              download="lmps-whatsapp-bot.zip"
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Update ZIP Download</span>
            </a>
          </div>
        )}

      <div className="p-3 rounded-xl bg-amber-950/35 border border-amber-500/35 text-[11px] text-amber-200 leading-relaxed">
        <strong>💡 WhatsApp Business Tip (v3.5.2):</strong> अगर आप <strong>WhatsApp Business</strong> नंबर लिंक कर रहे हैं, तो अपने फोन के WhatsApp Business → Business Tools में जाकर <em>Away Message (&quot;We&apos;re unavailable right now&quot;)</em> और <em>Greeting Message</em> बंद रखें ताकि Visitor को दोहरे मैसेज न जाएँ। नया <strong>Bot v3.5.2</strong> Opening व Padhai Date तभी भेजेगा जब आप उन्हें Active करेंगे, स्टाफ की आपसी चैट पर शांत रहता है और Classic 1–5 Menu व English→Hindi फॉर्मेट संभालता है।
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

          <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-0.5">
            {ALL_WA_SLOT_KEYS.map((slotKey) => {
              const slot = config.slots?.[slotKey] || { enabled: true, label: `Number ${slotKey}`, ownerName: `Staff ${slotKey}`, phone: "", hasAdminPower: true };
              const liveSlot = liveServerStatus?.slots?.[slotKey];
              const displayOwner = (slot.ownerName || inferOwnerNameFromSlotLabel(slotKey, slot.label) || `Slot ${slotKey}`).trim();
              return (
                <div
                  key={slotKey}
                  className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-black text-sky-300 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" />
                      <span>QR #{slotKey}: {displayOwner}</span>
                      {slot.hasAdminPower !== false ? (
                        <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 text-[9px] font-bold border border-violet-500/30">
                          Power Account
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-[9px] font-bold">
                          Parent Reply Only
                        </span>
                      )}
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
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-violet-300 cursor-pointer" title="ON = Admin/Staff commands & internal Fee reports enabled">
                        <input
                          type="checkbox"
                          checked={slot.hasAdminPower !== false}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              slots: {
                                ...config.slots,
                                [slotKey]: { ...slot, hasAdminPower: e.target.checked },
                              },
                            })
                          }
                          className="accent-violet-500"
                        />
                        <span>Admin Power</span>
                      </label>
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
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <input
                      type="text"
                      value={slot.ownerName ?? inferOwnerNameFromSlotLabel(slotKey, slot.label)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setConfig({
                          ...config,
                          slots: {
                            ...config.slots,
                            [slotKey]: {
                              ...slot,
                              ownerName: val,
                              label: val.trim() ? `Number ${slotKey} (${val.trim()})` : slot.label,
                            },
                          },
                        });
                      }}
                      placeholder={`Personal Name (e.g. ${slotKey === "1" ? "Nadim Sir" : slotKey === "2" ? "Ehsan Sir" : slotKey === "3" ? "Shahid Sir" : slotKey === "4" ? "Admin" : "Staff 5"})`}
                      className="px-3 py-2 rounded-lg bg-slate-900 border border-cyan-500/40 text-white font-semibold"
                    />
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
                      placeholder={`Slot Label (Number ${slotKey})`}
                      className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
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
                    <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                      <span className="text-[11px] text-slate-400">
                        {liveSlot?.phone
                          ? `Connected: +91 ${liveSlot.phone} (${liveSlot.repliedCount || 0} replies)`
                          : `QR #${slotKey} (${displayOwner}) जोड़ने के लिए बटन दबाएँ`}
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => void handleOpenSlotLinker(slotKey)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shadow-sm"
                        >
                          <QrCode className="w-3 h-3" />
                          <span>{liveSlot?.status === "CONNECTED" ? "Manage Slot" : "QR / Code se Jodein"}</span>
                        </button>
                        <a
                          href={`${cleanBotUrl}/qr/${slotKey}${pinQuery}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <span>Bot Page #{slotKey}</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setConfig((prev) => {
                  const defaults = buildDefaultSlots(school?.phone || "");
                  const nextSlots: Record<string, any> = {};
                  for (const key of ALL_WA_SLOT_KEYS) {
                    const existing = prev.slots?.[key] || defaults[key];
                    nextSlots[key] = {
                      ...defaults[key],
                      ...existing,
                      enabled: true,
                      hasAdminPower: true,
                    };
                  }
                  return { ...prev, slots: nextSlots };
                });
                toast.success("सभी 5 Slots (1–5) Active कर दिए गए! Save Settings दबाना न भूलें।");
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold cursor-pointer"
            >
              ✓ सभी 5 Slots Active करें (1–5)
            </button>
            <button
              type="button"
              onClick={() =>
                setConfig((prev) => ({
                  ...prev,
                  slots: buildDefaultSlots(school?.phone || ""),
                }))
              }
              className="px-3 py-1.5 rounded-lg bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/30 text-violet-300 text-[11px] font-bold cursor-pointer"
            >
              5 Power Slots डिफ़ॉल्ट सेट करें (Nadim / Ehsan / Shahid / Admin / Staff 5)
            </button>
            <span className="text-[10px] text-slate-400">
              सभी 5 Slots (1–5) अब सीधे दिखते हैं — किसी भी नंबर से QR या 8-Digit Code द्वारा जोड़ें।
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
                onBlur={(e) => {
                  const fixed = normalizeHostedBotUrl(e.target.value);
                  if (fixed && fixed !== config.botServerUrl) {
                    setConfig((prev) => ({ ...prev, botServerUrl: fixed }));
                  }
                }}
                placeholder="https://lmps-whatsapp-bot.onrender.com"
                className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <button
                type="button"
                onClick={() => handleCheckBotStatus(false)}
                disabled={isCheckingLive}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {isCheckingLive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                <span>Status</span>
              </button>
            </div>
            <div>
              <label className="block font-bold text-slate-400 mb-1">
                Bot Dashboard PIN (अगर Render पर BOT_DASHBOARD_PIN सेट है)
              </label>
              <input
                type="password"
                value={config.botDashboardPin || ""}
                onChange={(e) => setConfig({ ...config, botDashboardPin: e.target.value })}
                placeholder="Optional (खाली छोड़ें अगर PIN सेट नहीं है)"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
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
                  <p className="font-bold text-slate-200">Hi / Hello Auto Menu (Poll + 1–5)</p>
                  <p className="text-[10px] text-slate-400">0, Menu, Poll ya Hi bhejne par interactive menu khulega</p>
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
                  <p className="font-bold text-slate-200">Interactive Poll Menu System (Optional)</p>
                  <p className="text-[10px] text-slate-400">
                    OFF (Default) = Classic 1–5 Text Menu (बेहतर व एक मैसेज); ON = WhatsApp Poll
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={config.pollMenuEnabled === true}
                  onChange={(e) => setConfig({ ...config, pollMenuEnabled: e.target.checked })}
                  className="w-4 h-4 accent-sky-500 shrink-0"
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
                  <p className="font-bold text-slate-200">Principal / Staff Assistant Mode (Optional)</p>
                  <p className="text-[10px] text-slate-400">
                    OFF (Default) = स्टाफ की आपसी चैट पर बॉट बिल्कुल शांत रहेगा; ON = केवल #staff पूछने पर रिपोर्ट
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={config.enableStaffAssistant === true}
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

              <label className="p-2.5 rounded-xl bg-slate-950 border border-indigo-500/35 flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <p className="font-bold text-indigo-300">Har Person ko Reply (Sirf &quot;Stop AI&quot; par Ruke)</p>
                  <p className="text-[10px] text-slate-400">
                    Personal msg par auto-pause band — user &quot;Stop AI&quot; / &quot;Start AI&quot; se control karega (Groups/OTP/Family List surakshit)
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={config.replyEveryoneOnlyStopOnCmd !== false}
                  onChange={(e) => setConfig({ ...config, replyEveryoneOnlyStopOnCmd: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500 shrink-0"
                />
              </label>

              <label className="p-2.5 rounded-xl bg-slate-950 border border-amber-500/35 flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <p className="font-bold text-amber-300">1st Message Welcome Letter PDF Sabko</p>
                  <p className="text-[10px] text-slate-400">
                    Pehli baar aane wale har message par 1 baar Welcome PDF + Stop/Start AI guide jayega
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={config.welcomeLetterOnFirstAnyMsg !== false}
                  onChange={(e) => setConfig({ ...config, welcomeLetterOnFirstAnyMsg: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500 shrink-0"
                />
              </label>
            </div>

            {cleanBotUrl && (
              <div className="p-2.5 rounded-xl bg-sky-950/30 border border-sky-500/30 flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-bold text-sky-200">
                    📊 Live WhatsApp Poll Menu Test karein
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Kisi bhi WhatsApp number par seedha Poll bhejkar check karein (ya WhatsApp par <code className="text-sky-300">0</code> / <code className="text-sky-300">Menu</code> bhejein)
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="tel"
                    value={pollTestPhone}
                    onChange={(e) => setPollTestPhone(e.target.value)}
                    placeholder="10-digit WhatsApp No"
                    className="w-36 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleTestPollMenu()}
                    disabled={isTestingPoll}
                    className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {isTestingPoll ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                    <span>Test Poll</span>
                  </button>
                </div>
              </div>
            )}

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
                <label className="block font-bold text-slate-300 mb-1">
                  Human Takeover Auto-Pause <span className="text-[10px] font-normal text-emerald-400">(सिर्फ उसी यूज़र की चैट में)</span>
                </label>
                <select
                  value={config.humanPauseMinutes ?? 5}
                  onChange={(e) => setConfig({ ...config, humanPauseMinutes: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                >
                  <option value={0}>0 मिनट (कभी ऑटो-पॉज़ न हो — सिर्फ Stop AI / #off)</option>
                  <option value={3}>3 मिनट (हाथ से लाइव टाइपिंग बफर)</option>
                  <option value={5}>5 मिनट — Recommended (बाकी सब चालू)</option>
                  <option value={10}>10 मिनट (सिर्फ उस यूज़र के लिए)</option>
                  <option value={15}>15 मिनट (बाकी सब चालू)</option>
                  <option value={30}>30 मिनट (हाथ से रिप्लाई करने पर)</option>
                  <option value={60}>1 घंटा (चैट में Start AI / #on = तुरंत चालू)</option>
                  <option value={120}>2 घंटे</option>
                  <option value={360}>6 घंटे</option>
                  <option value={1440}>24 घंटे (1 दिन — सिर्फ उस यूज़र के लिए)</option>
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

            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-cyan-500/30 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block font-bold text-cyan-300 text-xs">
                  📱 School+ App Download Link (APK / Play Store / Install Link)
                </label>
                {(school?.websiteConfig?.customApkUrl || school?.erpAppUrl) && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfig({
                        ...config,
                        appDownloadUrl: String(school?.websiteConfig?.customApkUrl || school?.erpAppUrl || "").trim(),
                      })
                    }
                    className="px-2 py-0.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold cursor-pointer"
                  >
                    Use School Built APK Link
                  </button>
                )}
              </div>
              <input
                type="url"
                value={config.appDownloadUrl || ""}
                onChange={(e) => setConfig({ ...config, appDownloadUrl: e.target.value })}
                placeholder="https://play.google.com/store/apps/... ya APK / App Link daalein (khali = Portal Link)"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
              />
              <p className="text-[10px] text-slate-400">
                Yahan jo App link daalenge, NSTA AI 1st message me wahi link bhejega — aur jab bhi koi parent "app link / download app" maangega, AI turant yeh link bhej dega।
              </p>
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
              {liveServerStatus && (
                <div
                  className={`mt-2 p-2.5 rounded-lg border text-[11px] leading-relaxed ${
                    liveServerStatus.schoolId && liveServerStatus.schoolId !== schoolId
                      ? "bg-rose-950/60 border-rose-500/50 text-rose-200"
                      : liveServerStatus.hasServiceRoleKey === false || Number(liveServerStatus.parentsSynced || 0) === 0
                      ? "bg-amber-950/60 border-amber-500/50 text-amber-200"
                      : "bg-emerald-950/50 border-emerald-500/40 text-emerald-200"
                  }`}
                >
                  {liveServerStatus.schoolId && liveServerStatus.schoolId !== schoolId ? (
                    <>
                      <strong className="text-rose-300">⚠️ School ID Mismatch:</strong> Live Bot Server par{" "}
                      <code>SCHOOL_ID={liveServerStatus.schoolId}</code> set hai, jabki is school ki ID{" "}
                      <code>{schoolId}</code> hai. Render/Koyeb Environment me <code>SCHOOL_ID</code> update karein.
                    </>
                  ) : liveServerStatus.hasServiceRoleKey === false ? (
                    <>
                      <strong className="text-amber-300">⚠️ Bot Server Database Permission Missing:</strong> Live Bot par{" "}
                      <strong>{Number(liveServerStatus.parentsSynced || 0)} Parents</strong> दिख रहे हैं क्योंकि Render/Koyeb par{" "}
                      <code className="text-white">SUPABASE_SERVICE_ROLE_KEY</code> सेट नहीं है (Supabase RLS{" "}
                      <code>ANON_KEY</code> को student/fee डेटा पढ़ने से रोकता है)। नीचे से{" "}
                      <code>SUPABASE_SERVICE_ROLE_KEY</code> सेट करके Bot Redeploy करें।
                    </>
                  ) : Number(liveServerStatus.parentsSynced || 0) === 0 ? (
                    <>
                      <strong className="text-amber-300">⚠️ Live Bot me abhi 0 Parents synced hain:</strong> Upar{" "}
                      <strong>&quot;Sync Live App Data &amp; Parent List&quot;</strong> button dabayein (45 second me bot par data aa jayega).
                    </>
                  ) : (
                    <>
                      <strong className="text-emerald-300">✓ Live Bot Server Synced:</strong>{" "}
                      {liveServerStatus.parentsSynced} Parents
                      {typeof liveServerStatus.studentsIndexed === "number"
                        ? ` · ${liveServerStatus.studentsIndexed} Students Indexed`
                        : ""}{" "}
                      · Notice: {liveServerStatus.noticesSynced ?? 0}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Normal SIM Phone Missed Call -> WhatsApp AI Auto-Reply */}
            <div className="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-500/35 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-black text-emerald-200 flex items-center gap-1.5">
                    <PhoneCall className="w-4 h-4 text-emerald-400" />
                    <span>Normal SIM Missed Call → WhatsApp AI Auto-Reply</span>
                  </p>
                  <p className="text-[10px] text-slate-300 mt-0.5">
                    जब Admin Android App वाले फोन पर सामान्य (SIM) कॉल मिस या कट हो, तो Bot उस नंबर पर अपने-आप WhatsApp पर स्कूल जानकारी भेज देगा (12h एंटी-स्पैम, सुबह 6:30–रात 10:00, ऑफलाइन होने पर बैकग्राउंड में इंटरनेट आते ही अपने-आप डिलीवर होगा)।
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 font-bold text-emerald-200 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={Boolean(config.simMissedCallReplyEnabled)}
                    onChange={(e) => setConfig({ ...config, simMissedCallReplyEnabled: e.target.checked })}
                    className="w-4 h-4 accent-emerald-500"
                  />
                  <span>{config.simMissedCallReplyEnabled ? "ON" : "OFF"}</span>
                </label>
              </div>

              {config.simMissedCallReplyEnabled && (
                <div className="space-y-2.5 pt-1 border-t border-emerald-500/20">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="p-2 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-[11px] font-bold text-slate-200">
                        अज्ञात / नए नंबर को भी भेजें
                      </span>
                      <input
                        type="checkbox"
                        checked={config.simMissedCallIncludeUnknown !== false}
                        onChange={(e) =>
                          setConfig({ ...config, simMissedCallIncludeUnknown: e.target.checked })
                        }
                        className="w-4 h-4 accent-emerald-500 shrink-0"
                      />
                    </label>
                    <div>
                      <select
                        value={config.simMissedCallSlotId || 1}
                        onChange={(e) =>
                          setConfig({ ...config, simMissedCallSlotId: Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px] font-bold"
                      >
                        {ALL_WA_SLOT_KEYS.map((k) => (
                          <option key={k} value={Number(k)}>
                            Missed Call Reply Slot #{k}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {!cleanBotUrl && (
                    <p className="text-[10px] text-amber-300 font-bold">
                      ⚠️ कृपया बाईं ओर &quot;Hosted Bot Server URL&quot; भरकर Save करें, तभी Android App बोट को सिग्नल भेज पाएगा।
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300">
                    <span>
                      Android APK Bridge:{" "}
                      {nativeMissedCallStatus.supported ? (
                        <strong className={nativeMissedCallStatus.enabled ? "text-emerald-300" : "text-amber-300"}>
                          {nativeMissedCallStatus.enabled ? "Synced ✓ (तैयार)" : "Waiting for URL/Save"}
                        </strong>
                      ) : (
                        <span className="text-slate-400">Web Browser (Android APK में चालू होगा)</span>
                      )}
                      {(nativeMissedCallStatus.pendingQueueCount || 0) > 0 && (
                        <span className="ml-2 text-amber-300 font-bold">
                          • {nativeMissedCallStatus.pendingQueueCount} Offline Queued
                        </span>
                      )}
                    </span>
                    {nativeMissedCallStatus.lastDispatch?.phone && (
                      <span className="text-slate-400">
                        Last: {nativeMissedCallStatus.lastDispatch.phone} ({nativeMissedCallStatus.lastDispatch.status})
                      </span>
                    )}
                  </div>

                  {cleanBotUrl && (
                    <div className="flex items-center gap-2 pt-0.5">
                      <input
                        type="tel"
                        value={simMissedCallTestPhone}
                        onChange={(e) => setSimMissedCallTestPhone(e.target.value)}
                        placeholder="टेस्ट 10-अंकीय नंबर डालें"
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleTestSimMissedCallBot()}
                        disabled={isTestingSimMissedCall}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {isTestingSimMissedCall ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <PhoneCall className="w-3 h-3" />
                        )}
                        <span>Test Missed Call Reply</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Auto PDF Outbox, Paid Receipt PDF, Non-NSTA Attendance & Anti-Ban Drip Settings */}
      <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-400" />
            <div>
              <h4 className="text-sm font-black text-white">
                Auto PDF Outbox &amp; Anti-Ban Slow Drip Controls (0 AI Cost)
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                NSTA Messenger hamesha jaise hi chalega — WhatsApp par background me Paid Receipt PDF, Slow Demand Slip PDF, aur Non-NSTA Attendance alerts safe gap ke saath jayenge.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300 cursor-pointer">
            <input
              type="checkbox"
              checked={config.outboxEnabled !== false}
              onChange={(e) => setConfig({ ...config, outboxEnabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-500"
            />
            <span>Background Outbox Active</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block font-bold text-slate-300 mb-1">
              Dedicated Outbound Slot (Bulk/PDF kis SIM se jaye)
            </label>
            <select
              value={config.outboundSlotId || 2}
              onChange={(e) => setConfig({ ...config, outboundSlotId: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
            >
              {ALL_WA_SLOT_KEYS.map((k) => (
                <option key={k} value={Number(k)}>
                  Slot #{k}: {config.slots?.[k]?.label || `Number ${k}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1">
              Safe Random Gap (Min – Max Sec)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={25}
                max={300}
                value={config.outboxMinDelaySec ?? 55}
                onChange={(e) =>
                  setConfig({ ...config, outboxMinDelaySec: Math.max(25, Number(e.target.value) || 55) })
                }
                className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-center font-bold"
              />
              <span className="text-slate-500 font-bold">–</span>
              <input
                type="number"
                min={35}
                max={600}
                value={config.outboxMaxDelaySec ?? 95}
                onChange={(e) =>
                  setConfig({ ...config, outboxMaxDelaySec: Math.max(35, Number(e.target.value) || 95) })
                }
                className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-center font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1">
              Daytime Send Window (IST Anti-Ban)
            </label>
            <select
              value={`${config.outboxStartMinutes ?? 510}-${config.outboxEndMinutes ?? 1170}`}
              onChange={(e) => {
                const [s, en] = e.target.value.split("-").map(Number);
                setConfig({ ...config, outboxStartMinutes: s, outboxEndMinutes: en });
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
            >
              <option value="510-1170">8:30 AM – 7:30 PM (Recommended)</option>
              <option value="480-1200">8:00 AM – 8:00 PM</option>
              <option value="540-1140">9:00 AM – 7:00 PM</option>
              <option value="0-1439">24 Hours (Emergency Only)</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1">
              Daily Safe Cap (Max Demand PDFs/Day)
            </label>
            <input
              type="number"
              min={10}
              max={500}
              value={config.outboxDailyCap ?? 80}
              onChange={(e) =>
                setConfig({ ...config, outboxDailyCap: Math.max(10, Math.min(500, Number(e.target.value) || 80)) })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 cursor-pointer">
            <div>
              <p className="font-bold text-emerald-300">Auto WhatsApp Paid Receipt PDF (1-to-1 Instant)</p>
              <p className="text-[10px] text-slate-400">
                Fee jama hote hi / UPI Approve hote hi Official Receipt PDF turant parent ke WhatsApp par bhejega + pending demand slip auto-skip hogi
              </p>
            </div>
            <input
              type="checkbox"
              checked={config.autoWhatsappReceiptEnabled !== false}
              onChange={(e) => setConfig({ ...config, autoWhatsappReceiptEnabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-500 shrink-0"
            />
          </label>

          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col gap-2">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <div>
                <p className="font-bold text-sky-300">Auto WhatsApp Attendance Alert (0 AI Limit)</p>
                <p className="text-[10px] text-slate-400">
                  Jinke mobile me NSTA app nahi hai sirf unhe WhatsApp alert + NSTA download link bhejega (2-3 bachchon ka 1 combined message)
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.autoWhatsappAttendanceEnabled !== false}
                onChange={(e) => setConfig({ ...config, autoWhatsappAttendanceEnabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-500 shrink-0"
              />
            </label>
            {config.autoWhatsappAttendanceEnabled !== false && (
              <div className="flex items-center gap-3 pt-1 border-t border-slate-800/80 text-[11px]">
                <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                  <input
                    type="radio"
                    name="attWaScope"
                    checked={(config.attendanceWhatsappScope || "NON_NSTA_ONLY") === "NON_NSTA_ONLY"}
                    onChange={() => setConfig({ ...config, attendanceWhatsappScope: "NON_NSTA_ONLY" })}
                    className="accent-sky-500"
                  />
                  <span>Sirf Non-NSTA Students (Recommended)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                  <input
                    type="radio"
                    name="attWaScope"
                    checked={config.attendanceWhatsappScope === "ALL"}
                    onChange={() => setConfig({ ...config, attendanceWhatsappScope: "ALL" })}
                    className="accent-sky-500"
                  />
                  <span>Sabhi Students</span>
                </label>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 cursor-pointer">
            <div>
              <p className="font-bold text-amber-300">Auto 4 &amp; 9 Tarikh "Last Chance" Reminder</p>
              <p className="text-[10px] text-slate-400">
                4 तारीख को Sibling खातों को (5th कटऑफ) व 9 तारीख को सामान्य छात्रों को (10th 5% ऑफर) Anti-Ban Queue (55-95s) से याद दिलाता है (Paid को Auto-Skip)
              </p>
            </div>
            <input
              type="checkbox"
              checked={config.autoLastChanceRemindersEnabled !== false}
              onChange={(e) => setConfig({ ...config, autoLastChanceRemindersEnabled: e.target.checked })}
              className="w-4 h-4 accent-amber-500 shrink-0"
            />
          </label>

          <label className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 cursor-pointer">
            <div>
              <p className="font-bold text-purple-300">Auto Promise-Date Morning Reminder</p>
              <p className="text-[10px] text-slate-400">
                Fee Tagada या WhatsApp रिप्लाई से मिली वादा तिथि (Promise Date) वाली सुबह अभिभावक को विनम्र रिमाइंडर भेजता है
              </p>
            </div>
            <input
              type="checkbox"
              checked={config.autoPromiseRemindersEnabled !== false}
              onChange={(e) => setConfig({ ...config, autoPromiseRemindersEnabled: e.target.checked })}
              className="w-4 h-4 accent-purple-500 shrink-0"
            />
          </label>
        </div>

        {/* School Opening Date Gate & Smart Weighted 3-Number Fee Slip Auto-Scheduler */}
        <div className="p-3.5 rounded-2xl bg-indigo-950/35 border border-indigo-500/40 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarCheck2 className="w-4 h-4 text-amber-300 shrink-0" />
              <div>
                <h5 className="text-xs sm:text-sm font-black text-white">
                  School Opening Date &amp; Monthly Fee Slip Safe 3-Number Rotation
                </h5>
                <p className="text-[10px] text-slate-300">
                  Opening Date और Padhai Start Date WhatsApp मैसेज में तभी जाएंगी जब आप नीचे उनका <strong>Active</strong> बटन ON करके Save करेंगे। जब तक दोनों OFF रहेंगे, बोट/AI किसी को तारीख नहीं बताएगा।
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-black border ${
                  config.openingDateActiveForBot || config.classesStartDateActiveForBot
                    ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-200"
                    : "bg-rose-500/15 border-rose-500/40 text-rose-200"
                }`}
              >
                {config.openingDateActiveForBot || config.classesStartDateActiveForBot
                  ? "🟢 WhatsApp Announcement Active"
                  : "🔴 Dates Locked (WhatsApp me nahi jayegi)"}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-[10px] font-black flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Ban-Safe SIM Protection</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <label className="block font-bold text-amber-200">
                School Opening Date (उद्घाटन / Opening)
              </label>
              <input
                type="date"
                value={config.schoolOpeningDate || ""}
                onChange={(e) => setConfig({ ...config, schoolOpeningDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
              />
              <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-950/90 border border-slate-800 cursor-pointer text-[11px]">
                <span className={config.openingDateActiveForBot ? "font-bold text-emerald-300" : "font-bold text-rose-300"}>
                  {config.openingDateActiveForBot ? "✓ Active (WhatsApp me jayegi)" : "OFF (Final nahi — mat bhejein)"}
                </span>
                <input
                  type="checkbox"
                  checked={config.openingDateActiveForBot === true}
                  onChange={(e) => setConfig({ ...config, openingDateActiveForBot: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500 shrink-0"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <label className="block font-bold text-emerald-200">
                Padhai / Classes Start Date (पढ़ाई शुरू)
              </label>
              <input
                type="date"
                value={config.classesStartDate || ""}
                onChange={(e) => setConfig({ ...config, classesStartDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-emerald-700/70 text-white font-semibold"
              />
              <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-950/90 border border-slate-800 cursor-pointer text-[11px]">
                <span className={config.classesStartDateActiveForBot ? "font-bold text-emerald-300" : "font-bold text-rose-300"}>
                  {config.classesStartDateActiveForBot ? "✓ Active (WhatsApp me jayegi)" : "OFF (Final nahi — mat bhejein)"}
                </span>
                <input
                  type="checkbox"
                  checked={config.classesStartDateActiveForBot === true}
                  onChange={(e) => setConfig({ ...config, classesStartDateActiveForBot: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500 shrink-0"
                />
              </label>
            </div>

            <div>
              <label className="block font-bold text-slate-300 mb-1">
                Opening Timing / Special Note (Active होने पर ही जाएगा)
              </label>
              <input
                type="text"
                value={config.schoolOpeningNote || ""}
                onChange={(e) => setConfig({ ...config, schoolOpeningNote: e.target.value })}
                placeholder="जैसे: 8:00 AM सुबह विद्यालय समय"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>

            <div>
              <label className="block font-bold text-emerald-300 mb-1">
                Monthly Slip Delivery Window (Month-End Smart Spread)
              </label>
              <select
                value={config.monthlyFeeSlipAutoMode || "SAFE_4_DAY_30_31_1_2"}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    monthlyFeeSlipAutoMode: e.target.value as WhatsAppBotConfigRecord["monthlyFeeSlipAutoMode"],
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
              >
                <option value="SAFE_4_DAY_30_31_1_2">4-Day Smart Spread (27/28 Feb, 29/30, 30/31 + 1, 2) — Recommended</option>
                <option value="FAST_2_DAY_30_31_1">2-Day Express Spread (Month Last Day + 1 Tarikh)</option>
                <option value="OFF">Manual Only (Auto Monthly Slip OFF)</option>
              </select>
            </div>
          </div>

          {(() => {
            const previewSchedule = resolveSchoolBillingSchedule({ school, botConfig: config });
            const modeVal = config.monthlyFeeBillingMode || "POST_STUDY_NEXT_MONTH";
            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-800/80">
                <div>
                  <label className="block font-bold text-cyan-300 mb-1">
                    Monthly Fee Kab Se Start Hogi? (Per-School Rule)
                  </label>
                  <select
                    value={modeVal}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        monthlyFeeBillingMode: e.target.value as WhatsAppBotConfigRecord["monthlyFeeBillingMode"],
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
                  >
                    <option value="POST_STUDY_NEXT_MONTH">Padhai Start ke Month-End (27/28 Feb, 29/30, 30/31) Se (Recommended)</option>
                    <option value="SAME_OPENING_MONTH">Padhai Start Date Se Hi (Same Day)</option>
                    <option value="CUSTOM_MONTH">Custom Exact Date &amp; Month Chunein</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-cyan-200 mb-1">
                    {modeVal === "CUSTOM_MONTH"
                      ? "Custom Slip Start Date (तारीख चुनें)"
                      : "Auto Slip Start Date (Auto Calculated)"}
                  </label>
                  {modeVal === "CUSTOM_MONTH" ? (
                    <input
                      type="date"
                      value={config.monthlyFeeSlipStartDate || previewSchedule.monthlyFeeSlipStartDate || ""}
                      onChange={(e) => {
                        const dVal = e.target.value;
                        setConfig({
                          ...config,
                          monthlyFeeSlipStartDate: dVal,
                          monthlyFeeStartMonth:
                            dVal && /^\d{4}-\d{2}-\d{2}$/.test(dVal)
                              ? dVal.slice(0, 7)
                              : config.monthlyFeeStartMonth,
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-cyan-600/70 text-white font-semibold"
                    />
                  ) : (
                    <div className="w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-700/80 text-emerald-300 font-bold">
                      {previewSchedule.monthlyFeeSlipStartDate || "Pehle Padhai Start / Opening Date set karein"}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-cyan-200 mb-1">
                    First Billable Month ({modeVal === "CUSTOM_MONTH" ? "Month चुनें" : "Auto"})
                  </label>
                  {modeVal === "CUSTOM_MONTH" ? (
                    <input
                      type="month"
                      value={config.monthlyFeeStartMonth || previewSchedule.monthlyFeeStartMonth || ""}
                      onChange={(e) => setConfig({ ...config, monthlyFeeStartMonth: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
                    />
                  ) : (
                    <div className="w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-700/80 text-emerald-300 font-bold">
                      {previewSchedule.monthlyFeeStartMonth
                        ? `${formatYearMonthLabel(previewSchedule.monthlyFeeStartMonth)} (${previewSchedule.monthlyFeeStartMonth})`
                        : "—"}
                    </div>
                  )}
                </div>

                <div className="flex items-end">
                  <div className="w-full rounded-xl bg-amber-950/40 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-100 leading-snug">
                    {previewSchedule.monthlyFeeSlipStartDate
                      ? `✅ ${previewSchedule.monthlyFeeSlipStartDate} se pehle koi automatic Monthly Fee bill ya WhatsApp slip nahi jayega (4-Day Window: Last 2 din + 1, 2 tarikh).`
                      : "⚠️ Jab tak Padhai Start / Opening Date ya Custom Start Date set nahi hoga, Auto Monthly Slip hold rahegi."}
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 cursor-pointer">
              <div>
                <p className="font-bold text-amber-300">Padhai Start / Fee Start Date से पहले Fee Slip ऑटो-होल्ड रखें</p>
                <p className="text-[10px] text-slate-400">
                  ON रहने पर जब तक ऊपर दी गई Padhai Start Date और Monthly Fee Start Month नहीं आ जाता, मासिक डिमांड स्लिप अपने-आप नहीं जाएगी।
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.holdFeeSlipsUntilOpening !== false}
                onChange={(e) => setConfig({ ...config, holdFeeSlipsUntilOpening: e.target.checked })}
                className="w-4 h-4 accent-amber-500 shrink-0"
              />
            </label>

            <label className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 cursor-pointer">
              <div>
                <p className="font-bold text-sky-300">रात 12:05 AM पर Parent App (NSTA Desk) में तुरंत अलर्ट</p>
                <p className="text-[10px] text-slate-400">
                  App पुश में WhatsApp बैन का 0% खतरा — रात 12:05 AM पर App अलर्ट जाएगा और WhatsApp PDF दिन (8:30 AM+) में सुरक्षित रूप से बंटकर जाएगा।
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.monthlySlipAppPushAtMidnight !== false}
                onChange={(e) => setConfig({ ...config, monthlySlipAppPushAtMidnight: e.target.checked })}
                className="w-4 h-4 accent-sky-500 shrink-0"
              />
            </label>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/90 border border-emerald-500/35 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-bold text-emerald-300">
                Smart Weighted 3-Number Fee Slip Protection (9835763641 School SIM Main + 2 Personal Light Backups)
              </label>
              <button
                type="button"
                onClick={() => {
                  setAllowedPhonesInput(DEFAULT_SAFE_FEE_SLIP_PHONES.join(", "));
                  setConfig({
                    ...config,
                    primarySchoolOutboxPhone: DEDICATED_SCHOOL_OUTBOX_PHONE,
                    primarySchoolDailyCap: 85,
                    outboxPerSlotDailyCap: 35,
                  });
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold text-[10px] cursor-pointer"
              >
                Reset Safe Preset (9835763641 Primary + Ehsan / Nadim)
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-300 mb-1 text-[10px]">
                  Approved Fee-Slip Numbers (Slots 4 &amp; 5 Reply-Only Rahenge)
                </label>
                <input
                  type="text"
                  value={allowedPhonesInput}
                  onChange={(e) => setAllowedPhonesInput(e.target.value)}
                  placeholder="9835763641, 9525400122, 8227070298"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  <strong className="text-emerald-300">School Dedicated SIM (9835763641)</strong> ~60% main load uthayega; Ehsan Sir (9525400122) व Nadim Sir (8227070298) हल्का सुरक्षित लोड।
                </p>
              </div>
              <div>
                <label className="block font-bold text-emerald-300 mb-1 text-[10px]">
                  School SIM Cap/Day (9835763641)
                </label>
                <input
                  type="number"
                  min={20}
                  max={180}
                  value={config.primarySchoolDailyCap ?? 85}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      primarySchoolDailyCap: Math.max(20, Math.min(180, Number(e.target.value) || 85)),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-emerald-700/60 text-white font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-amber-200 mb-1 text-[10px]">
                  Personal Cap/Day (Ehsan / Nadim)
                </label>
                <input
                  type="number"
                  min={10}
                  max={80}
                  value={config.outboxPerSlotDailyCap ?? 35}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      outboxPerSlotDailyCap: Math.max(10, Math.min(80, Number(e.target.value) || 35)),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-sky-950/30 border border-sky-500/30 text-[11px] text-sky-200 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>⏱️ 24×7 Background Queue Tip:</strong> Free Render 15 min inactivity me sleep hota hai —{" "}
            <span className="text-amber-300">UptimeRobot.com</span> (Free) me{" "}
            <code className="text-emerald-300">{cleanBotUrl || "https://your-bot.onrender.com"}/health</code> har 5 min ping par lagayein taaki 5–10 ghante ka PDF queue bina ruke chalta rahe!
          </span>
          <button
            type="button"
            onClick={() => handleSaveConfig()}
            disabled={isSaving}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
            <span>Save Outbox Rules</span>
          </button>
        </div>
      </div>

      {/* Slot 4 Admin Personal Assistant, Live Status & Daily Life Routine Chart */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h4 className="text-sm font-black text-white flex items-center gap-2">
              <Bot className="w-4 h-4 text-emerald-400" />
              <span>Admin Personal Assistant (Slot {config.adminSlotId || 4}) &amp; Daily Life Routine</span>
            </h4>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Priority 1: WhatsApp par apne number pe bheja gaya taaza update (bina # ke bhi, jaise{" "}
              <code className="text-emerald-300">&quot;Aaj 4 baje tak Patna jaa raha hu&quot;</code>). Priority 2: Jab koi taaza update na ho, tab niche ka Daily Routine Chart chalega.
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
                    const nextCfg = {
                      ...config,
                      sirLiveStatus: nextStatus,
                      ...(btn.mode === "AUTO"
                        ? { adminLiveNote: { text: "", summary: "", setAt: 0, expiresAt: 0, isBusyNow: false, source: "" } }
                        : {}),
                    };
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

        {/* Smart Wait Mode & Slot 4 Controls */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 p-3 rounded-xl bg-slate-950/80 border border-slate-800">
          <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer">
            <span className="font-bold text-slate-200">Personal Assistant ON</span>
            <input
              type="checkbox"
              checked={config.adminPersonalAssistantEnabled !== false}
              onChange={(e) => setConfig({ ...config, adminPersonalAssistantEnabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-500 cursor-pointer"
            />
          </label>

          <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-800">
            <span className="font-bold text-slate-300">Admin Slot:</span>
            <select
              value={config.adminSlotId || 4}
              onChange={(e) => setConfig({ ...config, adminSlotId: Number(e.target.value) })}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white font-bold"
            >
              {[1, 2, 3, 4, 5].map((id) => (
                <option key={id} value={id}>
                  Slot {id} {id === 4 ? "(Admin Recommended)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-800">
            <span className="font-bold text-slate-300 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>Smart Wait:</span>
            </span>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={10}
                max={120}
                value={config.adminSmartWaitSec ?? 35}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    adminSmartWaitSec: Math.min(120, Math.max(10, Number(e.target.value || 35))),
                  })
                }
                className="w-14 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white font-bold text-center"
              />
              <span className="text-slate-400">sec</span>
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer">
            <span className="font-bold text-slate-200">Busy pe Turant Reply</span>
            <input
              type="checkbox"
              checked={config.adminBusyInstantReply !== false}
              onChange={(e) => setConfig({ ...config, adminBusyInstantReply: e.target.checked })}
              className="w-4 h-4 accent-amber-500 cursor-pointer"
            />
          </label>
        </div>

        {/* Priority 1: Recent Live WhatsApp / Today Override */}
        <div className="p-3 rounded-xl bg-emerald-950/25 border border-emerald-500/30 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-emerald-300">
              ⚡ Priority 1 — Aaj ka Taaza Live Update (WhatsApp ya yahan se set karein)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  if (!school?.id) return;
                  const docs = await loadSchoolSubcollection<WhatsAppBotConfigRecord>(
                    school.id,
                    "whatsapp_bot_config",
                    storageKey,
                    true
                  );
                  const latest = Array.isArray(docs) ? docs.find((d) => d.id === "main") || docs[0] : null;
                  if (latest?.adminLiveNote) {
                    setConfig((prev) => ({
                      ...prev,
                      adminLiveNote: latest.adminLiveNote,
                      sirLiveStatus: latest.sirLiveStatus || prev.sirLiveStatus,
                      dailyRoutineChart: latest.dailyRoutineChart ?? prev.dailyRoutineChart,
                    }));
                    toast.success("Cloud se taaza Live Update load ho gaya!");
                  } else {
                    toast.info("Abhi koi naya WhatsApp Live Update nahi hai.");
                  }
                }}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh</span>
              </button>
              {config.adminLiveNote?.text && (
                <button
                  type="button"
                  onClick={() => {
                    const nextCfg: WhatsAppBotConfigRecord = {
                      ...config,
                      sirLiveStatus: { mode: "AUTO", customText: "", untilMs: 0 },
                      adminLiveNote: { text: "", summary: "", setAt: 0, expiresAt: 0, isBusyNow: false, source: "" },
                    };
                    void handleSaveConfig(nextCfg);
                  }}
                  className="px-2 py-1 rounded bg-rose-600/25 hover:bg-rose-600/40 text-rose-200 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear Live Note</span>
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={config.adminLiveNote?.text || ""}
              onChange={(e) => {
                const txt = e.target.value;
                setConfig({
                  ...config,
                  adminLiveNote: {
                    text: txt,
                    summary: txt.slice(0, 140),
                    setAt: txt.trim() ? Date.now() : 0,
                    expiresAt: txt.trim() ? Date.now() + 14 * 60 * 60 * 1000 : 0,
                    isBusyNow: /\b(busy|meeting|driving|class|patna|ja rah|nahi utha|bazar|bank|hospital)\b/i.test(txt),
                    source: "DASHBOARD",
                  },
                });
              }}
              placeholder='Jaise: "Aaj 3 baje tak Patna me meeting hai, 4 baje free hounga" (ya WhatsApp me khud ko bhejein)'
              className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
            />
            <button
              type="button"
              onClick={() => handleSaveConfig()}
              disabled={isSaving}
              className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Routine &amp; Live Note</span>
            </button>
          </div>
          <p className="text-[10px] text-slate-400">
            Tip: WhatsApp par apne number pe sirf <code className="text-emerald-300">&quot;ab free hu&quot;</code> likhne se bhi Live Note turant clear ho jayega. Normal samay par personal message aane par AI pehle{" "}
            <strong className="text-amber-300">{config.adminSmartWaitSec ?? 35} sec wait</strong> karega — agar aapne reply kar diya to AI chup rahega!
          </p>
        </div>

        {/* Priority 2: Permanent Daily Life Routine Chart */}
        <div>
          <label className="block font-bold text-slate-300 mb-1">
            📅 Priority 2 — Permanent Daily Life Routine Chart (Jab koi taaza WhatsApp update na ho tab AI India Time dekhkar yeh batayega)
          </label>
          <textarea
            rows={4}
            value={config.dailyRoutineChart || ""}
            onChange={(e) => setConfig({ ...config, dailyRoutineChart: e.target.value })}
            placeholder={`उदाहरण:\n7:00-8:00 AM: Ready & Morning Walk\n8:00-8:30 AM: School ke liye Driving\n8:30-10:30 AM: School Office & Assembly\n10:30-1:00 PM: Class & Administration\n2:00-2:30 PM: Ghar Driving\n4:00-8:00 PM: Free / Call Back Available`}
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

        <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/35 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="font-bold text-indigo-200 flex items-center gap-1.5">
              <span>🌐 AI Reply Language Mode (हिंदी + English स्टाइल)</span>
            </label>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">
              Recommended: English + Pure Hindi
            </span>
          </div>
          <select
            value={config.replyLanguageMode || "BILINGUAL_PAIRED"}
            onChange={(e) =>
              setConfig({
                ...config,
                replyLanguageMode: e.target.value as WhatsAppBotConfigRecord["replyLanguageMode"],
              })
            }
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
          >
            <option value="BILINGUAL_PAIRED">
              Option 1: पहले पूरा संदेश English में, फिर नीचे &quot;हिंदी (Hindi)&quot; लिखकर पूरा संदेश शुद्ध हिंदी में (Recommended)
            </option>
            <option value="BILINGUAL_INLINE">
              Option 2: एक ही लाइन में हिंदी + (English) Inline
            </option>
            <option value="AUTO">Auto — जैसा यूज़र पूछे (Hinglish / Hindi / English)</option>
            <option value="HINDI_ONLY">केवल हिंदी (Devanagari Hindi Only)</option>
            <option value="ENGLISH_ONLY">English Only</option>
          </select>
          {(config.replyLanguageMode || "BILINGUAL_PAIRED") === "BILINGUAL_INLINE" && (
            <p className="text-[11px] text-slate-300 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2 leading-relaxed">
              <strong className="text-emerald-300">Preview:</strong> • आज छात्र स्कूल में उपस्थित (Present) है। • बकाया फीस (Pending Fee): ₹500
            </p>
          )}
          {(config.replyLanguageMode || "BILINGUAL_PAIRED") === "BILINGUAL_PAIRED" && (
            <p className="text-[11px] text-slate-300 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2 leading-relaxed">
              <strong className="text-sky-300">Preview:</strong>
              <br />
              • The student is present in school today.
              <br />
              • Pending fee is ₹500.
              <br />
              <span className="text-slate-500">───────────────</span>
              <br />
              <strong className="text-amber-300">🇮🇳 हिंदी (Hindi):</strong>
              <br />
              • छात्र आज विद्यालय में उपस्थित है।
              <br />
              • बकाया शुल्क ₹500 है।
            </p>
          )}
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
              onClick={() => setActiveInsightTab("outbox")}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                activeInsightTab === "outbox"
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              Outbox Queue ({outboxStats.pending} Pending)
            </button>
            <button
              type="button"
              onClick={() => setActiveInsightTab("replied")}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer inline-flex items-center gap-1.5 ${
                activeInsightTab === "replied"
                  ? "bg-amber-600 text-white"
                  : needsDateReviewCount > 0
                  ? "bg-amber-500/20 text-amber-200 border border-amber-500/40 hover:bg-amber-500/30"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <CalendarCheck2 className="w-3.5 h-3.5" />
              <span>Replied &amp; Promises ({repliedPromiseRows.length})</span>
              {needsDateReviewCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                  {needsDateReviewCount} Review
                </span>
              )}
            </button>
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
                  ? "bg-teal-600 text-white"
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
              5-Number Chats ({chatThreadDirectory.countsBySlot.ALL})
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

        {activeInsightTab === "outbox" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-950 border border-slate-800">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 font-black">
                  Pending: {outboxStats.pending}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 font-black">
                  Sent ✓: {outboxStats.sent}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-700/60 text-slate-200 font-black">
                  Delivered ✓✓: {outboxStats.delivered}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 font-black">
                  Blue Tick ✓✓: {outboxStats.read}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-teal-500/15 text-teal-300 font-black">
                  Skipped Paid: {outboxStats.skippedPaid}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 font-black">
                  Failed: {outboxStats.failed}
                </span>
                {outboxStats.cleaned > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-950 text-emerald-300 border border-emerald-500/30 font-bold">
                    Storage Cleaned: {outboxStats.cleaned}
                  </span>
                )}
                {outboxDoc?.paused && (
                  <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-black">
                    QUEUE PAUSED
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={outboxActionBusy}
                  onClick={() => void handleOutboxAction(outboxDoc?.paused ? "RESUME" : "PAUSE")}
                  className={`px-2.5 py-1.5 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer ${
                    outboxDoc?.paused
                      ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                      : "bg-amber-600/25 hover:bg-amber-600/40 text-amber-200"
                  }`}
                >
                  {outboxDoc?.paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  <span>{outboxDoc?.paused ? "Resume Queue" : "Pause Queue"}</span>
                </button>
                {outboxStats.failed > 0 && (
                  <button
                    type="button"
                    disabled={outboxActionBusy}
                    onClick={() => void handleOutboxAction("RETRY_FAILED")}
                    className="px-2.5 py-1.5 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 text-sky-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Retry Failed</span>
                  </button>
                )}
                {outboxStats.pending > 0 && (
                  <button
                    type="button"
                    disabled={outboxActionBusy}
                    onClick={() => void handleOutboxAction("CANCEL_PENDING")}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 text-rose-300 font-bold cursor-pointer"
                  >
                    Cancel Pending
                  </button>
                )}
                {(outboxStats.sent > 0 || outboxStats.skippedPaid > 0 || outboxStats.failed > 0) && (
                  <button
                    type="button"
                    disabled={outboxActionBusy}
                    onClick={() => void handleOutboxAction("CLEAR_DONE")}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold cursor-pointer"
                  >
                    Clear Done
                  </button>
                )}
              </div>
            </div>

            {outboxDoc && outboxDoc.items.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "ALL", label: `All (${outboxStats.total})` },
                    { id: "PENDING", label: `Pending (${outboxStats.pending})` },
                    { id: "SENT", label: `Sent (${outboxStats.sent})` },
                    { id: "DELIVERED", label: `Delivered ✓✓ (${outboxStats.delivered})` },
                    { id: "READ", label: `Read / Seen (${outboxStats.read})` },
                    { id: "SKIPPED", label: `Skipped (${outboxStats.skippedPaid})` },
                    { id: "FAILED", label: `Failed (${outboxStats.failed})` },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setOutboxFilter(chip.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      outboxFilter === chip.id
                        ? "bg-sky-600 text-white"
                        : "bg-slate-950 border border-slate-800 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}

            {!outboxDoc || filteredOutboxItems.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 text-center">
                {outboxDoc && outboxDoc.items.length > 0
                  ? "Is filter me koi WhatsApp Outbox item nahi mila."
                  : "Abhi WhatsApp Outbox Queue khali hai. Jab aap Class Fee Broadcast se Demand Slip queue karenge, ya koi Parent fee jama karega (Paid Receipt PDF), ya Non-NSTA student ki Attendance lagegi — to woh sabhi yahan live queue me dikhenge!"}
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {filteredOutboxItems.slice(0, 120).map((item) => {
                  const tickCode = Number(item.deliveryStatusCode || (item.status === "SENT" ? 2 : 0));
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-black">
                            {item.kind === "FAMILY_FEE_DEMAND_PDF"
                              ? `FAMILY PDF (${item.children?.length || 2} Kids)`
                              : item.kind === "FEE_LAST_CHANCE_REMINDER"
                              ? "4/9 TARIKH LAST CHANCE"
                              : item.kind === "PROMISE_DATE_REMINDER"
                              ? "PROMISE DATE REMINDER"
                              : item.kind.replace(/_/g, " ")}
                          </span>
                          <span className="font-black text-white">+91 {item.phone10}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black ${
                              item.status === "SENT"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : item.status === "SKIPPED_ALREADY_PAID"
                                ? "bg-sky-500/20 text-sky-300"
                                : item.status === "FAILED" || item.status === "CANCELLED"
                                ? "bg-rose-500/20 text-rose-300"
                                : "bg-amber-500/20 text-amber-300"
                            }`}
                          >
                            {item.status}
                          </span>
                          {item.status === "SENT" && tickCode >= 4 && (
                            <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-black inline-flex items-center gap-1">
                              <CheckCheck className="w-3 h-3 text-sky-400" />
                              <span>{item.deliveryStatus === "PLAYED" ? "Played" : "Read / Blue Tick"}</span>
                            </span>
                          )}
                          {item.status === "SENT" && tickCode === 3 && (
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold inline-flex items-center gap-1">
                              <CheckCheck className="w-3 h-3 text-slate-400" />
                              <span>Delivered</span>
                            </span>
                          )}
                          {item.status === "SENT" && tickCode === 2 && (
                            <span className="px-2 py-0.5 rounded bg-slate-800/80 text-slate-400 text-[10px] font-bold inline-flex items-center gap-1">
                              <Check className="w-3 h-3 text-slate-400" />
                              <span>Sent Tick</span>
                            </span>
                          )}
                          {item.storageCleanedAt && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-400 text-[10px] font-semibold">
                              PDF Cleaned ✓
                            </span>
                          )}
                          {item.promisedDate && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1">
                              <CalendarCheck2 className="w-3 h-3" />
                              <span>Promise: {item.promisedDate}</span>
                            </span>
                          )}
                          {item.needsDateReview && (
                            <button
                              type="button"
                              onClick={() => setActiveInsightTab("replied")}
                              className="px-2 py-0.5 rounded bg-amber-500/25 text-amber-200 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer hover:bg-amber-500/35"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              <span>Needs Date Review →</span>
                            </button>
                          )}
                          {item.slotIdSent && (
                            <span className="text-[10px] text-slate-400">Slot #{item.slotIdSent}</span>
                          )}
                        </div>
                        <p className="text-slate-200 font-semibold truncate">
                          {item.studentName} {item.className ? `(${item.className})` : ""}{" "}
                          {item.balanceDue > 0 && item.kind !== "FEE_RECEIPT_PDF"
                            ? `• Due ₹${item.balanceDue}`
                            : item.kind === "FEE_RECEIPT_PDF"
                            ? `• Paid ₹${item.amount} (${item.receiptNo || ""})`
                            : item.attendanceStatus
                            ? `• ${item.attendanceStatus.toUpperCase()}`
                            : ""}
                        </p>
                        {item.lastReplyText && (
                          <p className="text-[10px] text-amber-200/90 truncate">
                            💬 Parent Reply: &quot;{item.lastReplyText}&quot;
                          </p>
                        )}
                        {(item.skipReason || item.lastError) && (
                          <p className="text-[10px] text-sky-300">
                            {item.skipReason || item.lastError}
                          </p>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 shrink-0 text-right space-y-0.5">
                        <div>
                          {new Date(item.sentAt || item.updatedAt || item.createdAt).toLocaleString("en-IN", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                        {item.readAt && (
                          <div className="text-sky-400">
                            Seen {new Date(item.readAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeInsightTab === "replied" ? (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-slate-950 border border-amber-500/30 text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-amber-300">Parent Replies &amp; Fee Promise Tracker:</span>{" "}
                &quot;5 tarikh&quot; jaise replies (agar aaj 20 tarikh hai) automatically agle mahine ki 5 tarikh par set ho jate hain; aur sirf &quot;next week&quot; / &quot;salary par&quot; jaise vague replies review ke liye yahan flag hote hain.
              </div>
              {needsDateReviewCount > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 font-black">
                  {needsDateReviewCount} Reply Date Review Pending
                </span>
              )}
            </div>

            {repliedPromiseRows.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 text-center">
                Abhi kisi Parent ka Fee Slip reply ya payment promise record nahi hua hai. Jab koi Parent WhatsApp par fee date (&quot;5 tarikh&quot;, &quot;next week&quot;, etc.) reply karega, woh yahan turant dikhega.
              </div>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {repliedPromiseRows.map((row) => {
                  const draftVal =
                    promiseDraftDates[row.rowKey] ?? (row.promisedDate || row.suggestedDate || "");
                  return (
                    <div
                      key={row.rowKey}
                      className={`p-3 rounded-xl bg-slate-950 border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                        row.needsDateReview ? "border-amber-500/50" : "border-slate-800"
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black text-white">+91 {row.phone}</span>
                          <span className="text-slate-300 font-semibold">
                            {row.studentName} {row.className ? `(${row.className})` : ""}
                          </span>
                          {row.amountDue > 0 && (
                            <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-black">
                              Due ₹{row.amountDue.toLocaleString("en-IN")}
                            </span>
                          )}
                          {row.needsDateReview ? (
                            <span className="px-2 py-0.5 rounded bg-amber-500/25 text-amber-200 text-[10px] font-black inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Ambiguous — Manual Review Needed</span>
                            </span>
                          ) : row.promisedDate ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-black inline-flex items-center gap-1">
                              <CalendarCheck2 className="w-3 h-3" />
                              <span>Promised: {row.promisedDate} ✓</span>
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold">
                              Replied
                            </span>
                          )}
                        </div>
                        <p className="text-slate-200 font-medium">💬 &quot;{row.replyText}&quot;</p>
                        {(row.notes || row.suggestedDate) && (
                          <p className="text-[10px] text-slate-400">
                            {row.notes ? `${row.notes} · ` : ""}
                            {row.suggestedDate && !row.promisedDate ? `Suggested Date: ${row.suggestedDate}` : ""}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <input
                          type="date"
                          value={draftVal}
                          onChange={(e) =>
                            setPromiseDraftDates((prev) => ({
                              ...prev,
                              [row.rowKey]: e.target.value,
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px]"
                        />
                        <button
                          type="button"
                          disabled={confirmingPromiseKey === row.rowKey || !draftVal}
                          onClick={() => void handleConfirmPromiseDate(row)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                            row.needsDateReview
                              ? "bg-amber-600 hover:bg-amber-500 text-white"
                              : "bg-emerald-600/80 hover:bg-emerald-500 text-white"
                          }`}
                        >
                          {confirmingPromiseKey === row.rowKey ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CalendarCheck2 className="w-3.5 h-3.5" />
                          )}
                          <span>{row.needsDateReview ? "Confirm Date" : "Update Follow-Up"}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeInsightTab === "leads" ? (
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
                      {act.type === "FEE_PROMISE" && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          {act.promisedDate && (
                            <span className="text-emerald-300 font-bold">Promise Date: {act.promisedDate}</span>
                          )}
                          {!act.promisedDate && act.suggestedDate && (
                            <span className="text-amber-300 font-bold">Suggested: {act.suggestedDate}</span>
                          )}
                          {act.needsDateReview && act.status !== "RESOLVED" && (
                            <button
                              type="button"
                              onClick={() => setActiveInsightTab("replied")}
                              className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-bold cursor-pointer hover:bg-amber-500/35"
                            >
                              Review in Replied Tab →
                            </button>
                          )}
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
        ) : (
          <div className="space-y-3">
            {/* 5-Number Slot Tabs + Search & School-Chat Filter */}
            <div className="flex flex-col gap-2.5 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedChatSlot("ALL");
                    setSelectedChatContactKey(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    selectedChatSlot === "ALL"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-950 border border-slate-800 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  All 5 Numbers ({chatThreadDirectory.countsBySlot.ALL})
                </button>
                {ALL_WA_SLOT_KEYS.map((slotKey) => {
                  const slotCfg = config.slots?.[slotKey];
                  const slotName = slotCfg?.label || `Number ${slotKey}`;
                  const count = chatThreadDirectory.countsBySlot[slotKey];
                  const isActive = selectedChatSlot === slotKey;
                  return (
                    <button
                      key={slotKey}
                      type="button"
                      onClick={() => {
                        setSelectedChatSlot(slotKey);
                        setSelectedChatContactKey(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                        isActive
                          ? "bg-indigo-600 text-white"
                          : slotCfg?.enabled
                          ? "bg-slate-950 border border-slate-800 text-slate-200 hover:bg-slate-800"
                          : "bg-slate-950/60 border border-slate-800/70 text-slate-500 hover:text-slate-300"
                      }`}
                    >
                      <span className="truncate max-w-[150px]">
                        {slotKey}. {slotName}
                      </span>
                      <span className="font-mono tabular-nums opacity-80">({count})</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={chatSearchQuery}
                    onChange={(e) => setChatSearchQuery(e.target.value)}
                    placeholder="Naam, student, phone number ya sawal search karein..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setChatSchoolOnly((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer border ${
                    chatSchoolOnly
                      ? "bg-slate-950 border-emerald-500/40 text-emerald-300"
                      : "bg-slate-950 border-slate-700 text-slate-300"
                  }`}
                >
                  {chatSchoolOnly ? "Sirf School Baatein (Filter ON)" : "Sabhi Chats (Paused Sahit)"}
                </button>
              </div>
            </div>

            {chatThreadDirectory.filtered.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 text-center space-y-1">
                <p className="font-semibold text-slate-200">
                  {selectedChatSlot === "ALL"
                    ? "Abhi koi school WhatsApp chat record nahi hua hai."
                    : `Slot #${selectedChatSlot} (${config.slots?.[selectedChatSlot]?.label || `Number ${selectedChatSlot}`}) par abhi koi chat record nahi hai.`}
                </p>
                <p className="text-[11px] text-slate-500">
                  Jab kisi jude hue WhatsApp number par school ke baare me baat hogi, to unka naam aur poori chat history yahin dikhegi.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                {/* Left Pane: Contacts List (Kis-Kis Se Baat Hui) */}
                <div
                  className={`lg:col-span-5 rounded-xl bg-slate-950 border border-slate-800 divide-y divide-slate-800/80 max-h-[460px] overflow-y-auto ${
                    activeSelectedThread ? "hidden lg:block" : "block"
                  }`}
                >
                  {chatThreadDirectory.filtered.map((thread) => {
                    const isSelected = activeSelectedThread?.contactKey === thread.contactKey;
                    const lastTime = thread.lastMessageAt
                      ? new Date(thread.lastMessageAt).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "";
                    return (
                      <button
                        key={thread.contactKey}
                        type="button"
                        onClick={() => setSelectedChatContactKey(thread.contactKey)}
                        className={`w-full text-left p-3 transition-colors cursor-pointer space-y-1 ${
                          isSelected
                            ? "bg-indigo-600/20 text-white"
                            : "hover:bg-slate-900/90 text-slate-200"
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-bold text-white truncate">{thread.displayName}</span>
                          <span className="text-[10px] text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
                            {lastTime}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 flex-wrap">
                          <span className="font-mono tabular-nums text-slate-300">
                            {thread.phone !== "Unknown" ? `+91 ${thread.phone}` : "Unknown"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{thread.senderType}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            #{thread.slotId} {thread.slotLabel}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{thread.messages.length} msg</span>
                        </div>
                        {thread.studentLabel && (
                          <div className="text-[11px] text-emerald-300/90 truncate">
                            Student: {thread.studentLabel}
                          </div>
                        )}
                        {thread.lastSnippet && (
                          <p className="text-[11px] text-slate-400 truncate">{thread.lastSnippet}</p>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Right Pane: Full Conversation History (Tap Karne Par Poori Baatcheet) */}
                <div
                  className={`lg:col-span-7 rounded-xl bg-slate-950 border border-slate-800 flex flex-col max-h-[460px] ${
                    activeSelectedThread ? "flex" : "hidden lg:flex"
                  }`}
                >
                  {!activeSelectedThread ? (
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 space-y-1.5">
                      <MessageSquare className="w-7 h-7 text-slate-600" />
                      <p className="font-semibold text-slate-300">Kisi Parent ya Visitor ke naam par tap karein</p>
                      <p className="text-[11px] text-slate-500">
                        Baayi taraf list me kisi par click karte hi unse kis number par kya-kya baat hui, poori detail yahin khulegi.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Conversation Header */}
                      <div className="p-3 border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap bg-slate-900/60 rounded-t-xl">
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => setSelectedChatContactKey(null)}
                            className="lg:hidden px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer shrink-0"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back</span>
                          </button>
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              {activeSelectedThread.displayName}
                              {activeSelectedThread.studentLabel
                                ? ` — ${activeSelectedThread.studentLabel}`
                                : ""}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 flex-wrap">
                              <span className="font-mono tabular-nums text-slate-300">
                                {activeSelectedThread.phone !== "Unknown"
                                  ? `+91 ${activeSelectedThread.phone}`
                                  : "Unknown"}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                Slot #{activeSelectedThread.slotId} ({activeSelectedThread.slotLabel})
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {activeSelectedThread.messages.length} entries
                              </span>
                            </div>
                          </div>
                        </div>
                        {activeSelectedThread.phone !== "Unknown" && (
                          <a
                            href={`tel:${activeSelectedThread.phone}`}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <PhoneCall className="w-3 h-3" />
                            <span>Call</span>
                          </a>
                        )}
                      </div>

                      {/* Chronological WhatsApp Messages */}
                      <div className="flex-1 overflow-y-auto p-3 space-y-3">
                        {activeSelectedThread.messages.map((m) => {
                          const msgTime = m.createdAt
                            ? new Date(m.createdAt).toLocaleString("en-IN", {
                                day: "numeric",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "";
                          const isSirManual = m.queryType === "SIR_MANUAL" || m.senderRole === "SIR";
                          return (
                            <div key={m.id} className="space-y-1.5">
                              {m.incomingText && (
                                <div className="flex justify-start">
                                  <div className="max-w-[88%] rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 space-y-1">
                                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                                      <span className="font-semibold text-slate-300">
                                        {activeSelectedThread.displayName}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">{msgTime}</span>
                                    </div>
                                    <p className="text-slate-100 whitespace-pre-wrap leading-relaxed">
                                      {m.incomingText}
                                    </p>
                                  </div>
                                </div>
                              )}
                              {m.replyPreview && (
                                <div className="flex justify-end">
                                  <div
                                    className={`max-w-[88%] rounded-xl border px-3 py-2 space-y-1 ${
                                      isSirManual
                                        ? "bg-sky-950/60 border-sky-500/35"
                                        : "bg-emerald-950/50 border-emerald-500/25"
                                    }`}
                                  >
                                    <div className="flex items-center justify-end gap-1.5 text-[10px] text-slate-400">
                                      <span
                                        className={`font-semibold ${
                                          isSirManual ? "text-sky-300" : "text-emerald-300"
                                        }`}
                                      >
                                        {isSirManual ? "Sir Reply (WhatsApp)" : `NSTA AI · ${m.queryType}`}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">{msgTime}</span>
                                    </div>
                                    <p className="text-slate-100 whitespace-pre-wrap leading-relaxed">
                                      {m.replyPreview}
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Gemini API Keys & Sequential Limit Monitor */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h4 className="text-sm font-black text-white flex items-center gap-2 flex-wrap">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Gemini API Keys &amp; Limit Status (Key 1, Key 2, Key 3...)</span>
              {geminiStats && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  {geminiStats.totalKeys} Keys · Active: {geminiStats.activeKeyLabel || `Key ${geminiStats.activeKeyIndex}`}
                </span>
              )}
            </h4>
            <p className="text-[11px] text-slate-400 mt-0.5">
              <strong>Sequential Sticky Mode:</strong> एक समय में सिर्फ <strong>1 Key</strong> काम करती है — उसकी limit/429 आते ही bot अपने-आप अगली Key पर shift हो जाता है।
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (school?.id) void loadLogsAndLeads(school.id, true);
              void handleCheckBotStatus(false);
            }}
            disabled={isCheckingLive}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
          >
            {isCheckingLive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>Live Key Status रिफ्रेश करें</span>
          </button>
        </div>

        {!geminiStats || !Array.isArray(geminiStats.keys) || geminiStats.keys.length === 0 ? (
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-300 leading-relaxed">
            अभी live key data नहीं मिला है। सुनिश्चित करें कि आपने Render पर <strong>नया Bot Code ZIP</strong> अपडेट करके deploy किया है और{" "}
            <code className="text-amber-300">GEMINI_API_KEY_1</code>, <code className="text-amber-300">GEMINI_API_KEY_2</code>, <code className="text-amber-300">GEMINI_API_KEY_3</code>... डाली हैं, फिर ऊपर <strong>Live Key Status रिफ्रेश करें</strong> दबाएँ।
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {geminiStats.keys.map((k) => {
                const isExhausted = k.status === "LIMIT_EXHAUSTED" || k.status === "INVALID_KEY";
                const isCooldown = k.status === "COOLDOWN";
                const isActive = k.status === "ACTIVE" || k.isActive;
                const badgeCls = isExhausted
                  ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                  : isCooldown
                  ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                  : isActive
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                  : "bg-slate-800 text-slate-300 border-slate-700";
                const statusLabel =
                  k.status === "LIMIT_EXHAUSTED"
                    ? "LIMIT KHATAM"
                    : k.status === "INVALID_KEY"
                    ? "INVALID KEY"
                    : k.status === "COOLDOWN"
                    ? `COOLDOWN (${k.cooldownRemainingSec || 0}s)`
                    : isActive
                    ? "ACTIVE NOW"
                    : "STANDBY";
                return (
                  <div
                    key={`${k.slot}-${k.keyMask}`}
                    className={`p-3 rounded-xl border space-y-2 ${
                      isActive
                        ? "bg-emerald-950/25 border-emerald-500/45"
                        : isExhausted
                        ? "bg-rose-950/20 border-rose-500/35"
                        : "bg-slate-950 border-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-black text-white flex items-center gap-1.5">
                          <span>{k.label || `Key ${k.slot}`}</span>
                          <span className="text-[10px] font-mono text-slate-400">({k.keyMask})</span>
                        </p>
                        <p className="text-[10px] text-slate-500 font-mono truncate">{k.envName}</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black border shrink-0 ${badgeCls}`}>
                        {statusLabel}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-center">
                      <div className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800">
                        <p className="text-[9px] text-slate-400">Replies Today</p>
                        <p className="text-xs font-black text-emerald-300">{k.successToday || 0}</p>
                      </div>
                      <div className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800">
                        <p className="text-[9px] text-slate-400">Requests</p>
                        <p className="text-xs font-black text-sky-300">{k.requestsToday || 0}</p>
                      </div>
                      <div className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800">
                        <p className="text-[9px] text-slate-400">Limit Hits</p>
                        <p className={`text-xs font-black ${(k.rateLimitsToday || 0) > 0 ? "text-rose-300" : "text-slate-300"}`}>
                          {k.rateLimitsToday || 0}
                        </p>
                      </div>
                    </div>

                    {(k.lastModel || k.lastUsedAt || k.lastError) && (
                      <div className="text-[10px] text-slate-400 space-y-0.5 pt-0.5 border-t border-slate-800/80">
                        {(k.lastModel || k.lastUsedAt) && (
                          <p className="truncate">
                            Model: <span className="text-sky-300">{k.lastModel || geminiStats.workingModel || "-"}</span>
                            {k.lastUsedAt
                              ? ` · ${new Date(k.lastUsedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`
                              : ""}
                          </p>
                        )}
                        {k.lastError && <p className="text-rose-300/90 truncate" title={k.lastError}>{k.lastError}</p>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="text-[10px] text-slate-400">
              नोट: Google Gemini API हर key की सटीक बची हुई free quota संख्या बाहर से नहीं दिखाता, इसलिए यहाँ हर key की आज की असली <strong>Replies Today</strong>, <strong>Limit Hits (429)</strong> और <strong>Active / Limit Khatam</strong> स्थिति लाइव दिखाई जाती है।
            </p>
          </>
        )}
      </div>

      {/* School+ App NSTA AI (Groq API Keys Live Status, Save & Test) */}
      <div className="bg-slate-900 border border-cyan-500/30 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <div>
              <h4 className="text-sm font-black text-white">
                School+ App NSTA AI — Groq API Keys (Live Check &amp; Pool)
              </h4>
              <p className="text-[11px] text-slate-400">
                App और वेबसाइट के अंदर चलने वाले NSTA AI (चैट + वॉइस Whisper) के लिए Server Env (<code className="text-cyan-300">GROQ_API_KEY_1</code>) या यहाँ से सेव Keys चेक व टेस्ट करें।
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadGroqKeysStatus()}
              disabled={isLoadingGroq}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
            >
              {isLoadingGroq ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleTestGroqKeys()}
              disabled={isTestingGroq}
              className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-black text-[11px] flex items-center gap-1.5 cursor-pointer"
            >
              {isTestingGroq ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
              <span>Test Groq AI</span>
            </button>
          </div>
        </div>

        {groqKeysList.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {groqKeysList.map((gk, idx) => (
              <span
                key={`${gk.keyMask}-${idx}`}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                  gk.status === "ready"
                    ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-300"
                    : "bg-amber-950/50 border-amber-500/40 text-amber-300"
                }`}
              >
                {gk.keyMask} ({gk.source === "env" ? "Env" : "Saved"}) · {gk.status === "ready" ? "Ready" : `Cooldown ${gk.cooldownSec || 0}s`}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-amber-300 font-semibold">
            अभी कोई Groq Key सक्रिय नहीं दिख रही (या SuperAdmin लॉगिन करके नीचे अपनी Key सेव करें / Vercel पर GROQ_API_KEY_1 के बाद Redeploy करें)।
          </p>
        )}

        {groqTestMsg && (
          <p className={`text-[11px] font-bold ${groqTestMsg.startsWith("✅") ? "text-emerald-300" : "text-rose-300"}`}>
            {groqTestMsg}
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="password"
            value={groqInput}
            onChange={(e) => setGroqInput(e.target.value)}
            placeholder="gsk_... (1 या अधिक Keys कॉमा से अलग करके यहाँ सेव करें)"
            className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-[11px]"
          />
          <button
            type="button"
            onClick={() => void handleSaveGroqKeys()}
            disabled={isSavingGroq}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-[11px] flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            {isSavingGroq ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Groq Key Pool</span>
          </button>
        </div>
      </div>

      {/* Render / Koyeb Environment Keys Quick Copy */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
        <h4 className="text-sm font-black text-white">Render.com / Koyeb.com Hosting Keys (1-Click Copy)</h4>
        <p className="text-[11px] text-slate-400">
          ऊपर से <strong>Bot Code ZIP</strong> डाउनलोड करके GitHub repo में डालें, फिर Render Environment Variables में नीचे की keys +{" "}
          <code className="text-amber-300">GEMINI_API_KEY_1</code>, <code className="text-amber-300">GEMINI_API_KEY_2</code>, <code className="text-amber-300">GEMINI_API_KEY_3</code>, <code className="text-amber-300">GEMINI_API_KEY_4</code>, <code className="text-amber-300">GEMINI_API_KEY_5</code>...{" "}
          <strong className="text-emerald-300">जितना मन करे उतनी keys जोड़ सकते हैं</strong> — एक समय में सिर्फ 1 key चलेगी और उसकी limit खत्म होते ही bot अपने-आप अगली key पर shift हो जाएगा!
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
        <div className="p-3 rounded-xl bg-amber-950/35 border border-amber-500/40 text-[11px] text-amber-100 leading-relaxed">
          <strong className="text-amber-300">🔐 Student Fee / Parent Lookup ke liye Zaroori Key:</strong>{" "}
          Render / Koyeb ke Environment Variables me{" "}
          <code className="px-1 py-0.5 rounded bg-slate-950 text-emerald-300 font-mono">SUPABASE_SERVICE_ROLE_KEY</code>{" "}
          zaroor jodein (Supabase Dashboard → Project Settings → API → <strong>service_role (secret)</strong> key). Iske bina security rules (RLS) Bot server ko student aur fee data padhne nahi dete.
        </div>
      </div>

      <WelcomeLetter2027PreviewModal
        isOpen={showWelcomeLetter2027Preview}
        onClose={() => setShowWelcomeLetter2027Preview(false)}
        school={school}
        defaultOwnerName={config.slots?.["1"]?.ownerName || "Nadim Sir"}
        defaultAppUrl={
          config.appDownloadUrl ||
          school?.websiteConfig?.customApkUrl ||
          school?.erpAppUrl ||
          config.portalUrl ||
          "https://lmps27.vercel.app"
        }
      />

      {linkingSlotKey && (() => {
        const slotNum = linkingSlotKey;
        const cfgSlot = config.slots?.[slotNum];
        const liveInfo = liveQrSlotsMap?.[slotNum] || liveServerStatus?.slots?.[slotNum] || {};
        const isConn = liveInfo?.status === "CONNECTED";
        const displayName = (cfgSlot?.ownerName || inferOwnerNameFromSlotLabel(slotNum, cfgSlot?.label) || `Slot ${slotNum}`).trim();
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-5 space-y-4 shadow-2xl text-slate-100 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h4 className="text-sm font-black text-white flex items-center gap-2">
                    <QrCode className="w-4 h-4 text-emerald-400" />
                    <span>WhatsApp Slot #{slotNum}: {displayName}</span>
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Status:{" "}
                    <strong className={isConn ? "text-emerald-400" : "text-amber-300"}>
                      {liveInfo?.status || "CONNECTING"}
                    </strong>
                    {liveInfo?.connectedPhone ? ` (+91 ${liveInfo.connectedPhone})` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLinkingSlotKey(null)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {slotModalError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200">
                  {slotModalError}
                </div>
              )}

              {isConn ? (
                <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-center space-y-1">
                  <p className="text-sm font-black text-emerald-300">✓ Number Active &amp; Connected</p>
                  <p className="text-xs text-emerald-100">
                    Connected Phone: +91 {liveInfo.connectedPhone || liveInfo.phone || "-"}
                  </p>
                  <p className="text-[11px] text-slate-300">
                    Replies: {liveInfo.repliedCount || 0} · Voice Notes: {liveInfo.voiceCount || 0}
                  </p>
                </div>
              ) : liveInfo?.qrDataUrl ? (
                <div className="space-y-2 text-center">
                  <div className="bg-white p-3 rounded-2xl inline-block mx-auto shadow">
                    <img src={liveInfo.qrDataUrl} alt={`Slot ${slotNum} QR`} className="w-52 h-52 block" />
                  </div>
                  <p className="text-[11px] text-slate-300">
                    WhatsApp → ⋮ → <strong>Linked Devices</strong> → <strong>Link a Device</strong> → QR Scan karein
                  </p>
                </div>
              ) : (
                <div className="p-5 rounded-xl bg-slate-950 border border-slate-800 text-center space-y-2">
                  <Loader2 className="w-6 h-6 animate-spin text-amber-400 mx-auto" />
                  <p className="text-xs text-slate-300">
                    {liveInfo?.lastError || "WhatsApp server se QR mangwaya ja raha hai..."}
                  </p>
                </div>
              )}

              {!isConn && (
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-black text-amber-300 uppercase">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>1 Mobile Hai? Phone Number se Link Karein</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={15}
                      value={pairPhoneInput}
                      onChange={(e) => setPairPhoneInput(e.target.value)}
                      placeholder="10-digit WhatsApp No"
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                    />
                    <button
                      type="button"
                      disabled={pairingBusy}
                      onClick={() => void handleRequestInlinePairCode()}
                      className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                    >
                      {pairingBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{pairingBusy ? "Ban raha hai..." : "8-Digit Code Lein"}</span>
                    </button>
                  </div>
                  {liveInfo?.pairingCode && (
                    <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-center space-y-1">
                      <p className="text-xl font-black tracking-[0.25em] text-emerald-300 font-mono">
                        {liveInfo.pairingCode}
                      </p>
                      <p className="text-[10px] text-emerald-100 leading-relaxed">
                        WhatsApp → Linked Devices → Link a Device → <strong>&quot;Link with phone number instead&quot;</strong> me ye code daalein.
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={slotActionBusy}
                  onClick={() => void handleInlineSlotReset()}
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Fresh Reset QR</span>
                </button>
                {isConn && (
                  <button
                    type="button"
                    disabled={slotActionBusy}
                    onClick={() => void handleInlineSlotLogout()}
                    className="flex-1 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Disconnect Number
                  </button>
                )}
                {cleanBotUrl && (
                  <a
                    href={`${cleanBotUrl}/qr/${slotNum}${pinQuery}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-xl bg-amber-600/20 border border-amber-500/40 text-amber-300 text-xs font-bold inline-flex items-center gap-1"
                  >
                    <span>Full Page</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
