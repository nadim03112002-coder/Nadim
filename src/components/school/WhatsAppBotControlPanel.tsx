import React, { useEffect, useMemo, useState } from "react";
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  ListChecks,
  Loader2,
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
import type {
  AttendanceRecord,
  MonthlyFee,
  School,
  SchoolHomework,
  SchoolNotice,
  SchoolStudent,
} from "../../school-types";
import {
  getAllSchoolAttendance,
  getHomework,
  getLocalAttendance,
  getLocalFees,
  getNotices,
  getSchoolFeeHistory,
  todayStr,
} from "../../school-firebase";
import {
  getFeeCollectedAmount,
  getFeePaidDateStr,
  isFeePaidRecord,
} from "../../utils/paymentBreakdown";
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

export interface WhatsAppBotConfigRecord {
  id: string;
  schoolId?: string;
  enabled: boolean;
  replyMode: "SMART_PERSONAL_SAFE" | "ALL_INCOMING";
  autoMenuOnHi?: boolean;
  voiceNoteEnabled?: boolean;
  leadCaptureEnabled?: boolean;
  enableStaffAssistant?: boolean;
  humanPauseMinutes: number;
  botServerUrl: string;
  botDashboardPin?: string;
  portalUrl: string;
  liveNotice: string;
  systemPrompt: string;
  ignorePhones: string[];
  staffPhones?: string[];
  syncParentDirectory: boolean;
  lastDirectorySyncAt?: string;
  syncedParentCount?: number;
  syncedNoticeCount?: number;
  slots: {
    "1": { enabled: boolean; label: string; phone?: string };
    "2": { enabled: boolean; label: string; phone?: string };
  };
  updatedAt?: string;
}

const normalize10 = (raw?: string | null): string => {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
};

const buildDefaultPrompt = (school: School | null): string => {
  const name = school?.name || "Life Maker Public School";
  const address = school?.address || "Affour, Nagra, Saran";
  const phone = school?.phone || "9525400122, 9835763641";
  return `Tum ${name} (${address}) ke AI WhatsApp Assistant ho.
Tumhara kaam parents aur new admission visitors ke sawalon ka vinamrata se chhota, clear aur sahi jawab dena hai (Hindi, Hinglish ya English — jis bhasha me sawaal ho).
- Classes: Nursery se Class 10 tak (CBSE pattern)
- Online Admission & Portal: https://lmps27.vercel.app
- School Contact: ${phone}
Niyam:
1. Agar unknown visitor ho to sirf upar di gayi public school jankari aur admission link do — kisi student ka personal data bilkul mat batao.
2. Agar verified parent ka data context me diya gaya ho, to sirf wahi verified info vinamrata se batao.
3. Agar koi aisi baat pooche jo context me nahi hai (jaise special fee discount ya personal complaint), to kaho: "Is vishay par sahi jankari ke liye kripya school office me call ya visit karein (${phone})."
4. Kabhi khud se nakli fee, date ya result mat banao. Jawab 3-5 line me chhota aur saaf rakho.`;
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
      humanPauseMinutes: 120,
      botServerUrl: "",
      botDashboardPin: "",
      portalUrl: "https://lmps27.vercel.app",
      liveNotice: "",
      systemPrompt: buildDefaultPrompt(school),
      ignorePhones: [],
      staffPhones: [],
      syncParentDirectory: true,
      slots: {
        "1": { enabled: true, label: "Number 1 (Nadim Sir)", phone: school?.phone || "" },
        "2": { enabled: true, label: "Number 2 (Bhai / Ehsan Sir)", phone: "" },
      },
    };
  });

  const [ignoreInput, setIgnoreInput] = useState(() => (config.ignorePhones || []).join(", "));
  const [staffInput, setStaffInput] = useState(() => (config.staffPhones || []).join(", "));
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncingParents, setIsSyncingParents] = useState(false);
  const [isCheckingLive, setIsCheckingLive] = useState(false);
  const [isRefreshingInsights, setIsRefreshingInsights] = useState(false);
  const [liveServerStatus, setLiveServerStatus] = useState<any>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [chatLogs, setChatLogs] = useState<WhatsAppBotLogEntry[]>([]);
  const [admissionLeads, setAdmissionLeads] = useState<WhatsAppBotLeadEntry[]>([]);
  const [activeInsightTab, setActiveInsightTab] = useState<"leads" | "logs">("leads");

  const loadLogsAndLeads = async (sid: string) => {
    setIsRefreshingInsights(true);
    try {
      const [logsDocs, leadsDocs] = await Promise.all([
        loadSchoolSubcollection<any>(sid, "whatsapp_bot_logs", `school_whatsapp_bot_logs_${sid}`).catch(() => []),
        loadSchoolSubcollection<any>(sid, "whatsapp_bot_leads", `school_whatsapp_bot_leads_${sid}`).catch(() => []),
      ]);
      const logsMain = Array.isArray(logsDocs) ? logsDocs.find((d) => d.id === "main") || logsDocs[0] : null;
      const leadsMain = Array.isArray(leadsDocs) ? leadsDocs.find((d) => d.id === "main") || leadsDocs[0] : null;
      if (Array.isArray(logsMain?.logs)) setChatLogs(logsMain.logs);
      if (Array.isArray(leadsMain?.leads)) setAdmissionLeads(leadsMain.leads);
    } catch {} finally {
      setIsRefreshingInsights(false);
    }
  };

  useEffect(() => {
    if (!school?.id) return;
    let active = true;
    loadSchoolSubcollection<WhatsAppBotConfigRecord>(school.id, "whatsapp_bot_config", storageKey)
      .then((docs) => {
        if (!active || !Array.isArray(docs) || docs.length === 0) return;
        const main = docs.find((d) => d.id === "main") || docs[0];
        if (main) {
          setConfig((prev) => ({
            ...prev,
            ...main,
            autoMenuOnHi: main.autoMenuOnHi !== false,
            voiceNoteEnabled: main.voiceNoteEnabled !== false,
            leadCaptureEnabled: main.leadCaptureEnabled !== false,
            enableStaffAssistant: main.enableStaffAssistant !== false,
          }));
          setIgnoreInput((main.ignorePhones || []).join(", "));
          setStaffInput((main.staffPhones || []).join(", "));
        }
      })
      .catch(() => {});
    void loadLogsAndLeads(school.id);
    return () => {
      active = false;
    };
  }, [school?.id, storageKey]);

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

  const handleSyncParentDirectory = async () => {
    if (!school?.id) {
      toast.error("School ID उपलब्ध नहीं है।");
      return;
    }
    setIsSyncingParents(true);
    try {
      const todayDate = todayStr();
      const [attRecords, feeRecords, hwRecords, noticeRecords] = await Promise.all([
        getAllSchoolAttendance(school.id).catch(() => getLocalAttendance(school.id) || []),
        getSchoolFeeHistory(school.id).catch(() => getLocalFees(school.id) || []),
        getHomework(school.id).catch(() => [] as SchoolHomework[]),
        getNotices(school.id).catch(() => [] as SchoolNotice[]),
      ]);

      // Map today's attendance by studentId
      const todayAttMap = new Map<string, string>();
      for (const rec of (attRecords || []) as AttendanceRecord[]) {
        if (rec?.date !== todayDate || !rec.students) continue;
        for (const [stuId, entry] of Object.entries(rec.students)) {
          if (!entry) continue;
          const st = String(entry.status || "").toLowerCase();
          let label = entry.present ? "Present ✓" : "Absent ✗";
          if (st === "late") label = `Present (Late${entry.inTime ? ` - ${entry.inTime}` : ""})`;
          else if (st === "half_day") label = "Half Day";
          else if (st === "leave") label = "On Leave";
          else if (entry.present && entry.inTime) label = `Present ✓ (${entry.inTime})`;
          todayAttMap.set(stuId, label);
        }
      }

      // Map fee summary per studentId
      const feesByStudent = new Map<string, MonthlyFee[]>();
      for (const f of (feeRecords || []) as MonthlyFee[]) {
        if (!f || f.cancelled || !f.studentId) continue;
        const arr = feesByStudent.get(f.studentId) || [];
        arr.push(f);
        feesByStudent.set(f.studentId, arr);
      }

      const buildFeeStatusText = (studentId: string): string => {
        const list = feesByStudent.get(studentId) || [];
        if (list.length === 0) return "App me Fee section dekhein";
        const unpaidList = list.filter((f) => !isFeePaidRecord(f) || Number(f.balanceDue || 0) > 0);
        if (unpaidList.length > 0) {
          const totalDue = unpaidList.reduce((sum, f) => {
            const bal = Number(f.balanceDue || 0);
            if (bal > 0) return sum + bal;
            return sum + (f.paid ? 0 : Number(f.amount || 0));
          }, 0);
          const months = Array.from(
            new Set(unpaidList.map((f) => f.month).filter(Boolean))
          ).slice(-2);
          if (totalDue > 0) {
            return `Pending Dues: ₹${totalDue}${months.length ? ` (${months.join(", ")})` : ""}`;
          }
        }
        const paidSorted = [...list]
          .filter((f) => isFeePaidRecord(f))
          .sort((a, b) => String(b.paidDate || b.month || "").localeCompare(String(a.paidDate || a.month || "")));
        const latest = paidSorted[0];
        if (latest) {
          return `Paid ✓ (${latest.month || "Latest"}${latest.receiptNo ? `, Receipt ${latest.receiptNo}` : ""})`;
        }
        return "App me Fee section dekhein";
      };

      const buildLatestReceiptText = (studentId: string): string => {
        const list = feesByStudent.get(studentId) || [];
        const paidSorted = [...list]
          .filter((f) => isFeePaidRecord(f))
          .sort((a, b) => String(b.paidDate || b.month || "").localeCompare(String(a.paidDate || a.month || "")));
        const latest = paidSorted[0];
        if (!latest) return "";
        const amt = getFeeCollectedAmount(latest);
        const dt = getFeePaidDateStr(latest);
        return `${latest.receiptNo ? `#${latest.receiptNo}` : latest.month || "Paid"}${
          amt > 0 ? ` (₹${amt})` : ""
        }${dt ? ` on ${dt}` : ""}`;
      };

      // Map latest homework per classId
      const latestHwByClass = new Map<string, string>();
      const sortedHw = [...((hwRecords || []) as SchoolHomework[])].sort((a, b) =>
        String(b.createdAt || b.dueDate || "").localeCompare(String(a.createdAt || a.dueDate || ""))
      );
      for (const hw of sortedHw) {
        if (!hw?.classId || latestHwByClass.has(hw.classId)) continue;
        latestHwByClass.set(
          hw.classId,
          `${hw.subjectName ? `${hw.subjectName}: ` : ""}${hw.title}${hw.dueDate ? ` (Due: ${hw.dueDate})` : ""}`
        );
      }

      const parentMap: Record<
        string,
        {
          parentName: string;
          students: Array<{
            name: string;
            className: string;
            rollNo?: string;
            todayAttendance?: string;
            feeStatus?: string;
            latestReceiptInfo?: string;
            latestHomework?: string;
          }>;
        }
      > = {};

      // Staff daily summary counters
      let todayPresentCount = 0;
      let todayAbsentCount = 0;
      let todayNotMarkedCount = 0;
      const classBuckets = new Map<string, { className: string; total: number; present: number; absent: number }>();

      for (const stu of students) {
        const clsName = stu.className || stu.classId || "Other";
        if (!classBuckets.has(clsName)) {
          classBuckets.set(clsName, { className: clsName, total: 0, present: 0, absent: 0 });
        }
        const cb = classBuckets.get(clsName)!;
        cb.total += 1;

        const attStr = todayAttMap.get(stu.id);
        if (!attStr) {
          todayNotMarkedCount += 1;
        } else if (attStr.startsWith("Absent")) {
          todayAbsentCount += 1;
          cb.absent += 1;
        } else {
          todayPresentCount += 1;
          cb.present += 1;
        }

        const phones = new Set<string>();
        const rawPhones = [
          stu.phone,
          (stu as any).whatsappNo,
          (stu as any).parentPhone,
          (stu as any).mobile,
          (stu as any).fatherWhatsapp,
          (stu as any).motherPhone,
          (stu as any).emergencyPhone,
        ];
        for (const rp of rawPhones) {
          const p10 = normalize10(rp);
          if (p10.length === 10) phones.add(p10);
        }

        const receiptInfo = buildLatestReceiptText(stu.id);
        const stuSummary = {
          name: stu.name || "Student",
          className: stu.className || "",
          ...(stu.rollNo ? { rollNo: String(stu.rollNo) } : {}),
          todayAttendance: attStr || "Not marked today",
          feeStatus: buildFeeStatusText(stu.id),
          ...(receiptInfo ? { latestReceiptInfo: receiptInfo } : {}),
          latestHomework:
            latestHwByClass.get(stu.classId) || "Naya homework portal par dekhein",
        };

        for (const p10 of phones) {
          if (!parentMap[p10]) {
            parentMap[p10] = {
              parentName: stu.fatherName || stu.motherName || "Parent / Guardian",
              students: [],
            };
          }
          if (!parentMap[p10].students.some((x) => x.name === stuSummary.name && x.className === stuSummary.className)) {
            parentMap[p10].students.push(stuSummary);
          }
        }
      }

      // Fee totals for Principal/Director Staff Assistant
      const monthPrefix = todayDate.slice(0, 7);
      let todayFeeCollected = 0;
      let monthFeeCollected = 0;
      let pendingDuesTotal = 0;
      for (const f of (feeRecords || []) as MonthlyFee[]) {
        if (!f || f.cancelled) continue;
        if (isFeePaidRecord(f)) {
          const amt = getFeeCollectedAmount(f);
          const pd = getFeePaidDateStr(f);
          if (pd === todayDate) todayFeeCollected += amt;
          if (pd.startsWith(monthPrefix)) monthFeeCollected += amt;
          if (Number(f.balanceDue || 0) > 0) pendingDuesTotal += Number(f.balanceDue || 0);
        } else {
          pendingDuesTotal += Number(f.balanceDue || f.amount || 0);
        }
      }

      const staffSummary = {
        date: todayDate,
        totalStudents: students.length,
        todayPresent: todayPresentCount,
        todayAbsent: todayAbsentCount,
        todayNotMarked: todayNotMarkedCount,
        classWiseAttendance: Array.from(classBuckets.values()),
        todayFeeCollected,
        monthFeeCollected,
        pendingDuesTotal,
        syncedLabel: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
      };

      const topNotices = [...((noticeRecords || []) as SchoolNotice[])]
        .sort((a, b) => String(b.date || b.createdAt || "").localeCompare(String(a.date || a.createdAt || "")))
        .slice(0, 5)
        .map((n) => ({
          title: n.title || "Notice",
          content: String(n.content || "").slice(0, 180),
          type: n.type || "notice",
          date: n.date || "",
        }));

      const count = Object.keys(parentMap).length;
      const noticeCount = topNotices.length;
      await saveSchoolSubdoc(school.id, "whatsapp_bot_directory", {
        id: "main",
        schoolId: school.id,
        parents: parentMap,
        parentCount: count,
        notices: topNotices,
        staffSummary,
        schoolMeta: {
          name: school.name || "Life Maker Public School",
          address: school.address || "Affour, Nagra, Saran",
          phone: school.phone || "9525400122, 9835763641",
        },
        syncedAt: new Date().toISOString(),
      });

      const nowIso = new Date().toISOString();
      const updatedCfg: WhatsAppBotConfigRecord = {
        ...config,
        lastDirectorySyncAt: nowIso,
        syncedParentCount: count,
        syncedNoticeCount: noticeCount,
      };
      await handleSaveConfig(updatedCfg);
      toast.success(
        `✅ ${count} अभिभावक (Attendance, Fees, Receipts, Homework), Staff Report व ${noticeCount} नोटिस सिंक हो गए!`
      );
    } catch {
      toast.error("Live App Data सिंक नहीं हो सका।");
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
              <span>2-Number Smart WhatsApp AI Assistant (Gemini + Baileys)</span>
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
              यह AI Bot आपके <strong className="text-slate-200">2 पोस्टर नंबरों</strong> पर आने वाले संदेशों का अपने आप जवाब देगा।{" "}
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

      {/* Master Toggle & Bot URL Connection */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 2 Number Slots Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-sky-400" />
              <h4 className="text-sm font-black text-white">2-WhatsApp Number कनेक्शन</h4>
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

          {(["1", "2"] as const).map((slotKey) => {
            const slot = config.slots[slotKey];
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
                      {liveSlot?.phone ? `Connected: +91 ${liveSlot.phone} (${liveSlot.repliedCount || 0} replies)` : "QR स्कैन करने के लिए दाईं ओर क्लिक करें"}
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
                <span>दोनों नंबरों का Combined QR पेज खोलें →</span>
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
                  onClick={handleSyncParentDirectory}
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
          <label className="block font-bold text-slate-300 mb-1">स्कूल AI निर्देश (System Prompt)</label>
          <textarea
            rows={5}
            value={config.systemPrompt}
            onChange={(e) => setConfig({ ...config, systemPrompt: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white leading-relaxed"
          />
        </div>
      </div>

      {/* Live Admission Leads & Chat Logs Summary */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-sky-400" />
            <h4 className="text-sm font-black text-white">WhatsApp Leads &amp; Chat Activity Logs</h4>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveInsightTab("leads")}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                activeInsightTab === "leads"
                  ? "bg-sky-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              Admission Leads ({admissionLeads.filter((l) => l.status !== "CONTACTED").length} New)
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
              onClick={() => school?.id && void loadLogsAndLeads(school.id)}
              disabled={isRefreshingInsights}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
              title="Refresh Logs & Leads"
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
          ऊपर से <strong>Bot Code ZIP</strong> डाउनलोड करके नए GitHub repo में डालें, फिर Render पर फ्री Web Service बनाकर नीचे की keys + अपनी फ्री{" "}
          <code className="text-amber-300">GEMINI_API_KEY</code> डाल दें:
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
