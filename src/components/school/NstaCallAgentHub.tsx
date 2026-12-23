import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Bot,
  Plus,
  Play,
  Pause,
  RotateCcw,
  Trash2,
  Edit3,
  PhoneCall,
  Clock,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Volume2,
  Users,
  Wifi,
  WifiOff,
  Save,
  X,
  Phone,
  MessageSquare,
} from "lucide-react";
import type {
  MonthlyFee,
  School,
  SchoolClass,
  SchoolStudent,
} from "../../school-types";
import { hasEliteCallAccess } from "../../school-types";
import { startDirectCall, useNstaCallState } from "../../services/nstaCallService";
import {
  DEFAULT_NSTA_AGENT_TRIGGERS,
  LATEST_DEFAULT_TRIGGER_VERSION,
  analyzeRecordingWithGemini,
  computeStudentDueAmount,
  loadAgentCallReports,
  loadAgentQueue,
  loadAgentTriggers,
  renderAgentScript,
  saveAgentCallReport,
  saveAgentQueue,
  saveAgentTriggers,
  subscribeToAgentReportsRealtime,
  type NstaAgentCallMetadata,
  type NstaAgentCallReport,
  type NstaAgentQueueItem,
  type NstaAgentTrigger,
  type NstaAgentTriggerCategory,
} from "../../services/nstaCallAgentService";
import {
  subscribeToSchoolStudentPresence,
  type StudentPresenceSnapshot,
} from "../../services/studentPresenceService";
import { resolveTelegramUrl } from "../../services/telegramStorageService";
import { saveFeeCallFollowUp } from "../../school-firebase";
import { StudentOnlineDirectory } from "./StudentOnlineDirectory";

interface Props {
  school: School;
  students: SchoolStudent[];
  classes: SchoolClass[];
  fees: MonthlyFee[];
  currentUserId: string;
  currentUserName: string;
  onStartDirectNstaCall?: (student: SchoolStudent) => void;
}

type HubTab = "TRIGGERS" | "QUEUE" | "RECORDINGS" | "STUDENTS";

const PLACEHOLDER_TOKENS = [
  "{student_name}",
  "{class_name}",
  "{due_amount}",
  "{school_name}",
  "{date}",
  "{parent_name}",
];

function formatCountdown(targetMs: number | null, nowMs: number): string {
  if (!targetMs) return "Ready";
  const diffSec = Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
  if (diffSec === 0) return "Ready now";
  const m = Math.floor(diffSec / 60);
  const s = diffSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function cleanPhone10(raw?: string): string {
  const d = String(raw || "").replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : "";
}

export const NstaCallAgentHub: React.FC<Props> = ({
  school,
  students,
  classes,
  fees,
  currentUserId,
  onStartDirectNstaCall,
}) => {
  const callState = useNstaCallState();
  const canUseEliteCalls = hasEliteCallAccess(school);

  const [activeTab, setActiveTab] = useState<HubTab>("TRIGGERS");
  const [triggers, setTriggers] = useState<NstaAgentTrigger[]>(DEFAULT_NSTA_AGENT_TRIGGERS);
  const [queue, setQueue] = useState<NstaAgentQueueItem[]>([]);
  const [reports, setReports] = useState<NstaAgentCallReport[]>([]);
  const [presenceMap, setPresenceMap] = useState<Record<string, StudentPresenceSnapshot>>({});
  const [isLoading, setIsLoading] = useState(true);

  // Trigger Editor state
  const [editingTrigger, setEditingTrigger] = useState<NstaAgentTrigger | null>(null);
  const [isCreatingNewTrigger, setIsCreatingNewTrigger] = useState(false);

  // Queue Launcher state
  const [selectedTriggerId, setSelectedTriggerId] = useState<string>("default_fee_due");
  const [targetFilterMode, setTargetFilterMode] = useState<
    "ALL" | "ONLINE" | "APP_ACTIVE" | "FEE_DUE"
  >("FEE_DUE");
  const [targetClassFilter, setTargetClassFilter] = useState<string>("ALL");
  const [targetSearch, setTargetSearch] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState<Record<string, boolean>>({});
  const [isQueueRunning, setIsQueueRunning] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [analyzingReportId, setAnalyzingReportId] = useState<string | null>(null);

  const queueRef = useRef<NstaAgentQueueItem[]>(queue);
  queueRef.current = queue;
  const presenceRef = useRef<Record<string, StudentPresenceSnapshot>>(presenceMap);
  presenceRef.current = presenceMap;
  const callStateRef = useRef(callState);
  callStateRef.current = callState;
  const isQueueRunningRef = useRef(isQueueRunning);
  isQueueRunningRef.current = isQueueRunning;
  const dialingQueueItemIdRef = useRef<string | null>(null);
  const activeCallToQueueIdRef = useRef<Map<string, string>>(new Map());

  const activeStudents = useMemo(
    () =>
      (students || []).filter(
        (s) => s && s.active !== false && String((s as any).status || "").toLowerCase() !== "deleted"
      ),
    [students]
  );

  // Load persisted Triggers, Queue & Recordings
  useEffect(() => {
    if (!school?.id) return;
    let active = true;
    setIsLoading(true);
    Promise.all([
      loadAgentTriggers(school.id, true),
      loadAgentQueue(school.id, true),
      loadAgentCallReports(school.id, true),
    ])
      .then(([trgs, q, reps]) => {
        if (!active) return;
        setTriggers(trgs);
        setQueue(q);
        setReports(reps);
        if (trgs.length > 0 && !trgs.some((t) => t.id === selectedTriggerId)) {
          setSelectedTriggerId(trgs[0].id);
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [school?.id]);

  // Real-time Student Presence subscription (Admin visibility + instant wake-up for 5-min retry)
  useEffect(() => {
    if (!school?.id) return;
    return subscribeToSchoolStudentPresence(school.id, activeStudents, (map) => {
      setPresenceMap(map);
      // Wake any retry_wait queue item immediately if that student just came Online
      setQueue((prev) => {
        let changed = false;
        const now = Date.now();
        const next = prev.map((item) => {
          if (
            item.status === "retry_wait" &&
            map[item.studentId]?.isOnline &&
            item.nextRetryAt &&
            item.nextRetryAt > now
          ) {
            changed = true;
            return {
              ...item,
              nextRetryAt: now,
              lastOutcomeNote: "Data ON detect hua — turant call ready",
              updatedAt: new Date().toISOString(),
            };
          }
          return item;
        });
        if (changed) {
          void saveAgentQueue(school.id, next);
          return next;
        }
        return prev;
      });
    });
  }, [school?.id, activeStudents]);

  // Real-time Recordings Inbox subscription
  useEffect(() => {
    if (!school?.id) return;
    return subscribeToAgentReportsRealtime(school.id, (report) => {
      setReports((prev) => {
        const next = [report, ...prev.filter((r) => r.id !== report.id)].slice(0, 200);
        return next;
      });
      if (report.recordingUrl) {
        toast.success(`Call recording ready: ${report.studentName} (${report.triggerTitle})`);
      }
    });
  }, [school?.id]);

  // 1-second clock for countdown timers & queue scheduler
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Listen to NSTA Call Status Events for 5-min Auto-Retry Logic
  useEffect(() => {
    const onCallEvent = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail?.callId) return;
      const qId = activeCallToQueueIdRef.current.get(detail.callId);
      if (!qId) return;

      setQueue((prev) => {
        const idx = prev.findIndex((item) => item.id === qId);
        if (idx === -1) return prev;
        const item = prev[idx];
        const next = [...prev];
        const now = Date.now();

        if (detail.status === "ringing_ack") {
          next[idx] = {
            ...item,
            lastOutcomeNote: "Device Online — Ringing",
            updatedAt: new Date().toISOString(),
          };
          void saveAgentQueue(school.id, next);
          return next;
        }

        if (detail.status === "connected") {
          next[idx] = {
            ...item,
            status: "connected",
            lastOutcomeNote: "Connected — Recording chal rahi hai",
            updatedAt: new Date().toISOString(),
          };
          void saveAgentQueue(school.id, next);
          return next;
        }

        if (detail.status === "ended" || detail.status === "rejected" || detail.status === "cancelled" || detail.status === "missed" || detail.status === "busy") {
          if (dialingQueueItemIdRef.current === qId) {
            dialingQueueItemIdRef.current = null;
          }
          activeCallToQueueIdRef.current.delete(detail.callId);

          const wasAnswered =
            item.status === "connected" || Number(detail.durationSec || 0) > 0;

          if (wasAnswered) {
            next[idx] = {
              ...item,
              status: "completed",
              lastOutcomeNote: `Call completed (${detail.durationSec || 1}s) · Recording sent to Admin`,
              activeCallId: undefined,
              updatedAt: new Date().toISOString(),
            };
          } else if (detail.status === "rejected") {
            next[idx] = {
              ...item,
              status: "completed",
              lastOutcomeNote: "Parent ne call decline ki",
              activeCallId: undefined,
              updatedAt: new Date().toISOString(),
            };
          } else {
            // Missed / Offline / Data Off -> Check retry policy!
            const shouldRetry =
              item.retryOnDataOff && item.attempts < item.maxRetries;
            if (shouldRetry) {
              const delayMs = Math.max(1, item.retryDelayMinutes || 5) * 60_000;
              next[idx] = {
                ...item,
                status: "retry_wait",
                nextRetryAt: now + delayMs,
                lastOutcomeNote: detail.ringAckReceived
                  ? `No Answer — Retry in ${item.retryDelayMinutes} min (${item.attempts}/${item.maxRetries})`
                  : `Data OFF / Offline — Retry in ${item.retryDelayMinutes} min (${item.attempts}/${item.maxRetries})`,
                activeCallId: undefined,
                updatedAt: new Date().toISOString(),
              };
            } else {
              next[idx] = {
                ...item,
                status: "exhausted",
                nextRetryAt: null,
                lastOutcomeNote: detail.ringAckReceived
                  ? "No Answer (Max retries complete)"
                  : "Offline / Data OFF (SIM Call ya WhatsApp use karein)",
                activeCallId: undefined,
                updatedAt: new Date().toISOString(),
              };
            }
          }

          void saveAgentQueue(school.id, next);
          return next;
        }

        return prev;
      });
    };

    window.addEventListener("nsta-call-status-event", onCallEvent);
    return () => window.removeEventListener("nsta-call-status-event", onCallEvent);
  }, [school?.id]);

  // Execute one queue item over NSTA WebRTC Call
  const dialQueueItemNow = async (itemId: string) => {
    if (!canUseEliteCalls) {
      toast.error("NSTA Call Agent ke liye Elite Call access chahiye.");
      setIsQueueRunning(false);
      return;
    }
    if (callStateRef.current.phase !== "idle" || dialingQueueItemIdRef.current) {
      return;
    }

    const target = queueRef.current.find((q) => q.id === itemId);
    if (!target) return;

    dialingQueueItemIdRef.current = target.id;
    const attemptNo = (target.attempts || 0) + 1;
    const nowIso = new Date().toISOString();

    const updatedDialing: NstaAgentQueueItem[] = queueRef.current.map((q) =>
      q.id === target.id
        ? {
            ...q,
            status: "dialing",
            attempts: attemptNo,
            lastAttemptAt: Date.now(),
            nextRetryAt: null,
            lastOutcomeNote: `Dialing attempt ${attemptNo}/${q.maxRetries}...`,
            updatedAt: nowIso,
          }
        : q
    );
    setQueue(updatedDialing);
    void saveAgentQueue(school.id, updatedDialing);

    const agentMetadata: NstaAgentCallMetadata = {
      agentCall: true,
      triggerId: target.triggerId,
      triggerCategory: target.triggerCategory,
      triggerTitle: target.triggerTitle,
      scriptText: target.scriptText,
      language: target.language,
      studentId: target.studentId,
      studentName: target.studentName,
      className: target.className,
      parentPhone: target.parentPhone,
      dueAmount: target.dueAmount,
      autoRecord: target.autoRecord,
      sendRecordingToAdmin: target.sendRecordingToAdmin,
      geminiAnalyze: target.geminiAnalyze,
      adminUserId: currentUserId,
    };

    try {
      const callId = await startDirectCall({
        callType: "voice",
        targetIds: [target.studentId],
        targetName: target.studentName,
        targetSubtitle: `${target.className || "Student"} · ${target.triggerTitle}`,
        threadContext: {
          threadType: "SCHOOL_DESK",
          studentId: target.studentId,
          studentName: target.studentName,
          className: target.className,
        },
        agentMetadata,
        customRingTimeoutMs: Math.max(15, target.ringWaitSeconds || 22) * 1000,
      });
      activeCallToQueueIdRef.current.set(callId, target.id);
    } catch (err: any) {
      dialingQueueItemIdRef.current = null;
      const errMsg = String(err?.message || "Call start nahi ho saki");
      toast.error(errMsg);
      const nextAfterErr: NstaAgentQueueItem[] = queueRef.current.map((q) => {
        if (q.id !== target.id) return q;
        const canRetry = q.retryOnDataOff && attemptNo < q.maxRetries;
        return {
          ...q,
          status: canRetry ? "retry_wait" : "exhausted",
          nextRetryAt: canRetry ? Date.now() + (q.retryDelayMinutes || 5) * 60_000 : null,
          lastOutcomeNote: errMsg,
          updatedAt: new Date().toISOString(),
        };
      });
      setQueue(nextAfterErr);
      void saveAgentQueue(school.id, nextAfterErr);
    }
  };

  // Automatic 5-min retry & next-item scheduler
  useEffect(() => {
    if (!isQueueRunning) return;
    const timer = setInterval(() => {
      if (!isQueueRunningRef.current) return;
      if (callStateRef.current.phase !== "idle") return;
      if (dialingQueueItemIdRef.current) return;

      const now = Date.now();
      const candidates = queueRef.current.filter(
        (item) =>
          item.status === "queued" ||
          (item.status === "retry_wait" && (!item.nextRetryAt || item.nextRetryAt <= now))
      );

      if (candidates.length === 0) return;

      // Prefer students who are currently Online first!
      const onlineFirst =
        candidates.find((c) => presenceRef.current[c.studentId]?.isOnline) || candidates[0];
      if (onlineFirst) {
        void dialQueueItemNow(onlineFirst.id);
      }
    }, 1500);

    return () => clearInterval(timer);
  }, [isQueueRunning, canUseEliteCalls]);

  const activeTrigger = useMemo(
    () => triggers.find((t) => t.id === selectedTriggerId) || triggers[0] || DEFAULT_NSTA_AGENT_TRIGGERS[0],
    [triggers, selectedTriggerId]
  );

  // Trigger Actions
  const handleSaveTriggerForm = async () => {
    if (!editingTrigger) return;
    if (!editingTrigger.title.trim() || !editingTrigger.scriptTemplate.trim()) {
      toast.error("Trigger title aur voice script dono bharna zaroori hai.");
      return;
    }

    const savedItem: NstaAgentTrigger = {
      ...editingTrigger,
      title: editingTrigger.title.trim(),
      description: editingTrigger.description.trim() || "Custom school call trigger",
      scriptTemplate: editingTrigger.scriptTemplate.trim(),
      retryDelayMinutes: Math.max(1, Math.min(30, Number(editingTrigger.retryDelayMinutes) || 5)),
      maxRetries: Math.max(1, Math.min(5, Number(editingTrigger.maxRetries) || 3)),
      ringWaitSeconds: Math.max(15, Math.min(45, Number(editingTrigger.ringWaitSeconds) || 22)),
      updatedAt: new Date().toISOString(),
    };

    const exists = triggers.some((t) => t.id === savedItem.id);
    const next = exists
      ? triggers.map((t) => (t.id === savedItem.id ? savedItem : t))
      : [...triggers, savedItem];

    const merged = await saveAgentTriggers(school.id, next);
    setTriggers(merged);
    setSelectedTriggerId(savedItem.id);
    setEditingTrigger(null);
    setIsCreatingNewTrigger(false);
    toast.success(isCreatingNewTrigger ? "Naya Trigger add ho gaya." : "Trigger upgrade/save ho gaya.");
  };

  const handleOpenNewTrigger = () => {
    setIsCreatingNewTrigger(true);
    setEditingTrigger({
      id: `custom_${Date.now().toString(36)}`,
      category: "CUSTOM",
      title: "",
      description: "",
      scriptTemplate:
        "Namaste, {school_name} se {student_name}, Class {class_name} ke liye zaroori soochna hai. Kripya apna jawab record karwayein.",
      language: "hi-IN",
      isDefault: false,
      version: 1,
      enabled: true,
      autoRecord: true,
      sendRecordingToAdmin: true,
      geminiAnalyze: true,
      retryOnDataOff: true,
      retryDelayMinutes: 5,
      maxRetries: 3,
      ringWaitSeconds: 22,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleUpgradeDefaultTrigger = async (triggerId: string) => {
    const def = DEFAULT_NSTA_AGENT_TRIGGERS.find((d) => d.id === triggerId);
    if (!def) return;
    const next = triggers.map((t) =>
      t.id === triggerId
        ? { ...def, updatedAt: new Date().toISOString() }
        : t
    );
    const merged = await saveAgentTriggers(school.id, next);
    setTriggers(merged);
    toast.success(`"${def.title}" latest version v${LATEST_DEFAULT_TRIGGER_VERSION} par upgrade ho gaya.`);
  };

  const handleDeleteCustomTrigger = async (triggerId: string) => {
    const target = triggers.find((t) => t.id === triggerId);
    if (!target || target.isDefault) return;
    const next = triggers.filter((t) => t.id !== triggerId);
    const merged = await saveAgentTriggers(school.id, next);
    setTriggers(merged);
    if (selectedTriggerId === triggerId && merged[0]) {
      setSelectedTriggerId(merged[0].id);
    }
    toast.success("Custom trigger delete ho gaya.");
  };

  // Filtered candidate students for Queue tab
  const candidateStudents = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    return activeStudents
      .map((s) => {
        const dueAmount = computeStudentDueAmount(s, fees);
        const snap = presenceMap[String(s.id)];
        return {
          student: s,
          dueAmount,
          isOnline: Boolean(snap?.isOnline),
          appInstalled: Boolean(snap?.appInstalled),
        };
      })
      .filter((row) => {
        if (targetClassFilter !== "ALL" && String(row.student.classId || "") !== targetClassFilter) {
          return false;
        }
        if (targetFilterMode === "ONLINE" && !row.isOnline) return false;
        if (targetFilterMode === "APP_ACTIVE" && !row.appInstalled) return false;
        if (targetFilterMode === "FEE_DUE" && row.dueAmount <= 0) return false;
        if (!q) return true;
        const hay = `${row.student.name} ${row.student.className || ""} ${row.student.rollNo || ""} ${row.student.phone || ""}`.toLowerCase();
        return hay.includes(q);
      });
  }, [activeStudents, fees, presenceMap, targetClassFilter, targetFilterMode, targetSearch]);

  const enqueueStudents = async (studentList: SchoolStudent[], autoStart: boolean) => {
    if (!activeTrigger) return;
    if (studentList.length === 0) {
      toast.info("Kam se kam 1 student select karein.");
      return;
    }
    const existingPendingIds = new Set(
      queue
        .filter((q) => ["queued", "dialing", "connected", "retry_wait"].includes(q.status))
        .map((q) => `${q.studentId}__${q.triggerId}`)
    );

    const added: NstaAgentQueueItem[] = [];
    for (const s of studentList) {
      const key = `${s.id}__${activeTrigger.id}`;
      if (existingPendingIds.has(key)) continue;
      const dueAmount = computeStudentDueAmount(s, fees);
      const scriptText = renderAgentScript(activeTrigger.scriptTemplate, {
        school,
        student: s,
        dueAmount,
      });
      const phone10 = cleanPhone10((s as any).parentPhone || s.phone);
      added.push({
        id: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        schoolId: school.id,
        triggerId: activeTrigger.id,
        triggerCategory: activeTrigger.category,
        triggerTitle: activeTrigger.title,
        scriptText,
        language: activeTrigger.language,
        studentId: s.id,
        studentName: s.name,
        className: s.className,
        parentPhone: phone10,
        dueAmount,
        autoRecord: activeTrigger.autoRecord,
        sendRecordingToAdmin: activeTrigger.sendRecordingToAdmin,
        geminiAnalyze: activeTrigger.geminiAnalyze,
        retryOnDataOff: activeTrigger.retryOnDataOff,
        retryDelayMinutes: activeTrigger.retryDelayMinutes,
        maxRetries: activeTrigger.maxRetries,
        ringWaitSeconds: activeTrigger.ringWaitSeconds,
        status: "queued",
        attempts: 0,
        nextRetryAt: null,
        lastAttemptAt: null,
        lastOutcomeNote: presenceMap[s.id]?.isOnline
          ? "Online — Call ke liye ready"
          : "Queue me add kiya gaya",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    if (added.length === 0) {
      toast.info("Selected students pehle se is trigger ke queue me hain.");
      if (autoStart) setIsQueueRunning(true);
      return;
    }

    const nextQueue = [...added, ...queue];
    setQueue(nextQueue);
    await saveAgentQueue(school.id, nextQueue);
    setSelectedStudentIds({});
    setActiveTab("QUEUE");
    if (autoStart) {
      setIsQueueRunning(true);
      toast.success(`${added.length} student(s) ke liye Auto-Call Queue shuru hui.`);
    } else {
      toast.success(`${added.length} student(s) queue me add hue.`);
    }
  };

  const handleManualAnalyzeReport = async (report: NstaAgentCallReport) => {
    if (!report.recordingUrl) {
      toast.error("Is call ki audio recording uplabdh nahi hai.");
      return;
    }
    setAnalyzingReportId(report.id);
    const res = await analyzeRecordingWithGemini({
      audioUrl: resolveTelegramUrl(report.recordingUrl),
      mimeType: report.recordingMimeType || "audio/webm",
      triggerTitle: report.triggerTitle,
      triggerCategory: report.triggerCategory,
      scriptSpoken: report.scriptSpoken,
      studentName: report.studentName,
      className: report.className,
    });

    let promiseSaved = report.promiseSavedToFeeLedger || false;
    if (res.ok && res.promiseDate && report.triggerCategory === "FEE_REMINDER" && report.studentId) {
      try {
        await saveFeeCallFollowUp({
          studentId: report.studentId,
          schoolId: school.id,
          studentName: report.studentName,
          className: report.className || "",
          parentPhone: report.parentPhone || "",
          dueAmount: 0,
          promisedDate: res.promiseDate,
          lastCalledAt: new Date().toISOString(),
          callOutcome: "PROMISED",
          note: `NSTA Agent AI (${report.triggerTitle}): ${res.summary || res.transcript}`.slice(0, 240),
          callCount: 1,
        } as any);
        promiseSaved = true;
      } catch {}
    }

    const updated: NstaAgentCallReport = {
      ...report,
      aiTranscript: res.ok ? res.transcript || report.aiTranscript : report.aiTranscript,
      aiSummary: res.ok ? res.summary || report.aiSummary : report.aiSummary,
      extractedPromiseDate: res.ok ? res.promiseDate || report.extractedPromiseDate : report.extractedPromiseDate,
      promiseSavedToFeeLedger: promiseSaved,
      aiStatus: res.ok ? "done" : "error",
      aiError: res.ok ? undefined : res.error,
    };

    await saveAgentCallReport(updated);
    setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setAnalyzingReportId(null);

    if (res.ok) {
      toast.success(
        promiseSaved
          ? `Gemini analysis poora hua aur Promise Date (${res.promiseDate}) save ho gayi.`
          : "Gemini analysis poora hua."
      );
    } else {
      toast.error(res.error || "Gemini analysis fail hua.");
    }
  };

  const queueCounts = useMemo(() => {
    let active = 0;
    let waitingRetry = 0;
    let completed = 0;
    for (const q of queue) {
      if (q.status === "queued" || q.status === "dialing" || q.status === "connected") active += 1;
      else if (q.status === "retry_wait") waitingRetry += 1;
      else if (q.status === "completed") completed += 1;
    }
    return { active, waitingRetry, completed };
  }, [queue]);

  const onlineStudentsCount = useMemo(
    () => activeStudents.filter((s) => presenceMap[String(s.id)]?.isOnline).length,
    [activeStudents, presenceMap]
  );

  return (
    <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-100 p-3 sm:p-4 space-y-4">
      {/* Header Bar */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-emerald-400 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold tracking-tight">
              NSTA School Call Agent
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            5 Default + Custom School Triggers · Pickup par Auto-Voice &amp; Recording · 5-Min Data-Off Retry · Admin Inbox Delivery
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
          <span className="px-2.5 py-1.5 rounded-lg border border-slate-800 bg-slate-950 text-slate-300">
            Triggers: {triggers.length}
          </span>
          <span className="px-2.5 py-1.5 rounded-lg border border-slate-800 bg-slate-950 text-emerald-400">
            Online: {onlineStudentsCount}/{activeStudents.length}
          </span>
          <span className="px-2.5 py-1.5 rounded-lg border border-slate-800 bg-slate-950 text-amber-400">
            5m Retry: {queueCounts.waitingRetry}
          </span>
          <span className="px-2.5 py-1.5 rounded-lg border border-slate-800 bg-slate-950 text-sky-400">
            Recordings: {reports.length}
          </span>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: "TRIGGERS", label: `Call Triggers (${triggers.length})` },
            {
              id: "QUEUE",
              label: `5-Min Auto Queue (${queueCounts.active + queueCounts.waitingRetry})`,
            },
            { id: "RECORDINGS", label: `Admin Recordings (${reports.length})` },
            { id: "STUDENTS", label: `Students Online (${onlineStudentsCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
              activeTab === tab.id
                ? "bg-emerald-600 text-white"
                : "bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: TRIGGERS MANAGER */}
      {activeTab === "TRIGGERS" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-xs text-slate-400">
              Default school triggers ko edit/upgrade karein ya naye school kaam ke liye naya trigger jodein.
            </p>
            <button
              type="button"
              onClick={handleOpenNewTrigger}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Trigger</span>
            </button>
          </div>

          {/* Inline Editor / Upgrade Modal */}
          {editingTrigger && (
            <div className="rounded-xl border border-emerald-500/40 bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">
                  {isCreatingNewTrigger
                    ? "Create New School Call Trigger"
                    : `Edit / Upgrade: ${editingTrigger.title}`}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTrigger(null);
                    setIsCreatingNewTrigger(false);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">Trigger Name</label>
                  <input
                    type="text"
                    value={editingTrigger.title}
                    onChange={(e) =>
                      setEditingTrigger({ ...editingTrigger, title: e.target.value })
                    }
                    placeholder="e.g., Bus Delay / Fee Reminder"
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">Category</label>
                  <select
                    value={editingTrigger.category}
                    onChange={(e) =>
                      setEditingTrigger({
                        ...editingTrigger,
                        category: e.target.value as NstaAgentTriggerCategory,
                      })
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  >
                    <option value="FEE_REMINDER">Fee Due / Tagada</option>
                    <option value="ABSENT_ALERT">Absent / Attendance</option>
                    <option value="EXAM_NOTICE">Exam / Admit Card / Result</option>
                    <option value="PTM_HOLIDAY">PTM / School Holiday</option>
                    <option value="ADMISSION_DOCS">Admission / Documents</option>
                    <option value="CUSTOM">Custom School Work</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Short Description</label>
                <input
                  type="text"
                  value={editingTrigger.description}
                  onChange={(e) =>
                    setEditingTrigger({ ...editingTrigger, description: e.target.value })
                  }
                  placeholder="Is trigger ka main kaam..."
                  className="w-full min-h-[38px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="text-xs font-medium text-slate-300">
                    Call Pickup Voice Script (Agent jo parent ko bolega)
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {PLACEHOLDER_TOKENS.map((tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() =>
                          setEditingTrigger({
                            ...editingTrigger,
                            scriptTemplate: `${editingTrigger.scriptTemplate} ${tok}`.trim(),
                          })
                        }
                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-mono text-emerald-300 cursor-pointer"
                      >
                        {tok}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={editingTrigger.scriptTemplate}
                  onChange={(e) =>
                    setEditingTrigger({ ...editingTrigger, scriptTemplate: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Ring Wait (sec)</label>
                  <input
                    type="number"
                    min={15}
                    max={45}
                    value={editingTrigger.ringWaitSeconds}
                    onChange={(e) =>
                      setEditingTrigger({
                        ...editingTrigger,
                        ringWaitSeconds: Number(e.target.value) || 22,
                      })
                    }
                    className="w-full min-h-[38px] px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono tabular-nums text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Data-Off Retry (min)</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={editingTrigger.retryDelayMinutes}
                    onChange={(e) =>
                      setEditingTrigger({
                        ...editingTrigger,
                        retryDelayMinutes: Number(e.target.value) || 5,
                      })
                    }
                    className="w-full min-h-[38px] px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono tabular-nums text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Max Retries</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={editingTrigger.maxRetries}
                    onChange={(e) =>
                      setEditingTrigger({
                        ...editingTrigger,
                        maxRetries: Number(e.target.value) || 3,
                      })
                    }
                    className="w-full min-h-[38px] px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono tabular-nums text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Language</label>
                  <select
                    value={editingTrigger.language}
                    onChange={(e) =>
                      setEditingTrigger({
                        ...editingTrigger,
                        language: e.target.value as "hi-IN" | "en-IN",
                      })
                    }
                    className="w-full min-h-[38px] px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  >
                    <option value="hi-IN">Hindi / Hinglish</option>
                    <option value="en-IN">English (India)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingTrigger.autoRecord}
                    onChange={(e) =>
                      setEditingTrigger({ ...editingTrigger, autoRecord: e.target.checked })
                    }
                    className="rounded border-slate-700"
                  />
                  <span>Uthate hi Auto Recording Start</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingTrigger.sendRecordingToAdmin}
                    onChange={(e) =>
                      setEditingTrigger({
                        ...editingTrigger,
                        sendRecordingToAdmin: e.target.checked,
                      })
                    }
                    className="rounded border-slate-700"
                  />
                  <span>Call katte hi Admin ko Audio Bhejein</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingTrigger.retryOnDataOff}
                    onChange={(e) =>
                      setEditingTrigger({ ...editingTrigger, retryOnDataOff: e.target.checked })
                    }
                    className="rounded border-slate-700"
                  />
                  <span>Data OFF par 5-min Retry</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingTrigger.geminiAnalyze}
                    onChange={(e) =>
                      setEditingTrigger({ ...editingTrigger, geminiAnalyze: e.target.checked })
                    }
                    className="rounded border-slate-700"
                  />
                  <span>Gemini AI Reply Summary &amp; Promise Date</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingTrigger(null);
                    setIsCreatingNewTrigger(false);
                  }}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg border border-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveTriggerForm}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Trigger</span>
                </button>
              </div>
            </div>
          )}

          {/* Trigger Cards List */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {triggers.map((trg) => (
              <div
                key={trg.id}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white truncate">{trg.title}</h3>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                        <span>{trg.isDefault ? `Default v${trg.version}` : "Custom Trigger"}</span>
                        <span aria-hidden="true">·</span>
                        <span>{trg.autoRecord ? "Auto-Record" : "No Record"}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {trg.retryOnDataOff ? `${trg.retryDelayMinutes}m Retry (${trg.maxRetries}x)` : "Single Try"}
                        </span>
                        {trg.geminiAnalyze && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-400">Gemini Summary</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-400">{trg.description}</p>

                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs text-slate-300 leading-relaxed">
                    {trg.scriptTemplate}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTriggerId(trg.id);
                      setActiveTab("QUEUE");
                    }}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Trigger &amp; Call</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsCreatingNewTrigger(false);
                        setEditingTrigger({ ...trg });
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    {trg.isDefault ? (
                      <button
                        type="button"
                        onClick={() => void handleUpgradeDefaultTrigger(trg.id)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-700 hover:border-emerald-500/50 text-slate-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        title="Reset / Upgrade Default Template"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Upgrade</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleDeleteCustomTrigger(trg.id)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 text-xs font-semibold cursor-pointer"
                        title="Delete Custom Trigger"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: 5-MIN AUTO-RETRY QUEUE */}
      {activeTab === "QUEUE" && (
        <div className="space-y-4">
          {/* Launcher Config */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1 flex-1">
                <label className="text-xs font-medium text-slate-400">Active Trigger</label>
                <select
                  value={activeTrigger?.id || ""}
                  onChange={(e) => setSelectedTriggerId(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-semibold text-white"
                >
                  {triggers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.retryDelayMinutes}m retry · max {t.maxRetries}x)
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-end">
                <button
                  type="button"
                  onClick={() => setIsQueueRunning((v) => !v)}
                  className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    isQueueRunning
                      ? "bg-amber-600 hover:bg-amber-500 text-white"
                      : "bg-emerald-600 hover:bg-emerald-500 text-white"
                  }`}
                >
                  {isQueueRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{isQueueRunning ? "Pause Auto Queue" : "Start Auto Queue"}</span>
                </button>

                {queue.some((q) => q.status === "completed" || q.status === "exhausted") && (
                  <button
                    type="button"
                    onClick={async () => {
                      const next = queue.filter(
                        (q) => q.status !== "completed" && q.status !== "exhausted"
                      );
                      setQueue(next);
                      await saveAgentQueue(school.id, next);
                    }}
                    className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    Clear Done
                  </button>
                )}
              </div>
            </div>

            {/* Target Student Selector */}
            <div className="border-t border-slate-800 pt-3 space-y-2.5">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  value={targetSearch}
                  onChange={(e) => setTargetSearch(e.target.value)}
                  placeholder="Student search karein..."
                  className="flex-1 min-h-[38px] px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                />
                <select
                  value={targetClassFilter}
                  onChange={(e) => setTargetClassFilter(e.target.value)}
                  className="min-h-[38px] px-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                >
                  <option value="ALL">All Classes</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: "FEE_DUE", label: "Fee Due" },
                      { id: "ONLINE", label: "Online" },
                      { id: "APP_ACTIVE", label: "App Active" },
                      { id: "ALL", label: "All" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTargetFilterMode(f.id)}
                      className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                        targetFilterMode === f.id
                          ? "bg-sky-600 text-white"
                          : "bg-slate-950 border border-slate-800 text-slate-400"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-48 overflow-y-auto divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-slate-950">
                {candidateStudents.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    Koi matching student nahi mila.
                  </div>
                ) : (
                  candidateStudents.slice(0, 80).map(({ student, dueAmount, isOnline }) => {
                    const checked = Boolean(selectedStudentIds[student.id]);
                    return (
                      <label
                        key={student.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-slate-900/60"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedStudentIds((prev) => ({
                                ...prev,
                                [student.id]: e.target.checked,
                              }))
                            }
                          />
                          <span className="font-semibold text-white truncate">{student.name}</span>
                          <span className="text-slate-400 truncate">{student.className}</span>
                          {dueAmount > 0 && (
                            <span className="font-mono tabular-nums text-amber-400">
                              ₹{dueAmount}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-medium shrink-0 inline-flex items-center gap-1 ${
                            isOnline ? "text-emerald-400" : "text-slate-500"
                          }`}
                        >
                          {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                          <span>{isOnline ? "Online" : "Offline"}</span>
                        </span>
                      </label>
                    );
                  })
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, boolean> = {};
                    candidateStudents.slice(0, 50).forEach((c) => {
                      next[c.student.id] = true;
                    });
                    setSelectedStudentIds(next);
                  }}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Select Visible ({Math.min(50, candidateStudents.length)})
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const picked = activeStudents.filter((s) => selectedStudentIds[s.id]);
                      void enqueueStudents(picked, false);
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Add to Queue
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const picked = activeStudents.filter((s) => selectedStudentIds[s.id]);
                      void enqueueStudents(picked, true);
                    }}
                    className="min-h-[38px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Trigger &amp; Start Calling</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Active & 5-Min Retry Queue List */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs font-semibold">
              <span>Live Call Queue &amp; 5-Min Data-Off Retries</span>
              <span className="font-mono tabular-nums text-slate-400">
                {queue.length} Total
              </span>
            </div>

            {queue.length === 0 ? (
              <div className="py-12 px-4 text-center text-xs text-slate-400 space-y-1">
                <Clock className="w-7 h-7 mx-auto opacity-40" />
                <p className="font-semibold text-slate-300">Abhi queue khali hai</p>
                <p>
                  Upar se students select karein — agar kisi ka mobile data OFF mila toh system har 5 minute me auto retry karega.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80 max-h-[460px] overflow-y-auto">
                {queue.map((item) => {
                  const isStudentOnline = Boolean(presenceMap[item.studentId]?.isOnline);
                  const phone10 = cleanPhone10(item.parentPhone);
                  return (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-white">{item.studentName}</span>
                          {item.className && (
                            <span className="text-xs text-slate-400">· {item.className}</span>
                          )}
                          <span className="text-xs text-emerald-400">· {item.triggerTitle}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                          <span className="font-mono tabular-nums">
                            Try {item.attempts}/{item.maxRetries}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={isStudentOnline ? "text-emerald-400" : "text-slate-400"}>
                            {isStudentOnline ? "Data ON" : "Offline"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.lastOutcomeNote}</span>
                          {item.status === "retry_wait" && item.nextRetryAt && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums text-amber-400">
                                Retry in {formatCountdown(item.nextRetryAt, nowMs)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        {(item.status === "queued" ||
                          item.status === "retry_wait" ||
                          item.status === "exhausted") && (
                          <button
                            type="button"
                            onClick={() => void dialQueueItemNow(item.id)}
                            className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                            <span>Call Now</span>
                          </button>
                        )}
                        {item.status === "exhausted" && phone10 && (
                          <a
                            href={`tel:+91${phone10}`}
                            className="min-h-[36px] px-3 rounded-lg border border-sky-500/40 text-sky-400 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>SIM Call</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const next = queue.filter((q) => q.id !== item.id);
                            setQueue(next);
                            await saveAgentQueue(school.id, next);
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-800 text-slate-400 hover:text-rose-400 cursor-pointer"
                          title="Remove"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ADMIN RECORDINGS INBOX */}
      {activeTab === "RECORDINGS" && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs font-semibold">
            <span>Admin Call Recordings &amp; AI Summaries</span>
            <span className="font-mono tabular-nums text-slate-400">
              {reports.length} Recordings
            </span>
          </div>

          {isLoading && reports.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading recordings...</div>
          ) : reports.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs text-slate-400 space-y-1.5">
              <Volume2 className="w-8 h-8 mx-auto opacity-40" />
              <p className="font-semibold text-slate-300">Abhi koi agent recording nahi aayi hai</p>
              <p>
                Jaise hi koi parent NSTA Agent call uthayega aur baat khatam hogi, audio recording yahan aur School Desk inbox me auto delivery ho jayegi.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-[600px] overflow-y-auto">
              {reports.map((rep) => (
                <div key={rep.id} className="p-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-white">{rep.studentName}</span>
                        {rep.className && (
                          <span className="text-xs text-slate-400">· {rep.className}</span>
                        )}
                        <span className="text-xs text-emerald-400">· {rep.triggerTitle}</span>
                      </div>
                      <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                        {new Date(rep.createdAt).toLocaleString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {" · "}
                        {rep.durationSec || rep.recordingDurationSec || 0}s
                        {" · "}
                        {rep.status === "recorded" ? "Recording Saved" : "No Audio"}
                      </div>
                    </div>

                    {rep.recordingUrl && (
                      <button
                        type="button"
                        disabled={analyzingReportId === rep.id}
                        onClick={() => void handleManualAnalyzeReport(rep)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-700 hover:border-emerald-500/60 text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {analyzingReportId === rep.id
                            ? "Analyzing..."
                            : rep.aiSummary
                            ? "Re-Analyze Gemini"
                            : "Analyze with Gemini"}
                        </span>
                      </button>
                    )}
                  </div>

                  {rep.recordingUrl && (
                    <audio
                      controls
                      preload="metadata"
                      src={resolveTelegramUrl(rep.recordingUrl)}
                      className="w-full h-10"
                    />
                  )}

                  {(rep.aiSummary || rep.aiTranscript || rep.extractedPromiseDate || rep.aiError) && (
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs space-y-1.5">
                      {rep.aiSummary && (
                        <p className="text-slate-200">
                          <span className="font-semibold text-emerald-400">AI Summary: </span>
                          {rep.aiSummary}
                        </p>
                      )}
                      {rep.aiTranscript && (
                        <p className="text-slate-400">
                          <span className="font-semibold text-slate-300">Parent Transcript: </span>
                          {rep.aiTranscript}
                        </p>
                      )}
                      {rep.extractedPromiseDate && (
                        <p className="text-amber-400 inline-flex items-center gap-1.5 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            Promise Date: {rep.extractedPromiseDate}
                            {rep.promiseSavedToFeeLedger ? " (Fee Tracker me Auto-Updated)" : ""}
                          </span>
                        </p>
                      )}
                      {rep.aiError && (
                        <p className="text-rose-400 inline-flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>{rep.aiError}</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: STUDENT ONLINE & APP DIRECTORY */}
      {activeTab === "STUDENTS" && (
        <StudentOnlineDirectory
          school={school}
          students={activeStudents}
          classes={classes}
          presenceMap={presenceMap}
          onStartAgentCall={(student) => {
            void enqueueStudents([student], true);
          }}
          onStartDirectNstaCall={onStartDirectNstaCall}
        />
      )}
    </div>
  );
};

export default NstaCallAgentHub;
