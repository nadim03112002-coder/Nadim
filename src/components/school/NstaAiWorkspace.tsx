import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  BookOpen,
  Bus,
  CalendarCheck,
  CreditCard,
  GraduationCap,
  HelpCircle,
  Loader2,
  LogIn,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Volume2,
  VolumeX,
  X,
  Award,
  QrCode,
  Users,
  Pause,
} from "lucide-react";
import { authFetch } from "../../utils/authFetch";
import { useBackHandler } from "../../utils/backNavigation";
import {
  cleanTextForSpeech,
  speakNotification,
  stopVoiceNotification,
} from "../../utils/voiceNotifyEngine";

export type NstaAiMode =
  | "public_website"
  | "login_help"
  | "student_parent"
  | "school_admin";

export type NstaAiActionType =
  | "NONE"
  | "OPEN_FEES"
  | "OPEN_ATTENDANCE"
  | "OPEN_HOMEWORK"
  | "OPEN_BUS"
  | "OPEN_UPDATES"
  | "OPEN_CALL_DESK"
  | "OPEN_PROFILE"
  | "OPEN_ADVANCE"
  | "OPEN_EXAMS"
  | "OPEN_IDCARD"
  | "OPEN_TEACHERS"
  | "OPEN_ADMISSION"
  | "OPEN_LOGIN"
  | "OPEN_VERIFY"
  | "OPEN_ENTRANCE"
  | "OPEN_WEBSITE"
  | "OPEN_FEE_SCANNER"
  | "OPEN_WHATSAPP_BOT"
  | "OPEN_FEE_TAGADA"
  | "OPEN_ABSENTEE"
  | "OPEN_STORE"
  | "OPEN_FACE_KIOSK";

export interface NstaAiChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  speechText?: string;
  engine?: "zero_api" | "gemini" | "groq" | "local_fallback";
  action?: {
    type: NstaAiActionType;
    label: string;
  };
  createdAt: number;
}

interface PausedSpeechSnapshot {
  messageId: string;
  fullText: string;
  remainingText: string;
  pausedAt: number;
}

interface NstaSessionBucket {
  messages: NstaAiChatMessage[];
  pausedSpeech: PausedSpeechSnapshot | null;
}

const nstaSessionStore = new Map<string, NstaSessionBucket>();

function computeResumeWordStart(text: string, approxOffset: number): number {
  const clean = text.trim();
  if (!clean || approxOffset <= 0) return 0;
  if (approxOffset >= clean.length - 6) return clean.length;
  // Step back to nearest word boundary so a split word is never spoken half-cut
  let idx = Math.min(approxOffset, clean.length - 1);
  while (idx > 0 && !/\s/.test(clean[idx])) {
    idx--;
  }
  while (idx < clean.length && /\s/.test(clean[idx])) {
    idx++;
  }
  return idx;
}

export interface NstaAiContextSnapshot {
  schoolId?: string;
  schoolName?: string;
  schoolPhone?: string;
  schoolAddress?: string;
  sessionLabel?: string;
  admissionsOpen?: boolean;
  classesSummary?: string;
  feeSummary?: string;
  recentNotices?: string[];
  studentName?: string;
  className?: string;
  rollNo?: string;
  pendingDues?: number;
  totalPaid?: number;
  todayAttendance?: string;
  monthAttendanceStats?: string;
  latestHomework?: string;
  busInfo?: string;
  adminName?: string;
  adminTotalStudents?: number;
  adminPresentToday?: number;
  adminAbsentToday?: number;
  adminCollectedToday?: number;
  adminTotalPendingDues?: number;
  adminPendingUpiCount?: number;
  adminLowStockCount?: number;
  adminBotConfigured?: boolean;
  adminTopDefaulters?: string[];
}

interface WorkspaceProps {
  mode: NstaAiMode;
  context: NstaAiContextSnapshot;
  theme?: "white" | "black" | "current";
  onAction?: (actionType: NstaAiActionType) => void;
  onClose?: () => void;
  embedded?: boolean;
}

function getActionIcon(actionType: NstaAiActionType) {
  switch (actionType) {
    case "OPEN_FEES":
      return CreditCard;
    case "OPEN_ATTENDANCE":
      return CalendarCheck;
    case "OPEN_HOMEWORK":
    case "OPEN_ADVANCE":
      return BookOpen;
    case "OPEN_EXAMS":
      return Award;
    case "OPEN_IDCARD":
      return QrCode;
    case "OPEN_TEACHERS":
      return Users;
    case "OPEN_BUS":
      return Bus;
    case "OPEN_UPDATES":
      return Bell;
    case "OPEN_CALL_DESK":
      return PhoneCall;
    case "OPEN_ADMISSION":
      return UserPlus;
    case "OPEN_LOGIN":
      return LogIn;
    case "OPEN_VERIFY":
      return ShieldCheck;
    case "OPEN_ENTRANCE":
      return GraduationCap;
    case "OPEN_FEE_SCANNER":
    case "OPEN_FEE_TAGADA":
      return CreditCard;
    case "OPEN_WHATSAPP_BOT":
    case "OPEN_ABSENTEE":
    case "OPEN_STORE":
      return Bell;
    case "OPEN_FACE_KIOSK":
      return CalendarCheck;
    default:
      return ArrowRight;
  }
}

export const NstaAiWorkspace: React.FC<WorkspaceProps> = ({
  mode,
  context,
  theme = "current",
  onAction,
  onClose,
  embedded = false,
}) => {
  const isWhite = theme === "white";
  const isBlack = theme === "black";

  const schoolLabel = String(context.schoolName || "SCHOOL+").trim();
  const studentLabel = String(context.studentName || "").trim();

  const initialGreeting = (() => {
    if (mode === "school_admin") {
      const adminLabel = String(context.adminName || "Principal").trim();
      return `Namaste ${adminLabel}! Main ${schoolLabel} ka NSTA Admin AI hoon. Aap mujhse normal baat kar sakte hain, parents notice ya WhatsApp message likhwa sakte hain, aur aaj ki collection, bakaya, attendance ya fee copy scan ke baare me poochh sakte hain.`;
    }
    if (mode === "student_parent") {
      return `Namaste${studentLabel ? ` (${studentLabel})` : ""}! Main ${schoolLabel} ka NSTA AI hoon. Fee dues, aaj ki haziri, homework, bus location ya call ke liye neeche button dabaye ya bolkar poochhein.`;
    }
    if (mode === "login_help") {
      return `Namaste! Main ${schoolLabel} Login Helper AI hoon. Aap Student ID/Password, ID Card QR Scan ya Face ID se login kar sakte hain. Koi problem ho to poochhein.`;
    }
    return `Namaste! ${schoolLabel} ke NSTA AI me swagat hai. School ki fees, online admission, classes, bus route ya portal login ke baare me kuch bhi poochhein.`;
  })();

  const sessionKey = `${mode}::${context.schoolId || "default"}::${context.adminName || context.studentName || "guest"}`;

  const [messages, setMessages] = useState<NstaAiChatMessage[]>(() => {
    const saved = nstaSessionStore.get(sessionKey);
    if (saved && Array.isArray(saved.messages) && saved.messages.length > 0) {
      return saved.messages;
    }
    return [
      {
        id: "welcome_ai",
        role: "assistant",
        text: initialGreeting,
        speechText: initialGreeting,
        engine: "zero_api",
        createdAt: Date.now(),
      },
    ];
  });
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [voiceAutoRead, setVoiceAutoRead] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isCurrentlySpeaking, setIsCurrentlySpeaking] = useState(false);
  const [resumedBannerText, setResumedBannerText] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<any>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const voiceAutoReadRef = useRef(voiceAutoRead);
  voiceAutoReadRef.current = voiceAutoRead;

  const activeSpeechRef = useRef<{
    messageId: string;
    fullText: string;
    charOffset: number;
    startedAt: number;
  } | null>(null);

  useEffect(() => {
    const prev = nstaSessionStore.get(sessionKey);
    nstaSessionStore.set(sessionKey, {
      messages,
      pausedSpeech: prev?.pausedSpeech || null,
    });
  }, [messages, sessionKey]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const stopAndSnapshotSpeech = () => {
    const cur = activeSpeechRef.current;
    if (cur && cur.fullText.trim()) {
      const elapsedSec = Math.max(0, (Date.now() - cur.startedAt) / 1000);
      // Estimate ~11 chars/sec as safety floor if onboundary isn't emitted by native WebView TTS
      const estimatedOffset = elapsedSec > 0.8 ? Math.floor(elapsedSec * 11) : 0;
      const bestOffset = Math.max(cur.charOffset, estimatedOffset);
      const startFrom = computeResumeWordStart(cur.fullText, bestOffset);
      const remaining = cur.fullText.slice(startFrom).trim();
      const prevBucket = nstaSessionStore.get(sessionKey);
      if (remaining.length >= 6) {
        nstaSessionStore.set(sessionKey, {
          messages: prevBucket?.messages || messages,
          pausedSpeech: {
            messageId: cur.messageId,
            fullText: cur.fullText,
            remainingText: remaining,
            pausedAt: Date.now(),
          },
        });
      }
    }
    activeSpeechRef.current = null;
    setIsCurrentlySpeaking(false);
    stopVoiceNotification();
  };

  const speakSafe = (title: string, body: string, messageId = `msg_${Date.now()}`) => {
    const rawCombined = cleanTextForSpeech(title ? `${title}. ${body}` : body);
    if (!rawCombined) return;

    activeSpeechRef.current = {
      messageId,
      fullText: rawCombined,
      charOffset: 0,
      startedAt: Date.now(),
    };
    const prevBucket = nstaSessionStore.get(sessionKey);
    if (prevBucket) {
      nstaSessionStore.set(sessionKey, { ...prevBucket, pausedSpeech: null });
    }
    setIsCurrentlySpeaking(true);

    try {
      const spoke = speakNotification("", rawCombined, {
        force: true,
        playTone: false,
        dedupeKey: `nsta_ai_${messageId}_${Date.now()}`,
        onCharIndex: (idx) => {
          if (activeSpeechRef.current && activeSpeechRef.current.messageId === messageId) {
            activeSpeechRef.current.charOffset = Math.max(
              activeSpeechRef.current.charOffset,
              idx
            );
          }
        },
        onSpeechEnd: () => {
          if (activeSpeechRef.current && activeSpeechRef.current.messageId === messageId) {
            activeSpeechRef.current = null;
            setIsCurrentlySpeaking(false);
            setResumedBannerText(null);
            const bucket = nstaSessionStore.get(sessionKey);
            if (bucket) {
              nstaSessionStore.set(sessionKey, { ...bucket, pausedSpeech: null });
            }
          }
        },
      });
      if (!spoke) {
        activeSpeechRef.current = null;
        setIsCurrentlySpeaking(false);
      }
    } catch {
      activeSpeechRef.current = null;
      setIsCurrentlySpeaking(false);
    }
  };

  // Auto-resume exactly where paused when returning to NSTA AI, and auto-silence on exit/hide
  useEffect(() => {
    const saved = nstaSessionStore.get(sessionKey);
    if (
      saved?.pausedSpeech?.remainingText &&
      voiceAutoReadRef.current &&
      Date.now() - saved.pausedSpeech.pausedAt < 30 * 60 * 1000
    ) {
      const toResume = saved.pausedSpeech.remainingText;
      const resumeMsgId = saved.pausedSpeech.messageId;
      nstaSessionStore.set(sessionKey, { ...saved, pausedSpeech: null });
      setResumedBannerText("Wapas wahin se bol rahe hain jahan ruke the...");
      const t = window.setTimeout(() => {
        speakSafe("", toResume, `${resumeMsgId}_res`);
      }, 180);
      return () => window.clearTimeout(t);
    }
  }, [sessionKey]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        stopAndSnapshotSpeech();
      } else {
        const saved = nstaSessionStore.get(sessionKey);
        if (saved?.pausedSpeech?.remainingText && voiceAutoReadRef.current) {
          const toResume = saved.pausedSpeech.remainingText;
          const resumeMsgId = saved.pausedSpeech.messageId;
          nstaSessionStore.set(sessionKey, { ...saved, pausedSpeech: null });
          setResumedBannerText("Wapas wahin se bol rahe hain jahan ruke the...");
          speakSafe("", toResume, `${resumeMsgId}_vis`);
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      try {
        speechRecRef.current?.stop?.();
      } catch {}
      try {
        if (mediaRecRef.current && mediaRecRef.current.state !== "inactive") {
          mediaRecRef.current.stop();
        }
      } catch {}
      stopAndSnapshotSpeech();
    };
  }, [sessionKey]);

  const quickChips: Array<{
    label: string;
    prompt: string;
    actionType?: NstaAiActionType;
    directAction?: NstaAiActionType;
    badge?: string;
  }> =
    mode === "school_admin"
      ? [
          {
            label: "Fee Copy Scan (AI)",
            prompt: "offline fee copy scan",
            actionType: "OPEN_FEE_SCANNER",
            directAction: "OPEN_FEE_SCANNER",
          },
          {
            label: "Aaj Collection & Bakaya",
            prompt: "aaj collection aur bakaya batao",
            actionType: "OPEN_FEES",
            badge:
              Number(context.adminPendingUpiCount || 0) > 0
                ? `${Number(context.adminPendingUpiCount)} UPI`
                : undefined,
          },
          {
            label: "Aaj Haziri & Absent",
            prompt: "aaj ki attendance aur absent batao",
            actionType: "OPEN_ATTENDANCE",
            badge:
              Number(context.adminAbsentToday || 0) > 0
                ? `${Number(context.adminAbsentToday)} Absent`
                : undefined,
          },
          {
            label: "AI Face Kiosk Kholein",
            prompt: "face attendance kiosk",
            actionType: "OPEN_FACE_KIOSK",
            directAction: "OPEN_FACE_KIOSK",
          },
          {
            label: "WhatsApp Bot & Render",
            prompt: "whatsapp bot status batao",
            actionType: "OPEN_WHATSAPP_BOT",
          },
          {
            label: "Fee Tagada List",
            prompt: "top fee defaulters batao",
            actionType: "OPEN_FEE_TAGADA",
          },
          {
            label: "Store Stock Status",
            prompt: "store stock status",
            actionType: "OPEN_STORE",
          },
        ]
      : mode === "student_parent"
      ? [
          { label: "Aaj ka Homework?", prompt: "homework", actionType: "OPEN_HOMEWORK" },
          { label: "Aaj ki Attendance?", prompt: "attendance", actionType: "OPEN_ATTENDANCE" },
          {
            label: "Meri Fee kitni baki hai?",
            prompt: "fee dues",
            actionType: "OPEN_FEES",
            badge: Number(context.pendingDues || 0) > 0 ? `₹${Number(context.pendingDues).toLocaleString("en-IN")}` : undefined,
          },
          { label: "Bus kahan hai?", prompt: "bus location", actionType: "OPEN_BUS" },
          { label: "Exam & Result", prompt: "exam marks result", actionType: "OPEN_EXAMS" },
          { label: "Notices & Chhutti", prompt: "notice holiday", actionType: "OPEN_UPDATES" },
          { label: "Digital ID Card", prompt: "id card", actionType: "OPEN_IDCARD", directAction: "OPEN_IDCARD" },
          { label: "Messenger & Call", prompt: "call school", actionType: "OPEN_CALL_DESK", directAction: "OPEN_UPDATES" },
          { label: "Teachers Directory", prompt: "teachers list", actionType: "OPEN_TEACHERS", directAction: "OPEN_TEACHERS" },
          { label: "Advance Notes & Test", prompt: "advance study notes", actionType: "OPEN_ADVANCE", directAction: "OPEN_ADVANCE" },
        ]
      : mode === "login_help"
      ? [
          { label: "Login kaise karein?", prompt: "login kaise karein", actionType: "OPEN_LOGIN" },
          { label: "QR / Face ID Login", prompt: "qr card face id login", actionType: "OPEN_LOGIN" },
          { label: "Online Admission", prompt: "admission form", actionType: "OPEN_ADMISSION" },
          { label: "Password Reset Help", prompt: "password bhool gaye kaise reset karein", actionType: "OPEN_LOGIN" },
        ]
      : [
          { label: "Online Admission", prompt: "admission form", actionType: "OPEN_ADMISSION" },
          { label: "Fees Structure", prompt: "school fees", actionType: "OPEN_FEES" },
          { label: "Verify TC / Result", prompt: "verify certificate", actionType: "OPEN_VERIFY" },
          { label: "Portal Login Help", prompt: "login kaise karein", actionType: "OPEN_LOGIN" },
          { label: "Admission Exam", prompt: "entrance exam", actionType: "OPEN_ENTRANCE", directAction: "OPEN_ENTRANCE" },
        ];

  const sendMessage = async (
    rawText: string,
    opts?: { quickChip?: boolean; directAction?: NstaAiActionType }
  ) => {
    const clean = rawText.trim();
    if (!clean || loading) return;

    if (opts?.directAction && opts.directAction !== "NONE" && onAction) {
      onAction(opts.directAction);
      return;
    }

    const userMsg: NstaAiChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      text: clean,
      createdAt: Date.now(),
    };

    const nextHistory = messages
      .filter((m) => m.id !== "welcome_ai")
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (!opts?.quickChip) setInput("");
    setLoading(true);

    try {
      const resp = await authFetch("/api/nsta-ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: clean,
          mode,
          quickChip: Boolean(opts?.quickChip),
          context,
          history: nextHistory,
        }),
      });
      const data = await resp.json().catch(() => null);
      if (data?.skipped) {
        return;
      }
      const replyText =
        data?.reply ||
        (resp.status === 401 || resp.status === 403
          ? data?.error || "Admin session verify nahi hua. Kripya dubara login karein."
          : data?.error ||
            "Maaf kijiye, abhi jawab lane me samasya aayi. Kripya dubara koshish karein.");
      const speechText = data?.speechText || replyText;
      const aiMsg: NstaAiChatMessage = {
        id: `a_${Date.now()}`,
        role: "assistant",
        text: replyText,
        speechText,
        engine: data?.engine || "local_fallback",
        action:
          data?.action && data.action.type && data.action.type !== "NONE"
            ? data.action
            : undefined,
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, aiMsg]);
      if (voiceAutoRead) {
        speakSafe("", speechText, aiMsg.id);
      }
    } catch {
      const fallbackText =
        "Network abhi slow lag raha hai. Aap neeche diye quick buttons se turant kaam kar sakte hain.";
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: "assistant",
          text: fallbackText,
          speechText: fallbackText,
          engine: "local_fallback",
          createdAt: Date.now(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const stopRecordingOrSpeech = () => {
    try {
      speechRecRef.current?.stop?.();
    } catch {}
    try {
      if (mediaRecRef.current && mediaRecRef.current.state !== "inactive") {
        mediaRecRef.current.stop();
      }
    } catch {}
    setIsRecording(false);
  };

  const startVoiceCapture = async () => {
    if (isRecording) {
      stopRecordingOrSpeech();
      return;
    }

    stopVoiceNotification();

    // Try Groq Whisper MediaRecorder first for crisp Hinglish accuracy, fallback to Web Speech API
    if (
      typeof navigator !== "undefined" &&
      navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== "undefined"
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const rec = new MediaRecorder(stream);
        audioChunksRef.current = [];
        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        rec.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          setIsRecording(false);
          const chunks = audioChunksRef.current;
          if (!chunks.length) return;
          const mimeType = rec.mimeType || "audio/webm";
          const blob = new Blob(chunks, { type: mimeType });
          if (blob.size < 600) return;

          setIsTranscribing(true);
          try {
            const reader = new FileReader();
            const b64: string = await new Promise((resolve, reject) => {
              reader.onload = () => resolve(String(reader.result || ""));
              reader.onerror = () => reject(new Error("Read failed"));
              reader.readAsDataURL(blob);
            });
            const trResp = await authFetch("/api/nsta-ai/transcribe", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ audioBase64: b64, mimeType }),
            });
            const trJson = await trResp.json().catch(() => null);
            if (trResp.ok && trJson?.text) {
              void sendMessage(String(trJson.text));
              return;
            }
          } catch {} finally {
            setIsTranscribing(false);
          }

          // Fallback to Web Speech hint if server Groq key not yet saved
          setInput((prev) =>
            prev || "Aaj ka attendance aur fee dues batayein"
          );
        };

        mediaRecRef.current = rec;
        rec.start();
        setIsRecording(true);
        window.setTimeout(() => {
          if (rec.state === "recording") rec.stop();
        }, 12_000);
        return;
      } catch {
        // Ignore mic recorder error and try browser Web Speech API
      }
    }

    const SpeechRec =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const sr = new SpeechRec();
        sr.lang = "hi-IN";
        sr.interimResults = false;
        sr.maxAlternatives = 1;
        sr.onresult = (event: any) => {
          const text = String(event?.results?.[0]?.[0]?.transcript || "").trim();
          setIsRecording(false);
          if (text) void sendMessage(text);
        };
        sr.onerror = () => setIsRecording(false);
        sr.onend = () => setIsRecording(false);
        speechRecRef.current = sr;
        sr.start();
        setIsRecording(true);
      } catch {
        setIsRecording(false);
      }
    }
  };

  const containerBg = isWhite
    ? "bg-white border-slate-200 text-slate-900"
    : isBlack
    ? "bg-[#09090b] border-neutral-800 text-white"
    : "bg-[#0b1933] border-[#1f3b6e] text-white";

  const headerBg = isWhite
    ? "bg-slate-50 border-slate-200"
    : isBlack
    ? "bg-black border-neutral-800"
    : "bg-[#091630] border-[#1d396b]";

  const chipStyle = isWhite
    ? "bg-slate-100 hover:bg-indigo-50 border-slate-200 hover:border-indigo-300 text-slate-800"
    : isBlack
    ? "bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-slate-100"
    : "bg-[#11254a] hover:bg-[#183364] border-[#25457f] text-slate-100";

  const assistantBubble = isWhite
    ? "bg-slate-100 border-slate-200 text-slate-900"
    : isBlack
    ? "bg-neutral-900 border-neutral-800 text-slate-100"
    : "bg-[#102347] border-[#213f77] text-slate-100";

  return (
    <div
      className={`flex flex-col overflow-hidden ${
        embedded
          ? `rounded-2xl border shadow-xs min-h-[calc(100dvh-165px)] ${containerBg}`
          : `h-full ${containerBg}`
      }`}
    >
      {/* Top Bar */}
      <div
        className={`px-4 py-3 border-b flex items-center justify-between gap-2.5 shrink-0 ${headerBg}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative w-10 h-10 rounded-full bg-gradient-to-br from-[#12203f] via-[#091124] to-[#040812] text-white flex items-center justify-center shadow-[0_4px_14px_rgba(37,99,235,0.28)] border border-white/20 shrink-0 overflow-hidden">
            <span
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  "radial-gradient(circle at 30% 22%, rgba(255,255,255,0.34) 0%, rgba(99,102,241,0.14) 38%, transparent 72%)",
              }}
            />
            <Sparkles className="w-4 h-4 relative z-10 text-slate-100" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
              NSTA AI Assistant
            </h2>
            <p
              className={`text-[11px] truncate ${
                isWhite ? "text-slate-500" : "text-slate-400"
              }`}
            >
              {schoolLabel} · Voice &amp; Hinglish Help
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isCurrentlySpeaking && (
            <button
              type="button"
              onClick={() => {
                activeSpeechRef.current = null;
                setIsCurrentlySpeaking(false);
                setResumedBannerText(null);
                stopVoiceNotification();
              }}
              className="min-h-[36px] px-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer animate-pulse"
              title="Chup karein"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Stop</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const next = !voiceAutoRead;
              setVoiceAutoRead(next);
              if (!next) {
                activeSpeechRef.current = null;
                setIsCurrentlySpeaking(false);
                setResumedBannerText(null);
                stopVoiceNotification();
              }
            }}
            className={`min-w-[40px] min-h-[40px] px-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer ${
              voiceAutoRead
                ? isWhite
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                  : "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                : chipStyle
            }`}
            title={voiceAutoRead ? "Voice Reply ON" : "Voice Reply Muted"}
          >
            {voiceAutoRead ? (
              <Volume2 className="w-4 h-4 shrink-0" />
            ) : (
              <VolumeX className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {voiceAutoRead ? "Voice ON" : "Muted"}
            </span>
          </button>

          {messages.length > 1 && (
            <button
              type="button"
              onClick={() => {
                activeSpeechRef.current = null;
                setIsCurrentlySpeaking(false);
                setResumedBannerText(null);
                nstaSessionStore.delete(sessionKey);
                stopVoiceNotification();
                setMessages([
                  {
                    id: "welcome_ai",
                    role: "assistant",
                    text: initialGreeting,
                    speechText: initialGreeting,
                    engine: "zero_api",
                    createdAt: Date.now(),
                  },
                ]);
              }}
              aria-label="Reset Chat"
              className={`min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center transition cursor-pointer ${chipStyle}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={() => {
                stopAndSnapshotSpeech();
                onClose();
              }}
              aria-label="Close NSTA AI"
              className={`min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center transition cursor-pointer ${chipStyle}`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {resumedBannerText && isCurrentlySpeaking && (
        <div className="px-3.5 py-1.5 bg-cyan-500/15 border-b border-cyan-500/25 text-[11px] font-bold text-cyan-300 flex items-center justify-between gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 truncate">
            <Volume2 className="w-3.5 h-3.5 shrink-0 animate-pulse" />
            <span className="truncate">{resumedBannerText}</span>
          </span>
        </div>
      )}

      {/* Unified Flagship Shortcut Chips (AI Prompts + 1-Tap Portal Shortcuts) */}
      <div
        className={`px-3 py-2.5 border-b overflow-x-auto no-scrollbar shrink-0 ${
          isWhite
            ? "bg-slate-50/75 border-slate-200"
            : isBlack
            ? "bg-neutral-950 border-neutral-800"
            : "bg-[#081329] border-[#1b3463]"
        }`}
      >
        <div
          className={
            mode === "student_parent"
              ? "grid grid-flow-col grid-rows-2 gap-1.5 w-max"
              : "flex items-center gap-2"
          }
        >
          {quickChips.map((chip) => {
            const ChipIcon = chip.actionType ? getActionIcon(chip.actionType) : Sparkles;
            return (
              <button
                key={chip.label}
                type="button"
                disabled={loading}
                onClick={() =>
                  void sendMessage(chip.prompt, {
                    quickChip: true,
                    directAction: chip.directAction,
                  })
                }
                className={`min-h-[34px] px-3 py-1.5 rounded-xl border text-[11.5px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition active:scale-[0.98] cursor-pointer ${chipStyle}`}
              >
                <ChipIcon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isWhite ? "text-indigo-600" : "text-sky-300"
                  }`}
                />
                <span>{chip.label}</span>
                {chip.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                      isWhite
                        ? "bg-amber-100 text-amber-800"
                        : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {chip.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chat Messages Thread */}
      <div className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-3.5">
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const ActionIcon = msg.action ? getActionIcon(msg.action.type) : ArrowRight;
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed border ${
                  isUser
                    ? "bg-indigo-600 border-indigo-500 text-white rounded-br-sm"
                    : `${assistantBubble} rounded-bl-sm`
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.text}</p>

                {!isUser && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/10 dark:border-white/10">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          speakSafe("", msg.speechText || msg.text, msg.id)
                        }
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                          isWhite
                            ? "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                            : "bg-white/10 hover:bg-white/15 text-slate-200"
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Sunein</span>
                      </button>

                      {msg.action && msg.action.type !== "NONE" && onAction && (
                        <button
                          type="button"
                          onClick={() => onAction(msg.action!.type)}
                          className="min-h-[32px] px-3 py-1 rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-600 hover:opacity-95 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition active:scale-[0.98]"
                        >
                          <ActionIcon className="w-3.5 h-3.5 shrink-0" />
                          <span>{msg.action.label || "Kholein"}</span>
                        </button>
                      )}
                    </div>

                    <span
                      className={`text-[10px] font-medium ${
                        isWhite ? "text-slate-400" : "text-slate-400/80"
                      }`}
                    >
                      {msg.engine === "gemini"
                        ? "Gemini AI"
                        : msg.engine === "groq"
                        ? "Groq AI"
                        : msg.engine === "zero_api"
                        ? "Instant"
                        : "Smart Guide"}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {(loading || isTranscribing) && (
          <div className="flex items-start">
            <div
              className={`rounded-2xl rounded-bl-sm px-4 py-3 border text-xs font-semibold inline-flex items-center gap-2 ${assistantBubble}`}
            >
              <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
              <span>
                {isTranscribing
                  ? "Aawaz samajh rahe hain..."
                  : "Jawab taiyar ho raha hai..."}
              </span>
            </div>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* Voice + Text Input Dock */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className={`p-3 border-t flex items-center gap-2 shrink-0 ${headerBg}`}
      >
        <button
          type="button"
          onClick={() => void startVoiceCapture()}
          disabled={loading || isTranscribing}
          aria-label={isRecording ? "Stop Voice" : "Speak in Hindi/Hinglish"}
          className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 border ${
            isRecording
              ? "bg-rose-600 border-rose-500 text-white shadow-md"
              : chipStyle
          }`}
          title={isRecording ? "Stop Recording" : "Bolkar Poochhein"}
        >
          {isRecording ? (
            <MicOff className="w-5 h-5" />
          ) : (
            <Mic className="w-5 h-5 text-cyan-400" />
          )}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            mode === "school_admin"
              ? "Normal baat karein, notice likhwayein, ya collection/attendance poochhein..."
              : mode === "student_parent"
              ? "Fee, haziri, homework ya bus ke baare me poochhein..."
              : mode === "login_help"
              ? "Login problem ya ID ke baare me poochhein..."
              : "School fees, admission ya login ke baare me poochhein..."
          }
          className={`flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl border text-xs sm:text-sm outline-none transition ${
            isWhite
              ? "bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500"
              : isBlack
              ? "bg-neutral-900 border-neutral-800 text-white placeholder:text-neutral-500 focus:border-cyan-500"
              : "bg-[#0d1d3b] border-[#25457f] text-white placeholder:text-slate-400 focus:border-cyan-400"
          }`}
        />

        <button
          type="submit"
          disabled={!input.trim() || loading}
          aria-label="Send"
          className="min-w-[44px] min-h-[44px] px-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:opacity-95 disabled:opacity-45 text-white font-bold flex items-center justify-center shadow-sm transition cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

interface ModalDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  mode: NstaAiMode;
  context: NstaAiContextSnapshot;
  theme?: "white" | "black" | "current";
  onAction?: (actionType: NstaAiActionType) => void;
}

export const NstaAiModalDrawer: React.FC<ModalDrawerProps> = ({
  isOpen,
  onClose,
  mode,
  context,
  theme = "current",
  onAction,
}) => {
  useBackHandler(isOpen, onClose, 80);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl h-[88dvh] sm:h-[640px] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl border border-slate-800 bg-[#0b1933]"
        onClick={(e) => e.stopPropagation()}
      >
        <NstaAiWorkspace
          mode={mode}
          context={context}
          theme={theme}
          onClose={onClose}
          onAction={(actionType) => {
            onClose();
            onAction?.(actionType);
          }}
        />
      </div>
    </div>
  );
};

export const NstaAiFloatingButtonLabel: React.FC<{
  onClick: () => void;
  label?: string;
  compact?: boolean;
}> = ({ onClick, label = "NSTA AI Help", compact = false }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-1.5 rounded-xl font-bold text-xs transition cursor-pointer active:scale-95 bg-gradient-to-r from-cyan-500 via-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-500/25 hover:opacity-95 ${
      compact ? "px-2.5 h-8" : "px-3.5 py-2 min-h-[40px]"
    }`}
  >
    <HelpCircle className="w-3.5 h-3.5 shrink-0" />
    <span>{label}</span>
  </button>
);

export default NstaAiWorkspace;
