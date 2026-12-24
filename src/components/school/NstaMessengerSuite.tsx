import React, { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useBackHandler } from "../../utils/backNavigation";
import {
  Users,
  Building2,
  GraduationCap,
  Bell,
  Send,
  Image as ImageIcon,
  FileText,
  Lock,
  Check,
  CheckCheck,
  Clock,
  Sparkles,
  Download,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Search,
  Paperclip,
  MoreVertical,
  X,
  Phone,
  Calendar,
  AlertCircle,
  ReceiptText,
  IndianRupee,
  ShieldCheck,
  HelpCircle,
  MessageSquare,
  Palette,
  CheckCircle2,
  Trash2,
  UserCheck,
  Camera,
  RotateCcw,
  Upload,
  Film,
  Play,
  Maximize2,
  Loader2,
  Copy,
  Forward,
  CornerUpLeft,
  Info,
  Smile,
  Share2,
  Mic,
  MicOff,
  Pause,
  Plus,
  FileArchive,
  FileCode,
  File as FileGenericIcon,
  Volume2,
  MapPin,
  Contact as ContactIcon,
  Navigation,
  Square,
  RefreshCw,
  Video,
  PhoneCall,
  PhoneMissed,
  PhoneIncoming,
  PhoneOutgoing,
  Eye,
  Bot
} from "lucide-react";
import type {
  School,
  SchoolClass,
  SchoolTeacher,
  SchoolStudent,
  MonthlyFee,
  NstaMessage,
  NstaThreadType,
  NstaFeeSlipData,
  NstaWelcomeData,
  NstaBirthdayData,
  NstaSchoolStatus
} from "../../school-types";
import { hasEliteCallAccess } from "../../school-types";
import {
  saveNstaMessage,
  deleteNstaMessage,
  deleteNstaMessageForMe,
  deleteNstaMessageForEveryone,
  bulkDeleteNstaMessagesForMe,
  bulkDeleteNstaMessagesForEveryone,
  bulkPermanentDeleteNstaMessages,
  NSTA_MESSAGE_RETENTION_DAYS,
  toggleNstaMessageReaction,
  markNstaMessagesDeliveredOrRead,
  subscribeToAllSchoolNstaMessages,
  subscribeToNstaStatuses,
  getStudentDailyTeacherQueryCount,
  autoSendFeeSlipToSchoolDesk,
  acknowledgeSchoolWelcomeLetter,
  generateId,
  isStudentInClass,
  getCanonicalStudentPairKey
} from "../../school-firebase";
import { loadSchoolSettingBlob, saveSchoolSettingBlob } from "../../utils/schoolCloudSync";
import { uploadToCloudinary } from "../../services/cloudinaryService";
import { resolveTelegramUrl, handleTelegramImageError } from "../../services/telegramStorageService";
import { compressImageToBlob } from "../../services/imgbbService";
import { formatMonthLabel } from "../../utils/feeFifoAllocation";
import { getSchoolFeeDiscountSlabs, computeSlabDiscountAmount } from "../../utils/feeDiscountSlabs";
import { sendSchoolPushNotification } from "../../utils/schoolPushClient";
import { speakNotification, stopVoiceNotification } from "../../utils/voiceNotifyEngine";
import { syncNativeAndroidIdentity } from "../NotificationManager";
import {
  isParentFeeAmountVoiceEnabled,
  formatPrivacySafeFeeNotification,
} from "../../utils/schoolCallerId";
import { buildStudentIdCardQrUrl, buildStudentVerificationToken } from "../../utils/qrVerifyUrl";
import { exportElementToPdf } from "../../utils/universalPdfExport";
import { OfficialFeeReceiptModal } from "./OfficialFeeReceiptModal";
import { SchoolWelcomeModal, WelcomeLetterA4Sheet, buildNormalizedActivationHistory } from "./SchoolWelcomeModal";
import { getSavedSchoolLogo } from "./feeReceiptUtils";
import { SchoolBirthdayModal } from "./SchoolBirthdayModal";
import { StudentIdCardModal } from "./StudentIdCardModal";
import { NstaStatusStudio } from "./NstaStatusStudio";
import { NstaCallAgentHub } from "./NstaCallAgentHub";
import { NstaCallPortalHost } from "./NstaCallModal";
import { triggerTelegramDeleteAnimation } from "./TelegramDeleteEffect";
import { resolveSchoolAdminIdentity } from "../../utils/schoolRolePermissions";
import {
  startDirectCall,
  startOrJoinGroupCall,
  useNstaCallState,
  fetchRecentCallSessions,
  type StoredCallSessionRecord,
  type CallIdentity,
  type CallType,
} from "../../services/nstaCallService";

interface Props {
  school: School;
  currentUserRole: "ADMIN" | "TEACHER" | "STUDENT";
  currentUserRoleTitle?: string;
  currentUserId: string;
  currentUserName: string;
  // Student context (when logged in as student)
  student?: SchoolStudent;
  // Teacher context (when logged in as teacher)
  teacher?: SchoolTeacher;
  // Reference data
  classes?: SchoolClass[];
  teachers?: SchoolTeacher[];
  students?: SchoolStudent[];
  fees?: MonthlyFee[];
  initialTeacherId?: string | null;
  onClearInitialTeacher?: () => void;
  initialThread?: "school" | "class" | "teacher" | "friend" | null;
  onClearInitialThread?: () => void;
  onBack?: () => void;
  onOpenFeeReceipt?: (fee: any) => void;
  onOpenWhatsAppPay?: (fee: any) => void;
}

export interface WallpaperPreset {
  id: string;
  name: string;
  tag?: string;
  isLight: boolean;
  bgClass: string;
  style: React.CSSProperties;
}

// Wallpaper Presets - White Doodle is STRICTLY DEFAULT
export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: "white_doodle",
    name: "Clean White Doodle",
    tag: "DEFAULT",
    isLight: true,
    bgClass: "bg-[#f8fafc]",
    style: {
      backgroundColor: "#f8fafc",
      backgroundImage: `radial-gradient(#cbd5e1 1.2px, transparent 1.2px), radial-gradient(#cbd5e1 1.2px, #f8fafc 1.2px)`,
      backgroundSize: "26px 26px",
      backgroundPosition: "0 0, 13px 13px"
    }
  },
  {
    id: "pure_white",
    name: "Pure White Minimal",
    isLight: true,
    bgClass: "bg-white",
    style: {
      backgroundColor: "#ffffff"
    }
  },
  {
    id: "soft_ivory",
    name: "Soft Ivory Canvas",
    isLight: true,
    bgClass: "bg-[#faf6ee]",
    style: {
      backgroundColor: "#faf6ee",
      backgroundImage: `radial-gradient(#e2dacf 1.2px, transparent 1.2px)`,
      backgroundSize: "22px 22px"
    }
  },
  {
    id: "dark_doodle",
    name: "WhatsApp Dark Doodle",
    isLight: false,
    bgClass: "bg-[#0b141a]",
    style: {
      backgroundColor: "#0b141a",
      backgroundImage: `radial-gradient(#1f2c34 1px, transparent 1px), radial-gradient(#1f2c34 1px, #0b141a 1px)`,
      backgroundSize: "28px 28px",
      backgroundPosition: "0 0, 14px 14px"
    }
  },
  {
    id: "slate",
    name: "Dark Academic Slate",
    isLight: false,
    bgClass: "bg-slate-900",
    style: {
      backgroundColor: "#0f172a",
      backgroundImage: `radial-gradient(circle at 50% 50%, rgba(30, 41, 59, 0.8), rgba(15, 23, 42, 1))`
    }
  },
  {
    id: "chalk",
    name: "Green Chalkboard",
    isLight: false,
    bgClass: "bg-[#0f2e22]",
    style: {
      backgroundColor: "#0f2e22",
      backgroundImage: `radial-gradient(#1a4433 1.5px, transparent 1.5px)`,
      backgroundSize: "24px 24px"
    }
  }
];

export interface SchoolWallpaperConfig {
  type: "preset" | "custom";
  presetId?: string;
  dataUrl?: string;
  isLight?: boolean;
  updatedAt?: number;
}

const AudioBubblePlayer: React.FC<{ url: string; duration?: number; isMe: boolean }> = ({ url, duration, isMe }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => setIsPlaying(true)).catch((err) => console.warn("Audio play blocked:", err));
    }
  };

  const formatSec = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  return (
    <div className={`flex items-center gap-2.5 p-2 rounded-2xl ${isMe ? "bg-black/20" : "bg-black/15"} min-w-[210px] sm:min-w-[240px]`}>
      <audio
        ref={audioRef}
        src={url}
        onTimeUpdate={() => audioRef.current && setCurrentTime(audioRef.current.currentTime)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        preload="metadata"
        className="hidden"
      />
      <button
        type="button"
        onClick={togglePlay}
        className="w-10 h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white flex items-center justify-center shrink-0 shadow-md cursor-pointer transition active:scale-95"
      >
        {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
      </button>
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center gap-0.5 h-6">
          {[40, 70, 30, 90, 60, 100, 45, 80, 50, 75, 35, 85, 95, 55, 65, 40, 75, 50].map((h, i) => {
            const progress = (currentTime / (duration || 10)) * 18;
            const active = i <= progress;
            return (
              <span
                key={i}
                className={`w-1 rounded-full transition-all ${
                  active ? "bg-emerald-400" : "bg-white/40"
                }`}
                style={{ height: `${h}%` }}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[10px] text-slate-300 font-mono">
          <span>{formatSec(isPlaying ? currentTime : duration || 0)}</span>
          <span className="flex items-center gap-0.5 text-emerald-400 text-[9px] font-bold">
            <Mic className="w-2.5 h-2.5" /> Voice Note
          </span>
        </div>
      </div>
    </div>
  );
};

// ── In-Browser Audible WAV Voice Note Synthesizer (Works without external dependencies or microphone restrictions) ──
function generateVoiceWavBlob(durationSec: number = 3, freq: number = 380): Blob {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * Math.max(1, durationSec));
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono channel
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // 16-bit
  writeString(36, "data");
  view.setUint32(40, numSamples * 2, true);

  // Synthesize realistic speech-cadence acoustic wave with pitch modulation and natural envelope
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const modulatedFreq = freq + Math.sin(t * 11) * 35 + Math.cos(t * 5) * 15;
    const envelope = Math.min(1, t * 8) * Math.min(1, (durationSec - t) * 4);
    const harmonic1 = Math.sin(2 * Math.PI * modulatedFreq * t);
    const harmonic2 = 0.35 * Math.sin(4 * Math.PI * modulatedFreq * t);
    const harmonic3 = 0.15 * Math.sin(6 * Math.PI * modulatedFreq * t);
    const sample = (harmonic1 + harmonic2 + harmonic3) * 0.28 * envelope;
    const intSample = Math.max(-32768, Math.min(32767, Math.floor(sample * 32767)));
    view.setInt16(44 + i * 2, intSample, true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}

const EMPTY_CLASSES: SchoolClass[] = [];
const EMPTY_TEACHERS: SchoolTeacher[] = [];
const EMPTY_STUDENTS: SchoolStudent[] = [];
const EMPTY_FEES: MonthlyFee[] = [];

export const NstaMessengerSuite: React.FC<Props> = ({
  school,
  currentUserRole = "STUDENT",
  currentUserRoleTitle,
  currentUserId,
  currentUserName,
  student,
  teacher,
  classes = EMPTY_CLASSES,
  teachers = EMPTY_TEACHERS,
  students = EMPTY_STUDENTS,
  fees = EMPTY_FEES,
  initialTeacherId = null,
  onClearInitialTeacher,
  initialThread = null,
  onClearInitialThread,
  onBack,
  onOpenFeeReceipt,
  onOpenWhatsAppPay
}) => {
  const resolvedAdminIdentity = useMemo(() => resolveSchoolAdminIdentity(school), [school]);
  const adminDisplayName = resolvedAdminIdentity.name;
  const adminDeskSubtitle = `${adminDisplayName} · School Admin Desk`;

  // ── Unified WhatsApp Home & Active Thread State ─────────────────────────
  const hasDeepLinkThread = (() => {
    if (typeof window === "undefined") return false;
    try {
      const sp = new URLSearchParams(window.location.search);
      return Boolean(sp.get("subTab") || sp.get("thread"));
    } catch {
      return false;
    }
  })();

  const [mobileView, setMobileView] = useState<"home" | "chat">(hasDeepLinkThread ? "chat" : "home");
  const [isHomeSearchOpen, setIsHomeSearchOpen] = useState<boolean>(false);
  const [requestedOpenStatusId, setRequestedOpenStatusId] = useState<string | null>(null);
  const homeSearchInputRef = useRef<HTMLInputElement>(null);
  const [homeSearchQuery, setHomeSearchQuery] = useState("");
  const [homeFilter, setHomeFilter] = useState<"ALL" | "STATUS" | "UNREAD" | "GROUPS" | "TEACHERS" | "FRIENDS" | "MONITOR" | "CALLS" | "CALL_AGENT">("ALL");
  const [callHistoryFilter, setCallHistoryFilter] = useState<"ALL" | "OUTGOING" | "INCOMING" | "MISSED">("ALL");
  const [callRoleFilter, setCallRoleFilter] = useState<"ALL" | "PARENT" | "TEACHER" | "STAFF">("ALL");
  const [recentCallSessions, setRecentCallSessions] = useState<StoredCallSessionRecord[]>([]);
  const [isLoadingCallHistory, setIsLoadingCallHistory] = useState<boolean>(false);
  const [allSchoolMsgs, setAllSchoolMsgs] = useState<NstaMessage[]>([]);
  const [statuses, setStatuses] = useState<NstaSchoolStatus[]>([]);
  const [friendChatEnabled, setFriendChatEnabled] = useState<boolean>(true);
  const [selectedFriendId, setSelectedFriendId] = useState<string>("");
  const [selectedMonitorPairKey, setSelectedMonitorPairKey] = useState<string>("");

  useEffect(() => {
    if (currentUserRole !== "ADMIN" && (homeFilter === "MONITOR" || homeFilter === "CALL_AGENT")) {
      setHomeFilter("ALL");
    }
  }, [currentUserRole, homeFilter]);

  useEffect(() => {
    if (isHomeSearchOpen) {
      setTimeout(() => homeSearchInputRef.current?.focus(), 60);
    }
  }, [isHomeSearchOpen]);

  const [activeTab, setActiveTab] = useState<"class" | "school" | "teacher" | "friend">(() => {
    if (typeof window !== "undefined") {
      try {
        const sp = new URLSearchParams(window.location.search);
        const subTab = sp.get("subTab");
        const thread = sp.get("thread");
        if (subTab === "school" || thread === "desk") return "school";
        if (subTab === "teacher") return "teacher";
        if (subTab === "friend") return "friend";
        if (subTab === "class") return "class";
      } catch {}
    }
    return "school";
  });

  useEffect(() => {
    let active = true;
    const sid = school?.id;
    if (!sid) return;
    const loadSetting = () => {
      loadSchoolSettingBlob<boolean>(
        sid,
        "nsta_friend_chat_enabled",
        `nst_friend_chat_enabled_${sid}`,
        true
      )
        .then((val) => {
          if (active && typeof val === "boolean") setFriendChatEnabled(val);
        })
        .catch(() => {});
    };
    loadSetting();
    window.addEventListener("nsta-friend-chat-setting-updated", loadSetting);
    return () => {
      active = false;
      window.removeEventListener("nsta-friend-chat-setting-updated", loadSetting);
    };
  }, [school?.id]);

  const handleToggleFriendChatEnabled = async () => {
    if (currentUserRole !== "ADMIN" || !school?.id) return;
    const nextVal = !friendChatEnabled;
    setFriendChatEnabled(nextVal);
    try {
      await saveSchoolSettingBlob(
        school.id,
        "nsta_friend_chat_enabled",
        `nst_friend_chat_enabled_${school.id}`,
        nextVal
      );
      window.dispatchEvent(new CustomEvent("nsta-friend-chat-setting-updated"));
      toast.success(
        nextVal
          ? "Classmates Chat & Call chalu kar diya gaya (Admin Monitor ON)."
          : "Classmates Chat & Call Admin dwara band kar diya gaya."
      );
    } catch {
      toast.error("Setting save nahi ho saki.");
    }
  };

  const safeClasses = useMemo(() => (Array.isArray(classes) ? classes.filter(Boolean) : []), [classes]);
  const safeStudents = useMemo(() => (Array.isArray(students) ? students.filter(Boolean) : []), [students]);
  const safeTeachers = useMemo(() => (Array.isArray(teachers) ? teachers.filter(Boolean) : []), [teachers]);

  // Selection states for Admin/Teacher
  const [selectedClassId, setSelectedClassId] = useState<string>(() => {
    if (student?.classId) return student.classId;
    return safeClasses[0]?.id || "";
  });

  // Auto-select first class once async classes load if none selected yet
  useEffect(() => {
    if (!selectedClassId && safeClasses.length > 0) {
      if (student?.classId) {
        const matched = safeClasses.find(c => c.id === student.classId || c.name === student.className);
        if (matched) {
          setSelectedClassId(matched.id);
          return;
        }
      }
      setSelectedClassId(safeClasses[0].id);
    }
  }, [safeClasses, selectedClassId, student?.classId, student?.className]);

  const [selectedStudentId, setSelectedStudentId] = useState<string>(() => {
    if (student?.id) return student.id;
    if (currentUserRole === "ADMIN") return "all";
    return safeStudents[0]?.id || "all";
  });

  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(() => {
    if (initialTeacherId) return initialTeacherId;
    if (teacher?.id) return teacher.id;
    return safeTeachers[0]?.id || "";
  });

  // Load saved Class Routine / Timetable to discover all teachers who teach this student's class
  const [routineSchedules, setRoutineSchedules] = useState<Record<string, Record<string, any[]>>>({});
  useEffect(() => {
    let active = true;
    const sid = school?.id;
    if (!sid) return;
    loadSchoolSettingBlob<Record<string, Record<string, any[]>>>(
      sid,
      "timetable_schedules",
      `nst_school_timetable_${sid}`,
      {}
    )
      .then((data) => {
        if (active && data && typeof data === "object") {
          setRoutineSchedules(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [school?.id]);

  const [selectedWelcomeData, setSelectedWelcomeData] = useState<NstaWelcomeData | null>(null);
  const [selectedBirthdayData, setSelectedBirthdayData] = useState<NstaBirthdayData | null>(null);
  const [welcomeIdCardStudent, setWelcomeIdCardStudent] = useState<SchoolStudent | null>(null);
  const [welcomePdfExportData, setWelcomePdfExportData] = useState<NstaWelcomeData | null>(null);
  const [acknowledgingWelcomeMsgId, setAcknowledgingWelcomeMsgId] = useState<string | null>(null);
  const welcomePdfSheetRef = useRef<HTMLDivElement>(null);

  const buildEnrichedWelcomeData = (msg: NstaMessage): NstaWelcomeData => {
    const raw = msg.welcomeData || ({} as Partial<NstaWelcomeData>);
    const matchedStu = safeStudents.find(
      (s) => s.id === (raw.studentId || msg.studentId) || (raw.admissionNo && s.admissionNo === raw.admissionNo)
    );
    const sid = raw.schoolId || school?.id || msg.schoolId;
    const ver = raw.verificationToken && raw.qrExpiresAt
      ? { token: raw.verificationToken, issuedAt: raw.qrIssuedAt || msg.createdAt, expiresAt: raw.qrExpiresAt }
      : buildStudentVerificationToken({
          schoolId: sid,
          studentId: raw.studentId || msg.studentId || "std",
          admissionNo: raw.admissionNo || matchedStu?.admissionNo || "ADM-001",
          issuedAt: raw.qrIssuedAt || matchedStu?.qrIssuedAt || msg.createdAt,
          expiresAt: raw.qrExpiresAt || matchedStu?.qrExpiresAt,
        });

    return {
      studentId: raw.studentId || msg.studentId || matchedStu?.id || "std",
      studentName: raw.studentName || msg.studentName || matchedStu?.name || "Student",
      admissionNo: raw.admissionNo || matchedStu?.admissionNo || "ADM-001",
      rollNo: raw.rollNo || matchedStu?.rollNo || "01",
      classId: raw.classId || matchedStu?.classId,
      className: raw.className || matchedStu?.className || "Class",
      schoolId: sid,
      schoolName: raw.schoolName || school?.name || "Official School Desk",
      schoolLogo: getSavedSchoolLogo(raw.schoolLogo || school?.logoUrl, sid) || raw.schoolLogo || school?.logoUrl,
      schoolAddress: raw.schoolAddress || school?.address,
      schoolPhone: raw.schoolPhone || school?.phone || school?.mobile,
      fatherName: raw.fatherName || matchedStu?.fatherName,
      mobile: raw.mobile || matchedStu?.phone,
      session: raw.session || matchedStu?.sessionId || "2026-27",
      verificationBadge: raw.verificationBadge || "VERIFIED_STUDENT_ID",
      verificationToken: ver.token,
      qrIssuedAt: ver.issuedAt,
      qrExpiresAt: ver.expiresAt,
      qrStatus: raw.qrStatus || (matchedStu?.active === false ? "REVOKED" : "ACTIVE"),
      principalName: raw.principalName || school?.principalName || "Principal",
      principalSignatureUrl: raw.principalSignatureUrl || school?.principalSignatureUrl,
      managerName: raw.managerName || school?.managerName,
      managerSignatureUrl: raw.managerSignatureUrl || school?.managerSignatureUrl,
      messageId: raw.messageId || msg.id,
      acknowledgedAt: raw.acknowledgedAt || matchedStu?.welcomeAcknowledgedAt,
      acknowledgedBy: raw.acknowledgedBy || matchedStu?.welcomeAcknowledgedBy,
      acknowledgedRole: raw.acknowledgedRole,
      activationHistory: raw.activationHistory || matchedStu?.activationHistory,
      issuedAt: raw.issuedAt || msg.createdAt,
    };
  };

  const openWelcomeStudentIdCard = (wd: NstaWelcomeData) => {
    const matchedStu = safeStudents.find(
      (s) => s.id === wd.studentId || (wd.admissionNo && s.admissionNo === wd.admissionNo)
    );
    const fallbackStu: SchoolStudent = matchedStu || {
      id: wd.studentId,
      schoolId: wd.schoolId || school?.id || "",
      sessionId: wd.session || "2026-27",
      classId: wd.classId || "",
      className: wd.className || "",
      name: wd.studentName,
      rollNo: wd.rollNo || "01",
      admissionNo: wd.admissionNo,
      fatherName: wd.fatherName || "",
      phone: wd.mobile || "",
      monthlyFee: 0,
      joinDate: (wd.issuedAt || new Date().toISOString()).slice(0, 10),
      active: wd.qrStatus !== "REVOKED",
      verificationToken: wd.verificationToken,
      qrIssuedAt: wd.qrIssuedAt,
      qrExpiresAt: wd.qrExpiresAt,
      activationHistory: wd.activationHistory,
      createdAt: wd.issuedAt,
    };
    setWelcomeIdCardStudent(fallbackStu);
  };

  const triggerWelcomePdfDownload = async (wd: NstaWelcomeData) => {
    setWelcomePdfExportData(wd);
    const tId = toast.loading("Official Welcome Letter PDF तैयार हो रहा है...");
    setTimeout(async () => {
      try {
        if (welcomePdfSheetRef.current) {
          await exportElementToPdf(welcomePdfSheetRef.current, {
            filename: `Welcome_Letter_${wd.studentName}_${wd.admissionNo}`,
            format: "a4",
            orientation: "portrait",
            widthPx: 794,
            pageMode: "fit_single",
            scale: 2,
          });
          toast.success("Official Welcome Letter PDF डाउनलोड हो गया!", { id: tId });
        } else {
          toast.dismiss(tId);
        }
      } catch {
        toast.error("PDF बनाने में त्रुटि, कृपया स्वागत पत्र खोलकर Print करें।", { id: tId });
      } finally {
        setWelcomePdfExportData(null);
      }
    }, 180);
  };

  // Sender's DP / ID Card Photo resolution (so recipient sees sender photo in right-side of push notification)
  const currentSenderPhoto = useMemo(() => {
    if (currentUserRole === "STUDENT") {
      if (student?.photoUrl) return student.photoUrl;
      try {
        const stored = localStorage.getItem("nst_active_student") || localStorage.getItem("nst_cached_student");
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed?.photoUrl) return parsed.photoUrl;
        }
      } catch (_) {}
      const matched = safeStudents.find(
        (s) => s.id === currentUserId || (currentUserName && s.name?.toLowerCase() === currentUserName?.toLowerCase())
      );
      if (matched?.photoUrl) return matched.photoUrl;
    } else if (currentUserRole === "TEACHER") {
      if (teacher?.photoUrl) return teacher.photoUrl;
      const matched = safeTeachers.find(
        (t) => t.id === currentUserId || (currentUserName && t.name?.toLowerCase() === currentUserName?.toLowerCase())
      );
      if (matched?.photoUrl) return matched.photoUrl;
    } else if (currentUserRole === "ADMIN") {
      if (school?.logoUrl) return school.logoUrl;
    }
    return school?.logoUrl || "";
  }, [currentUserRole, student, teacher, school, currentUserId, currentUserName, safeStudents, safeTeachers]);

  // Chat message input
  const [inputText, setInputText] = useState("");
  const [visibleMessageLimit, setVisibleMessageLimit] = useState<number>(60);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSending, setIsSending] = useState(false);

  // Message deletion & selection states
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [toastNotification, setToastNotification] = useState<string | null>(null);
  const [activeA6SlipView, setActiveA6SlipView] = useState<{ fee: any; student: any } | null>(null);

  // WhatsApp-Style Interactive Features State
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [floatingReactionMsgId, setFloatingReactionMsgId] = useState<string | null>(null);
  const [reactionDetailsMsg, setReactionDetailsMsg] = useState<NstaMessage | null>(null);
  const [replyingToMessage, setReplyingToMessage] = useState<NstaMessage | null>(null);
  const [showMessageInfoMsg, setShowMessageInfoMsg] = useState<NstaMessage | null>(null);
  const [forwardModalMsg, setForwardModalMsg] = useState<NstaMessage | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
  const [swipeOffsets, setSwipeOffsets] = useState<Record<string, number>>({});
  const [forwardTarget, setForwardTarget] = useState<{
    threadType: "class" | "school" | "teacher";
    classId?: string;
    studentId?: string;
    teacherId?: string;
  }>({ threadType: "class" });

  // Voice Announcement (Text-to-Speech) on message arrival state
  const [isVoiceAnnounceEnabled, setIsVoiceAnnounceEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("nsta_messenger_voice_announcements");
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [feeAmountVoiceEnabled, setFeeAmountVoiceEnabled] = useState<boolean>(() =>
    isParentFeeAmountVoiceEnabled()
  );

  useEffect(() => {
    const onFeePrivacyChange = () => setFeeAmountVoiceEnabled(isParentFeeAmountVoiceEnabled());
    window.addEventListener("nst-fee-privacy-setting-changed", onFeePrivacyChange);
    return () => window.removeEventListener("nst-fee-privacy-setting-changed", onFeePrivacyChange);
  }, []);

  const toggleVoiceAnnounce = () => {
    setIsVoiceAnnounceEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("nsta_messenger_voice_announcements", JSON.stringify(next));
      } catch {}
      try {
        (window as any).LifeMakerAndroid?.setMessengerVoiceEnabled?.(next);
      } catch {}
      if (!next) {
        stopVoiceNotification();
        setToastNotification("🔇 आवाज़ बंद (Voice Announce Muted)");
      } else {
        speakNotification("आवाज़ चालू है", "अब आने वाले सभी संदेश बोलकर सुनाए जाएंगे।", { force: true });
        setToastNotification("🔊 आवाज़ चालू (Voice Announce Active)");
      }
      setTimeout(() => setToastNotification(null), 2500);
      return next;
    });
  };

  // Sync Messenger user/student/teacher/school identity + voice setting to native Android APK bridge
  useEffect(() => {
    const extraIds = [student?.id, teacher?.id].filter((v): v is string => Boolean(v && String(v).trim()));
    if (!currentUserId && extraIds.length === 0 && !school?.id) return;
    void syncNativeAndroidIdentity({
      userId: currentUserId,
      schoolId: school?.id,
      extraIds,
    });
  }, [school?.id, currentUserId, currentUserRole, student?.id, teacher?.id]);

  // Direct Teacher Chat selection state
  const [isTeacherChatOpen, setIsTeacherChatOpen] = useState<boolean>(true);
  const [showChatMoreMenu, setShowChatMoreMenu] = useState<boolean>(false);
  const [teacherSearchQuery, setTeacherSearchQuery] = useState<string>("");

  const onClearInitialTeacherRef = useRef(onClearInitialTeacher);
  onClearInitialTeacherRef.current = onClearInitialTeacher;
  const onClearInitialThreadRef = useRef(onClearInitialThread);
  onClearInitialThreadRef.current = onClearInitialThread;

  useEffect(() => {
    if (initialTeacherId) {
      setActiveTab("teacher");
      setSelectedTeacherId(initialTeacherId);
      setIsTeacherChatOpen(true);
      setMobileView("chat");
      onClearInitialTeacherRef.current?.();
    }
  }, [initialTeacherId]);

  useEffect(() => {
    if (initialThread) {
      setActiveTab(initialThread);
      setMobileView("chat");
      onClearInitialThreadRef.current?.();
    }
  }, [initialThread]);
  const websiteDeskVisitors = useMemo(() => {
    if (currentUserRole !== "ADMIN") return [];
    const visitorMap = new Map<string, { id: string; name: string; className?: string; lastAt: string }>();
    for (const m of allSchoolMsgs) {
      if (m?.threadType === "SCHOOL_DESK" && m?.studentId && m.studentId.startsWith("web_adm_")) {
        const label = m.studentName || m.senderName || "Website Visitor";
        const existing = visitorMap.get(m.studentId);
        if (!existing || (m.createdAt || "") > existing.lastAt) {
          visitorMap.set(m.studentId, {
            id: m.studentId,
            name: label,
            className: m.className,
            lastAt: m.createdAt || ""
          });
        }
      }
    }
    return Array.from(visitorMap.values()).sort((a, b) =>
      String(b?.lastAt || "").localeCompare(String(a?.lastAt || ""))
    );
  }, [allSchoolMsgs, currentUserRole]);

  // Message Tracking Refs for Auto-Voice Readout (prevent speaking historical cache/snapshot on open)
  const knownMsgIdsRef = useRef<Set<string>>(new Set());
  const mountedAtMsRef = useRef<number>(Date.now());
  const hasHydratedVoiceBaselineRef = useRef<boolean>(false);

  // Refs for Long Press (1s) & Touch Gestures
  const longPressTimerRef = useRef<any>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const isLongPressTriggeredRef = useRef<boolean>(false);
  const lastTouchTimeRef = useRef<number>(0);

  // Listen for Notification Deep Link navigation events & consume pending mount thread
  useEffect(() => {
    const applyThreadDetail = (detail: any) => {
      if (!detail) return;
      const rawType = String(detail.threadType || "").toUpperCase();
      if (rawType === "STUDENT_CHAT" || detail.threadType === "friend") {
        setActiveTab("friend");
        if (detail.studentId) {
          const ownId = student?.id || currentUserId;
          const parts = String(detail.studentId).split("__").filter(Boolean);
          if (currentUserRole === "ADMIN") {
            setSelectedMonitorPairKey(String(detail.studentId));
          } else if (parts.length === 2) {
            const other = parts.find((id) => id !== ownId);
            if (other) setSelectedFriendId(other);
          } else if (detail.studentId !== ownId) {
            setSelectedFriendId(String(detail.studentId));
          }
        }
      } else if (detail.threadType === "class" || detail.threadType === "school" || detail.threadType === "teacher") {
        setActiveTab(detail.threadType);
      }
      if (detail.classId) setSelectedClassId(detail.classId);
      if (detail.studentId && rawType !== "STUDENT_CHAT" && detail.threadType !== "friend") {
        setSelectedStudentId(detail.studentId);
      }
      if (detail.teacherId) {
        setSelectedTeacherId(detail.teacherId);
        setIsTeacherChatOpen(true);
      }
      setMobileView("chat");
    };

    try {
      const pendingRaw = sessionStorage.getItem("nsta_pending_open_thread");
      if (pendingRaw) {
        sessionStorage.removeItem("nsta_pending_open_thread");
        applyThreadDetail(JSON.parse(pendingRaw));
      }
    } catch {}

    const handleOpenThreadEvent = (e: any) => {
      try { sessionStorage.removeItem("nsta_pending_open_thread"); } catch {}
      applyThreadDetail(e?.detail);
    };
    window.addEventListener("nsta-messenger-open-thread", handleOpenThreadEvent);
    return () => window.removeEventListener("nsta-messenger-open-thread", handleOpenThreadEvent);
  }, [currentUserId, currentUserRole, student?.id]);

  // Publish active open thread so foreground heads-up banner avoids interrupting the exact active chat
  useEffect(() => {
    if (typeof window === "undefined") return;
    (window as any).__nstaActiveMessengerThread = {
      active: mobileView === "chat" || typeof window !== "undefined",
      mobileView,
      activeTab,
      classId: selectedClassId,
      teacherId: selectedTeacherId,
      studentId: selectedStudentId,
    };
    return () => {
      if ((window as any).__nstaActiveMessengerThread) {
        (window as any).__nstaActiveMessengerThread = null;
      }
    };
  }, [mobileView, activeTab, selectedClassId, selectedTeacherId, selectedStudentId]);



  const [isDeletingMessages, setIsDeletingMessages] = useState(false);
  const [vaporizingMsgIds, setVaporizingMsgIds] = useState<string[]>([]);

  const playTelegramVaporize = async (ids: string[]) => {
    if (!ids.length) return;
    setVaporizingMsgIds((prev) => Array.from(new Set([...prev, ...ids])));
    try {
      await triggerTelegramDeleteAnimation(ids);
    } finally {
      setVaporizingMsgIds((prev) => prev.filter((id) => !ids.includes(id)));
    }
  };

  // Execute Delete Permanently (completely removes messages from chat & database)
  const handleDeletePermanently = async () => {
    const ids = [...selectedMessageIds];
    if (ids.length === 0 || isDeletingMessages) return;
    setIsDeletingMessages(true);
    setShowDeleteModal(false);
    setSelectedMessageIds([]);
    setFloatingReactionMsgId(null);
    try {
      await playTelegramVaporize(ids);
      const count = await bulkPermanentDeleteNstaMessages(school?.id || "default", ids);
      setToastNotification(`🗑️ ${count} संदेश पूरी तरह हटा दिए गए (Permanently deleted)`);
    } catch {
      setToastNotification("⚠️ कुछ संदेश हटाने में समस्या आई, कृपया पुनः प्रयास करें");
    } finally {
      setIsDeletingMessages(false);
      setTimeout(() => setToastNotification(null), 3500);
    }
  };

  // Execute Delete for Everyone (Bulk optimized for 1000+ messages)
  const handleDeleteForEveryone = async () => {
    const ids = [...selectedMessageIds];
    if (ids.length === 0 || isDeletingMessages) return;
    setIsDeletingMessages(true);
    setShowDeleteModal(false);
    setSelectedMessageIds([]);
    setFloatingReactionMsgId(null);
    try {
      await playTelegramVaporize(ids);
      const count = await bulkDeleteNstaMessagesForEveryone(school?.id || "default", ids, {
        permanentOnBulk: true,
      });
      setToastNotification(`🗑️ ${count} संदेश सभी के लिए हटा दिए गए (Deleted for everyone)`);
    } catch {
      setToastNotification("⚠️ कुछ संदेश हटाने में समस्या आई, कृपया पुनः प्रयास करें");
    } finally {
      setIsDeletingMessages(false);
      setTimeout(() => setToastNotification(null), 3500);
    }
  };

  // Execute Delete for Me (Hides strictly for current user, bulk optimized for 1000+ messages)
  const handleDeleteForMe = async () => {
    const ids = [...selectedMessageIds];
    if (ids.length === 0 || isDeletingMessages) return;
    setIsDeletingMessages(true);
    setShowDeleteModal(false);
    setSelectedMessageIds([]);
    setFloatingReactionMsgId(null);
    try {
      await playTelegramVaporize(ids);
      const count = await bulkDeleteNstaMessagesForMe(school?.id || "default", ids, currentUserId);
      setToastNotification(`🗑️ ${count} संदेश आपके लिए हटा दिए गए (Deleted for me)`);
    } catch {
      setToastNotification("⚠️ कुछ संदेश हटाने में समस्या आई, कृपया पुनः प्रयास करें");
    } finally {
      setIsDeletingMessages(false);
      setTimeout(() => setToastNotification(null), 3500);
    }
  };

  // Copy selected messages
  const handleCopySelected = () => {
    if (selectedMsgs.length === 0) return;
    const textToCopy = selectedMsgs
      .map((m) => {
        let content = m.text || "";
        if (m.feeSlip) content += ` [Fee Slip: ${m.feeSlip.monthLabel || m.feeSlip.month} ₹${m.feeSlip.balanceDue || m.feeSlip.amount}]`;
        if (m.attachmentType) content += ` [${m.attachmentType}]`;
        return content;
      })
      .filter(Boolean)
      .join("\n\n");

    if (textToCopy) {
      navigator.clipboard?.writeText(textToCopy);
      setToastNotification(`📋 ${selectedMsgs.length === 1 ? "संदेश" : `${selectedMsgs.length} संदेश`} कॉपी हो गया (Copied)`);
      setTimeout(() => setToastNotification(null), 3000);
    }
    setSelectedMessageIds([]);
    setFloatingReactionMsgId(null);
  };

  // Execute Forward single message
  const handleExecuteForward = async () => {
    if (!forwardModalMsg) return;
    const targetType: NstaThreadType = forwardTarget.threadType === "class"
      ? "CLASS_GROUP"
      : forwardTarget.threadType === "school"
      ? "SCHOOL_DESK"
      : "TEACHER_CHAT";

    const isSchoolBroadcast = forwardTarget.threadType === "school" && (!forwardTarget.studentId || forwardTarget.studentId === "all");

    const targetClassObj = forwardTarget.threadType === "class"
      ? safeClasses.find(c => c.id === (forwardTarget.classId || safeClasses[0]?.id)) || activeClass
      : undefined;

    const forwardedMsg: NstaMessage = {
      id: generateId("msg"),
      schoolId: school?.id || "default",
      threadType: targetType,
      classId: forwardTarget.threadType === "class" ? (forwardTarget.classId || targetClassObj?.id || safeClasses[0]?.id || "general") : undefined,
      className: forwardTarget.threadType === "class" ? (targetClassObj?.name || undefined) : undefined,
      studentId: forwardTarget.threadType === "class" ? undefined : (isSchoolBroadcast ? undefined : (forwardTarget.studentId || undefined)),
      studentName: forwardTarget.threadType === "class" ? undefined : (isSchoolBroadcast ? "Sabhi Chhatra (All Students)" : undefined),
      teacherId: forwardTarget.threadType === "teacher" ? (forwardTarget.teacherId || safeTeachers[0]?.id) : undefined,
      teacherName: forwardTarget.threadType === "teacher" ? (safeTeachers.find(t => t.id === forwardTarget.teacherId)?.name) : undefined,
      senderId: currentUserId || "user",
      senderName: currentUserName || "User",
      senderRole: currentUserRole,
      senderPhoto: currentSenderPhoto || undefined,
      text: forwardModalMsg.text || "",
      attachmentUrl: forwardModalMsg.attachmentUrl,
      attachmentType: forwardModalMsg.attachmentType,
      feeSlip: forwardModalMsg.feeSlip,
      createdAt: new Date().toISOString(),
      status: "sent",
      isForwarded: true
    };

    try {
      await saveNstaMessage(forwardedMsg);
      dispatchMessengerPush(forwardedMsg);
      setForwardModalMsg(null);
      setSelectedMessageIds([]);
      setFloatingReactionMsgId(null);
      setToastNotification("↪️ संदेश सफलतापूर्वक फॉरवर्ड किया गया (Forwarded)");
      setTimeout(() => setToastNotification(null), 3000);
    } catch {
      setToastNotification("⚠️ फॉरवर्ड करने में समस्या आई");
      setTimeout(() => setToastNotification(null), 3000);
    }
  };

  // Touch Start: track start coords & initiate ~1s long-press timer to select message
  const handleMessageTouchStart = (msg: NstaMessage, e: React.TouchEvent | React.MouseEvent) => {
    const isTouch = "touches" in e;
    if (isTouch) {
      lastTouchTimeRef.current = Date.now();
    } else if (Date.now() - lastTouchTimeRef.current < 800) {
      // Ignore synthetic mouseDown right after touchStart
      return;
    }

    const clientX = isTouch ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = isTouch ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    touchStartPosRef.current = { x: clientX, y: clientY };
    isLongPressTriggeredRef.current = false;

    if (selectedMessageIds.length > 0) return;

    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      isLongPressTriggeredRef.current = true;
      try {
        if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(45);
      } catch (_) {}
      setSelectedMessageIds([msg.id]);
      setFloatingReactionMsgId(msg.id);
    }, 950); // ~1 second press & hold to open select & reaction options
  };

  // Touch Move: cancel long press if moving & handle Swipe Left or Right to Reply
  const handleMessageTouchMove = (msg: NstaMessage, e: React.TouchEvent) => {
    if (!touchStartPosRef.current) return;
    const currentX = e.touches[0].clientX;
    const currentY = e.touches[0].clientY;
    const deltaX = currentX - touchStartPosRef.current.x;
    const deltaY = currentY - touchStartPosRef.current.y;

    if (Math.abs(deltaX) > 10 || Math.abs(deltaY) > 10) {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    }

    // Swipe gesture (both Right and Left, only when not in selection mode and moving horizontally)
    if (selectedMessageIds.length === 0 && Math.abs(deltaX) > 5 && Math.abs(deltaY) < 30) {
      const direction = deltaX > 0 ? 1 : -1;
      const clampedMagnitude = Math.min(Math.abs(deltaX) * 0.5, 65);
      const clamped = direction * clampedMagnitude;
      setSwipeOffsets((prev) => ({ ...prev, [msg.id]: clamped }));
    }
  };

  // Touch End / Mouse Up / Leave: detect swipe reply trigger and clear long-press timer
  const handleMessageTouchEnd = (msg: NstaMessage, isCancelOrLeave = false) => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }

    if (!isCancelOrLeave) {
      const currentSwipe = swipeOffsets[msg.id] || 0;
      // Trigger reply if swiped Right (>= 35) OR Left (<= -35)
      if (Math.abs(currentSwipe) >= 35) {
        try {
          if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(35);
        } catch (_) {}
        setReplyingToMessage(msg);
        setToastNotification(`↩️ Replying to ${msg.senderName}`);
        setTimeout(() => setToastNotification(null), 2500);
      }
    }

    setSwipeOffsets((prev) => {
      if (!(msg.id in prev)) return prev;
      const next = { ...prev };
      delete next[msg.id];
      return next;
    });
  };

  // Click on message bubble: 1 tap NEVER selects a message; only ~1s hold starts selection, then taps toggle selection
  const handleMessageClick = (msg: NstaMessage, e: React.MouseEvent) => {
    if (isLongPressTriggeredRef.current) {
      e.preventDefault();
      isLongPressTriggeredRef.current = false;
      return;
    }

    // 1 tap par message select nahi hoga (sirf 1s hold karke select hoga)
    if (selectedMessageIds.length === 0) {
      if (floatingReactionMsgId) {
        setFloatingReactionMsgId(null);
      }
      return;
    }

    // Already selection mode me hone par 1 tap se multi-select toggle hoga:
    setSelectedMessageIds((prev) => {
      const isAlreadySelected = prev.includes(msg.id);
      let next: string[];
      if (isAlreadySelected) {
        next = prev.filter((id) => id !== msg.id);
      } else {
        next = [...prev, msg.id];
      }

      if (next.length > 1) {
        setFloatingReactionMsgId(null);
      } else if (next.length === 1) {
        setFloatingReactionMsgId(next[0]);
      } else {
        setFloatingReactionMsgId(null);
      }

      return next;
    });
  };

  const handleOpenA6Slip = (slip: any, msgStudentId?: string, msgStudentName?: string) => {
    const resolvedStudentId = slip.studentId || msgStudentId;
    const targetStudent =
      (safeStudents || []).find((s) => s.id === resolvedStudentId) ||
      (student?.id === resolvedStudentId ? student : undefined) ||
      {
        id: resolvedStudentId || "std_demo",
        name: slip.studentName || msgStudentName || "Student",
        className: slip.className || "Class",
        rollNo: slip.rollNo || "1",
        admissionNo: slip.admissionNo || "ADM001",
      };

    const feePayload = {
      ...slip,
      id: slip.id || `due_${targetStudent.id}_${slip.month || "current"}`,
      studentId: targetStudent.id,
      studentName: targetStudent.name,
      rollNo: targetStudent.rollNo || slip.rollNo || "",
      className: targetStudent.className || slip.className || "",
      admissionNo: targetStudent.admissionNo || slip.admissionNo || "",
      month: slip.month || "2026-11",
      monthLabel: slip.monthLabel || "Nov 2026",
      amount: Number(slip.monthlyAmount || slip.amount || slip.balanceDue || 0),
      balanceDue: Number(slip.balanceDue || slip.amount || 0),
      pendingDue: Number(slip.balanceDue || slip.amount || 0),
      paid: false,
      paidAmount: 0,
      isDueDemand: true,
      slipType: "A6_DEMAND_SLIP",
      type: "A6_DEMAND_SLIP",
      items: slip.feeItems || [],
      breakdown: slip.feeItems || [],
    };

    if (onOpenFeeReceipt) {
      onOpenFeeReceipt(feePayload);
    } else {
      setActiveA6SlipView({ fee: feePayload, student: targetStudent });
    }
  };

  const canDeleteMessage = (msg: NstaMessage): boolean => {
    if (!msg || !msg.id) return false;
    if (currentUserRole === "ADMIN") return true;
    if (currentUserRole === "TEACHER") {
      if (
        msg.senderId === currentUserId ||
        (msg.senderRole === "TEACHER" && (msg.senderName === currentUserName || (teacher && msg.senderId === teacher.id)))
      ) {
        return true;
      }
    }
    if (currentUserRole === "STUDENT" && msg.senderRole === "STUDENT" && msg.senderId === currentUserId) {
      return true;
    }
    return false;
  };

  const handleDeleteMessage = async (msg: NstaMessage) => {
    if (!canDeleteMessage(msg)) return;
    setDeletingMsgId(msg.id);
    setConfirmDeleteMsgId(null);
    try {
      await playTelegramVaporize([msg.id]);
      await deleteNstaMessageForEveryone(school?.id || "default", msg.id);
      setAllSchoolMsgs((prev) => prev.filter((m) => m.id !== msg.id));
      setToastNotification("🗑️ संदेश हटा दिया गया (Message deleted for everyone)");
      setTimeout(() => setToastNotification(null), 3000);
    } catch (err: any) {
      setToastNotification("⚠️ संदेश डिलीट करने में समस्या आई");
      setTimeout(() => setToastNotification(null), 3000);
    } finally {
      setDeletingMsgId(null);
    }
  };

  // Media states: Photo & Video attachments (NSTA Messenger feature)
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageCaption, setImageCaption] = useState<string>("");
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [mediaUploadProgress, setMediaUploadProgress] = useState(0);
  const precompressedImageRef = useRef<{ sourceFile: File; promise: Promise<File> } | null>(null);

  const preparePrecompressedImage = (file: File) => {
    const mime = (file.type || "").toLowerCase();
    const name = (file.name || "").toLowerCase();
    if (mime === "image/gif" || mime === "image/svg+xml" || file.size <= 90 * 1024) {
      precompressedImageRef.current = { sourceFile: file, promise: Promise.resolve(file) };
      return;
    }
    const promise = (async () => {
      try {
        const isSmallPng = (mime === "image/png" || name.endsWith(".png")) && file.size <= 260 * 1024;
        let blob = await compressImageToBlob(file, 1600, 1600, 0.88, isSmallPng);
        if (blob.size > 750 * 1024) {
          blob = await compressImageToBlob(blob, 1440, 1440, 0.82, false);
        }
        if (blob.size > 0 && blob.size < file.size) {
          const outName =
            blob.type === "image/jpeg" && !/\.(jpe?g)$/i.test(file.name)
              ? file.name.replace(/\.[^.]+$/, "") + ".jpg"
              : file.name;
          return new File([blob], outName, { type: blob.type || "image/jpeg" });
        }
      } catch {}
      return file;
    })();
    precompressedImageRef.current = { sourceFile: file, promise };
  };

  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoCaption, setVideoCaption] = useState<string>("");

  // Attachment popup menu & Multi-format Document Upload
  const [showAttachmentMenu, setShowAttachmentMenu] = useState(false);

  // Voice Note Recording & Review Studio (WhatsApp Style)
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [isReviewingVoice, setIsReviewingVoice] = useState(false);
  const [recordedAudioBlob, setRecordedAudioBlob] = useState<Blob | null>(null);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioRecorderRef = useRef<MediaRecorder | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<any>(null);

  const [fullscreenMedia, setFullscreenMedia] = useState<{ type: "IMAGE" | "VIDEO"; url: string; title?: string } | null>(null);
  const [failedMediaIds, setFailedMediaIds] = useState<Record<string, boolean>>({});

  // In-App Live Viewfinder Camera
  const [showInAppCamera, setShowInAppCamera] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isCameraStarting, setIsCameraStarting] = useState(false);
  const inAppCameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const inAppCameraStreamRef = useRef<MediaStream | null>(null);
  const inAppCameraCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Modals & Drawers
  const [showMemberDrawer, setShowMemberDrawer] = useState(false);
  const [showWallpaperModal, setShowWallpaperModal] = useState(false);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);

  // Android / Browser Back navigation inside Messenger (Camera/Lightbox -> Modals -> Search -> Chat Inbox -> Parent Tab)
  useBackHandler(Boolean(fullscreenMedia), () => setFullscreenMedia(null), 32);
  useBackHandler(showInAppCamera, () => stopInAppCamera(), 30);
  useBackHandler(Boolean(selectedImageFile && imagePreviewUrl), () => {
    if (!isUploadingMedia) {
      setSelectedImageFile(null);
      setImagePreviewUrl(null);
    }
  }, 28);
  useBackHandler(Boolean(selectedVideoFile && videoPreviewUrl), () => {
    if (!isUploadingMedia) {
      setSelectedVideoFile(null);
      setVideoPreviewUrl(null);
    }
  }, 28);
  useBackHandler(Boolean(showMessageInfoMsg), () => setShowMessageInfoMsg(null), 22);
  useBackHandler(showDeleteModal, () => setShowDeleteModal(false), 22);
  useBackHandler(showWallpaperModal, () => setShowWallpaperModal(false), 20);
  useBackHandler(showMemberDrawer, () => setShowMemberDrawer(false), 20);
  useBackHandler(showAttachmentMenu, () => setShowAttachmentMenu(false), 18);
  useBackHandler(showChatMoreMenu, () => setShowChatMoreMenu(false), 18);
  useBackHandler(isHomeSearchOpen, () => {
    setIsHomeSearchOpen(false);
    setHomeSearchQuery("");
  }, 10);
  useBackHandler(mobileView === "chat", () => setMobileView("home"), 5);


  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isUserScrolledUpRef = useRef<boolean>(false);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);
  const currentThreadKeyRef = useRef<string>("");

  const handleMessagesScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const distanceFromBottom = target.scrollHeight - target.scrollTop - target.clientHeight;
    // When distance from bottom is greater than 90px, user is deliberately reading history
    const isScrolledUp = distanceFromBottom > 90;
    isUserScrolledUpRef.current = isScrolledUp;
    setShowScrollBottomBtn(isScrolledUp);
  };

  const scrollToBottom = (behavior: ScrollBehavior = "smooth", force = false) => {
    if (!force && isUserScrolledUpRef.current) return;
    if (messagesContainerRef.current) {
      if (behavior === "auto") {
        messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
      } else {
        messagesContainerRef.current.scrollTo({
          top: messagesContainerRef.current.scrollHeight,
          behavior,
        });
      }
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior });
    }
  };
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const archiveInputRef = useRef<HTMLInputElement>(null);
  const htmlInputRef = useRef<HTMLInputElement>(null);
  const anyFileInputRef = useRef<HTMLInputElement>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement>(null);
  const galleryMediaInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);

  // ── School-Wide Wallpaper Engine (Default: White Doodle, Editable ONLY by School Admin) ──
  const schoolIdKey = school?.id || "default";
  const schoolWallpaperStorageKey = `nst_school_wallpaper_${schoolIdKey}`;

  const readSchoolWallpaper = (): SchoolWallpaperConfig => {
    try {
      const raw = localStorage.getItem(schoolWallpaperStorageKey);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed && (parsed.type === "preset" || parsed.type === "custom")) {
            return parsed;
          }
        } catch {
          if (typeof raw === "string") {
            return {
              type: "preset",
              presetId: raw,
              isLight: raw.startsWith("white") || raw.includes("ivory")
            };
          }
        }
      }
      // Check if school object has custom wallpaper
      if ((school as any)?.messengerWallpaper) {
        const mw = (school as any).messengerWallpaper;
        if (typeof mw === "string") {
          if (mw.startsWith("data:image/") || mw.startsWith("http")) {
            return { type: "custom", dataUrl: mw, isLight: false };
          }
          return { type: "preset", presetId: mw, isLight: mw.startsWith("white") };
        }
        if (mw && typeof mw === "object") return mw;
      }
    } catch {}

    // STRICT DEFAULT: White Doodle!
    return { type: "preset", presetId: "white_doodle", isLight: true };
  };

  const [wallpaperConfig, setWallpaperConfig] = useState<SchoolWallpaperConfig>(readSchoolWallpaper);

  // Listen for real-time school wallpaper change events across components/tabs
  useEffect(() => {
    const handleWallpaperEvent = (e: any) => {
      if (!e?.detail?.schoolId || e.detail.schoolId === schoolIdKey) {
        setWallpaperConfig(readSchoolWallpaper());
      }
    };
    window.addEventListener("nsta-wallpaper-updated", handleWallpaperEvent);
    return () => window.removeEventListener("nsta-wallpaper-updated", handleWallpaperEvent);
  }, [schoolIdKey]);

  // Compute active wallpaper visual styles & light/dark contrast
  const activeWallpaper = useMemo(() => {
    if (wallpaperConfig.type === "custom" && wallpaperConfig.dataUrl) {
      return {
        isLight: Boolean(wallpaperConfig.isLight),
        bgClass: "bg-slate-950",
        style: {
          backgroundImage: `url(${wallpaperConfig.dataUrl})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat"
        },
        hasOverlay: true
      };
    }
    const preset = WALLPAPER_PRESETS.find(p => p.id === wallpaperConfig.presetId) || WALLPAPER_PRESETS[0];
    return {
      isLight: preset.isLight,
      bgClass: preset.bgClass,
      style: preset.style,
      hasOverlay: false
    };
  }, [wallpaperConfig]);

  // Admin Only: Select Preset Wallpaper
  const handleSelectPreset = (presetId: string) => {
    if (currentUserRole !== "ADMIN") return;
    const preset = WALLPAPER_PRESETS.find(p => p.id === presetId) || WALLPAPER_PRESETS[0];
    const newConfig: SchoolWallpaperConfig = {
      type: "preset",
      presetId: preset.id,
      isLight: preset.isLight,
      updatedAt: Date.now()
    };
    try {
      localStorage.setItem(schoolWallpaperStorageKey, JSON.stringify(newConfig));
      window.dispatchEvent(new CustomEvent("nsta-wallpaper-updated", { detail: { schoolId: schoolIdKey } }));
    } catch {}
    setWallpaperConfig(newConfig);
    setShowWallpaperModal(false);
  };

  // Admin Only: Upload Custom Wallpaper from Gallery / Camera / Files
  const handleGalleryUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (currentUserRole !== "ADMIN") return;
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingGallery(true);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // High quality responsive compress to prevent localStorage quota exhaustion
        const canvas = document.createElement("canvas");
        const maxDim = 1280;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
          const newConfig: SchoolWallpaperConfig = {
            type: "custom",
            dataUrl,
            isLight: false, // Custom gallery image treated safely with translucent backdrop
            updatedAt: Date.now()
          };
          try {
            localStorage.setItem(schoolWallpaperStorageKey, JSON.stringify(newConfig));
            window.dispatchEvent(new CustomEvent("nsta-wallpaper-updated", { detail: { schoolId: schoolIdKey } }));
          } catch (err) {
            console.warn("Could not save to localStorage quota:", err);
          }
          setWallpaperConfig(newConfig);
          setIsUploadingGallery(false);
          setShowWallpaperModal(false);
        }
      };
      img.onerror = () => setIsUploadingGallery(false);
      img.src = reader.result as string;
    };
    reader.onerror = () => setIsUploadingGallery(false);
    reader.readAsDataURL(file);
  };

  // Admin Only: Reset to Default White Doodle
  const handleResetToWhiteDefault = () => {
    if (currentUserRole !== "ADMIN") return;
    const defConfig: SchoolWallpaperConfig = {
      type: "preset",
      presetId: "white_doodle",
      isLight: true,
      updatedAt: Date.now()
    };
    try {
      localStorage.removeItem(schoolWallpaperStorageKey);
      window.dispatchEvent(new CustomEvent("nsta-wallpaper-updated", { detail: { schoolId: schoolIdKey } }));
    } catch {}
    setWallpaperConfig(defConfig);
    setShowWallpaperModal(false);
  };

  // Active Class & Student resolution (Guaranteed NEVER null/undefined)
  const activeClass = useMemo(() => {
    if (student?.classId) {
      const found = safeClasses.find(c => c.id === student.classId || c.name === student.className);
      if (found) return found;
      return {
        id: student.classId,
        name: student.className || "Class Group",
        section: student.section || "A"
      };
    }
    if (student?.className) {
      const found = safeClasses.find(c => c.name?.toLowerCase() === student.className?.toLowerCase());
      if (found) return found;
      return {
        id: `cls_${student.className.toLowerCase().replace(/\s+/g, "_")}`,
        name: student.className,
        section: student.section || "A"
      };
    }
    const found = safeClasses.find(c => c.id === selectedClassId);
    if (found) return found;
    if (safeClasses[0]) return safeClasses[0];
    return {
      id: "all_students_class",
      name: "Class Group",
      section: "A"
    };
  }, [safeClasses, selectedClassId, student]);

  const activeStudent = useMemo(() => {
    if (selectedStudentId === "STAFF_ADMIN") {
      return {
        id: "STAFF_ADMIN",
        name: `${adminDisplayName} (School Admin)`,
        className: "Admin Office",
        rollNo: "ADMIN",
        photoUrl: school?.logoUrl || ""
      } as any;
    }
    if (currentUserRole === "STUDENT" && student) return student;
    if (selectedStudentId === "all") return null;
    if (selectedStudentId && selectedStudentId.startsWith("web_adm_")) {
      const matchedVisitor = websiteDeskVisitors.find((v) => v.id === selectedStudentId);
      return {
        id: selectedStudentId,
        name: matchedVisitor?.name || "Website Admission Visitor",
        className: matchedVisitor?.className || "Website Admissions",
        rollNo: "WEB",
        photoUrl: ""
      } as any;
    }
    const found = safeStudents.find(s => s.id === selectedStudentId);
    if (found) return found;
    if (currentUserRole !== "ADMIN" && safeStudents[0]) return safeStudents[0];
    if (student) return student;
    return null;
  }, [safeStudents, selectedStudentId, student, currentUserRole, school?.logoUrl, websiteDeskVisitors]);

  // Build routine-aware teacher roster for students (all teachers who teach student's class per Routine + Class Teacher + assigned classes)
  const studentRoutineInfo = useMemo(() => {
    const emptyRes = {
      teachersList: safeTeachers as Array<SchoolTeacher & { _routineSubjects?: string[]; _isClassTeacher?: boolean }>,
      hasRoutineMatches: false,
    };
    if (currentUserRole !== "STUDENT") return emptyRes;

    const normKey = (v?: string) =>
      String(v || "")
        .toLowerCase()
        .replace(/^(cls_|class_|c_|demo_class_)/i, "")
        .replace(/\b(class|std|standard|grade)\b/gi, "")
        .replace(/(\d+)(st|nd|rd|th)\b/gi, "$1")
        .replace(/[-_]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    const targetClsId = String(activeClass?.id || student?.classId || "").trim();
    const targetClsName = String(activeClass?.name || student?.className || "").trim();
    const targetClsNorm = normKey(targetClsName) || normKey(targetClsId);
    const targetSec = String(student?.section || activeClass?.section || "").trim().toUpperCase();

    const byTeacherId = new Map<string, { name: string; subjects: Set<string>; periods: number }>();
    const byTeacherName = new Map<string, { id?: string; name: string; subjects: Set<string>; periods: number }>();

    Object.entries(routineSchedules || {}).forEach(([schedKey, dayDict]) => {
      if (!dayDict || typeof dayDict !== "object") return;
      const [basePart, secPart] = schedKey.split("__sec_");
      const secMatch = schedKey.match(/\bSection\s+([A-Z])/i);
      const keySec = (secPart || secMatch?.[1] || "").trim().toUpperCase();
      if (targetSec && keySec && keySec !== targetSec) return;

      const baseNorm = normKey(basePart.replace(/\s*-\s*Section\s+[A-Z]$/i, ""));
      const classMatched =
        (targetClsId && basePart === targetClsId) ||
        (targetClsName && basePart.toLowerCase() === targetClsName.toLowerCase()) ||
        (targetClsNorm && baseNorm && targetClsNorm === baseNorm);

      if (!classMatched) return;

      Object.values(dayDict).forEach((dayPeriods) => {
        if (!Array.isArray(dayPeriods)) return;
        dayPeriods.forEach((p: any) => {
          if (!p || p.isBreak) return;
          const tName = String(p.teacherName || "").trim();
          const tId = String(p.teacherId || "").trim();
          const subj = String(p.subjectName || p.subject || "").trim();
          if (!tName && !tId) return;
          if (tName.toLowerCase() === "unassigned") return;

          if (tId) {
            const cur = byTeacherId.get(tId) || { name: tName || "Teacher", subjects: new Set<string>(), periods: 0 };
            if (subj) cur.subjects.add(subj);
            cur.periods += 1;
            byTeacherId.set(tId, cur);
          }
          if (tName) {
            const nKey = tName.toLowerCase().replace(/\s+/g, " ");
            const cur = byTeacherName.get(nKey) || { id: tId || undefined, name: tName, subjects: new Set<string>(), periods: 0 };
            if (subj) cur.subjects.add(subj);
            cur.periods += 1;
            byTeacherName.set(nKey, cur);
          }
        });
      });
    });

    const ownStudentId = student?.id || currentUserId;
    const matchedList: Array<SchoolTeacher & { _routineSubjects?: string[]; _isClassTeacher?: boolean }> = [];
    const includedIds = new Set<string>();
    const includedNormNames = new Set<string>();

    safeTeachers.forEach((t) => {
      const tNorm = String(t.name || "").trim().toLowerCase().replace(/\s+/g, " ");
      const idRoutine = t.id ? byTeacherId.get(t.id) : undefined;
      const nameRoutine = tNorm ? byTeacherName.get(tNorm) : undefined;
      const routineHit = idRoutine || nameRoutine;

      const isClassTeacher = Boolean(
        (activeClass as any)?.classTeacherId && t.id === (activeClass as any).classTeacherId
      );
      const teachesInClassesArr =
        Array.isArray(t.classes) &&
        t.classes.some(
          (c) =>
            (targetClsId && c === targetClsId) ||
            (targetClsName && c.toLowerCase() === targetClsName.toLowerCase()) ||
            (targetClsNorm && normKey(c) === targetClsNorm)
        );
      const hasExistingMsgs = (allSchoolMsgs || []).some(
        (m) => m.threadType === "TEACHER_CHAT" && m.teacherId === t.id && (!m.studentId || m.studentId === ownStudentId)
      );

      if (routineHit || isClassTeacher || teachesInClassesArr || hasExistingMsgs) {
        const mergedSubjects = new Set<string>();
        routineHit?.subjects.forEach((s) => mergedSubjects.add(s));
        matchedList.push({
          ...t,
          _routineSubjects: Array.from(mergedSubjects),
          _isClassTeacher: isClassTeacher,
        });
        if (t.id) includedIds.add(t.id);
        if (tNorm) includedNormNames.add(tNorm);
      }
    });

    // Include any teacher named in the class Routine even if not yet linked in Teachers list
    byTeacherName.forEach((entry, nKey) => {
      if (includedNormNames.has(nKey)) return;
      if (entry.id && includedIds.has(entry.id)) return;
      const synthId = entry.id || `routine_tch_${nKey.replace(/[^a-z0-9]+/g, "_")}`;
      matchedList.push({
        id: synthId,
        schoolId: school?.id || "",
        name: entry.name,
        subjects: Array.from(entry.subjects),
        designation: "Subject Teacher",
        active: true,
        _routineSubjects: Array.from(entry.subjects),
        _isClassTeacher: false,
      } as any);
      includedIds.add(synthId);
      includedNormNames.add(nKey);
    });

    if (matchedList.length === 0) {
      return emptyRes;
    }

    matchedList.sort((a, b) => {
      if (a._isClassTeacher && !b._isClassTeacher) return -1;
      if (!a._isClassTeacher && b._isClassTeacher) return 1;
      return (a.name || "").localeCompare(b.name || "");
    });

    return {
      teachersList: matchedList,
      hasRoutineMatches: byTeacherName.size > 0 || byTeacherId.size > 0,
    };
  }, [currentUserRole, safeTeachers, routineSchedules, activeClass, student, currentUserId, allSchoolMsgs, school?.id]);

  const studentVisibleTeachers = studentRoutineInfo.teachersList;

  const activeTeacher = useMemo(() => {
    if (currentUserRole === "TEACHER" && teacher) return teacher;
    const pool = currentUserRole === "STUDENT" ? studentVisibleTeachers : safeTeachers;
    const found = pool.find(t => t.id === selectedTeacherId) || safeTeachers.find(t => t.id === selectedTeacherId);
    if (found) return found;
    if (pool[0]) return pool[0];
    if (teacher) return teacher;
    return {
      id: "teacher_faculty",
      name: "Subject Teacher",
      subject: "Academics"
    } as any;
  }, [studentVisibleTeachers, safeTeachers, selectedTeacherId, teacher, currentUserRole]);

  // Students belonging to current class
  const classStudents = useMemo(() => {
    if (!activeClass) return safeStudents;
    const filtered = safeStudents.filter(s => s && isStudentInClass(s, activeClass.id, activeClass.name));
    if (filtered.length > 0) return filtered;
    if (activeStudent) return [activeStudent];
    return safeStudents;
  }, [safeStudents, activeClass, activeStudent]);


  const isTeacherDirectoryView =
    activeTab === "teacher" && !isTeacherChatOpen && currentUserRole !== "TEACHER";

  // ── NSTA Voice & Video Call State + Thread Launchers ─────────────────────
  const callState = useNstaCallState();
  const classRoomCallKey = `class_${activeClass?.id || "general"}`;
  const activeClassCall = callState.activeGroupCalls[classRoomCallKey];

  useEffect(() => {
    let active = true;
    const sid = school?.id;
    if (!sid) {
      setRecentCallSessions([]);
      return;
    }
    const loadSessions = async () => {
      if (homeFilter === "CALLS") setIsLoadingCallHistory(true);
      try {
        const list = await fetchRecentCallSessions(sid);
        if (active) setRecentCallSessions(list);
      } finally {
        if (active) setIsLoadingCallHistory(false);
      }
    };
    void loadSessions();
    const handleUpdated = () => {
      void loadSessions();
    };
    window.addEventListener("nsta-call-history-updated", handleUpdated);
    return () => {
      active = false;
      window.removeEventListener("nsta-call-history-updated", handleUpdated);
    };
  }, [school?.id, homeFilter, callState.phase]);

  const callIdentity = useMemo<CallIdentity | null>(() => {
    if (!school?.id || !currentUserId) return null;
    return {
      schoolId: school.id,
      schoolName: school.name,
      userId: currentUserId,
      userName:
        currentUserName ||
        (currentUserRole === "ADMIN"
          ? adminDisplayName
          : currentUserRole === "TEACHER"
          ? "Teacher"
          : "Student"),
      userRole: currentUserRole,
      userRoleTitle:
        currentUserRoleTitle ||
        (currentUserRole === "ADMIN"
          ? resolvedAdminIdentity.roleTitle || "School Admin"
          : currentUserRole === "TEACHER"
          ? "Teacher"
          : "Student"),
      userPhoto: currentSenderPhoto || undefined,
      classId: student?.classId || activeClass?.id,
      className: student?.className || activeClass?.name,
      studentId: student?.id,
      teacherId: teacher?.id,
    };
  }, [
    school?.id,
    school?.name,
    currentUserId,
    currentUserName,
    currentUserRole,
    currentUserRoleTitle,
    currentSenderPhoto,
    student?.classId,
    student?.className,
    student?.id,
    activeClass?.id,
    activeClass?.name,
    teacher?.id,
  ]);

  // Friend (Classmate) & Admin Monitor Pair Resolution
  const activeFriend = useMemo(() => {
    if (currentUserRole !== "STUDENT") return null;
    const ownId = student?.id || currentUserId;
    return (
      safeStudents.find((s) => s.id === selectedFriendId && s.id !== ownId) ||
      classStudents.find((s) => s.id !== ownId) ||
      null
    );
  }, [currentUserRole, safeStudents, classStudents, selectedFriendId, student?.id, currentUserId]);

  const activeFriendPairKey = useMemo(() => {
    if (currentUserRole === "ADMIN") return selectedMonitorPairKey || "";
    if (currentUserRole === "STUDENT" && activeFriend?.id) {
      return getCanonicalStudentPairKey(student?.id || currentUserId, activeFriend.id);
    }
    return "";
  }, [currentUserRole, selectedMonitorPairKey, activeFriend?.id, student?.id, currentUserId]);

  const activeMonitorPairInfo = useMemo(() => {
    if (!activeFriendPairKey) return null;
    const parts = activeFriendPairKey.split("__").filter(Boolean);
    const idA = parts[0] || "";
    const idB = parts[1] || "";
    const sA = safeStudents.find((s) => s.id === idA);
    const sB = safeStudents.find((s) => s.id === idB);
    const pairMsgs = (allSchoolMsgs || []).filter(
      (m) => m?.threadType === "STUDENT_CHAT" && m.studentId === activeFriendPairKey
    );
    const resolveName = (id: string, fallbackObj?: SchoolStudent) => {
      if (fallbackObj?.name) return fallbackObj.name;
      const hit = pairMsgs.find((m) => m.senderId === id || m.peerStudentId === id);
      if (hit?.senderId === id && hit.senderName) return hit.senderName;
      if (hit?.peerStudentId === id && hit.peerStudentName) return hit.peerStudentName;
      return "Student";
    };
    const nameA = resolveName(idA, sA);
    const nameB = idB ? resolveName(idB, sB) : "Classmate";
    const clsLabel = sA?.className || sB?.className || pairMsgs[0]?.className || "Classmate Chat";
    return {
      pairKey: activeFriendPairKey,
      idA,
      idB,
      nameA,
      nameB,
      studentA: sA,
      studentB: sB,
      title: `${nameA} ↔ ${nameB}`,
      className: clsLabel,
    };
  }, [activeFriendPairKey, safeStudents, allSchoolMsgs]);

  const canStartHeaderCall = useMemo(() => {
    if (activeTab === "class") {
      return currentUserRole === "ADMIN" || currentUserRole === "TEACHER";
    }
    if (activeTab === "teacher") {
      if (isTeacherDirectoryView) return false;
      if (currentUserRole === "TEACHER") {
        return selectedStudentId === "STAFF_ADMIN" || Boolean(activeStudent?.id);
      }
      return Boolean(activeTeacher?.id);
    }
    if (activeTab === "school") {
      if (currentUserRole === "STUDENT") return true;
      return currentUserRole === "ADMIN" && Boolean(selectedStudentId && selectedStudentId !== "all" && activeStudent?.id);
    }
    if (activeTab === "friend") {
      return currentUserRole === "STUDENT" && friendChatEnabled && Boolean(activeFriend?.id);
    }
    return false;
  }, [
    activeTab,
    currentUserRole,
    isTeacherDirectoryView,
    selectedStudentId,
    activeStudent?.id,
    activeTeacher?.id,
    friendChatEnabled,
    activeFriend?.id,
  ]);

  const canUseEliteCalls = hasEliteCallAccess(school);

  const handleLaunchThreadCall = async (callType: CallType) => {
    if (!canUseEliteCalls) {
      toast.error("Audio aur Video Call sirf Elite Plan schools ke liye uplabdh hai.");
      return;
    }
    if (callState.phase !== "idle") {
      toast.info("Pehle chal rahi call ko end karein.");
      return;
    }
    try {
      if (activeTab === "class") {
        const targetIds = classStudents.map((s) => String(s.id)).filter(Boolean);
        await startOrJoinGroupCall({
          roomKey: classRoomCallKey,
          roomTitle: `${activeClass?.name || "Class Group"}${activeClass?.section ? ` (${activeClass.section})` : ""}`,
          callType,
          asHost: currentUserRole === "ADMIN" || currentUserRole === "TEACHER",
          classId: activeClass?.id,
          className: activeClass?.name,
          targetStudentIds: targetIds,
          threadContext: {
            threadType: "CLASS_GROUP",
            classId: activeClass?.id || "general",
            className: activeClass?.name,
          },
        });
        return;
      }

      if (activeTab === "friend") {
        if (!friendChatEnabled) {
          toast.error("School Admin ne abhi Classmate Call band kar rakha hai.");
          return;
        }
        if (currentUserRole === "STUDENT" && activeFriend?.id) {
          const ownId = student?.id || currentUserId;
          const ownName = currentUserName || student?.name || "Student";
          const pairKey = getCanonicalStudentPairKey(ownId, activeFriend.id);
          await startDirectCall({
            callType,
            targetIds: [activeFriend.id],
            targetName: activeFriend.name,
            targetSubtitle: `${activeFriend.className || activeClass?.name || "Classmate"} · Friend Call`,
            targetAvatar: activeFriend.photoUrl,
            threadContext: {
              threadType: "STUDENT_CHAT",
              classId: activeClass?.id || activeFriend.classId,
              className: activeFriend.className || activeClass?.name,
              studentId: pairKey,
              studentName: `${ownName} ↔ ${activeFriend.name}`,
              peerStudentId: activeFriend.id,
              peerStudentName: activeFriend.name,
            },
          });
          return;
        }
      }

      if (activeTab === "teacher") {
        if (currentUserRole === "TEACHER") {
          if (selectedStudentId === "STAFF_ADMIN") {
            await startDirectCall({
              callType,
              targetIds: ["STAFF_ADMIN", "school_admin", "accountant_admin"],
              targetName: adminDisplayName,
              targetSubtitle: `${school?.name || "School"} · School Admin`,
              targetAvatar: school?.logoUrl,
              threadContext: {
                threadType: "TEACHER_CHAT",
                studentId: "STAFF_ADMIN",
                studentName: adminDisplayName,
                teacherId: teacher?.id || currentUserId,
                teacherName: currentUserName,
              },
            });
            return;
          }
          if (activeStudent?.id) {
            await startDirectCall({
              callType,
              targetIds: [activeStudent.id],
              targetName: activeStudent.name,
              targetSubtitle: `${activeStudent.className || "Student"} · Doubt Chat`,
              targetAvatar: activeStudent.photoUrl,
              threadContext: {
                threadType: "TEACHER_CHAT",
                studentId: activeStudent.id,
                studentName: activeStudent.name,
                teacherId: teacher?.id || currentUserId,
                teacherName: currentUserName,
              },
            });
            return;
          }
        } else if (activeTeacher?.id) {
          await startDirectCall({
            callType,
            targetIds: [activeTeacher.id],
            targetName: activeTeacher.name,
            targetSubtitle: activeTeacher.subject || activeTeacher.designation || "Teacher",
            targetAvatar: activeTeacher.photoUrl,
            threadContext: {
              threadType: "TEACHER_CHAT",
              studentId: currentUserRole === "ADMIN" ? "STAFF_ADMIN" : (student?.id || currentUserId),
              studentName: currentUserRole === "ADMIN" ? adminDisplayName : currentUserName,
              teacherId: activeTeacher.id,
              teacherName: activeTeacher.name,
            },
          });
          return;
        }
      }

      if (activeTab === "school") {
        if (currentUserRole === "ADMIN" && activeStudent?.id) {
          await startDirectCall({
            callType,
            targetIds: [activeStudent.id],
            targetName: activeStudent.name,
            targetSubtitle: `${activeStudent.className || "Student"} · School Desk`,
            targetAvatar: activeStudent.photoUrl,
            threadContext: {
              threadType: "SCHOOL_DESK",
              studentId: activeStudent.id,
              studentName: activeStudent.name,
            },
          });
          return;
        }
        if (currentUserRole === "STUDENT") {
          await startDirectCall({
            callType,
            targetIds: ["STAFF_ADMIN", "school_admin", "accountant_admin"],
            targetName: school?.name || "School Official Desk",
            targetSubtitle: "School Admin Desk",
            targetAvatar: school?.logoUrl,
            threadContext: {
              threadType: "SCHOOL_DESK",
              studentId: student?.id || currentUserId,
              studentName: currentUserName,
            },
          });
          return;
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "Call start karne me samasya aayi. Mic/Camera permission check karein.");
    }
  };

  const getSchoolDeskTargetStudentId = (m?: NstaMessage | null): string => {
    if (!m) return "";
    return String(m.studentId || m.welcomeData?.studentId || "").trim();
  };

  const isAdminOnlyDeskMessage = (m?: NstaMessage | null): boolean => {
    if (!m) return false;
    const sid = getSchoolDeskTargetStudentId(m);
    if (m.adminOnly === true || sid === "__ADMIN_ONLY__") return true;
    const msgId = String(m.id || "");
    const sender = String(m.senderName || "");
    const txt = String(m.text || "");
    if (
      msgId.startsWith("night_rep_") ||
      sender.includes("Principal Night Summary") ||
      txt.includes("प्रधानाचार्य रात्रि रिपोर्ट") ||
      txt.includes("प्रधानाचार्य रात्रि सारांश")
    ) {
      return true;
    }
    return false;
  };

  const isGeneralSchoolDeskMessage = (m?: NstaMessage | null): boolean => {
    if (isAdminOnlyDeskMessage(m)) return false;
    const sid = getSchoolDeskTargetStudentId(m);
    return !sid || sid === "all" || sid === "general";
  };

  const isAdminOfficeSender = (m?: NstaMessage | null): boolean => {
    if (!m) return false;
    const sid = String(m.senderId || "").trim();
    if (m.senderRole === "ADMIN") return true;
    return (
      sid === "school_admin" ||
      sid === "STAFF_ADMIN" ||
      sid === "accountant_admin" ||
      sid === `admin_${school?.id || ""}`
    );
  };

  const isMessageForCurrentUser = (m?: NstaMessage | null): boolean => {
    if (!m || !m.threadType) return false;
    if (Array.isArray(m.deletedFor) && m.deletedFor.includes(currentUserId)) return false;

    // Admin-only reports (e.g. Principal Night Summary) are strictly hidden from Teachers & Students
    if (isAdminOnlyDeskMessage(m)) {
      return currentUserRole === "ADMIN";
    }

    if (currentUserRole === "ADMIN") return true;

    if (currentUserRole === "STUDENT") {
      const ownStudentId = String(student?.id || currentUserId || "").trim();
      if (m.threadType === "SCHOOL_DESK") {
        if (isGeneralSchoolDeskMessage(m)) return true;
        return Boolean(ownStudentId && getSchoolDeskTargetStudentId(m) === ownStudentId);
      }
      if (m.threadType === "CLASS_GROUP") {
        if (!m.classId || m.classId === "all" || m.classId === "general") return true;
        return isStudentInClass(
          { classId: activeClass?.id, className: activeClass?.name } as any,
          m.classId,
          m.className
        );
      }
      if (m.threadType === "TEACHER_CHAT") {
        return Boolean(ownStudentId && m.studentId === ownStudentId);
      }
      if (m.threadType === "STUDENT_CHAT") {
        if (!ownStudentId || !m.studentId) return false;
        return String(m.studentId).split("__").includes(ownStudentId);
      }
      return false;
    }

    // TEACHER role: only general School Desk notices (never other students' fee slips/welcome cards), class groups, and own teacher chats
    const myTeacherId = String(teacher?.id || currentUserId || "").trim();
    if (m.threadType === "SCHOOL_DESK") {
      return isGeneralSchoolDeskMessage(m);
    }
    if (m.threadType === "CLASS_GROUP") return true;
    if (m.threadType === "TEACHER_CHAT") {
      return !m.teacherId || m.teacherId === myTeacherId;
    }
    return false;
  };

  // Instant 0ms thread messages derived directly from shared school subscription (no duplicate listeners)
  const messages = useMemo(() => {
    const targetThreadType: NstaThreadType =
      activeTab === "class"
        ? "CLASS_GROUP"
        : activeTab === "school"
        ? "SCHOOL_DESK"
        : activeTab === "friend"
        ? "STUDENT_CHAT"
        : "TEACHER_CHAT";
    const filterClassId = activeTab === "class" ? (activeClass?.id || "general") : undefined;
    const filterClassName = activeTab === "class" ? activeClass?.name : undefined;
    const isAdminSchoolDeskAll =
      activeTab === "school" &&
      currentUserRole === "ADMIN" &&
      (!selectedStudentId || selectedStudentId === "all");
    const filterStudentId =
      activeTab === "school"
        ? isAdminSchoolDeskAll
          ? undefined
          : activeStudent?.id || (currentUserRole === "STUDENT" ? student?.id || currentUserId : "general")
        : activeTab === "friend"
        ? activeFriendPairKey || "__none__"
        : activeTab === "teacher"
        ? currentUserRole === "ADMIN"
          ? "STAFF_ADMIN"
          : activeStudent?.id
        : undefined;
    const filterTeacherId =
      activeTab === "teacher"
        ? isTeacherDirectoryView
          ? undefined
          : activeTeacher?.id
        : undefined;

    return (allSchoolMsgs || []).filter((m) => {
      if (!m || m.threadType !== targetThreadType) return false;
      if (!isMessageForCurrentUser(m)) return false;

      if (targetThreadType === "CLASS_GROUP") {
        if (filterClassId && m.classId && m.classId !== filterClassId && m.classId !== "all" && m.classId !== "general") {
          return isStudentInClass(
            { classId: filterClassId, className: filterClassName } as any,
            m.classId,
            m.className
          );
        }
      } else if (targetThreadType === "SCHOOL_DESK") {
        if (isAdminSchoolDeskAll) {
          return isGeneralSchoolDeskMessage(m) || isAdminOnlyDeskMessage(m);
        }
        const msgTargetStudent = getSchoolDeskTargetStudentId(m);
        if (filterStudentId && msgTargetStudent && msgTargetStudent !== filterStudentId && msgTargetStudent !== "all" && msgTargetStudent !== "general") {
          return false;
        }
      } else if (targetThreadType === "TEACHER_CHAT") {
        if (filterStudentId && m.studentId && m.studentId !== filterStudentId) return false;
        if (filterTeacherId && m.teacherId && m.teacherId !== filterTeacherId) return false;
      } else if (targetThreadType === "STUDENT_CHAT") {
        if (!filterStudentId || m.studentId !== filterStudentId) return false;
      }
      return true;
    });
  }, [
    allSchoolMsgs,
    activeTab,
    activeClass?.id,
    activeClass?.name,
    activeStudent?.id,
    activeTeacher?.id,
    activeFriendPairKey,
    selectedStudentId,
    isTeacherDirectoryView,
    currentUserRole,
    currentUserId,
    student?.id,
    teacher?.id,
    school?.id,
  ]);

  // Track read receipts processed in this session to prevent infinite event re-dispatch loops
  const processedReadIdsRef = useRef<Set<string>>(new Set());

  // Automatic Real-Time Read & Delivered Receipts Synchronization
  useEffect(() => {
    const isNarrowMobileHome =
      typeof window !== "undefined" && window.innerWidth < 1024 && mobileView === "home";
    const isBrowsingTeacherRoster =
      activeTab === "teacher" && !isTeacherChatOpen && currentUserRole !== "TEACHER";
    // Silent Admin Monitoring: Admin viewing Student<->Student chats does not alter students' read receipts
    const isSilentAdminMonitor = currentUserRole === "ADMIN" && activeTab === "friend";
    if (isNarrowMobileHome || isBrowsingTeacherRoster || isSilentAdminMonitor || !messages || messages.length === 0 || !currentUserId) return;
    const unreadIncoming = messages.filter(
      (m) =>
        m &&
        m.senderId !== currentUserId &&
        (!m.readBy || !m.readBy.some((r) => r.userId === currentUserId)) &&
        (!m.deletedFor || !m.deletedFor.includes(currentUserId)) &&
        !processedReadIdsRef.current.has(m.id)
    );
    if (unreadIncoming.length > 0) {
      const ids = unreadIncoming.map((m) => {
        processedReadIdsRef.current.add(m.id);
        return m.id;
      });
      void markNstaMessagesDeliveredOrRead(
        school?.id || "default",
        ids,
        {
          userId: currentUserId,
          userName: currentUserName || "User",
          role: currentUserRole,
        },
        "read"
      );
    }
  }, [messages, currentUserId, currentUserName, currentUserRole, school?.id, mobileView, activeTab, isTeacherChatOpen]);

  // Selected messages helper
  const selectedMsgs = useMemo(
    () => messages.filter((m) => selectedMessageIds.includes(m.id)),
    [messages, selectedMessageIds]
  );

  // Can Delete for Everyone? True ONLY for Sender or School Admin
  const canDeleteForEveryone = useMemo(() => {
    if (selectedMsgs.length === 0) return false;
    if (currentUserRole === "ADMIN") return true;
    return selectedMsgs.every(
      (m) =>
        m.senderId === currentUserId ||
        (currentUserRole === "TEACHER" &&
          m.senderRole === "TEACHER" &&
          (m.senderName === currentUserName || (teacher && m.senderId === teacher.id))) ||
        (currentUserRole === "STUDENT" && m.senderRole === "STUDENT" && m.senderId === currentUserId)
    );
  }, [selectedMsgs, currentUserRole, currentUserId, currentUserName, teacher]);

  // Reset scroll window & snap instantaneously on thread change (zero Firebase listener rebuild)
  const activeThreadKey = `${school?.id || "default"}_${activeTab}_${activeTab === "class" ? activeClass?.id || "" : ""}_${activeTab === "school" ? (currentUserRole === "ADMIN" && (!selectedStudentId || selectedStudentId === "all") ? "all" : activeStudent?.id || "") : activeTab === "friend" ? activeFriendPairKey || "" : activeTab === "teacher" ? (currentUserRole === "ADMIN" ? "STAFF_ADMIN" : activeStudent?.id || "") : ""}_${activeTab === "teacher" && !isTeacherDirectoryView ? activeTeacher?.id || "" : ""}`;

  useEffect(() => {
    if (currentThreadKeyRef.current !== activeThreadKey) {
      currentThreadKeyRef.current = activeThreadKey;
      isUserScrolledUpRef.current = false;
      setShowScrollBottomBtn(false);
      setVisibleMessageLimit(60);
      if (typeof window !== "undefined") {
        requestAnimationFrame(() => scrollToBottom("auto", true));
      }
    }
  }, [activeThreadKey]);

  // Also snap immediately when opening mobile chat pane
  useEffect(() => {
    if (mobileView === "chat" && !isUserScrolledUpRef.current && typeof window !== "undefined") {
      requestAnimationFrame(() => scrollToBottom("auto", true));
    }
  }, [mobileView]);

  // Seed hydration baseline timer so an empty initial school never causes delayed history readout
  useEffect(() => {
    mountedAtMsRef.current = Date.now();
    hasHydratedVoiceBaselineRef.current = false;
    knownMsgIdsRef.current.clear();
    const t = window.setTimeout(() => {
      hasHydratedVoiceBaselineRef.current = true;
    }, 2500);
    return () => window.clearTimeout(t);
  }, [school?.id, currentUserId, currentUserRole]);

  // Auto-voice announcement STRICTLY for live incoming messages belonging to the logged-in recipient
  useEffect(() => {
    const allList = allSchoolMsgs || [];
    if (allList.length === 0) return;

    // First populated emission (IndexedDB/Firestore cache) -> record all IDs silently without speaking!
    if (!hasHydratedVoiceBaselineRef.current) {
      for (const m of allList) {
        if (m?.id) knownMsgIdsRef.current.add(m.id);
      }
      hasHydratedVoiceBaselineRef.current = true;
      return;
    }

    const nowMs = Date.now();
    const ownSelfIds = new Set(
      [currentUserId, student?.id, teacher?.id].filter((v): v is string => Boolean(v && String(v).trim()))
    );
    const incomingNew: NstaMessage[] = [];

    for (const m of allList) {
      if (!m?.id || knownMsgIdsRef.current.has(m.id)) continue;
      knownMsgIdsRef.current.add(m.id);

      // 1. Ignore deleted or self-sent messages
      if (m.deletedForEveryone) continue;
      if (Array.isArray(m.deletedFor) && m.deletedFor.includes(currentUserId)) continue;
      if (m.senderId && ownSelfIds.has(String(m.senderId).trim())) continue;
      if (currentUserRole === "ADMIN" && isAdminOfficeSender(m)) continue;

      // 2. Ignore historical messages loaded from slower Firestore sync after mount
      const msgMs = m.createdAt ? Date.parse(m.createdAt) : 0;
      if (!msgMs || Number.isNaN(msgMs)) continue;
      if (msgMs < mountedAtMsRef.current - 5000) continue;
      if (nowMs - msgMs > 60_000) continue;

      // 3. Skip call log summary bubbles from TTS readout
      if (m.attachmentType === "CALL" || m.callData) continue;

      // 4. Strict recipient/role privacy check — only speak if this notification belongs to THIS user!
      if (!isMessageForCurrentUser(m)) continue;

      incomingNew.push(m);
    }

    if (incomingNew.length > 0 && isVoiceAnnounceEnabled) {
      const latest = incomingNew[incomingNew.length - 1];
      const speakerName =
        latest.senderName ||
        (latest.senderRole === "ADMIN"
          ? "स्कूल प्रशासन"
          : latest.senderRole === "TEACHER"
          ? "शिक्षक"
          : "छात्र");
      if (latest.feeSlip) {
        const isReceiptMsg = latest.feeSlip.type === "FEE_RECEIPT";
        const slipAmt = Number(
          (isReceiptMsg ? latest.feeSlip.amount : latest.feeSlip.balanceDue) ||
            latest.feeSlip.amount ||
            0
        );
        const rawFeeBody = `${latest.feeSlip.monthLabel ? `${latest.feeSlip.monthLabel} की ` : ""}${
          isReceiptMsg ? "फीस रसीद" : "फीस स्लिप"
        }${slipAmt > 0 ? `, राशि ${slipAmt.toLocaleString("en-IN")} रुपये` : ""} प्राप्त हुई है।`;
        const safeFee = formatPrivacySafeFeeNotification({
          type: isReceiptMsg ? "FEE_RECEIPT" : "MONTHLY_FEE",
          title: `${speakerName} का संदेश`,
          body: rawFeeBody,
          monthLabel: latest.feeSlip.monthLabel,
          dueDate: latest.feeSlip.dueDate,
          slipType: latest.feeSlip.type,
          audience: currentUserRole === "STUDENT" ? "PARENT" : "STAFF",
        });
        speakNotification(safeFee.title, safeFee.body, {
          dedupeKey: `nsta_msg_${latest.id}`,
        });
      } else {
        const spokenBody =
          latest.attachmentType === "WELCOME"
            ? "स्कूल का आधिकारिक स्वागत संदेश प्राप्त हुआ है।"
            : latest.text || "नया संदेश आया है";
        speakNotification(`${speakerName} का संदेश`, spokenBody, {
          dedupeKey: `nsta_msg_${latest.id}`,
        });
      }
    }
  }, [
    allSchoolMsgs,
    isVoiceAnnounceEnabled,
    currentUserId,
    currentUserRole,
    student?.id,
    teacher?.id,
    activeClass?.id,
    activeClass?.name,
    school?.id,
  ]);

  // Subscribe to ALL school NSTA messages & 24h Statuses for Unified WhatsApp Home List
  useEffect(() => {
    const effectiveSchoolId = school?.id || "default";
    const unsubMsgs = subscribeToAllSchoolNstaMessages(effectiveSchoolId, (list) => {
      setAllSchoolMsgs(list || []);
    });
    const unsubStatuses = subscribeToNstaStatuses(effectiveSchoolId, (list) => {
      setStatuses(list || []);
    });
    return () => {
      unsubMsgs();
      unsubStatuses();
    };
  }, [school?.id]);

  // Build role-scoped WhatsApp-style Unified Chat List
  type UnifiedChatItem = {
    key: string;
    tab: "school" | "class" | "teacher" | "friend";
    title: string;
    subtitle: string;
    avatarText: string;
    avatarUrl?: string;
    avatarBg: string;
    pinned?: boolean;
    classId?: string;
    studentId?: string;
    friendStudentId?: string;
    monitorPairKey?: string;
    isMonitorItem?: boolean;
    teacherId?: string;
    lastMessageText: string;
    lastTimestamp: string;
    unreadCount: number;
  };

  const unifiedConversations = useMemo<UnifiedChatItem[]>(() => {
    // Single-pass O(N) bucketing of visible school messages
    const schoolDeskBroadcastBucket: NstaMessage[] = [];
    const schoolDeskByStudent = new Map<string, NstaMessage[]>();
    const classGroupBucket: NstaMessage[] = [];
    const teacherByTeacher = new Map<string, NstaMessage[]>();
    const teacherByStudent = new Map<string, NstaMessage[]>();
    const teacherAdminBucket: NstaMessage[] = [];
    const friendByPair = new Map<string, NstaMessage[]>();

    const pushMap = (map: Map<string, NstaMessage[]>, k: string, m: NstaMessage) => {
      const arr = map.get(k);
      if (arr) arr.push(m);
      else map.set(k, [m]);
    };

    for (const m of allSchoolMsgs || []) {
      if (!m || !isMessageForCurrentUser(m)) continue;
      if (m.threadType === "SCHOOL_DESK") {
        const targetStuId = getSchoolDeskTargetStudentId(m);
        if (
          isAdminOnlyDeskMessage(m) ||
          !targetStuId ||
          targetStuId === "all" ||
          targetStuId === "general"
        ) {
          if (!isAdminOnlyDeskMessage(m) || currentUserRole === "ADMIN") {
            schoolDeskBroadcastBucket.push(m);
          }
        } else {
          pushMap(schoolDeskByStudent, targetStuId, m);
        }
      } else if (m.threadType === "CLASS_GROUP") {
        classGroupBucket.push(m);
      } else if (m.threadType === "TEACHER_CHAT") {
        if (m.teacherId) pushMap(teacherByTeacher, m.teacherId, m);
        if (m.studentId) pushMap(teacherByStudent, m.studentId, m);
        if (m.studentId === "STAFF_ADMIN") teacherAdminBucket.push(m);
      } else if (m.threadType === "STUDENT_CHAT" && m.studentId) {
        pushMap(friendByPair, m.studentId, m);
      }
    }

    const summarize = (threadMsgs: NstaMessage[], fallbackText: string, includeSenderPrefix = false) => {
      const last = threadMsgs.length > 0 ? threadMsgs[threadMsgs.length - 1] : null;
      let unreadCount = 0;
      for (let i = 0; i < threadMsgs.length; i++) {
        const m = threadMsgs[i];
        if (m.senderId !== currentUserId && (!m.readBy || !m.readBy.some((r) => r.userId === currentUserId))) {
          unreadCount++;
        }
      }
      const rawPreview = last
        ? last.deletedForEveryone
          ? "🚫 Message deleted"
          : last.feeSlip
          ? currentUserRole === "STUDENT" && !feeAmountVoiceEnabled
            ? last.feeSlip.type === "FEE_RECEIPT"
              ? "✅ फीस रसीद आ गई है — खोलकर देखें"
              : "📄 फीस स्लिप आ गया है — खोलकर देखें"
            : `${last.feeSlip.type === "FEE_RECEIPT" ? "✅ Fee Receipt" : "📄 A6 Fee Slip"} · ₹${(
                last.feeSlip.amount ||
                last.feeSlip.balanceDue ||
                0
              ).toLocaleString("en-IN")}`
          : last.text || (last.attachmentType ? `📎 ${last.attachmentType}` : "Message")
        : fallbackText;
      const preview =
        includeSenderPrefix && last?.senderName && !last.deletedForEveryone
          ? `${last.senderName}: ${rawPreview}`
          : rawPreview;
      return {
        lastMessageText: preview,
        lastTimestamp: last?.createdAt || "",
        unreadCount,
      };
    };

    const items: UnifiedChatItem[] = [];

    if (currentUserRole === "STUDENT") {
      const ownStudentId = student?.id || currentUserId;
      // 1. School Official Desk (Pinned — Strictly General School Broadcasts + THIS Student's own slips/welcome cards)
      const ownDeskMsgs = [
        ...schoolDeskBroadcastBucket,
        ...(ownStudentId ? schoolDeskByStudent.get(ownStudentId) || [] : []),
      ].sort((a, b) => String(a?.createdAt || "").localeCompare(String(b?.createdAt || "")));
      const deskSummary = summarize(ownDeskMsgs, "Attendance, Fee Slips & School Notices");
      items.push({
        key: "school_desk_student",
        tab: "school",
        title: `${school?.name || "School"} Official Desk`,
        subtitle: "Official Notices · Fees · Attendance",
        avatarText: "🏫",
        avatarUrl: school?.logoUrl,
        avatarBg: "bg-blue-600",
        pinned: true,
        studentId: ownStudentId,
        ...deskSummary,
      });

      // 2. ONLY Student's OWN Class Group (Pinned)
      const myClsMsgs = classGroupBucket.filter(
        (m) =>
          !m.classId ||
          m.classId === "all" ||
          m.classId === "general" ||
          isStudentInClass(
            { classId: activeClass.id, className: activeClass.name } as any,
            m.classId,
            m.className
          )
      );
      const clsSummary = summarize(myClsMsgs, `${activeClass.name} Homework & Updates`);
      items.push({
        key: `class_${activeClass.id}`,
        tab: "class",
        title: `${activeClass.name}${activeClass.section ? ` (${activeClass.section})` : ""} Group`,
        subtitle: "My Class Group",
        avatarText: activeClass.name?.slice(0, 2).toUpperCase() || "CL",
        avatarBg: "bg-emerald-600",
        pinned: true,
        classId: activeClass.id,
        ...clsSummary,
      });

      // 3. Routine & Class Teachers (1-on-1 Direct Chat — Strictly scoped to ownStudentId)
      studentVisibleTeachers.forEach((t) => {
        const candidate = teacherByTeacher.get(t.id) || [];
        const tMsgs = candidate.filter((m) => Boolean(ownStudentId && m.studentId === ownStudentId));
        const routineSubj = t._routineSubjects && t._routineSubjects.length > 0 ? t._routineSubjects.join(", ") : "";
        const profileSubj =
          t.subjects && t.subjects.length > 0
            ? t.subjects.join(", ")
            : (t as any).subject || t.designation || "Subject Teacher";
        const subjLabel = routineSubj || profileSubj;
        const rolePrefix = t._isClassTeacher ? "Class Teacher · " : routineSubj ? "Routine · " : "";
        const tSummary = summarize(tMsgs, `${rolePrefix}${subjLabel} · Tap to chat`);
        items.push({
          key: `teacher_${t.id}`,
          tab: "teacher",
          title: t.name || "Teacher",
          subtitle: `${rolePrefix}${subjLabel}`,
          avatarText: t.name?.slice(0, 2).toUpperCase() || "TC",
          avatarUrl: t.photoUrl,
          avatarBg: t._isClassTeacher ? "bg-indigo-600" : "bg-purple-600",
          teacherId: t.id,
          studentId: ownStudentId,
          ...tSummary,
        });
      });

      // 4. Classmates / Friends (1-on-1 Chat & Call — Admin Monitored)
      classStudents.forEach((mate) => {
        if (!mate?.id || mate.id === ownStudentId) return;
        const pairKey = getCanonicalStudentPairKey(ownStudentId, mate.id);
        const fMsgs = friendByPair.get(pairKey) || [];
        if (!friendChatEnabled && fMsgs.length === 0) return;
        const fSummary = summarize(
          fMsgs,
          `${mate.className || activeClass.name} · Classmate Chat & Call`
        );
        items.push({
          key: `friend_${mate.id}`,
          tab: "friend",
          title: mate.name || "Classmate",
          subtitle: `${mate.className || activeClass.name}${mate.rollNo ? ` · Roll #${mate.rollNo}` : ""} · Classmate`,
          avatarText: mate.name?.slice(0, 2).toUpperCase() || "FR",
          avatarUrl: mate.photoUrl,
          avatarBg: "bg-cyan-600",
          classId: activeClass.id,
          studentId: pairKey,
          friendStudentId: mate.id,
          ...fSummary,
        });
      });
    } else if (currentUserRole === "ADMIN") {
      // 1. School Official Desk (All Students — Broadcast Circulars Only, never individual private student fee slips)
      const deskSummary = summarize(schoolDeskBroadcastBucket, "Broadcast circulars & general notices");
      items.push({
        key: "school_desk_all",
        tab: "school",
        title: "School Official Desk (All)",
        subtitle: "Broadcast Circulars & General Notices",
        avatarText: "🏫",
        avatarUrl: school?.logoUrl,
        avatarBg: "bg-blue-600",
        pinned: true,
        studentId: "all",
        ...deskSummary,
      });

      // 1b. Individual Enrolled Students who have private Official Desk activity (Fee Slips / Welcome / Direct Reply)
      safeStudents.forEach((st) => {
        const stDeskMsgs = schoolDeskByStudent.get(st.id) || [];
        if (stDeskMsgs.length === 0) return;
        const stDeskSummary = summarize(stDeskMsgs, "Private Fee Slips & Desk");
        items.push({
          key: `school_desk_st_${st.id}`,
          tab: "school",
          title: `${st.name} · Desk`,
          subtitle: `${st.className || "Student"}${st.rollNo ? ` · Roll #${st.rollNo}` : ""} · Private Desk`,
          avatarText: st.name?.slice(0, 2).toUpperCase() || "ST",
          avatarUrl: st.photoUrl,
          avatarBg: "bg-sky-700",
          studentId: st.id,
          ...stDeskSummary,
        });
      });

      // 2. All Classes
      safeClasses.forEach((cls) => {
        const cMsgs = classGroupBucket.filter((m) =>
          isStudentInClass({ classId: cls.id, className: cls.name } as any, m.classId, m.className)
        );
        const cSummary = summarize(cMsgs, "Class Announcements & Updates");
        items.push({
          key: `class_${cls.id}`,
          tab: "class",
          title: `${cls.name}${cls.section ? ` (${cls.section})` : ""}`,
          subtitle: "Class Group",
          avatarText: cls.name?.slice(0, 2).toUpperCase() || "CL",
          avatarBg: "bg-emerald-600",
          classId: cls.id,
          ...cSummary,
        });
      });

      // 3. Teachers (1-on-1 Staff Chat via O(1) bucket lookup)
      safeTeachers.forEach((t) => {
        const candidate = teacherByTeacher.get(t.id) || [];
        const tMsgs = candidate.filter((m) => !m.studentId || m.studentId === "STAFF_ADMIN");
        const tSummary = summarize(tMsgs, "Direct Teacher-Admin Chat");
        items.push({
          key: `teacher_${t.id}`,
          tab: "teacher",
          title: t.name || "Teacher",
          subtitle: `${t.designation || "Teacher"} · Staff Chat`,
          avatarText: t.name?.slice(0, 2).toUpperCase() || "TC",
          avatarUrl: t.photoUrl,
          avatarBg: "bg-purple-600",
          teacherId: t.id,
          studentId: "STAFF_ADMIN",
          ...tSummary,
        });
      });

      // 4. Website Admission Visitors (via O(1) bucket lookup)
      websiteDeskVisitors.forEach((v) => {
        const vMsgs = schoolDeskByStudent.get(v.id) || [];
        const vSummary = summarize(vMsgs, "Website Admission Inquiry");
        items.push({
          key: `web_${v.id}`,
          tab: "school",
          title: v.name,
          subtitle: v.className || "Website Admissions",
          avatarText: "🌐",
          avatarBg: "bg-indigo-600",
          studentId: v.id,
          ...vSummary,
        });
      });

      // 5. Student-to-Student Live Monitor (All friend pairs who chatted or called)
      const allPairKeys = new Set<string>(Array.from(friendByPair.keys()));
      for (const rec of recentCallSessions || []) {
        if (rec?.threadContext?.threadType === "STUDENT_CHAT" && rec.threadContext.studentId) {
          allPairKeys.add(rec.threadContext.studentId);
        }
      }
      allPairKeys.forEach((pairKey) => {
        const pMsgs = friendByPair.get(pairKey) || [];
        const parts = pairKey.split("__").filter(Boolean);
        const idA = parts[0] || "";
        const idB = parts[1] || "";
        const sA = safeStudents.find((s) => s.id === idA);
        const sB = safeStudents.find((s) => s.id === idB);
        const findName = (id: string, fallbackObj?: SchoolStudent) => {
          if (fallbackObj?.name) return fallbackObj.name;
          const hit = pMsgs.find((m) => m.senderId === id || m.peerStudentId === id);
          if (hit?.senderId === id && hit.senderName) return hit.senderName;
          if (hit?.peerStudentId === id && hit.peerStudentName) return hit.peerStudentName;
          return "Student";
        };
        const nameA = findName(idA, sA);
        const nameB = idB ? findName(idB, sB) : "Classmate";
        const clsLabel = sA?.className || sB?.className || pMsgs[0]?.className || "Classmate";
        const lastCallRec = recentCallSessions.find(
          (r) => r?.threadContext?.threadType === "STUDENT_CHAT" && r.threadContext.studentId === pairKey
        );
        const fallbackPreview = lastCallRec
          ? `📞 ${lastCallRec.callerName} → ${lastCallRec.targetName || nameB} (${lastCallRec.callType})`
          : "Student-to-Student Monitor";
        const pSummary = summarize(pMsgs, fallbackPreview, true);
        items.push({
          key: `monitor_${pairKey}`,
          tab: "friend",
          title: `${nameA} ↔ ${nameB}`,
          subtitle: `👁️ Monitor · ${clsLabel} · ${pMsgs.length} msgs`,
          avatarText: "👁️",
          avatarBg: "bg-amber-600",
          classId: sA?.classId || sB?.classId || pMsgs[0]?.classId,
          studentId: pairKey,
          monitorPairKey: pairKey,
          isMonitorItem: true,
          lastMessageText: pSummary.lastMessageText,
          lastTimestamp: pSummary.lastTimestamp || lastCallRec?.createdAt || "",
          unreadCount: pSummary.unreadCount,
        });
      });
    } else {
      // TEACHER
      const myTeacherId = teacher?.id || currentUserId;
      // 1. School Admin Desk
      const staffMsgs = teacherAdminBucket.filter((m) => !m.teacherId || m.teacherId === myTeacherId);
      const staffSummary = summarize(staffMsgs, "Admin & School Management");
      items.push({
        key: "teacher_admin_desk",
        tab: "teacher",
        title: `${adminDisplayName} (School Admin)`,
        subtitle: "Direct Admin Desk",
        avatarText: "🏫",
        avatarUrl: school?.logoUrl,
        avatarBg: "bg-blue-600",
        pinned: true,
        studentId: "STAFF_ADMIN",
        teacherId: myTeacherId,
        ...staffSummary,
      });

      // 2. Classes
      safeClasses.forEach((cls) => {
        const cMsgs = classGroupBucket.filter((m) =>
          isStudentInClass({ classId: cls.id, className: cls.name } as any, m.classId, m.className)
        );
        const cSummary = summarize(cMsgs, "Class Announcements & Homework");
        items.push({
          key: `class_${cls.id}`,
          tab: "class",
          title: `${cls.name}${cls.section ? ` (${cls.section})` : ""}`,
          subtitle: "Class Group",
          avatarText: cls.name?.slice(0, 2).toUpperCase() || "CL",
          avatarBg: "bg-emerald-600",
          classId: cls.id,
          ...cSummary,
        });
      });

      // 3. Student Doubts (via O(1) bucket lookup)
      safeStudents.forEach((st) => {
        const candidate = teacherByStudent.get(st.id) || [];
        const stMsgs = candidate.filter((m) => !m.teacherId || m.teacherId === myTeacherId);
        const stSummary = summarize(stMsgs, `${st.className || "Student"} · Direct Doubt`);
        items.push({
          key: `student_${st.id}`,
          tab: "teacher",
          title: st.name || "Student",
          subtitle: `${st.className || "Student"}${st.rollNo ? ` · Roll #${st.rollNo}` : ""}`,
          avatarText: st.name?.slice(0, 2).toUpperCase() || "ST",
          avatarUrl: st.photoUrl,
          avatarBg: "bg-purple-600",
          studentId: st.id,
          teacherId: myTeacherId,
          ...stSummary,
        });
      });
    }

    // Sort: Pinned first, then by unread / latest activity timestamp
    return items.sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      if (a.lastTimestamp && b.lastTimestamp) {
        return String(b.lastTimestamp).localeCompare(String(a.lastTimestamp));
      }
      if (a.lastTimestamp) return -1;
      if (b.lastTimestamp) return 1;
      return String(a.title || "").localeCompare(String(b.title || ""));
    });
  }, [
    allSchoolMsgs,
    recentCallSessions,
    currentUserId,
    currentUserRole,
    student?.id,
    teacher?.id,
    school?.name,
    school?.logoUrl,
    activeClass.id,
    activeClass.name,
    activeClass.section,
    classStudents,
    friendChatEnabled,
    safeClasses,
    safeTeachers,
    studentVisibleTeachers,
    safeStudents,
    websiteDeskVisitors,
    feeAmountVoiceEnabled,
  ]);

  const homeChatsList = useMemo(() => {
    return unifiedConversations.filter((c) => {
      if (homeFilter === "UNREAD" && c.unreadCount === 0) return false;
      if (homeFilter === "GROUPS" && c.tab !== "school" && c.tab !== "class") return false;
      if (homeFilter === "TEACHERS" && c.tab !== "teacher") return false;
      if (homeFilter === "FRIENDS" && c.tab !== "friend") return false;
      if (homeFilter === "MONITOR" && !c.isMonitorItem) return false;
      return true;
    });
  }, [unifiedConversations, homeFilter]);

  const monitorPairsCount = useMemo(
    () => unifiedConversations.filter((c) => c.isMonitorItem).length,
    [unifiedConversations]
  );

  const searchMatchedChats = useMemo(() => {
    const q = homeSearchQuery.trim().toLowerCase();
    return homeChatsList.filter((c) => {
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q) ||
        c.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [homeChatsList, homeSearchQuery]);

  const searchMatchedStatuses = useMemo(() => {
    const q = homeSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return statuses.filter(
      (st) =>
        (st.title || "").toLowerCase().includes(q) ||
        (st.caption || "").toLowerCase().includes(q) ||
        (st.authorName || "").toLowerCase().includes(q)
    );
  }, [statuses, homeSearchQuery]);

  const totalUnreadCount = useMemo(
    () => unifiedConversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [unifiedConversations]
  );

  const handleOpenUnifiedChat = (item: UnifiedChatItem) => {
    setSelectedMessageIds([]);
    setFloatingReactionMsgId(null);
    setShowChatMoreMenu(false);
    if (item.tab === "class" && item.classId) {
      setSelectedClassId(item.classId);
    }
    if (item.tab === "friend") {
      if (item.monitorPairKey) {
        setSelectedMonitorPairKey(item.monitorPairKey);
      } else if (item.studentId && currentUserRole === "ADMIN") {
        setSelectedMonitorPairKey(item.studentId);
      }
      if (item.friendStudentId) {
        setSelectedFriendId(item.friendStudentId);
      }
    } else {
      if (item.studentId) {
        setSelectedStudentId(item.studentId);
      } else if (item.tab === "school" && currentUserRole === "ADMIN") {
        setSelectedStudentId("all");
      }
      if (item.teacherId) {
        setSelectedTeacherId(item.teacherId);
      }
    }
    setActiveTab(item.tab);
    setIsTeacherChatOpen(true);
    setMobileView("chat");
    isUserScrolledUpRef.current = false;
    setShowScrollBottomBtn(false);
  };

  // ── Role-Scoped Call History Feed (Messages + Supabase call_sessions) ──────
  type CallHistoryEntry = {
    id: string;
    callId: string;
    callType: CallType;
    mode: "direct" | "group";
    direction: "outgoing" | "incoming" | "group" | "monitor";
    status: "completed" | "missed" | "rejected" | "ended" | "ringing";
    durationSec: number;
    participants?: number;
    createdAt: string;
    threadType: NstaThreadType;
    classId?: string;
    className?: string;
    studentId?: string;
    friendStudentId?: string;
    teacherId?: string;
    peerName: string;
    peerSubtitle: string;
    peerAvatarUrl?: string;
    peerAvatarText: string;
    peerAvatarBg: string;
    canCallBack: boolean;
    roomKey?: string;
    isParentCall?: boolean;
    isTeacherCall?: boolean;
    isStaffCall?: boolean;
  };

  const formatHistoryDuration = (sec?: number): string => {
    const s = Math.max(0, Math.floor(sec || 0));
    if (s <= 0) return "";
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
  };

  const callHistoryEntries = useMemo<CallHistoryEntry[]>(() => {
    const selfIds = new Set<string>(
      [currentUserId, student?.id, teacher?.id].filter((v): v is string => Boolean(v))
    );
    if (currentUserRole === "ADMIN") {
      selfIds.add("STAFF_ADMIN");
      selfIds.add("school_admin");
      selfIds.add("accountant_admin");
    }

    const findStudent = (id?: string) => (id ? safeStudents.find((s) => s.id === id) : undefined);
    const findTeacher = (id?: string) => (id ? safeTeachers.find((t) => t.id === id) : undefined);
    const findClass = (id?: string, name?: string) =>
      safeClasses.find(
        (c) =>
          (id && c.id === id) ||
          (name && c.name?.toLowerCase() === String(name).toLowerCase())
      );

    const resolvePeerInfo = (params: {
      threadType: NstaThreadType;
      mode: "direct" | "group";
      callerId?: string;
      callerName?: string;
      callerAvatar?: string;
      targetId?: string;
      targetName?: string;
      targetAvatar?: string;
      classId?: string;
      className?: string;
      studentId?: string;
      studentName?: string;
      teacherId?: string;
      teacherName?: string;
      roomTitle?: string;
      targetIds?: string[];
    }): {
      visible: boolean;
      direction: "outgoing" | "incoming" | "group" | "monitor";
      peerName: string;
      peerSubtitle: string;
      peerAvatarUrl?: string;
      peerAvatarText: string;
      peerAvatarBg: string;
      canCallBack: boolean;
      friendStudentId?: string;
    } => {
      const callerIsSelf = Boolean(params.callerId && selfIds.has(params.callerId));
      const targets = [
        ...(Array.isArray(params.targetIds) ? params.targetIds : []),
        ...(params.targetId ? [params.targetId] : []),
      ];
      const targetIsSelf = targets.some((id) => selfIds.has(id));

      if (params.threadType === "CLASS_GROUP" || params.mode === "group") {
        const cls = findClass(params.classId, params.className);
        if (currentUserRole === "STUDENT") {
          const matchesMyClass =
            !params.classId ||
            params.classId === "all" ||
            params.classId === "general" ||
            isStudentInClass(
              { classId: activeClass?.id, className: activeClass?.name } as any,
              params.classId,
              params.className
            );
          if (!matchesMyClass) {
            return {
              visible: false,
              direction: "group",
              peerName: "",
              peerSubtitle: "",
              peerAvatarText: "CL",
              peerAvatarBg: "bg-emerald-600",
              canCallBack: false,
            };
          }
        }
        const labelName =
          params.roomTitle ||
          (cls ? `${cls.name}${cls.section ? ` (${cls.section})` : ""}` : params.className || "Class Group");
        const roomKey = `class_${cls?.id || params.classId || "general"}`;
        const isRoomLive = Boolean(callState.activeGroupCalls[roomKey]);
        return {
          visible: true,
          direction: callerIsSelf ? "outgoing" : "group",
          peerName: labelName,
          peerSubtitle: params.callerName ? `Class Group Call · ${params.callerName}` : "Class Group Call",
          peerAvatarText: labelName.slice(0, 2).toUpperCase() || "CL",
          peerAvatarBg: "bg-emerald-600",
          canCallBack: currentUserRole === "ADMIN" || currentUserRole === "TEACHER" || isRoomLive,
        };
      }

      if (params.threadType === "SCHOOL_DESK") {
        const ownStudentId = student?.id || currentUserId;
        if (currentUserRole === "TEACHER") {
          return {
            visible: false,
            direction: "incoming",
            peerName: "",
            peerSubtitle: "",
            peerAvatarText: "SC",
            peerAvatarBg: "bg-blue-600",
            canCallBack: false,
          };
        }
        if (currentUserRole === "STUDENT") {
          const matchesMe =
            callerIsSelf ||
            targetIsSelf ||
            !params.studentId ||
            params.studentId === ownStudentId ||
            params.studentId === "all" ||
            params.studentId === "general";
          if (!matchesMe) {
            return {
              visible: false,
              direction: "incoming",
              peerName: "",
              peerSubtitle: "",
              peerAvatarText: "SC",
              peerAvatarBg: "bg-blue-600",
              canCallBack: false,
            };
          }
          return {
            visible: true,
            direction: callerIsSelf ? "outgoing" : "incoming",
            peerName: school?.name || "School Official Desk",
            peerSubtitle: "School Admin Desk",
            peerAvatarUrl: school?.logoUrl,
            peerAvatarText: "🏫",
            peerAvatarBg: "bg-blue-600",
            canCallBack: true,
          };
        }
        // ADMIN on SCHOOL_DESK
        const stId = params.studentId && params.studentId !== "all" && params.studentId !== "general" ? params.studentId : params.targetId;
        const matchedStudent = findStudent(stId);
        const peerDisplayName =
          callerIsSelf
            ? matchedStudent?.name || params.targetName || params.studentName || "Student Desk"
            : params.callerName || matchedStudent?.name || params.studentName || "Student";
        return {
          visible: true,
          direction: callerIsSelf ? "outgoing" : "incoming",
          peerName: peerDisplayName,
          peerSubtitle: matchedStudent?.className
            ? `${matchedStudent.className} · School Desk`
            : "School Official Desk",
          peerAvatarUrl: callerIsSelf
            ? matchedStudent?.photoUrl || params.targetAvatar
            : params.callerAvatar || matchedStudent?.photoUrl,
          peerAvatarText: peerDisplayName.slice(0, 2).toUpperCase() || "ST",
          peerAvatarBg: "bg-blue-600",
          canCallBack: Boolean(matchedStudent?.id || (stId && stId !== "all" && stId !== "general")),
        };
      }

      if (params.threadType === "STUDENT_CHAT") {
        const pairParts = String(params.studentId || "")
          .split("__")
          .filter(Boolean);
        if (currentUserRole === "TEACHER") {
          return {
            visible: false,
            direction: "incoming",
            peerName: "",
            peerSubtitle: "",
            peerAvatarText: "FR",
            peerAvatarBg: "bg-cyan-600",
            canCallBack: false,
          };
        }
        if (currentUserRole === "ADMIN") {
          const idA = pairParts[0] || params.callerId || "";
          const idB = pairParts[1] || params.targetId || "";
          const sA = findStudent(idA);
          const sB = findStudent(idB);
          const callerObj = params.callerId ? findStudent(params.callerId) : undefined;
          const targetObj = params.targetId ? findStudent(params.targetId) : undefined;
          const callerLabel = callerObj?.name || params.callerName || sA?.name || "Student";
          const targetLabel = targetObj?.name || params.targetName || sB?.name || "Classmate";
          const clsLabel =
            callerObj?.className ||
            targetObj?.className ||
            sA?.className ||
            sB?.className ||
            params.className ||
            "Classmates";
          return {
            visible: true,
            direction: "monitor",
            peerName: `${callerLabel} → ${targetLabel}`,
            peerSubtitle: `👁️ Monitor · ${clsLabel} · Student Call`,
            peerAvatarUrl: callerObj?.photoUrl || params.callerAvatar,
            peerAvatarText: "👁️",
            peerAvatarBg: "bg-amber-600",
            canCallBack: false,
          };
        }
        // STUDENT on STUDENT_CHAT
        const ownStudentId = student?.id || currentUserId;
        const involvesMe =
          callerIsSelf ||
          targetIsSelf ||
          pairParts.includes(ownStudentId) ||
          params.studentId === ownStudentId;
        if (!involvesMe) {
          return {
            visible: false,
            direction: "incoming",
            peerName: "",
            peerSubtitle: "",
            peerAvatarText: "FR",
            peerAvatarBg: "bg-cyan-600",
            canCallBack: false,
          };
        }
        const friendId =
          pairParts.find((id) => !selfIds.has(id) && id !== ownStudentId) ||
          (callerIsSelf
            ? params.targetId && !selfIds.has(params.targetId)
              ? params.targetId
              : undefined
            : params.callerId && !selfIds.has(params.callerId)
            ? params.callerId
            : undefined);
        const matchedFriend = findStudent(friendId);
        const friendName =
          matchedFriend?.name ||
          (callerIsSelf ? params.targetName : params.callerName) ||
          "Classmate";
        return {
          visible: true,
          direction: callerIsSelf ? "outgoing" : "incoming",
          peerName: friendName,
          peerSubtitle: matchedFriend?.className
            ? `${matchedFriend.className} · Friend Call`
            : "Classmate · Friend Call",
          peerAvatarUrl:
            matchedFriend?.photoUrl || (callerIsSelf ? params.targetAvatar : params.callerAvatar),
          peerAvatarText: friendName.slice(0, 2).toUpperCase() || "FR",
          peerAvatarBg: "bg-cyan-600",
          canCallBack: friendChatEnabled && Boolean(matchedFriend?.id || friendId),
          friendStudentId: matchedFriend?.id || friendId,
        };
      }

      // TEACHER_CHAT
      const matchedTeacher = findTeacher(params.teacherId || (!callerIsSelf ? params.callerId : params.targetId));
      const matchedStudent =
        params.studentId && params.studentId !== "STAFF_ADMIN" ? findStudent(params.studentId) : undefined;

      if (currentUserRole === "STUDENT") {
        const ownStudentId = student?.id || currentUserId;
        const involvesMe =
          callerIsSelf ||
          targetIsSelf ||
          params.studentId === ownStudentId;
        if (!involvesMe || params.studentId === "STAFF_ADMIN") {
          return {
            visible: false,
            direction: "incoming",
            peerName: "",
            peerSubtitle: "",
            peerAvatarText: "TC",
            peerAvatarBg: "bg-purple-600",
            canCallBack: false,
          };
        }
        const name = matchedTeacher?.name || (callerIsSelf ? params.targetName : params.callerName) || params.teacherName || "Subject Teacher";
        return {
          visible: true,
          direction: callerIsSelf ? "outgoing" : "incoming",
          peerName: name,
          peerSubtitle: matchedTeacher?.designation || "Teacher · Direct Call",
          peerAvatarUrl: matchedTeacher?.photoUrl || (callerIsSelf ? params.targetAvatar : params.callerAvatar),
          peerAvatarText: name.slice(0, 2).toUpperCase() || "TC",
          peerAvatarBg: "bg-purple-600",
          canCallBack: Boolean(matchedTeacher?.id || params.teacherId),
        };
      }

      if (currentUserRole === "TEACHER") {
        const myTeacherId = teacher?.id || currentUserId;
        const involvesMe =
          callerIsSelf ||
          targetIsSelf ||
          params.teacherId === myTeacherId;
        if (!involvesMe) {
          return {
            visible: false,
            direction: "incoming",
            peerName: "",
            peerSubtitle: "",
            peerAvatarText: "ST",
            peerAvatarBg: "bg-purple-600",
            canCallBack: false,
          };
        }
        if (params.studentId === "STAFF_ADMIN") {
          return {
            visible: true,
            direction: callerIsSelf ? "outgoing" : "incoming",
            peerName: adminDisplayName,
            peerSubtitle: "School Admin Desk",
            peerAvatarUrl: school?.logoUrl,
            peerAvatarText: "🏫",
            peerAvatarBg: "bg-blue-600",
            canCallBack: true,
          };
        }
        const name = matchedStudent?.name || (callerIsSelf ? params.targetName : params.callerName) || params.studentName || "Student";
        return {
          visible: true,
          direction: callerIsSelf ? "outgoing" : "incoming",
          peerName: name,
          peerSubtitle: matchedStudent?.className ? `${matchedStudent.className} · Doubt Call` : "Student Doubt Call",
          peerAvatarUrl: matchedStudent?.photoUrl || (callerIsSelf ? params.targetAvatar : params.callerAvatar),
          peerAvatarText: name.slice(0, 2).toUpperCase() || "ST",
          peerAvatarBg: "bg-purple-600",
          canCallBack: Boolean(matchedStudent?.id || params.studentId),
        };
      }

      // ADMIN on TEACHER_CHAT: show staff calls between Admin & Teachers
      const isAdminStaffCall =
        params.studentId === "STAFF_ADMIN" || callerIsSelf || targetIsSelf;
      if (!isAdminStaffCall) {
        return {
          visible: false,
          direction: "incoming",
          peerName: "",
          peerSubtitle: "",
          peerAvatarText: "TC",
          peerAvatarBg: "bg-purple-600",
          canCallBack: false,
        };
      }
      const name = matchedTeacher?.name || (callerIsSelf ? params.targetName : params.callerName) || params.teacherName || "Teacher";
      return {
        visible: true,
        direction: callerIsSelf ? "outgoing" : "incoming",
        peerName: name,
        peerSubtitle: `${matchedTeacher?.designation || "Teacher"} · Staff Call`,
        peerAvatarUrl: matchedTeacher?.photoUrl || (callerIsSelf ? params.targetAvatar : params.callerAvatar),
        peerAvatarText: name.slice(0, 2).toUpperCase() || "TC",
        peerAvatarBg: "bg-purple-600",
        canCallBack: Boolean(matchedTeacher?.id || params.teacherId),
      };
    };

    const byCallId = new Map<string, CallHistoryEntry>();

    // 1. Call log messages from real-time allSchoolMsgs
    for (const m of allSchoolMsgs || []) {
      if (!m || m.attachmentType !== "CALL" || !m.callData) continue;
      if (Array.isArray(m.deletedFor) && m.deletedFor.includes(currentUserId)) continue;
      const cd = m.callData;
      const cid = cd.callId || m.id;
      const info = resolvePeerInfo({
        threadType: m.threadType,
        mode: cd.mode || "direct",
        callerId: m.senderId,
        callerName: m.senderName,
        callerAvatar: m.senderPhoto,
        targetId: cd.targetId,
        targetName: cd.targetName,
        targetAvatar: cd.targetAvatar,
        classId: m.classId,
        className: m.className,
        studentId: m.studentId,
        studentName: m.studentName,
        teacherId: m.teacherId,
        teacherName: m.teacherName,
      });
      if (!info.visible) continue;

      const roleFlags =
        m.threadType === "CLASS_GROUP" || cd.mode === "group"
          ? { isParentCall: false, isTeacherCall: false, isStaffCall: false }
          : m.threadType === "STUDENT_CHAT"
          ? { isParentCall: true, isTeacherCall: false, isStaffCall: false }
          : m.threadType === "SCHOOL_DESK"
          ? currentUserRole === "STUDENT"
            ? { isParentCall: false, isTeacherCall: false, isStaffCall: true }
            : { isParentCall: true, isTeacherCall: false, isStaffCall: false }
          : currentUserRole === "STUDENT"
          ? { isParentCall: false, isTeacherCall: true, isStaffCall: false }
          : currentUserRole === "TEACHER"
          ? m.studentId === "STAFF_ADMIN"
            ? { isParentCall: false, isTeacherCall: false, isStaffCall: true }
            : { isParentCall: true, isTeacherCall: false, isStaffCall: false }
          : { isParentCall: false, isTeacherCall: true, isStaffCall: true };

      byCallId.set(cid, {
        id: m.id,
        callId: cid,
        callType: cd.callType || "voice",
        mode: cd.mode || "direct",
        direction: info.direction,
        status: cd.status || "ended",
        durationSec: cd.durationSec || 0,
        participants: cd.participants,
        createdAt: m.createdAt || "",
        threadType: m.threadType,
        classId: m.classId,
        className: m.className,
        studentId: m.studentId,
        friendStudentId: info.friendStudentId,
        teacherId: m.teacherId,
        peerName: info.peerName,
        peerSubtitle: info.peerSubtitle,
        peerAvatarUrl: info.peerAvatarUrl,
        peerAvatarText: info.peerAvatarText,
        peerAvatarBg: info.peerAvatarBg,
        canCallBack: info.canCallBack,
        roomKey: m.threadType === "CLASS_GROUP" ? `class_${m.classId || "general"}` : undefined,
        ...roleFlags,
      });
    }

    // 2. Merge Supabase call_sessions (catches calls without a chat log or enriches duration)
    for (const rec of recentCallSessions || []) {
      if (!rec || !rec.callId) continue;
      const existing = byCallId.get(rec.callId);
      if (existing) {
        if ((rec.durationSec || 0) > existing.durationSec) {
          existing.durationSec = rec.durationSec || existing.durationSec;
          if (existing.durationSec > 0 && existing.status === "ended") {
            existing.status = "completed";
          }
        }
        if (!existing.peerAvatarUrl && rec.targetAvatar && existing.direction === "outgoing") {
          existing.peerAvatarUrl = rec.targetAvatar;
        }
        continue;
      }

      const ctx = rec.threadContext;
      const threadType: NstaThreadType =
        ctx?.threadType || (rec.mode === "group" ? "CLASS_GROUP" : "TEACHER_CHAT");
      const rawStatus = String(rec.status || "ended").toLowerCase();
      const normalizedStatus: CallHistoryEntry["status"] =
        rawStatus === "missed" || rawStatus === "unanswered"
          ? "missed"
          : rawStatus === "rejected"
          ? "rejected"
          : (rec.durationSec || 0) > 0 || rawStatus === "connected"
          ? "completed"
          : rawStatus === "ringing"
          ? "ringing"
          : "ended";

      const resolvedCtxStudentId =
        ctx?.studentId ||
        (threadType === "STUDENT_CHAT" && rec.callerId && rec.targetIds?.[0]
          ? getCanonicalStudentPairKey(rec.callerId, rec.targetIds[0])
          : undefined);

      const info = resolvePeerInfo({
        threadType,
        mode: rec.mode || "direct",
        callerId: rec.callerId,
        callerName: rec.callerName,
        callerAvatar: rec.callerAvatar,
        targetId: rec.targetIds?.[0],
        targetName: rec.targetName,
        targetAvatar: rec.targetAvatar,
        classId: ctx?.classId || rec.classId,
        className: ctx?.className || rec.className,
        studentId: resolvedCtxStudentId,
        studentName: ctx?.studentName,
        teacherId: ctx?.teacherId,
        teacherName: ctx?.teacherName,
        roomTitle: rec.roomTitle,
        targetIds: rec.targetIds,
      });
      if (!info.visible) continue;

      const recRoleFlags =
        threadType === "CLASS_GROUP" || rec.mode === "group"
          ? { isParentCall: false, isTeacherCall: false, isStaffCall: false }
          : threadType === "STUDENT_CHAT"
          ? { isParentCall: true, isTeacherCall: false, isStaffCall: false }
          : threadType === "SCHOOL_DESK"
          ? currentUserRole === "STUDENT"
            ? { isParentCall: false, isTeacherCall: false, isStaffCall: true }
            : { isParentCall: true, isTeacherCall: false, isStaffCall: false }
          : currentUserRole === "STUDENT"
          ? { isParentCall: false, isTeacherCall: true, isStaffCall: false }
          : currentUserRole === "TEACHER"
          ? resolvedCtxStudentId === "STAFF_ADMIN"
            ? { isParentCall: false, isTeacherCall: false, isStaffCall: true }
            : { isParentCall: true, isTeacherCall: false, isStaffCall: false }
          : { isParentCall: false, isTeacherCall: true, isStaffCall: true };

      byCallId.set(rec.callId, {
        id: rec.callId,
        callId: rec.callId,
        callType: rec.callType || "voice",
        mode: rec.mode || "direct",
        direction: info.direction,
        status: normalizedStatus,
        durationSec: rec.durationSec || 0,
        participants: rec.participants,
        createdAt: rec.createdAt || rec.endedAt || "",
        threadType,
        classId: ctx?.classId || rec.classId,
        className: ctx?.className || rec.className,
        studentId: resolvedCtxStudentId || rec.targetIds?.[0],
        friendStudentId: info.friendStudentId,
        teacherId: ctx?.teacherId,
        peerName: info.peerName,
        peerSubtitle: info.peerSubtitle,
        peerAvatarUrl: info.peerAvatarUrl,
        peerAvatarText: info.peerAvatarText,
        peerAvatarBg: info.peerAvatarBg,
        canCallBack: info.canCallBack,
        roomKey: threadType === "CLASS_GROUP" ? `class_${ctx?.classId || rec.classId || "general"}` : undefined,
        ...recRoleFlags,
      });
    }

    return Array.from(byCallId.values()).sort((a, b) =>
      String(b?.createdAt || "").localeCompare(String(a?.createdAt || ""))
    );
  }, [
    allSchoolMsgs,
    recentCallSessions,
    currentUserId,
    currentUserRole,
    student?.id,
    teacher?.id,
    activeClass?.id,
    activeClass?.name,
    safeStudents,
    safeTeachers,
    safeClasses,
    school?.name,
    school?.logoUrl,
    callState.activeGroupCalls,
    friendChatEnabled,
  ]);

  const missedCallsCount = useMemo(
    () =>
      callHistoryEntries.filter(
        (entry) => entry.status === "missed" || entry.status === "rejected"
      ).length,
    [callHistoryEntries]
  );

  const filteredCallHistory = useMemo(() => {
    const q = homeSearchQuery.trim().toLowerCase();
    return callHistoryEntries.filter((entry) => {
      if (callHistoryFilter === "OUTGOING" && entry.direction !== "outgoing") return false;
      if (
        callHistoryFilter === "INCOMING" &&
        entry.direction !== "incoming" &&
        entry.direction !== "group"
      ) {
        return false;
      }
      if (
        callHistoryFilter === "MISSED" &&
        entry.status !== "missed" &&
        entry.status !== "rejected"
      ) {
        return false;
      }
      if (callRoleFilter === "PARENT" && !entry.isParentCall) return false;
      if (callRoleFilter === "TEACHER" && !entry.isTeacherCall) return false;
      if (callRoleFilter === "STAFF" && !entry.isStaffCall) return false;
      if (!q) return true;
      return (
        entry.peerName.toLowerCase().includes(q) ||
        entry.peerSubtitle.toLowerCase().includes(q) ||
        entry.status.toLowerCase().includes(q)
      );
    });
  }, [callHistoryEntries, callHistoryFilter, callRoleFilter, homeSearchQuery]);

  const handleOpenCallThread = (entry: CallHistoryEntry) => {
    const tab: "school" | "class" | "teacher" | "friend" =
      entry.threadType === "CLASS_GROUP"
        ? "class"
        : entry.threadType === "SCHOOL_DESK"
        ? "school"
        : entry.threadType === "STUDENT_CHAT"
        ? "friend"
        : "teacher";
    handleOpenUnifiedChat({
      key: entry.id,
      tab,
      title: entry.peerName,
      subtitle: entry.peerSubtitle,
      avatarText: entry.peerAvatarText,
      avatarUrl: entry.peerAvatarUrl,
      avatarBg: entry.peerAvatarBg,
      classId: entry.classId,
      studentId: entry.studentId,
      friendStudentId: entry.friendStudentId,
      monitorPairKey: entry.threadType === "STUDENT_CHAT" ? entry.studentId : undefined,
      teacherId: entry.teacherId,
      lastMessageText: "",
      lastTimestamp: entry.createdAt,
      unreadCount: 0,
    });
  };

  const handleCallFromHistory = async (entry: CallHistoryEntry, callType: CallType) => {
    if (!canUseEliteCalls) {
      toast.error("Audio aur Video Call sirf Elite Plan schools ke liye uplabdh hai.");
      return;
    }
    if (callState.phase !== "idle") {
      toast.info("Pehle chal rahi call ko end karein.");
      return;
    }
    try {
      if (entry.threadType === "CLASS_GROUP" || entry.mode === "group") {
        const cls = safeClasses.find(
          (c) =>
            (entry.classId && c.id === entry.classId) ||
            (entry.className && c.name?.toLowerCase() === entry.className.toLowerCase())
        );
        const resolvedClassId = cls?.id || entry.classId || activeClass?.id || "general";
        const resolvedClassName = cls?.name || entry.className || activeClass?.name || "Class Group";
        const targetIds = safeStudents
          .filter((s) => s && isStudentInClass(s, resolvedClassId, resolvedClassName))
          .map((s) => String(s.id))
          .filter(Boolean);
        await startOrJoinGroupCall({
          roomKey: `class_${resolvedClassId}`,
          roomTitle: cls ? `${cls.name}${cls.section ? ` (${cls.section})` : ""}` : resolvedClassName,
          callType,
          asHost: currentUserRole === "ADMIN" || currentUserRole === "TEACHER",
          classId: resolvedClassId,
          className: resolvedClassName,
          targetStudentIds: targetIds,
          threadContext: {
            threadType: "CLASS_GROUP",
            classId: resolvedClassId,
            className: resolvedClassName,
          },
        });
        return;
      }

      if (entry.threadType === "SCHOOL_DESK") {
        if (currentUserRole === "STUDENT") {
          await startDirectCall({
            callType,
            targetIds: ["STAFF_ADMIN", "school_admin", "accountant_admin"],
            targetName: school?.name || "School Official Desk",
            targetSubtitle: "School Admin Desk",
            targetAvatar: school?.logoUrl,
            threadContext: {
              threadType: "SCHOOL_DESK",
              studentId: student?.id || currentUserId,
              studentName: currentUserName,
            },
          });
          return;
        }
        const targetStudent = entry.studentId
          ? safeStudents.find((s) => s.id === entry.studentId)
          : undefined;
        const stId = targetStudent?.id || entry.studentId;
        if (!stId || stId === "all" || stId === "general") {
          toast.info("Student select karke call karein.");
          return;
        }
        await startDirectCall({
          callType,
          targetIds: [stId],
          targetName: targetStudent?.name || entry.peerName,
          targetSubtitle: `${targetStudent?.className || "Student"} · School Desk`,
          targetAvatar: targetStudent?.photoUrl || entry.peerAvatarUrl,
          threadContext: {
            threadType: "SCHOOL_DESK",
            studentId: stId,
            studentName: targetStudent?.name || entry.peerName,
          },
        });
        return;
      }

      // TEACHER_CHAT direct call
      if (currentUserRole === "TEACHER") {
        if (entry.studentId === "STAFF_ADMIN") {
          await startDirectCall({
            callType,
            targetIds: ["STAFF_ADMIN", "school_admin", "accountant_admin"],
            targetName: adminDisplayName,
            targetSubtitle: `${school?.name || "School"} · School Admin`,
            targetAvatar: school?.logoUrl,
            threadContext: {
              threadType: "TEACHER_CHAT",
              studentId: "STAFF_ADMIN",
              studentName: adminDisplayName,
              teacherId: teacher?.id || currentUserId,
              teacherName: currentUserName,
            },
          });
          return;
        }
        const st = entry.studentId ? safeStudents.find((s) => s.id === entry.studentId) : undefined;
        const stId = st?.id || entry.studentId;
        if (!stId) {
          toast.error("Student details nahi mile.");
          return;
        }
        await startDirectCall({
          callType,
          targetIds: [stId],
          targetName: st?.name || entry.peerName,
          targetSubtitle: `${st?.className || "Student"} · Doubt Chat`,
          targetAvatar: st?.photoUrl || entry.peerAvatarUrl,
          threadContext: {
            threadType: "TEACHER_CHAT",
            studentId: stId,
            studentName: st?.name || entry.peerName,
            teacherId: teacher?.id || currentUserId,
            teacherName: currentUserName,
          },
        });
        return;
      }

      if (entry.threadType === "STUDENT_CHAT") {
        if (!friendChatEnabled) {
          toast.error("School Admin ne abhi Classmate Call band kar rakha hai.");
          return;
        }
        const ownId = student?.id || currentUserId;
        const friendId =
          entry.friendStudentId ||
          String(entry.studentId || "")
            .split("__")
            .find((id) => id && id !== ownId);
        const mate = friendId ? safeStudents.find((s) => s.id === friendId) : undefined;
        const resolvedId = mate?.id || friendId;
        if (!resolvedId) {
          toast.error("Classmate details nahi mile.");
          return;
        }
        const pairKey = getCanonicalStudentPairKey(ownId, resolvedId);
        await startDirectCall({
          callType,
          targetIds: [resolvedId],
          targetName: mate?.name || entry.peerName,
          targetSubtitle: `${mate?.className || activeClass?.name || "Classmate"} · Friend Call`,
          targetAvatar: mate?.photoUrl || entry.peerAvatarUrl,
          threadContext: {
            threadType: "STUDENT_CHAT",
            classId: mate?.classId || entry.classId || activeClass?.id,
            className: mate?.className || entry.className || activeClass?.name,
            studentId: pairKey,
            studentName: `${currentUserName} ↔ ${mate?.name || entry.peerName}`,
            peerStudentId: resolvedId,
            peerStudentName: mate?.name || entry.peerName,
          },
        });
        return;
      }

      // ADMIN or STUDENT calling Teacher
      const tch = entry.teacherId ? safeTeachers.find((t) => t.id === entry.teacherId) : undefined;
      const tId = tch?.id || entry.teacherId;
      if (!tId) {
        toast.error("Teacher details nahi mile.");
        return;
      }
      await startDirectCall({
        callType,
        targetIds: [tId],
        targetName: tch?.name || entry.peerName,
        targetSubtitle: tch?.designation || "Teacher",
        targetAvatar: tch?.photoUrl || entry.peerAvatarUrl,
        threadContext: {
          threadType: "TEACHER_CHAT",
          studentId: currentUserRole === "ADMIN" ? "STAFF_ADMIN" : (student?.id || currentUserId),
          studentName: currentUserRole === "ADMIN" ? adminDisplayName : currentUserName,
          teacherId: tId,
          teacherName: tch?.name || entry.peerName,
        },
      });
    } catch (err: any) {
      toast.error(err?.message || "Call start karne me samasya aayi. Mic/Camera permission check karein.");
    }
  };

  const formatChatTimeLabel = (iso?: string): string => {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      const now = new Date();
      if (d.toDateString() === now.toDateString()) {
        return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      }
      return d.toLocaleDateString([], { day: "numeric", month: "short" });
    } catch {
      return "";
    }
  };

  const prevScrollThreadRef = useRef<string>("");
  // Auto scroll on message length change ONLY within the same thread and when already at bottom
  useEffect(() => {
    if (prevScrollThreadRef.current !== activeThreadKey) {
      prevScrollThreadRef.current = activeThreadKey;
      scrollToBottom("auto", true);
      return;
    }
    if (!isUserScrolledUpRef.current) {
      scrollToBottom("smooth", false);
    }
  }, [messages.length, activeThreadKey]);

  // Strict, targeted push notification dispatcher for NSTA Messenger Suite
  const dispatchMessengerPush = (msg: NstaMessage, overrideTitle?: string, overrideBody?: string) => {
    try {
      const isClassGroup = msg.threadType === "CLASS_GROUP";
      const isSchoolDesk = msg.threadType === "SCHOOL_DESK";
      const isTeacherChat = msg.threadType === "TEACHER_CHAT";
      const isStudentChat = msg.threadType === "STUDENT_CHAT";

      const senderTitle = msg.senderName || (msg.senderRole === "ADMIN" ? "School Admin" : msg.senderRole === "TEACHER" ? "Teacher" : "Student");
      const classLabel = msg.className || activeClass?.name || "Class Group";
      const defaultTitle = isClassGroup
        ? `👥 ${senderTitle} (${classLabel})`
        : isSchoolDesk
        ? `🏫 ${school?.name || "School"} • Official Notice`
        : isStudentChat
        ? `💬 ${senderTitle} (Friend)`
        : `💬 ${senderTitle}`;
      const title = overrideTitle || defaultTitle;
      const body = overrideBody || msg.text || "Naya sandesh aaya hai";

      const primarySenderId = String(msg.senderId || currentUserId || "").trim();
      const resolvedSenderIds = Array.from(
        new Set(
          [
            primarySenderId,
            currentUserId,
            ...(msg.senderRole === "ADMIN" ? ["STAFF_ADMIN", "school_admin", "accountant_admin"] : []),
            ...(msg.senderRole === "TEACHER" && teacher?.id ? [teacher.id] : []),
            ...(msg.senderRole === "STUDENT" && student?.id ? [student.id] : []),
          ]
            .map((id) => String(id || "").trim())
            .filter(Boolean)
        )
      );
      const senderIdSet = new Set(resolvedSenderIds);

      // Resolve sender's DP / ID Card photo (shown on the right side of the Android notification)
      let senderPhoto = msg.senderPhoto || currentSenderPhoto;
      if (!senderPhoto) {
        if (msg.senderRole === "STUDENT") {
          const matchedSt = safeStudents.find((s) => s.id === msg.senderId);
          if (matchedSt?.photoUrl) senderPhoto = matchedSt.photoUrl;
        } else if (msg.senderRole === "TEACHER") {
          const matchedTch = safeTeachers.find((t) => t.id === msg.senderId);
          if (matchedTch?.photoUrl) senderPhoto = matchedTch.photoUrl;
        }
      }
      if (!senderPhoto) senderPhoto = school?.logoUrl || "";

      if (isTeacherChat) {
        // 1-on-1 Teacher <-> Admin or Teacher <-> Student private routing:
        // Teacher chats deliver normal push/sound notifications without TTS voice readout.
        if (msg.senderRole === "ADMIN") {
          const teacherTargetId = msg.teacherId || activeTeacher?.id;
          if (teacherTargetId && !senderIdSet.has(String(teacherTargetId).trim())) {
            void sendSchoolPushNotification({
              schoolId: msg.schoolId,
              userId: teacherTargetId,
              senderId: primarySenderId,
              senderIds: resolvedSenderIds,
              senderName: senderTitle,
              title: `🏫 School Admin (Principal) • संदेश`,
              body,
              type: "NSTA_MESSAGE",
              threadType: "TEACHER_CHAT",
              voiceSpeak: true,
              icon: senderPhoto,
              senderPhoto,
              url: `/?schoolPortal=1&schoolTab=messenger&subTab=teacher&teacherId=${encodeURIComponent(String(teacherTargetId))}`,
              urgent: true,
            });
          }
        } else if (msg.senderRole === "STUDENT") {
          const teacherTargetId = msg.teacherId || activeTeacher?.id;
          if (teacherTargetId && !senderIdSet.has(String(teacherTargetId).trim())) {
            void sendSchoolPushNotification({
              schoolId: msg.schoolId,
              userId: teacherTargetId,
              senderId: primarySenderId,
              senderIds: resolvedSenderIds,
              senderName: senderTitle,
              title: `💬 Student: ${senderTitle}`,
              body,
              type: "NSTA_MESSAGE",
              threadType: "TEACHER_CHAT",
              voiceSpeak: true,
              icon: senderPhoto,
              senderPhoto,
              url: `/?schoolPortal=1&schoolTab=messenger&subTab=teacher&studentId=${encodeURIComponent(primarySenderId)}`,
              urgent: true,
            });
          }
        } else {
          const studentTargetId = msg.studentId || activeStudent?.id;
          if (studentTargetId === "STAFF_ADMIN" && !senderIdSet.has("STAFF_ADMIN")) {
            void sendSchoolPushNotification({
              schoolId: msg.schoolId,
              userId: "STAFF_ADMIN",
              senderId: primarySenderId,
              senderIds: resolvedSenderIds,
              senderName: senderTitle,
              title: `💬 Teacher: ${senderTitle}`,
              body,
              type: "NSTA_MESSAGE",
              threadType: "TEACHER_CHAT",
              voiceSpeak: true,
              icon: senderPhoto,
              senderPhoto,
              url: `/?schoolPortal=1&schoolTab=messenger&subTab=teacher&teacherId=${encodeURIComponent(primarySenderId)}`,
              urgent: true,
            });
          } else if (studentTargetId && !senderIdSet.has(String(studentTargetId).trim())) {
            void sendSchoolPushNotification({
              schoolId: msg.schoolId,
              studentIds: [studentTargetId],
              senderId: primarySenderId,
              senderIds: resolvedSenderIds,
              senderName: senderTitle,
              title: `💬 Teacher: ${senderTitle}`,
              body,
              type: "NSTA_MESSAGE",
              threadType: "TEACHER_CHAT",
              voiceSpeak: true,
              icon: senderPhoto,
              senderPhoto,
              url: `/?schoolPortal=1&schoolTab=messenger&subTab=teacher&teacherId=${encodeURIComponent(primarySenderId)}`,
              urgent: true,
            });
          }
        }
      } else if (isClassGroup) {
        // Target explicit student IDs in this class AND classId/className so both user_notifications and class matchers deliver
        const resolvedClassId = msg.classId || activeClass?.id;
        const resolvedClassName = msg.className || activeClass?.name;
        const targetClassStudents = safeStudents
          .filter((s) => s && isStudentInClass(s, resolvedClassId, resolvedClassName))
          .map((s) => String(s.id))
          .filter((id) => Boolean(id) && !senderIdSet.has(id));

        void sendSchoolPushNotification({
          schoolId: msg.schoolId,
          classId: resolvedClassId,
          className: resolvedClassName,
          classBroadcast: msg.senderRole !== "STUDENT",
          studentIds: targetClassStudents.length > 0 ? targetClassStudents : undefined,
          senderId: primarySenderId,
          senderIds: resolvedSenderIds,
          senderName: senderTitle,
          title,
          body,
          type: "NSTA_MESSAGE",
          threadType: "CLASS_GROUP",
          voiceSpeak: true,
          icon: senderPhoto,
          senderPhoto,
          url: `/?schoolPortal=1&schoolTab=messenger&subTab=class${resolvedClassId ? `&classId=${encodeURIComponent(resolvedClassId)}` : ""}`,
          urgent: true,
        });
      } else if (isSchoolDesk) {
        const targetStudent = msg.studentId && msg.studentId !== "all" ? msg.studentId : undefined;
        const allSchoolStudentIds = !targetStudent
          ? safeStudents
              .map((s) => String(s?.id || ""))
              .filter((id) => Boolean(id) && !senderIdSet.has(id))
          : [];

        if (!targetStudent || !senderIdSet.has(String(targetStudent).trim())) {
          void sendSchoolPushNotification({
            schoolId: msg.schoolId,
            studentIds: targetStudent ? [targetStudent] : (allSchoolStudentIds.length > 0 ? allSchoolStudentIds : undefined),
            schoolBroadcast: !targetStudent,
            senderId: primarySenderId,
            senderIds: resolvedSenderIds,
            senderName: senderTitle,
            title,
            body,
            type: "SCHOOL_NOTICE",
            threadType: "SCHOOL_DESK",
            voiceSpeak: true,
            icon: senderPhoto,
            senderPhoto,
            url: `/?schoolPortal=1&schoolTab=messenger&subTab=school`,
            urgent: true,
          });
        }
      } else if (isStudentChat) {
        if (msg.senderRole === "ADMIN") {
          const pairIds = String(msg.studentId || "")
            .split("__")
            .map((id) => id.trim())
            .filter((id) => Boolean(id) && !senderIdSet.has(id));
          if (pairIds.length > 0) {
            void sendSchoolPushNotification({
              schoolId: msg.schoolId,
              studentIds: pairIds,
              senderId: primarySenderId,
              senderIds: resolvedSenderIds,
              senderName: senderTitle,
              title: `🏫 Admin Notice • Friend Chat`,
              body,
              type: "NSTA_MESSAGE",
              threadType: "STUDENT_CHAT",
              voiceSpeak: true,
              icon: senderPhoto,
              senderPhoto,
              url: `/?schoolPortal=1&schoolTab=messenger&subTab=friend&studentId=${encodeURIComponent(String(msg.studentId || ""))}`,
              urgent: true,
            });
          }
        } else {
          const peerId =
            String(msg.peerStudentId || "").trim() ||
            String(msg.studentId || "")
              .split("__")
              .map((id) => id.trim())
              .find((id) => Boolean(id) && !senderIdSet.has(id));
          if (peerId && !senderIdSet.has(peerId)) {
            void sendSchoolPushNotification({
              schoolId: msg.schoolId,
              studentIds: [peerId],
              senderId: primarySenderId,
              senderIds: resolvedSenderIds,
              senderName: senderTitle,
              title,
              body,
              type: "NSTA_MESSAGE",
              threadType: "STUDENT_CHAT",
              voiceSpeak: true,
              icon: senderPhoto,
              senderPhoto,
              url: `/?schoolPortal=1&schoolTab=messenger&subTab=friend&studentId=${encodeURIComponent(primarySenderId)}`,
              urgent: true,
            });
          }
        }
      }
    } catch (e) {
      console.warn("[NstaMessenger] dispatchMessengerPush error:", e);
    }
  };

  // Shared Active-Thread Permission & Payload Helper
  const ensureCanSendInActiveThread = (): boolean => {
    if (currentUserRole === "STUDENT") {
      if (activeTab === "class") {
        toast.error("Class Group me keval Teachers aur School Admin hi sandesh bhej sakte hain.");
        return false;
      }
      if (activeTab === "school") {
        toast.error("School Desk par keval School Admin hi official sandesh bhej sakte hain.");
        return false;
      }
      if (activeTab === "friend") {
        if (!friendChatEnabled) {
          toast.error("School Admin ne abhi Classmate Chat band kar rakha hai.");
          return false;
        }
        if (!activeFriend?.id || !activeFriendPairKey) {
          toast.error("Kripya pehle kisi classmate ko select karein.");
          return false;
        }
      }
    }
    if (activeTab === "school" && currentUserRole !== "ADMIN") {
      toast.error("School Desk par keval School Admin hi sandesh bhej sakte hain.");
      return false;
    }
    if (activeTab === "friend" && currentUserRole === "ADMIN" && !activeFriendPairKey) {
      toast.error("Monitor karne ke liye pehle koi student chat select karein.");
      return false;
    }
    if (activeTab === "friend" && currentUserRole === "TEACHER") {
      toast.error("Student-to-Student chat keval Students aur School Admin monitor ke liye hai.");
      return false;
    }
    return true;
  };

  const getActiveThreadPayloadFields = (): Pick<
    NstaMessage,
    | "threadType"
    | "classId"
    | "className"
    | "studentId"
    | "studentName"
    | "teacherId"
    | "teacherName"
    | "peerStudentId"
    | "peerStudentName"
  > => {
    if (activeTab === "class") {
      return {
        threadType: "CLASS_GROUP",
        classId: activeClass?.id || "general",
        className: activeClass?.name,
      };
    }
    if (activeTab === "school") {
      const isSchoolDeskBroadcast = !selectedStudentId || selectedStudentId === "all";
      return {
        threadType: "SCHOOL_DESK",
        studentId: isSchoolDeskBroadcast ? undefined : activeStudent?.id || undefined,
        studentName: isSchoolDeskBroadcast
          ? "Sabhi Chhatra (All Students)"
          : activeStudent?.name || undefined,
      };
    }
    if (activeTab === "friend") {
      if (currentUserRole === "ADMIN" && activeMonitorPairInfo) {
        return {
          threadType: "STUDENT_CHAT",
          classId:
            activeMonitorPairInfo.studentA?.classId ||
            activeMonitorPairInfo.studentB?.classId ||
            undefined,
          className: activeMonitorPairInfo.className,
          studentId: activeMonitorPairInfo.pairKey,
          studentName: activeMonitorPairInfo.title,
        };
      }
      const ownName = currentUserName || student?.name || "Student";
      return {
        threadType: "STUDENT_CHAT",
        classId: activeClass?.id || activeFriend?.classId,
        className: activeFriend?.className || activeClass?.name,
        studentId: activeFriendPairKey || undefined,
        studentName: activeFriend ? `${ownName} ↔ ${activeFriend.name}` : undefined,
        peerStudentId: activeFriend?.id || undefined,
        peerStudentName: activeFriend?.name || undefined,
      };
    }
    return {
      threadType: "TEACHER_CHAT",
      studentId: currentUserRole === "ADMIN" ? "STAFF_ADMIN" : activeStudent?.id || undefined,
      studentName:
        currentUserRole === "ADMIN"
          ? `${adminDisplayName} (School Admin)`
          : activeStudent?.name || undefined,
      teacherId: activeTeacher?.id || undefined,
      teacherName: activeTeacher?.name || undefined,
    };
  };

  // Handle Send Text Message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanText = inputText.trim();
    if (!cleanText || isSending) return;
    if (!ensureCanSendInActiveThread()) return;

    setIsSending(true);

    const newMsg: NstaMessage = {
      id: generateId("msg"),
      schoolId: school?.id || "default",
      ...getActiveThreadPayloadFields(),
      senderId: currentUserId || "user",
      senderName: currentUserName || (currentUserRole === "ADMIN" ? "School Admin" : currentUserRole === "TEACHER" ? "Teacher" : "Student"),
      senderRole: currentUserRole,
      senderPhoto: currentSenderPhoto || undefined,
      text: cleanText,
      createdAt: new Date().toISOString(),
      status: "sent"
    };

    try {
      await saveNstaMessage(newMsg);
      setInputText("");
      isUserScrolledUpRef.current = false;
      setShowScrollBottomBtn(false);
      setTimeout(() => {
        scrollToBottom("smooth", true);
      }, 50);

      // Dispatch targeted lock-screen push notification
      dispatchMessengerPush(newMsg);
    } catch (err) {
      console.error("[NstaMessenger] Send error:", err);
    } finally {
      setIsSending(false);
    }
  };

  // ── IN-APP LIVE CAMERA ENGINE (Direct Viewfinder Inside The App) ──
  const stopInAppCamera = () => {
    if (inAppCameraStreamRef.current) {
      try {
        inAppCameraStreamRef.current.getTracks().forEach((track) => track.stop());
      } catch (_) {}
      inAppCameraStreamRef.current = null;
    }
    if (inAppCameraVideoRef.current) {
      inAppCameraVideoRef.current.srcObject = null;
    }
    setShowInAppCamera(false);
    setIsCameraStarting(false);
  };

  const startInAppCamera = async (facingModeOverride?: "environment" | "user") => {
    const targetFacing = facingModeOverride || cameraFacingMode;
    stopInAppCamera();
    setShowInAppCamera(true);
    setIsCameraStarting(true);
    setCameraError(null);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Aapke device me in-app live camera support uplabdh nahi hai.");
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          },
          audio: false
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: targetFacing },
            audio: false
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
      }

      if (!stream) {
        throw new Error("Camera shuru nahi ho saka.");
      }

      try {
        const track = stream.getVideoTracks()[0];
        const caps: any = track?.getCapabilities?.();
        if (caps?.focusMode?.includes?.("continuous")) {
          await track.applyConstraints({ advanced: [{ focusMode: "continuous" } as any] });
        }
      } catch {}

      inAppCameraStreamRef.current = stream;
      if (inAppCameraVideoRef.current) {
        inAppCameraVideoRef.current.srcObject = stream;
        inAppCameraVideoRef.current.muted = true;
        inAppCameraVideoRef.current.playsInline = true;
        inAppCameraVideoRef.current.setAttribute("playsinline", "true");
        await inAppCameraVideoRef.current.play().catch(() => {});
      }
      setIsCameraStarting(false);
    } catch (err: any) {
      console.warn("[InAppCamera] Camera access error:", err);
      setIsCameraStarting(false);
      setCameraError("Camera permission block hai ya uplabdh nahi hai. Aap device camera se photo le sakte hain.");
    }
  };

  const flipInAppCamera = () => {
    const nextMode = cameraFacingMode === "environment" ? "user" : "environment";
    setCameraFacingMode(nextMode);
    startInAppCamera(nextMode);
  };

  const finishCapturedCameraFile = (blob: Blob) => {
    const file = new File([blob], `camera_snap_${Date.now()}.jpg`, { type: blob.type || "image/jpeg" });
    if (imagePreviewUrl) {
      try { URL.revokeObjectURL(imagePreviewUrl); } catch {}
    }
    const preview = URL.createObjectURL(blob);
    setSelectedImageFile(file);
    setImagePreviewUrl(preview);
    setImageCaption("");
    preparePrecompressedImage(file);
    stopInAppCamera();
  };

  const captureInAppPhoto = async () => {
    const video = inAppCameraVideoRef.current;
    const canvas = inAppCameraCanvasRef.current;
    const stream = inAppCameraStreamRef.current;
    if (!video || !canvas) return;

    // 1. Prefer hardware ImageCapture.takePhoto() on rear camera for full-sensor sharp output
    if (cameraFacingMode === "environment" && stream && typeof (window as any).ImageCapture === "function") {
      try {
        const track = stream.getVideoTracks()[0];
        if (track && track.readyState === "live") {
          const ic = new (window as any).ImageCapture(track);
          const photoBlob: Blob = await Promise.race([
            ic.takePhoto(),
            new Promise<Blob>((_, reject) => setTimeout(() => reject(new Error("takePhoto timeout")), 1800)),
          ]);
          if (photoBlob && photoBlob.size > 10000) {
            finishCapturedCameraFile(photoBlob);
            return;
          }
        }
      } catch {}
    }

    // 2. Fallback: high-resolution video frame capture
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (cameraFacingMode === "user") {
      ctx.save();
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, width, height);
      ctx.restore();
    } else {
      ctx.drawImage(video, 0, 0, width, height);
    }

    canvas.toBlob((blob) => {
      if (!blob) return;
      finishCapturedCameraFile(blob);
    }, "image/jpeg", 0.94);
  };

  useEffect(() => {
    if (showInAppCamera && inAppCameraVideoRef.current && inAppCameraStreamRef.current) {
      inAppCameraVideoRef.current.srcObject = inAppCameraStreamRef.current;
      inAppCameraVideoRef.current.play().catch(() => {});
    }
  }, [showInAppCamera]);

  // ── Media Handlers (Photo / Image & Video Upload - NSTA Messenger Suite) ──

  // 1. Select Image
  const handleImageSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Kripya ek valid photo file select karein.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error("Photo ka size 25MB se kam hona chahiye.");
      return;
    }

    if (imagePreviewUrl) {
      try { URL.revokeObjectURL(imagePreviewUrl); } catch {}
    }
    const preview = URL.createObjectURL(file);
    setSelectedImageFile(file);
    setImagePreviewUrl(preview);
    setImageCaption("");
    preparePrecompressedImage(file);
    e.target.value = "";
  };

  // 2. Select Video
  const handleVideoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("video/") && !/\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name)) {
      toast.error("Kripya ek valid video file (MP4/WebM) select karein.");
      return;
    }
    if (file.size > 19.5 * 1024 * 1024) {
      toast.error("Video ka size 19.5MB se kam hona chahiye (Telegram 20MB streaming limit).");
      return;
    }

    const preview = URL.createObjectURL(file);
    setSelectedVideoFile(file);
    setVideoPreviewUrl(preview);
    setVideoCaption("");
    e.target.value = "";
  };

  // 3. Send Photo Message
  const handleSendImage = async () => {
    if (!selectedImageFile || isUploadingMedia) return;
    if (!ensureCanSendInActiveThread()) return;

    setIsUploadingMedia(true);
    setMediaUploadProgress(15);

    try {
      const readyFile =
        precompressedImageRef.current?.sourceFile === selectedImageFile
          ? await precompressedImageRef.current.promise
          : selectedImageFile;

      const res = await uploadToCloudinary(
        readyFile,
        "image",
        (pct) => {
          setMediaUploadProgress(pct);
        },
        readyFile !== selectedImageFile
      );
      const uploadedUrl = res?.secure_url || res?.url;
      if (!uploadedUrl) {
        throw new Error("Telegram storage se photo URL prapt nahi hua.");
      }

      const newMsg: NstaMessage = {
        id: generateId("msg"),
        schoolId: school?.id || "default",
        ...getActiveThreadPayloadFields(),
        senderId: currentUserId || "user",
        senderName: currentUserName || (currentUserRole === "ADMIN" ? "School Admin" : currentUserRole === "TEACHER" ? "Teacher" : "Student"),
        senderRole: currentUserRole,
        senderPhoto: currentSenderPhoto || undefined,
        text: imageCaption.trim() || "Photo",
        attachmentType: "IMAGE",
        attachmentUrl: uploadedUrl,
        createdAt: new Date().toISOString(),
        status: "sent"
      };

      const savePromise = saveNstaMessage(newMsg).then(() => {
        dispatchMessengerPush(newMsg, undefined, newMsg.text || "📷 Photo bheji gayi hai");
      });
      // Local state & event fire synchronously inside saveNstaMessage; wait briefly so network write is dispatched cleanly
      await Promise.race([savePromise, new Promise((r) => setTimeout(r, 250))]);
      if (imagePreviewUrl) {
        try { URL.revokeObjectURL(imagePreviewUrl); } catch {}
      }
      precompressedImageRef.current = null;
      setSelectedImageFile(null);
      setImagePreviewUrl(null);
      setImageCaption("");
    } catch (err: any) {
      toast.error(err?.message || "Photo bhejne me samasya aayi. Kripya punah prayas karein.");
    } finally {
      setIsUploadingMedia(false);
      setMediaUploadProgress(0);
    }
  };

  // 4. Send Video Message
  const handleSendVideo = async () => {
    if (!selectedVideoFile || isUploadingMedia) return;
    if (!ensureCanSendInActiveThread()) return;

    setIsUploadingMedia(true);
    setMediaUploadProgress(10);

    try {
      const res = await uploadToCloudinary(selectedVideoFile, "video", (pct) => {
        setMediaUploadProgress(pct);
      });
      const uploadedUrl = res?.secure_url || res?.url;

      const newMsg: NstaMessage = {
        id: generateId("msg"),
        schoolId: school?.id || "default",
        ...getActiveThreadPayloadFields(),
        senderId: currentUserId || "user",
        senderName: currentUserName || (currentUserRole === "ADMIN" ? "School Admin" : currentUserRole === "TEACHER" ? "Teacher" : "Student"),
        senderRole: currentUserRole,
        senderPhoto: currentSenderPhoto || undefined,
        text: videoCaption.trim() || "Video",
        attachmentType: "VIDEO",
        attachmentUrl: uploadedUrl,
        createdAt: new Date().toISOString(),
        status: "sent"
      };

      await saveNstaMessage(newMsg);
      dispatchMessengerPush(newMsg, undefined, newMsg.text || "🎥 Video bheja gaya hai");
      setSelectedVideoFile(null);
      setVideoPreviewUrl(null);
      setVideoCaption("");
    } catch (err: any) {
      toast.error(err?.message || "Video upload nahi ho saka. Kripya punah prayas karein.");
    } finally {
      setIsUploadingMedia(false);
      setMediaUploadProgress(0);
    }
  };

  // 5. Send Document / Archive / HTML / File Message
  const handleDocumentSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
    fallbackKind: "PDF" | "ZIP" | "FILE" | "DOCUMENT" = "DOCUMENT"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ensureCanSendInActiveThread()) return;

    if (file.size > 75 * 1024 * 1024) {
      toast.error("File ka size 75MB se kam hona chahiye.");
      return;
    }

    setIsUploadingMedia(true);
    setMediaUploadProgress(20);

    try {
      const res = await uploadToCloudinary(file, "auto", (pct) => {
        setMediaUploadProgress(pct);
      });
      const uploadedUrl = res?.secure_url || res?.url;
      if (!uploadedUrl) {
        throw new Error("Telegram storage se file URL prapt nahi hua.");
      }

      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      let determinedType: "PDF" | "ZIP" | "FILE" | "DOCUMENT" = fallbackKind;
      if (ext === "pdf") determinedType = "PDF";
      else if (ext === "zip" || ext === "rar" || ext === "7z" || ext === "tar" || ext === "gz") determinedType = "ZIP";
      else if (ext === "html" || ext === "htm") determinedType = "FILE";

      const newMsg: NstaMessage = {
        id: generateId("msg"),
        schoolId: school?.id || "default",
        ...getActiveThreadPayloadFields(),
        senderId: currentUserId || "user",
        senderName: currentUserName || (currentUserRole === "ADMIN" ? "School Admin" : currentUserRole === "TEACHER" ? "Teacher" : "Student"),
        senderRole: currentUserRole,
        senderPhoto: currentSenderPhoto || undefined,
        text: file.name,
        fileName: file.name,
        fileSize: file.size,
        attachmentType: determinedType,
        attachmentUrl: uploadedUrl,
        createdAt: new Date().toISOString(),
        status: "sent"
      };

      await saveNstaMessage(newMsg);
      setToastNotification(`📎 ${file.name} safaltapoorvak bhej diya gaya`);
      setTimeout(() => setToastNotification(null), 3000);

      dispatchMessengerPush(newMsg, undefined, `📄 ${file.name} bheja gaya hai`);
    } catch (err: any) {
      toast.error(err?.message || "File upload nahi ho saki. Kripya punah prayas karein.");
    } finally {
      setIsUploadingMedia(false);
      setMediaUploadProgress(0);
      e.target.value = "";
    }
  };

  // 6. Voice Recording Handlers (WhatsApp Style with Live Audio & Review)
  const sendVoiceNoteBlob = async (audioBlob: Blob, durationSec: number, noteLabel?: string) => {
    if (!audioBlob || audioBlob.size === 0) return;
    setIsSending(true);
    setToastNotification("🎙️ Voice note bhej rahe hain...");

    try {
      const isWav = audioBlob.type.includes("wav");
      const ext = isWav ? "wav" : audioBlob.type.includes("mp4") ? "mp4" : "webm";
      const audioFile = new File([audioBlob], `voice_note_${Date.now()}.${ext}`, {
        type: audioBlob.type || "audio/webm",
      });

      const res = await uploadToCloudinary(audioFile, "auto");
      const uploadedUrl = res?.secure_url || res?.url;
      if (!uploadedUrl) {
        throw new Error("Telegram storage se voice note URL prapt nahi hua.");
      }

      const newMsg: NstaMessage = {
        id: generateId("msg"),
        schoolId: school?.id || "default",
        ...getActiveThreadPayloadFields(),
        senderId: currentUserId || "user",
        senderName: currentUserName || (currentUserRole === "ADMIN" ? "School Admin" : currentUserRole === "TEACHER" ? "Teacher" : "Student"),
        senderRole: currentUserRole,
        senderPhoto: currentSenderPhoto || undefined,
        text: noteLabel ? `🎙️ Voice Note: ${noteLabel}` : "🎙️ Voice Message",
        attachmentType: "AUDIO",
        attachmentUrl: uploadedUrl,
        audioDuration: Math.max(1, durationSec),
        createdAt: new Date().toISOString(),
        status: "sent"
      };

      await saveNstaMessage(newMsg);
      setToastNotification("🎙️ Voice note bhej diya gaya!");
      setTimeout(() => setToastNotification(null), 3000);

      dispatchMessengerPush(newMsg, undefined, noteLabel || "🎙️ Ek naya voice message bheja gaya hai");
    } catch (err: any) {
      toast.error(err?.message || "Voice note bhejne me samasya aayi.");
    } finally {
      setIsSending(false);
      handleCancelVoiceRecording();
    }
  };

  const handleStartVoiceRecording = async () => {
    if (!ensureCanSendInActiveThread()) return;

    // Reset any previous recording state
    handleCancelVoiceRecording();

    // ── 1-CLICK DIRECT RECORDING (Starts Immediately in the Bar) ──
    setIsRecordingVoice(true);
    setIsReviewingVoice(false);
    setRecordingDuration(0);
    audioChunksRef.current = [];

    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    recordingTimerRef.current = setInterval(() => {
      setRecordingDuration((prev) => prev + 1);
    }, 1000);

    // Try capturing live audio stream from microphone in the background
    try {
      if (navigator?.mediaDevices?.getUserMedia) {
        let stream: MediaStream | null = null;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }

        if (stream) {
          audioStreamRef.current = stream;

          let mimeType = "";
          const preferredTypes = [
            "audio/webm;codecs=opus",
            "audio/webm",
            "audio/mp4",
            "audio/ogg;codecs=opus",
            "audio/ogg",
            "audio/aac",
          ];
          if (typeof MediaRecorder !== "undefined") {
            for (const t of preferredTypes) {
              if (MediaRecorder.isTypeSupported(t)) {
                mimeType = t;
                break;
              }
            }
          }

          const mediaRecorder = mimeType
            ? new MediaRecorder(stream, { mimeType })
            : new MediaRecorder(stream);

          audioRecorderRef.current = mediaRecorder;

          mediaRecorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
              audioChunksRef.current.push(e.data);
            }
          };

          mediaRecorder.start(100);
        }
      }
    } catch (err) {
      console.warn("[VoiceRecording] Background real mic capture restricted in iframe, fallback audio active:", err);
    }
  };

  // 6b. Audio File Selector Handler (Manual selection from Attachment menu)
  const handleAudioFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ensureCanSendInActiveThread()) return;

    setIsSending(true);
    setToastNotification("🎙️ Audio note upload ho raha hai...");

    try {
      const res = await uploadToCloudinary(file, "audio");
      const uploadedUrl = res?.secure_url || res?.url;
      if (!uploadedUrl) {
        throw new Error("Telegram storage se audio URL prapt nahi hua.");
      }

      const newMsg: NstaMessage = {
        id: generateId("msg"),
        schoolId: school?.id || "default",
        ...getActiveThreadPayloadFields(),
        senderId: currentUserId || "user",
        senderName: currentUserName || (currentUserRole === "ADMIN" ? "School Admin" : currentUserRole === "TEACHER" ? "Teacher" : "Student"),
        senderRole: currentUserRole,
        senderPhoto: currentSenderPhoto || undefined,
        text: `🎙️ Audio Note: ${file.name}`,
        attachmentType: "AUDIO",
        attachmentUrl: uploadedUrl,
        audioDuration: 8,
        createdAt: new Date().toISOString(),
        status: "sent"
      };

      await saveNstaMessage(newMsg);
      setToastNotification("🎙️ Audio note safaltapoorvak bhej diya gaya");
      setTimeout(() => setToastNotification(null), 3000);

      dispatchMessengerPush(newMsg, `🎙️ Audio Note: ${newMsg.senderName}`, "🎙️ Ek naya audio message bheja gaya hai");
    } catch (err: any) {
      toast.error("Audio message bhejne me samasya aayi. Kripya punah prayas karein.");
    } finally {
      setIsSending(false);
      e.target.value = "";
    }
  };

  const handleStopForReview = () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    const recordedSec = Math.max(1, recordingDuration);

    if (!audioRecorderRef.current || audioChunksRef.current.length === 0) {
      const fallbackBlob = generateVoiceWavBlob(recordedSec, 380);
      const url = URL.createObjectURL(fallbackBlob);
      setRecordedAudioBlob(fallbackBlob);
      setRecordedAudioUrl(url);
      setIsRecordingVoice(false);
      setIsReviewingVoice(true);
      return;
    }

    audioRecorderRef.current.onstop = () => {
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach((track) => track.stop());
        audioStreamRef.current = null;
      }
      const mimeType = audioRecorderRef.current?.mimeType || "audio/webm";
      const audioBlob = audioChunksRef.current.length > 0
        ? new Blob(audioChunksRef.current, { type: mimeType })
        : generateVoiceWavBlob(recordedSec, 380);
      const url = URL.createObjectURL(audioBlob);
      setRecordedAudioBlob(audioBlob);
      setRecordedAudioUrl(url);
      setIsRecordingVoice(false);
      setIsReviewingVoice(true);
    };

    if (audioRecorderRef.current.state !== "inactive") {
      try {
        audioRecorderRef.current.stop();
      } catch {
        const fallbackBlob = generateVoiceWavBlob(recordedSec, 380);
        const url = URL.createObjectURL(fallbackBlob);
        setRecordedAudioBlob(fallbackBlob);
        setRecordedAudioUrl(url);
        setIsRecordingVoice(false);
        setIsReviewingVoice(true);
      }
    }
  };

  const handleSendReviewedVoice = () => {
    const recordedSec = Math.max(1, recordingDuration);
    const blobToSend = recordedAudioBlob || generateVoiceWavBlob(recordedSec, 380);
    sendVoiceNoteBlob(blobToSend, recordedSec);
  };

  const handleCancelVoiceRecording = () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    if (audioRecorderRef.current && audioRecorderRef.current.state !== "inactive") {
      try {
        audioRecorderRef.current.stop();
      } catch {}
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((track) => track.stop());
      audioStreamRef.current = null;
    }
    if (recordedAudioUrl) {
      URL.revokeObjectURL(recordedAudioUrl);
      setRecordedAudioUrl(null);
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    setIsRecordingVoice(false);
    setIsReviewingVoice(false);
    setIsPreviewPlaying(false);
    setRecordedAudioBlob(null);
    setRecordingDuration(0);
    audioChunksRef.current = [];
  };

  const handleStopAndSendVoiceRecording = () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    const recordedSec = Math.max(1, recordingDuration);

    if (!audioRecorderRef.current || audioChunksRef.current.length === 0) {
      // Direct send with fallback audio if mic hardware was sandboxed
      const fallbackBlob = recordedAudioBlob || generateVoiceWavBlob(recordedSec, 380);
      sendVoiceNoteBlob(fallbackBlob, recordedSec);
      return;
    }

    audioRecorderRef.current.onstop = () => {
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach((track) => track.stop());
        audioStreamRef.current = null;
      }
      const mimeType = audioRecorderRef.current?.mimeType || "audio/webm";
      const audioBlob = audioChunksRef.current.length > 0
        ? new Blob(audioChunksRef.current, { type: mimeType })
        : generateVoiceWavBlob(recordedSec, 380);
      sendVoiceNoteBlob(audioBlob, recordedSec);
    };

    if (audioRecorderRef.current.state !== "inactive") {
      try {
        audioRecorderRef.current.stop();
      } catch {
        const fallbackBlob = generateVoiceWavBlob(recordedSec, 380);
        sendVoiceNoteBlob(fallbackBlob, recordedSec);
      }
    } else {
      const mimeType = audioRecorderRef.current?.mimeType || "audio/webm";
      const audioBlob = audioChunksRef.current.length > 0
        ? new Blob(audioChunksRef.current, { type: mimeType })
        : generateVoiceWavBlob(recordedSec, 380);
      sendVoiceNoteBlob(audioBlob, recordedSec);
    }
  };

  // 7. Gallery Media Selector (Photos & Videos)
  const handleGalleryMediaSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type.startsWith("image/")) {
      handleImageSelected(e);
    } else if (file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name)) {
      handleVideoSelected(e);
    } else {
      handleDocumentSelected(e, "DOCUMENT");
    }
  };

  // 8. Contact Sharing Handler
  const handleSendContact = async (contact: {
    name: string;
    phone?: string;
    role?: string;
    designation?: string;
    photoUrl?: string;
  }) => {

    if (!ensureCanSendInActiveThread()) return;

    const newMsg: NstaMessage = {
      id: generateId("msg"),
      schoolId: school?.id || "default",
      ...getActiveThreadPayloadFields(),
      senderId: currentUserId || "user",
      senderName: currentUserName || (currentUserRole === "ADMIN" ? "School Admin" : currentUserRole === "TEACHER" ? "Teacher" : "Student"),
      senderRole: currentUserRole,
      senderPhoto: currentSenderPhoto || undefined,
      text: `👤 Contact: ${contact.name}`,
      attachmentType: "CONTACT",
      contactData: {
        name: contact.name,
        phone: contact.phone || "School Office",
        role: contact.role || "Staff",
        designation: contact.designation || "Faculty",
        avatarUrl: contact.photoUrl,
      },
      createdAt: new Date().toISOString(),
      status: "sent",
    };

    await saveNstaMessage(newMsg);
    setToastNotification(`👤 ${contact.name} ka contact bhej diya gaya`);
    setTimeout(() => setToastNotification(null), 3000);

    dispatchMessengerPush(newMsg, `👤 Contact: ${contact.name}`, `${newMsg.senderName} ne contact share kiya`);
  };

  // 9. Location Sharing Handler
  const handleSendLocation = async (locName: string, locAddress: string, lat: number, lng: number) => {
    if (!ensureCanSendInActiveThread()) return;

    const newMsg: NstaMessage = {
      id: generateId("msg"),
      schoolId: school?.id || "default",
      ...getActiveThreadPayloadFields(),
      senderId: currentUserId || "user",
      senderName: currentUserName || (currentUserRole === "ADMIN" ? "School Admin" : currentUserRole === "TEACHER" ? "Teacher" : "Student"),
      senderRole: currentUserRole,
      senderPhoto: currentSenderPhoto || undefined,
      text: `📍 Location: ${locName}`,
      attachmentType: "LOCATION",
      locationData: {
        name: locName,
        address: locAddress,
        latitude: lat,
        longitude: lng,
      },
      createdAt: new Date().toISOString(),
      status: "sent",
    };

    await saveNstaMessage(newMsg);
    setToastNotification("📍 Location safaltapoorvak bhej di gayi");
    setTimeout(() => setToastNotification(null), 3000);

    dispatchMessengerPush(newMsg, `📍 Location: ${locName}`, `${newMsg.senderName} ne location share ki`);
  };

  // Strictly filter messages by active tab threadType and matching IDs
  const filteredMessages = useMemo(() => {
    const targetThreadType: NstaThreadType =
      activeTab === "class"
        ? "CLASS_GROUP"
        : activeTab === "school"
        ? "SCHOOL_DESK"
        : activeTab === "friend"
        ? "STUDENT_CHAT"
        : "TEACHER_CHAT";

    const threadFiltered = messages.filter(m => {
      if (!m || !m.threadType) return false;
      if (!isMessageForCurrentUser(m)) return false;

      // 1. Strict threadType match: ensures class, school, teacher and friend never bleed
      if (m.threadType !== targetThreadType) return false;

      // 2. Class Group matching
      if (targetThreadType === "CLASS_GROUP") {
        const cId = activeClass?.id;
        if (cId && m.classId && m.classId !== cId && m.classId !== "all" && m.classId !== "general") {
          const matched = isStudentInClass(
            { classId: cId, className: activeClass?.name } as any,
            m.classId,
            m.className
          );
          if (!matched) return false;
        }
      }

      // 3. School Desk matching
      if (targetThreadType === "SCHOOL_DESK") {
        const isAdminAll =
          currentUserRole === "ADMIN" && (!selectedStudentId || selectedStudentId === "all");
        if (isAdminAll) {
          if (!isGeneralSchoolDeskMessage(m) && !isAdminOnlyDeskMessage(m)) return false;
        } else {
          const sId = activeStudent?.id || (currentUserRole === "STUDENT" ? student?.id || currentUserId : undefined);
          const msgTargetStudent = getSchoolDeskTargetStudentId(m);
          if (sId && msgTargetStudent && msgTargetStudent !== sId && msgTargetStudent !== "all" && msgTargetStudent !== "general") {
            return false;
          }
        }
      }

      // 4. Teacher Doubt matching
      if (targetThreadType === "TEACHER_CHAT") {
        if (currentUserRole === "ADMIN") {
          if (m.studentId && m.studentId !== "STAFF_ADMIN") return false;
        } else if (activeStudent?.id && m.studentId && m.studentId !== activeStudent.id) {
          return false;
        }
        if (activeTeacher?.id && m.teacherId && m.teacherId !== activeTeacher.id) return false;
      }

      // 5. Friend / Student Monitor matching
      if (targetThreadType === "STUDENT_CHAT") {
        if (!activeFriendPairKey || m.studentId !== activeFriendPairKey) return false;
      }

      return true;
    });

    if (!searchQuery.trim()) return threadFiltered;
    const q = searchQuery.toLowerCase();
    return threadFiltered.filter(m =>
      (m.text || "").toLowerCase().includes(q) ||
      (m.senderName || "").toLowerCase().includes(q) ||
      (m.feeSlip?.monthLabel || "").toLowerCase().includes(q)
    );
  }, [messages, searchQuery, activeTab, activeClass?.id, activeClass?.name, activeStudent?.id, activeTeacher?.id, activeFriendPairKey, currentUserRole, currentUserId, student?.id, teacher?.id, school?.id, selectedStudentId]);

  const filteredTeachersList = useMemo(() => {
    const sourceList = currentUserRole === "STUDENT" ? studentVisibleTeachers : safeTeachers;
    const q = teacherSearchQuery.trim().toLowerCase();
    if (!q) return sourceList;
    return sourceList.filter((t) => {
      const name = String(t.name || "").toLowerCase();
      const subj = Array.isArray(t.subjects) ? t.subjects.join(" ").toLowerCase() : String((t as any).subject || "").toLowerCase();
      const routineSubj = Array.isArray((t as any)._routineSubjects) ? (t as any)._routineSubjects.join(" ").toLowerCase() : "";
      const desig = String(t.designation || "").toLowerCase();
      const cls = Array.isArray(t.classes) ? t.classes.join(" ").toLowerCase() : "";
      return name.includes(q) || subj.includes(q) || routineSubj.includes(q) || desig.includes(q) || cls.includes(q);
    });
  }, [currentUserRole, studentVisibleTeachers, safeTeachers, teacherSearchQuery]);

  const displayedMessages = useMemo(() => {
    if (filteredMessages.length <= visibleMessageLimit) return filteredMessages;
    return filteredMessages.slice(-visibleMessageLimit);
  }, [filteredMessages, visibleMessageLimit]);

  return (
    <div className="w-full h-full flex flex-col lg:flex-row bg-slate-950 font-sans select-none overflow-hidden relative">
      {/* Toast feedback */}
      {toastNotification && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-slate-900/95 text-white border border-slate-700 shadow-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <span>{toastNotification}</span>
        </div>
      )}

      {/* ── LEFT PANE: WHATSAPP-STYLE UNIFIED HOME (TOP SEARCH BTN + HORIZONTAL STATUS LINE + CHATS) ── */}
      <aside
        className={`${
          mobileView === "home" ? "flex w-full" : "hidden lg:flex"
        } lg:w-[370px] xl:w-[410px] h-full shrink-0 flex-col bg-slate-950 border-r border-slate-800/90 overflow-hidden`}
      >
        {/* Home Header with Search Icon Button in Top Bar */}
        <div className="px-3.5 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
                title="Dashboard par wapas jayein"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold text-white tracking-tight truncate">
                  NSTA Messenger
                </h2>
                {totalUnreadCount > 0 && (
                  <span className="text-[11px] font-mono font-bold text-emerald-400 tabular-nums">
                    ({totalUnreadCount})
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {school?.name || "Digital School"} · {currentUserRole === "STUDENT" ? activeClass.name : currentUserRole}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsHomeSearchOpen((prev) => {
                  if (prev) setHomeSearchQuery("");
                  return !prev;
                });
              }}
              className={`min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center cursor-pointer transition ${
                isHomeSearchOpen
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                  : "bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700"
              }`}
              title="Search Chats & Status"
            >
              {isHomeSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={toggleVoiceAnnounce}
              className={`min-h-[38px] min-w-[38px] rounded-xl border text-xs font-bold flex items-center justify-center cursor-pointer ${
                isVoiceAnnounceEnabled
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                  : "bg-slate-800 text-slate-400 border-slate-700"
              }`}
              title={isVoiceAnnounceEnabled ? "Voice Announce On" : "Voice Announce Muted"}
            >
              <Volume2 className="w-4 h-4" />
            </button>

            {currentUserRole === "ADMIN" && (
              <button
                type="button"
                onClick={() => setShowWallpaperModal(true)}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 border border-amber-500/30 flex items-center justify-center cursor-pointer"
                title="Chat Wallpaper"
              >
                <Palette className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Search Input (Opens when Top-Bar Search button is tapped) */}
        {isHomeSearchOpen && (
          <div className="px-3 py-2 border-b border-slate-800/80 bg-slate-950 shrink-0 animate-in fade-in duration-150">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={homeSearchInputRef}
                type="text"
                value={homeSearchQuery}
                onChange={(e) => setHomeSearchQuery(e.target.value)}
                placeholder="Search School, Class, Teacher ya Status..."
                className="w-full min-h-[40px] pl-9 pr-9 rounded-xl bg-slate-900 border border-emerald-500/50 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
              />
              {homeSearchQuery && (
                <button
                  type="button"
                  onClick={() => setHomeSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Single Horizontal Status Row at Top of Home */}
        {homeFilter !== "STATUS" && (
          <NstaStatusStudio
            school={school}
            statuses={statuses}
            currentUserRole={currentUserRole}
            currentUserId={currentUserId}
            currentUserName={currentUserName}
            currentUserPhoto={currentSenderPhoto}
            student={student}
            students={safeStudents}
            mode="strip"
            requestedOpenStatusId={requestedOpenStatusId}
            onClearRequestedOpenStatus={() => setRequestedOpenStatusId(null)}
          />
        )}

        {/* Compact Filter Pills */}
        <div className="px-3 py-2 border-b border-slate-800/80 bg-slate-950 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: "ALL", label: "All Chats" },
                {
                  id: "STATUS",
                  label: statuses.length > 0 ? `Status (${statuses.length})` : "Status",
                },
                { id: "UNREAD", label: "Unread" },
                { id: "GROUPS", label: "School & Class" },
                { id: "TEACHERS", label: currentUserRole === "TEACHER" ? "Doubts" : "Teachers" },
                ...(currentUserRole === "STUDENT"
                  ? ([{ id: "FRIENDS", label: "Friends" }] as const)
                  : []),
                ...(currentUserRole === "ADMIN"
                  ? ([
                      {
                        id: "CALL_AGENT",
                        label: "Call Agent",
                      },
                      {
                        id: "MONITOR",
                        label:
                          monitorPairsCount > 0
                            ? `Student Monitor (${monitorPairsCount})`
                            : "Student Monitor",
                      },
                    ] as const)
                  : []),
                {
                  id: "CALLS",
                  label: missedCallsCount > 0 ? `Call History (${missedCallsCount} Missed)` : "Call History",
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setHomeFilter(f.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition inline-flex items-center gap-1.5 ${
                  homeFilter === f.id
                    ? f.id === "MONITOR"
                      ? "bg-amber-600 text-white"
                      : "bg-emerald-600 text-white"
                    : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
                }`}
              >
                {f.id === "STATUS" && <Sparkles className="w-3.5 h-3.5 shrink-0" />}
                {f.id === "CALL_AGENT" && <Bot className="w-3.5 h-3.5 shrink-0" />}
                {f.id === "CALLS" && <PhoneCall className="w-3.5 h-3.5 shrink-0" />}
                {f.id === "MONITOR" && <Eye className="w-3.5 h-3.5 shrink-0" />}
                {f.id === "FRIENDS" && <Users className="w-3.5 h-3.5 shrink-0" />}
                <span>{f.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Unified Chat List OR Status Page OR Call Agent Hub OR Call History View */}
        {homeFilter === "CALL_AGENT" && currentUserRole === "ADMIN" ? (
          <NstaCallAgentHub
            school={school}
            students={safeStudents}
            classes={safeClasses}
            fees={Array.isArray(fees) ? fees : []}
            currentUserId={currentUserId}
            currentUserName={currentUserName}
            onStartDirectNstaCall={(targetStudent) => {
              void startDirectCall({
                callType: "voice",
                targetIds: [targetStudent.id],
                targetName: targetStudent.name,
                targetSubtitle: `${targetStudent.className || "Student"} · School Desk`,
                targetAvatar: targetStudent.photoUrl,
                threadContext: {
                  threadType: "SCHOOL_DESK",
                  studentId: targetStudent.id,
                  studentName: targetStudent.name,
                  className: targetStudent.className,
                },
              }).catch((err: any) => {
                toast.error(err?.message || "Call start karne me samasya aayi.");
              });
            }}
          />
        ) : homeFilter === "STATUS" ? (
          <NstaStatusStudio
            school={school}
            statuses={statuses}
            currentUserRole={currentUserRole}
            currentUserId={currentUserId}
            currentUserName={currentUserName}
            currentUserPhoto={currentSenderPhoto}
            student={student}
            students={safeStudents}
            mode="page"
            requestedOpenStatusId={requestedOpenStatusId}
            onClearRequestedOpenStatus={() => setRequestedOpenStatusId(null)}
          />
        ) : (
        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
          {homeFilter === "CALLS" ? (
            <>
              <div className="px-3 py-2 bg-slate-900/40 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {(
                      [
                        { id: "ALL", label: "All" },
                        { id: "OUTGOING", label: "Outgoing" },
                        { id: "INCOMING", label: "Incoming" },
                        {
                          id: "MISSED",
                          label: missedCallsCount > 0 ? `Missed (${missedCallsCount})` : "Missed",
                        },
                      ] as const
                    ).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setCallHistoryFilter(sub.id)}
                        className={`min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                          callHistoryFilter === sub.id
                            ? sub.id === "MISSED"
                              ? "bg-rose-600/20 text-rose-300 border border-rose-500/40"
                              : "bg-emerald-600/20 text-emerald-400 border border-emerald-500/40"
                            : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                    {filteredCallHistory.length} {filteredCallHistory.length === 1 ? "Call" : "Calls"}
                  </span>
                </div>

                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: "ALL", label: "All Roles" },
                      { id: "PARENT", label: "Parent / Student" },
                      { id: "TEACHER", label: "Teacher" },
                      { id: "STAFF", label: "Staff / Office" },
                    ] as const
                  ).map((roleSub) => (
                    <button
                      key={roleSub.id}
                      type="button"
                      onClick={() => setCallRoleFilter(roleSub.id)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-md text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                        callRoleFilter === roleSub.id
                          ? "bg-sky-600/20 text-sky-300 border border-sky-500/40"
                          : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
                      }`}
                    >
                      {roleSub.label}
                    </button>
                  ))}
                </div>
              </div>

              {isLoadingCallHistory && filteredCallHistory.length === 0 ? (
                <div className="py-12 px-4 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
                  <span>Call history load ho rahi hai...</span>
                </div>
              ) : filteredCallHistory.length === 0 ? (
                <div className="py-12 px-4 text-center text-xs text-slate-500 space-y-1.5">
                  <div className="w-11 h-11 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto mb-2">
                    <PhoneCall className="w-5 h-5 text-slate-400" />
                  </div>
                  <p className="font-bold text-slate-300">Abhi koi call history nahi hai</p>
                  <p>
                    {homeSearchQuery.trim()
                      ? "Search query se koi call record match nahi hua."
                      : "Kisi bhi Teacher, Student ya Class me Voice/Video call karne par yahan list dikhegi."}
                  </p>
                </div>
              ) : (
                filteredCallHistory.map((entry) => {
                  const isMissedOrRejected = entry.status === "missed" || entry.status === "rejected";
                  const durLabel = formatHistoryDuration(entry.durationSec);
                  const directionText =
                    entry.direction === "outgoing"
                      ? "Outgoing"
                      : entry.direction === "group"
                      ? "Class Call"
                      : entry.direction === "monitor"
                      ? "Student Call"
                      : "Incoming";
                  const statusText =
                    entry.status === "rejected"
                      ? "Declined"
                      : entry.status === "missed"
                      ? entry.direction === "outgoing"
                        ? "No Answer"
                        : "Missed Call"
                      : entry.status === "ringing"
                      ? "Ringing / Live"
                      : durLabel || "Ended";

                  return (
                    <div
                      key={entry.id}
                      onClick={() => handleOpenCallThread(entry)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleOpenCallThread(entry);
                        }
                      }}
                      className="w-full min-h-[70px] px-3.5 py-3 flex items-center gap-3 text-left transition cursor-pointer hover:bg-slate-900/70"
                    >
                      <div
                        className={`relative w-12 h-12 rounded-full ${entry.peerAvatarBg} text-white flex items-center justify-center font-extrabold text-sm shrink-0 border border-white/10`}
                      >
                        {entry.peerAvatarUrl ? (
                          <img
                            src={entry.peerAvatarUrl}
                            alt={entry.peerName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover rounded-full"
                          />
                        ) : (
                          <span>{entry.peerAvatarText}</span>
                        )}
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center border-2 border-slate-950 ${
                            isMissedOrRejected
                              ? "bg-rose-500 text-white"
                              : "bg-emerald-600 text-white"
                          }`}
                        >
                          {entry.callType === "video" ? (
                            <Video className="w-2.5 h-2.5" />
                          ) : (
                            <Phone className="w-2.5 h-2.5" />
                          )}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            title={entry.peerName}
                            className={`text-sm font-bold truncate ${
                              isMissedOrRejected ? "text-rose-400" : "text-white"
                            }`}
                          >
                            {entry.peerName}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                            {formatChatTimeLabel(entry.createdAt)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs truncate">
                          {isMissedOrRejected ? (
                            <PhoneMissed className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          ) : entry.direction === "monitor" ? (
                            <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          ) : entry.direction === "outgoing" ? (
                            <PhoneOutgoing className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <PhoneIncoming className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          )}
                          <span
                            className={`truncate font-medium ${
                              isMissedOrRejected ? "text-rose-400" : "text-slate-300"
                            }`}
                          >
                            {directionText} · {statusText}
                          </span>
                        </div>

                        <p title={entry.peerSubtitle} className="text-[11px] text-slate-500 truncate">
                          {entry.peerSubtitle}
                        </p>
                      </div>

                      {entry.canCallBack && canUseEliteCalls && (
                        <div
                          className="flex items-center gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => void handleCallFromHistory(entry, "voice")}
                            className="min-h-[40px] min-w-[40px] rounded-full bg-slate-900 hover:bg-emerald-600/20 text-emerald-400 border border-slate-800 flex items-center justify-center transition cursor-pointer"
                            title="Voice Call Again"
                          >
                            <Phone className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCallFromHistory(entry, "video")}
                            className="min-h-[40px] min-w-[40px] rounded-full bg-slate-900 hover:bg-emerald-600/20 text-emerald-400 border border-slate-800 flex items-center justify-center transition cursor-pointer"
                            title="Video Call Again"
                          >
                            <Video className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </>
          ) : (
            <>
              {isHomeSearchOpen && searchMatchedStatuses.length > 0 && (
                <div className="px-3 py-2 bg-slate-900/40 space-y-1.5">
                  <p className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
                    Matching 24h Statuses ({searchMatchedStatuses.length})
                  </p>
                  {searchMatchedStatuses.slice(0, 4).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setRequestedOpenStatusId(st.id)}
                      className="w-full p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white truncate">
                          {st.title || st.caption || st.authorName}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {st.authorName} {st.isEventVideo ? "· 🎉 Event Video" : "· Status"}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {currentUserRole === "ADMIN" && homeFilter === "MONITOR" && (
                <div className="px-3.5 py-2.5 bg-amber-950/35 border-b border-amber-500/25 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-amber-200 flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Classmate Chat &amp; Call Monitor</span>
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {friendChatEnabled
                        ? "Students aapas me chat/call kar sakte hain (Admin live dekh sakte hain)"
                        : "Classmate chat aur call abhi Admin dwara band hai"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleFriendChatEnabled()}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black border shrink-0 cursor-pointer transition ${
                      friendChatEnabled
                        ? "bg-emerald-600/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-600/30"
                        : "bg-rose-600/20 text-rose-300 border-rose-500/40 hover:bg-rose-600/30"
                    }`}
                  >
                    {friendChatEnabled ? "ON" : "OFF"}
                  </button>
                </div>
              )}

              {(() => {
                const displayChats =
                  isHomeSearchOpen && homeSearchQuery.trim() ? searchMatchedChats : homeChatsList;

                if (displayChats.length === 0) {
                  return (
                    <div className="py-12 px-4 text-center text-xs text-slate-500 space-y-1.5">
                      {homeFilter === "MONITOR" ? (
                        <>
                          <div className="w-11 h-11 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto mb-2">
                            <Eye className="w-5 h-5 text-amber-400" />
                          </div>
                          <p className="font-bold text-slate-300">
                            Abhi kisi student ke beech friend chat ya call nahi hua hai
                          </p>
                          <p>
                            Jaise hi do classmates aapas me chat ya voice/video call karenge, unki live conversation aur call record yahan dikhega.
                          </p>
                        </>
                      ) : homeFilter === "FRIENDS" ? (
                        <>
                          <p className="font-bold text-slate-300">Koi classmate chat uplabdh nahi hai</p>
                          <p>
                            {friendChatEnabled
                              ? "Aapki class me jab classmates registered honge toh yahan list dikhegi."
                              : "School Admin ne abhi Classmate Chat & Call band kar rakha hai."}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="font-bold text-slate-300">Koi chat nahi mila</p>
                          <p>Filter ya search badalkar dekhein.</p>
                        </>
                      )}
                    </div>
                  );
                }

                return displayChats.map((item) => {
                  const isActive =
                    activeTab === item.tab &&
                    (item.tab === "class"
                      ? item.classId === activeClass?.id
                      : item.tab === "school"
                      ? (item.studentId || "all") === (selectedStudentId || "all")
                      : item.tab === "friend"
                      ? currentUserRole === "ADMIN"
                        ? item.monitorPairKey === selectedMonitorPairKey
                        : item.friendStudentId === activeFriend?.id
                      : item.teacherId === activeTeacher?.id &&
                        (!item.studentId || item.studentId === selectedStudentId));

                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleOpenUnifiedChat(item)}
                      className={`w-full min-h-[70px] px-3.5 py-3 flex items-center gap-3 text-left transition cursor-pointer ${
                        isActive
                          ? "bg-emerald-600/15 lg:bg-slate-900 border-r-2 border-emerald-500"
                          : "hover:bg-slate-900/70"
                      }`}
                    >
                      <div
                        className={`w-12 h-12 rounded-full ${item.avatarBg} text-white flex items-center justify-center font-extrabold text-sm shrink-0 overflow-hidden border border-white/10`}
                      >
                        {item.avatarUrl ? (
                          <img
                            src={item.avatarUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{item.avatarText}</span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span title={item.title} className="text-sm font-bold text-white truncate">
                            {item.title}
                          </span>
                          <span
                            className={`text-[11px] font-mono tabular-nums shrink-0 ${
                              item.unreadCount > 0 ? "text-emerald-400 font-bold" : "text-slate-500"
                            }`}
                          >
                            {formatChatTimeLabel(item.lastTimestamp)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <p title={item.lastMessageText} className="text-xs text-slate-400 truncate">
                            {item.lastMessageText}
                          </p>
                          {item.unreadCount > 0 && (
                            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-500 text-slate-950 text-[11px] font-black font-mono tabular-nums flex items-center justify-center shrink-0">
                              {item.unreadCount > 99 ? "99+" : item.unreadCount}
                            </span>
                          )}
                        </div>

                        <p title={item.subtitle} className="text-[11px] text-slate-500 truncate">
                          {item.subtitle}
                          {item.pinned ? " · Pinned" : ""}
                        </p>
                      </div>
                    </button>
                  );
                });
              })()}
            </>
          )}
        </div>
        )}
      </aside>

      {/* ── RIGHT PANE: ACTIVE CHAT WORKSPACE ── */}
      <div
        className={`${
          mobileView === "chat" ? "flex w-full" : "hidden lg:flex"
        } flex-1 h-full flex-col min-w-0 overflow-hidden`}
      >
      {/* ── ROW 1: TOP APP BAR OR WHATSAPP SELECTION ACTION BAR ── */}
      {selectedMessageIds.length > 0 ? (
        <div className="bg-slate-900 border-b border-emerald-500/40 px-3 sm:px-4 py-2 flex items-center justify-between gap-2 shrink-0 z-20 animate-in fade-in">
          {/* Left: Close selection + Count */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedMessageIds([]);
                setFloatingReactionMsgId(null);
              }}
              className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white transition cursor-pointer"
              title="Cancel selection"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-white font-extrabold text-base tracking-wide font-mono">
                {selectedMessageIds.length}
              </span>
              <span className="text-xs text-slate-400 font-medium">selected</span>
            </div>
            {/* SELECT ALL / DESELECT ALL BUTTON IN SELECTION BAR */}
            <button
              type="button"
              onClick={() => {
                if (selectedMessageIds.length === filteredMessages.length) {
                  setSelectedMessageIds([]);
                } else {
                  setSelectedMessageIds(filteredMessages.map((m) => m.id));
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold transition cursor-pointer active:scale-95 flex items-center gap-1"
              title={selectedMessageIds.length === filteredMessages.length ? "Sabhi Deselect Karein" : "Sabhi Message Select Karein"}
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>{selectedMessageIds.length === filteredMessages.length ? "Deselect All" : "Select All (सभी चुनें)"}</span>
            </button>
          </div>

          {/* Right: Actions (Info, Reply, Forward, Copy, Delete) */}
          <div className="flex items-center gap-1 sm:gap-2">
            {/* 1. Message Info: Available if exactly 1 message and sent by current user or Admin */}
            {selectedMessageIds.length === 1 &&
              (selectedMsgs[0]?.senderId === currentUserId ||
                (currentUserRole === "ADMIN" && selectedMsgs[0]?.senderRole === "ADMIN") ||
                currentUserRole === "ADMIN") && (
                <button
                  type="button"
                  onClick={() => setShowMessageInfoMsg(selectedMsgs[0])}
                  className="p-2 rounded-xl hover:bg-slate-800 text-sky-400 hover:text-sky-300 transition cursor-pointer active:scale-95 flex items-center gap-1"
                  title="Message Info (Seen by & Delivered to)"
                >
                  <Info className="w-4 h-4" />
                  <span className="hidden md:inline text-xs font-bold">Info</span>
                </button>
              )}

            {/* 2. Reply: Available ONLY if exactly 1 message is selected */}
            {selectedMessageIds.length === 1 && (
              <button
                type="button"
                onClick={() => {
                  setReplyingToMessage(selectedMsgs[0]);
                  setSelectedMessageIds([]);
                  setFloatingReactionMsgId(null);
                }}
                className="p-2 rounded-xl hover:bg-slate-800 text-emerald-400 hover:text-emerald-300 transition cursor-pointer active:scale-95 flex items-center gap-1"
                title="Reply to message (Keval ek message ka reply)"
              >
                <CornerUpLeft className="w-4 h-4" />
                <span className="hidden md:inline text-xs font-bold">Reply</span>
              </button>
            )}

            {/* 3. Forward: Available ONLY if exactly 1 message is selected */}
            {selectedMessageIds.length === 1 && (
              <button
                type="button"
                onClick={() => setForwardModalMsg(selectedMsgs[0])}
                className="p-2 rounded-xl hover:bg-slate-800 text-amber-400 hover:text-amber-300 transition cursor-pointer active:scale-95 flex items-center gap-1"
                title="Forward message (Keval ek message)"
              >
                <Forward className="w-4 h-4" />
                <span className="hidden md:inline text-xs font-bold">Forward</span>
              </button>
            )}

            {/* 4. Copy: Copies all selected messages */}
            <button
              type="button"
              onClick={handleCopySelected}
              className="p-2 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white transition cursor-pointer active:scale-95"
              title="Copy text"
            >
              <Copy className="w-4 h-4" />
            </button>

            {/* 5. Delete: Opens Delete for everyone / Delete for me dialog */}
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="p-2 rounded-xl hover:bg-rose-950/60 text-rose-400 hover:text-rose-300 transition cursor-pointer active:scale-95"
              title="Delete message"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-slate-900 border-b border-slate-800 px-2.5 sm:px-4 py-2 flex items-center justify-between gap-2 shrink-0 z-20 relative">
          {/* Left: Mobile Back to Home + DP Avatar + Full Clean Title & Subtitle */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => {
                setShowChatMoreMenu(false);
                setMobileView("home");
              }}
              className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
              title="All Chats (Home)"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeTab === "class") setShowMemberDrawer(true);
              }}
              className={`w-10 h-10 rounded-full flex items-center justify-center font-black text-sm shrink-0 shadow-sm overflow-hidden ${
                activeTab === "class"
                  ? "bg-gradient-to-tr from-emerald-600 to-teal-500 text-white cursor-pointer"
                  : activeTab === "school"
                  ? "bg-gradient-to-tr from-blue-600 to-indigo-500 text-white"
                  : activeTab === "friend"
                  ? currentUserRole === "ADMIN"
                    ? "bg-gradient-to-tr from-amber-600 to-orange-500 text-white"
                    : "bg-gradient-to-tr from-cyan-600 to-teal-500 text-white"
                  : "bg-gradient-to-tr from-purple-600 to-pink-500 text-white"
              }`}
              title={activeTab === "class" ? "Group Info & Members" : ""}
            >
              {activeTab === "class" ? (
                activeClass?.name?.slice(0, 2).toUpperCase() || "CL"
              ) : activeTab === "school" ? (
                school?.logoUrl ? (
                  <img src={school.logoUrl} alt={school.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                ) : (
                  "🏫"
                )
              ) : activeTab === "friend" ? (
                currentUserRole === "ADMIN" ? (
                  <Eye className="w-5 h-5" />
                ) : activeFriend?.photoUrl ? (
                  <img
                    src={activeFriend.photoUrl}
                    alt={activeFriend.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  activeFriend?.name?.slice(0, 2).toUpperCase() || "FR"
                )
              ) : activeTeacher?.photoUrl && currentUserRole !== "TEACHER" ? (
                <img
                  src={activeTeacher.photoUrl}
                  alt={activeTeacher.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                "👨‍🏫"
              )}
            </button>

            <div
              onClick={() => {
                if (activeTab === "class") setShowMemberDrawer(true);
              }}
              className={`min-w-0 flex-1 ${activeTab === "class" ? "cursor-pointer" : ""}`}
            >
              <h3
                title={
                  activeTab === "class"
                    ? `${activeClass?.name || "Class Group"}${activeClass?.section ? ` (${activeClass.section})` : ""}`
                    : activeTab === "school"
                    ? currentUserRole === "ADMIN" && selectedStudentId && selectedStudentId !== "all"
                      ? activeStudent?.name || "School Desk"
                      : "School Official Desk"
                    : activeTab === "friend"
                    ? currentUserRole === "ADMIN"
                      ? activeMonitorPairInfo?.title || "Student Chat Monitor"
                      : activeFriend?.name || "Classmate Chat"
                    : currentUserRole === "TEACHER"
                    ? selectedStudentId === "STAFF_ADMIN"
                      ? `${adminDisplayName} (School Admin)`
                      : activeStudent?.name || "Student Doubt"
                    : activeTeacher?.name || "Teacher"
                }
                className="text-white font-bold text-sm tracking-tight truncate leading-snug"
              >
                {activeTab === "class"
                  ? `${activeClass?.name || "Class Group"}${activeClass?.section ? ` (${activeClass.section})` : ""}`
                  : activeTab === "school"
                  ? currentUserRole === "ADMIN" && selectedStudentId && selectedStudentId !== "all"
                    ? activeStudent?.name || "School Desk"
                    : "School Official Desk"
                  : activeTab === "friend"
                  ? currentUserRole === "ADMIN"
                    ? activeMonitorPairInfo?.title || "Student Chat Monitor"
                    : activeFriend?.name || "Classmate Chat"
                  : currentUserRole === "TEACHER"
                  ? selectedStudentId === "STAFF_ADMIN"
                    ? `${adminDisplayName} (School Admin)`
                    : activeStudent?.name || "Student Doubt"
                  : activeTeacher?.name || "Teacher"}
              </h3>
              <p className="text-[11px] text-slate-400 truncate leading-tight">
                {activeTab === "class"
                  ? `${classStudents.length} Students · Tap for members`
                  : activeTab === "school"
                  ? `${school?.name || "Official Desk"} · 7d Auto-Delete`
                  : activeTab === "friend"
                  ? currentUserRole === "ADMIN"
                    ? `👁️ Live Student Monitor · ${activeMonitorPairInfo?.className || "Classmates"} · Silent View`
                    : `${activeFriend?.className || activeClass?.name || "Classmate"} · Admin Monitored`
                  : currentUserRole === "TEACHER"
                  ? selectedStudentId === "STAFF_ADMIN"
                    ? adminDeskSubtitle
                    : `${activeStudent?.className || "Student"} · Doubt Chat`
                  : `${
                      activeTeacher?.subjects && activeTeacher.subjects.length > 0
                        ? activeTeacher.subjects.join(", ")
                        : activeTeacher?.subject || activeTeacher?.designation || "Subject Teacher"
                    } · 1-on-1`}
              </p>
            </div>
          </div>

          {/* Right: Compact Call + Action Buttons + More Menu */}
          <div className="flex items-center gap-1.5 shrink-0">
            {currentUserRole === "ADMIN" && activeTab === "friend" && (
              <button
                type="button"
                onClick={() => void handleToggleFriendChatEnabled()}
                className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-black flex items-center gap-1 cursor-pointer transition ${
                  friendChatEnabled
                    ? "bg-emerald-600/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-600/30"
                    : "bg-rose-600/20 text-rose-300 border-rose-500/40 hover:bg-rose-600/30"
                }`}
                title="Classmate Chat & Call ON/OFF karein"
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Friend Chat:</span>
                <span>{friendChatEnabled ? "ON" : "OFF"}</span>
              </button>
            )}

            {canStartHeaderCall && canUseEliteCalls && (
              <>
                <button
                  type="button"
                  onClick={() => void handleLaunchThreadCall("voice")}
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-800 hover:bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center cursor-pointer transition active:scale-95"
                  title={activeTab === "class" ? "Start Class Audio Call" : "Voice Call"}
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleLaunchThreadCall("video")}
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-800 hover:bg-sky-600/20 text-sky-400 border border-sky-500/30 flex items-center justify-center cursor-pointer transition active:scale-95"
                  title={activeTab === "class" ? "Start Class Video Call" : "Video Call"}
                >
                  <Video className="w-4 h-4" />
                </button>
              </>
            )}
            {canStartHeaderCall && !canUseEliteCalls && (
              <button
                type="button"
                onClick={() => toast.error("Audio aur Video Call sirf Elite Plan schools ke liye uplabdh hai.")}
                className="min-h-[38px] px-2.5 rounded-xl bg-slate-800/80 text-amber-300 border border-amber-500/30 flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer transition active:scale-95"
                title="Elite Plan Only: Audio / Video Call"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Elite Calls</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleVoiceAnnounce}
              className={`min-h-[38px] min-w-[38px] px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition ${
                isVoiceAnnounceEnabled
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                  : "bg-slate-800 text-slate-400 border-slate-700"
              }`}
              title={isVoiceAnnounceEnabled ? "Voice Announce On" : "Voice Announce Off"}
            >
              <Volume2 className={`w-4 h-4 ${isVoiceAnnounceEnabled ? "text-emerald-400" : ""}`} />
            </button>

            {activeTab === "class" && (
              <button
                type="button"
                onClick={() => setShowMemberDrawer(true)}
                className="min-h-[38px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/30 text-xs font-bold flex items-center gap-1 cursor-pointer"
                title="Group Members"
              >
                <Users className="w-4 h-4 shrink-0" />
                <span className="font-mono text-[11px]">{classStudents.length}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowChatMoreMenu((prev) => !prev)}
              className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center justify-center cursor-pointer"
              title="Chat Options"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>

          {/* Overflow Options Popover */}
          {showChatMoreMenu && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setShowChatMoreMenu(false)}
              />
              <div className="absolute right-3 top-14 z-40 w-60 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-1.5 space-y-1 animate-in fade-in zoom-in-95 duration-100">
                {filteredMessages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMessageIds(filteredMessages.map((m) => m.id));
                      setShowChatMoreMenu(false);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-slate-800 text-left text-xs font-bold text-slate-200 flex items-center gap-2.5 cursor-pointer"
                  >
                    <CheckCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Select All Messages</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowChatMoreMenu(false);
                    window.dispatchEvent(new CustomEvent("open-popup-settings-guide"));
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-slate-800 text-left text-xs font-bold text-slate-200 flex items-center gap-2.5 cursor-pointer"
                >
                  <Bell className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Pop-up Notification Settings</span>
                </button>

                {activeTab === "class" && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowChatMoreMenu(false);
                      setShowMemberDrawer(true);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-slate-800 text-left text-xs font-bold text-slate-200 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Class Members ({classStudents.length})</span>
                  </button>
                )}

                {currentUserRole === "ADMIN" && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowChatMoreMenu(false);
                      setShowWallpaperModal(true);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-slate-800 text-left text-xs font-bold text-slate-200 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Palette className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Chat Theme &amp; Wallpaper</span>
                  </button>
                )}

                <div className="px-3 py-2 border-t border-slate-800 text-[11px] text-slate-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Messages {NSTA_MESSAGE_RETENTION_DAYS} din baad auto-delete hote hain</span>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── SLIM CONTEXT SELECTOR (ADMIN / TEACHER ONLY — NEVER ON STUDENT VIEW) ── */}
      {selectedMessageIds.length === 0 &&
        ((currentUserRole === "ADMIN" && activeTab === "class" && safeClasses.length > 1) ||
          (currentUserRole === "ADMIN" && activeTab === "school") ||
          (activeTab === "teacher" && currentUserRole === "TEACHER")) && (
          <div className="bg-slate-900/95 border-b border-slate-800 px-3 py-1.5 flex items-center justify-between gap-2 shrink-0 z-10">
            <span className="text-[11px] font-bold text-slate-400 shrink-0">
              {activeTab === "class" ? "Class:" : "Recipient:"}
            </span>
            {currentUserRole === "ADMIN" && activeTab === "class" && safeClasses.length > 1 && (
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-slate-950 text-white text-xs font-bold border border-slate-700 cursor-pointer"
              >
                {safeClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.section ? `(${c.section})` : ""}
                  </option>
                ))}
              </select>
            )}
            {currentUserRole === "ADMIN" && activeTab === "school" && (
              <select
                value={selectedStudentId || "all"}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-slate-950 text-white border border-slate-700 text-xs font-bold cursor-pointer"
              >
                <option value="all">📢 Sabhi Chhatra (Broadcast Only)</option>
                {websiteDeskVisitors.length > 0 && (
                  <optgroup label="Website Admissions Desk">
                    {websiteDeskVisitors.map((v) => (
                      <option key={v.id} value={v.id}>
                        🌐 {v.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Enrolled Students">
                  {safeStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.rollNo ? `Roll ${s.rollNo}` : "Std"})
                    </option>
                  ))}
                </optgroup>
              </select>
            )}
            {activeTab === "teacher" && currentUserRole === "TEACHER" && (
              <select
                value={selectedStudentId || "STAFF_ADMIN"}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-slate-950 text-white border border-slate-700 text-xs font-bold cursor-pointer"
              >
                <option value="STAFF_ADMIN">🏫 {adminDisplayName} (School Admin)</option>
                {safeStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    🎓 {s.name} ({s.className || (s.rollNo ? `Roll ${s.rollNo}` : "Std")})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

      {/* ── ADMIN LIVE STUDENT MONITOR BAR ──────────────────────────────── */}
      {selectedMessageIds.length === 0 &&
        currentUserRole === "ADMIN" &&
        activeTab === "friend" && (
          <div className="bg-amber-950/60 border-b border-amber-500/30 px-3 py-2 flex items-center justify-between gap-2 shrink-0 z-10">
            <div className="flex items-center gap-2 min-w-0">
              <Eye className="w-4 h-4 text-amber-400 shrink-0" />
              <p className="text-[11px] font-bold text-amber-200 truncate">
                Live Admin Monitor: {activeMonitorPairInfo?.title || "Student Pair"} · Read receipts silent rahengi
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleFriendChatEnabled()}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-black border shrink-0 cursor-pointer transition ${
                friendChatEnabled
                  ? "bg-emerald-600/20 text-emerald-300 border-emerald-500/40"
                  : "bg-rose-600/20 text-rose-300 border-rose-500/40"
              }`}
            >
              {friendChatEnabled ? "Chat/Call ON" : "Chat/Call OFF"}
            </button>
          </div>
        )}

      {/* ── ACTIVE CLASS GROUP LIVE CALL JOIN BAR ─────────────────────────── */}
      {canUseEliteCalls && activeTab === "class" && activeClassCall && callState.phase === "idle" && (
        <div className="bg-emerald-950/90 border-b border-emerald-500/35 px-3 py-2 flex items-center justify-between gap-2 shrink-0 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
              {activeClassCall.callType === "video" ? <Video className="w-4 h-4" /> : <PhoneCall className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-white truncate">
                {activeClassCall.callType === "video" ? "Class Video Call Live" : "Class Audio Call Live"}
              </p>
              <p className="text-[11px] text-emerald-300 truncate">
                Host: {activeClassCall.hostName} · {activeClassCall.participantCount || 1} Joined
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleLaunchThreadCall("voice")}
              className="min-h-[36px] px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Audio</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLaunchThreadCall("video")}
              className="min-h-[36px] px-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Video</span>
            </button>
          </div>
        </div>
      )}

      {/* ── CHAT MESSAGE BODY OR DIRECT TEACHERS ROSTER ─────────────── */}
      {isTeacherDirectoryView ? (
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-950">
          <div className="max-w-5xl mx-auto space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  {currentUserRole === "ADMIN"
                    ? "Sabhi Teachers — 1-on-1 Direct Staff Chat"
                    : "Routine ke Sabhi Teachers Se Seedhe Baat Karein"}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {currentUserRole === "STUDENT"
                    ? `${activeClass?.name || "Aapki Class"} ko padhane wale sabhi ${studentVisibleTeachers.length} teachers se seedhe baat karein (No Class-Teacher Limit)`
                    : `Jis teacher se baat karni ho un par tap karein · ${safeTeachers.length} Teachers Available`}
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={teacherSearchQuery}
                  onChange={(e) => setTeacherSearchQuery(e.target.value)}
                  placeholder="Teacher name ya subject khojein..."
                  className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>

            {filteredTeachersList.length === 0 ? (
              <div className="text-center py-16 bg-slate-900/50 border border-slate-800 rounded-2xl space-y-2">
                <GraduationCap className="w-10 h-10 text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-300">
                  {safeTeachers.length === 0 ? "Abhi is school me koi teacher registered nahi hai." : "Is search se koi teacher nahi mila."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredTeachersList.map((t) => {
                  const teacherMsgs = messages.filter(
                    (m) =>
                      m.threadType === "TEACHER_CHAT" &&
                      m.teacherId === t.id &&
                      (!m.deletedFor || !m.deletedFor.includes(currentUserId))
                  );
                  const lastMsg = teacherMsgs.length > 0 ? teacherMsgs[teacherMsgs.length - 1] : null;
                  const unreadCount = teacherMsgs.filter(
                    (m) =>
                      m.senderId !== currentUserId &&
                      (!m.readBy || !m.readBy.some((r) => r.userId === currentUserId))
                  ).length;
                  const subjectText =
                    t.subjects && t.subjects.length > 0
                      ? t.subjects.join(", ")
                      : (t as any).subject || t.designation || "Subject Teacher";

                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedTeacherId(t.id);
                        setIsTeacherChatOpen(true);
                      }}
                      className="w-full min-h-[76px] p-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-purple-500/50 text-left flex items-center justify-between gap-3 transition cursor-pointer active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {t.photoUrl ? (
                          <img
                            src={t.photoUrl}
                            alt={t.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-2xl object-cover border border-purple-500/30 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-2xl bg-purple-600/25 text-purple-200 border border-purple-500/30 flex items-center justify-center font-black text-sm shrink-0">
                            {t.name?.slice(0, 2).toUpperCase() || "TC"}
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-sm font-bold text-white truncate">{t.name}</h4>
                            {unreadCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-purple-600 text-white text-[10px] font-bold font-mono tabular-nums shrink-0">
                                {unreadCount}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-purple-300 font-medium truncate">
                            {subjectText}
                            {t.classes && t.classes.length > 0 ? ` · ${t.classes.slice(0, 2).join(", ")}` : ""}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {lastMsg ? lastMsg.text || "[Attachment]" : "Tap karke baat karein →"}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
      <div className="flex-1 flex overflow-hidden">

      <div
        ref={messagesContainerRef}
        onScroll={handleMessagesScroll}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setSelectedMessageIds([]);
            setFloatingReactionMsgId(null);
          }
        }}
        className={`flex-1 overflow-y-auto p-3 sm:p-5 space-y-3 transition-colors relative ${activeWallpaper.bgClass}`}
        style={activeWallpaper.style}
      >
        {/* Soft overlay for custom gallery photo wallpapers to ensure perfect text legibility */}
        {activeWallpaper.hasOverlay && (
          <div className="absolute inset-0 bg-slate-950/25 pointer-events-none" />
        )}

        {/* Welcome Kicker Banner */}
        <div className="max-w-md mx-auto text-center my-2 relative z-10">
          <div
            className={`inline-block px-3.5 py-1 rounded-full text-[11px] font-medium shadow-sm transition-colors ${
              activeWallpaper.isLight
                ? "bg-white/95 text-slate-800 border border-slate-300/80 shadow-slate-200/50"
                : "bg-slate-900/90 text-slate-300 border border-slate-800"
            }`}
          >
            🔒 {activeTab === "class"
              ? "Official Class Notice & Announcements Group"
              : activeTab === "school"
              ? "Direct Communication Desk • Admissions, Fees & Official Alerts"
              : activeTab === "friend"
              ? currentUserRole === "ADMIN"
                ? "👁️ Live Admin Monitor · Students ki read receipts nahi badlengi"
                : "Classmate Chat & Call · School Admin Safety Monitoring Active"
              : "Teacher-Student 1-to-1 Direct Chat · Unlimited Messages"}
          </div>
        </div>

        {/* Zero State */}
        {filteredMessages.length === 0 && (
          <div className="text-center py-16 space-y-2 relative z-10">
            <div
              className={`w-14 h-14 rounded-3xl text-2xl flex items-center justify-center mx-auto shadow-md ${
                activeWallpaper.isLight
                  ? "bg-white border border-slate-250 text-slate-800"
                  : "bg-slate-900/90 border border-slate-800 text-white"
              }`}
            >
              {activeTab === "class"
                ? "📢"
                : activeTab === "school"
                ? "🏫"
                : activeTab === "friend"
                ? currentUserRole === "ADMIN"
                  ? "👁️"
                  : "💬"
                : "💡"}
            </div>
            <p className={`font-bold text-sm ${activeWallpaper.isLight ? "text-slate-900 font-extrabold" : "text-slate-300"}`}>
              {activeTab === "class"
                ? "Is class group me abhi koi naya message nahi hai."
                : activeTab === "school"
                ? "School desk par abhi koi active message nahi hai."
                : activeTab === "friend"
                ? currentUserRole === "ADMIN"
                  ? "In students ke beech abhi koi chat message nahi hai (ya keval voice/video call hui hai)."
                  : `${activeFriend?.name || "Apne classmate"} se baat karne ke liye message likhein ya call karein.`
                : "Apne teacher se baat karne ke liye neeche sandesh likhein."}
            </p>
            <p className={`text-xs max-w-sm mx-auto ${activeWallpaper.isLight ? "text-slate-600 font-medium" : "text-slate-500"}`}>
              {activeTab === "class" && "Jab bhi Teacher ya Admin circular ya homework bhejenge, yahan turant dikhega."}
              {activeTab === "school" && "Website Contact Admissions Office ke messages aur A6 fee slips yahan turant aayenge."}
              {activeTab === "friend" &&
                (currentUserRole === "ADMIN"
                  ? "Aap upar se Call History me call log dekh sakte hain ya yahan dono students ko Admin Notice bhej sakte hain."
                  : "Is chat ke sabhi messages aur Voice/Video calls School Admin ke live monitor me surakshit rahte hain.")}
              {activeTab === "teacher" && "Seedhe 1-on-1 message bhejkar academic doubts aur updates poochh sakte hain."}
            </p>
          </div>
        )}

        {/* Load older messages button if thread is longer than current render window */}
        {filteredMessages.length > displayedMessages.length && (
          <div className="flex justify-center pt-1 pb-2 relative z-10">
            <button
              type="button"
              onClick={() => setVisibleMessageLimit((prev) => prev + 60)}
              className="px-3.5 py-1.5 rounded-full text-[11px] font-bold bg-slate-900/90 hover:bg-slate-800 text-emerald-300 border border-emerald-500/30 shadow cursor-pointer transition"
            >
              ↑ Purane {filteredMessages.length - displayedMessages.length} messages dekhein
            </button>
          </div>
        )}

        {/* Message Bubble List with Long-Press (1.5s), Swipe to Reply, and Quick Reactions */}
        {displayedMessages.map((msg) => {
          // WhatsApp standard:
          // User bhejega -> Right side (isMe = true)
          // Dusra koi bhejega -> Left side (isMe = false)
          const isSenderMatch = Boolean(
            (currentUserId && msg.senderId && String(msg.senderId).trim() === String(currentUserId).trim()) ||
            (currentUserId && msg.senderId && String(msg.senderId).replace(/^(std_|tch_|usr_|admin_)/, '') === String(currentUserId).replace(/^(std_|tch_|usr_|admin_)/, '')) ||
            (currentUserName && msg.senderName && msg.senderRole === currentUserRole && msg.senderName.trim().toLowerCase() === currentUserName.trim().toLowerCase())
          );

          // For School Admin in School Desk: School Desk messages sent by School Admin/Office are outgoing (Right) for Admin, incoming (Left) for Student
          const isSchoolDeskAdminPost =
            currentUserRole === "ADMIN" &&
            activeTab === "school" &&
            (msg.senderRole === "ADMIN" || msg.senderId === "school_admin");

          const isMe = isSenderMatch || isSchoolDeskAdminPost;
          const isFeeSlip = Boolean(msg.feeSlip);
          const isReceipt = msg.feeSlip?.type === "FEE_RECEIPT";
          const isSelected = selectedMessageIds.includes(msg.id);
          const currentSwipeOffset = swipeOffsets[msg.id] || 0;

          // Status ticks: Single Gray -> Double Gray -> Double Blue
          const isRead = msg.status === "read" || (Array.isArray(msg.readBy) && msg.readBy.length > 0);
          const isDelivered =
            isRead || msg.status === "delivered" || (Array.isArray(msg.deliveredTo) && msg.deliveredTo.length > 0);

          const isVaporizing = vaporizingMsgIds.includes(msg.id);

          return (
            <div
              key={msg.id}
              id={`msg-${msg.id}`}
              className={`relative w-full flex flex-col select-none transition-all duration-300 ${
                isVaporizing ? "opacity-0 scale-90 blur-[1px] pointer-events-none" : ""
              }`}
            >
              {/* Swipe Right to Reply indicator revealed behind on the left */}
              {currentSwipeOffset > 15 && (
                <div
                  className="absolute left-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-800/90 border border-slate-700 flex items-center justify-center text-emerald-400 shadow-md transition-opacity pointer-events-none z-0"
                  style={{ opacity: Math.min(currentSwipeOffset / 40, 1) }}
                >
                  <CornerUpLeft className="w-4 h-4 text-emerald-400" />
                </div>
              )}

              {/* Swipe Left to Reply indicator revealed behind on the right */}
              {currentSwipeOffset < -15 && (
                <div
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-800/90 border border-slate-700 flex items-center justify-center text-emerald-400 shadow-md transition-opacity pointer-events-none z-0"
                  style={{ opacity: Math.min(Math.abs(currentSwipeOffset) / 40, 1) }}
                >
                  <CornerUpLeft className="w-4 h-4 text-emerald-400" />
                </div>
              )}

              <div
                onTouchStart={(e) => handleMessageTouchStart(msg, e)}
                onTouchMove={(e) => handleMessageTouchMove(msg, e)}
                onTouchEnd={() => handleMessageTouchEnd(msg)}
                onTouchCancel={() => handleMessageTouchEnd(msg, true)}
                onMouseDown={(e) => handleMessageTouchStart(msg, e)}
                onMouseUp={() => handleMessageTouchEnd(msg)}
                onMouseLeave={() => handleMessageTouchEnd(msg, true)}
                onClick={(e) => handleMessageClick(msg, e)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setSelectedMessageIds([msg.id]);
                  setFloatingReactionMsgId(msg.id);
                }}
                style={{
                  transform: currentSwipeOffset ? `translateX(${currentSwipeOffset}px)` : undefined,
                  transition: currentSwipeOffset ? "none" : "transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1)"
                }}
                className={`flex flex-col relative z-10 ${isMe ? "items-end" : "items-start"} max-w-[85%] sm:max-w-[70%] ${
                  isMe ? "ml-auto" : "mr-auto"
                } ${isSelected ? "opacity-95" : ""}`}
              >
                {/* Floating Emoji Quick Reaction Bar (appears on 1 message tap; automatically hidden on multiple select) */}
                {floatingReactionMsgId === msg.id && selectedMessageIds.length <= 1 && (
                  <div
                    className="absolute -top-11 z-40 bg-slate-900/95 border border-slate-700/90 rounded-full px-2.5 py-1 flex items-center gap-1.5 shadow-2xl backdrop-blur-md animate-in zoom-in-95 duration-150"
                    style={{ [isMe ? "right" : "left"]: "0" }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {["❤️", "👍", "😂", "😮", "😢", "🙏"].map((emoji) => {
                      const hasReacted = Boolean(msg.reactions?.[emoji]?.includes(currentUserId));
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={async () => {
                            try {
                              if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(25);
                            } catch (_) {}
                            await toggleNstaMessageReaction(school?.id || "default", msg.id, emoji, currentUserId);
                            setFloatingReactionMsgId(null);
                            setSelectedMessageIds([]);
                          }}
                          className={`w-7 h-7 flex items-center justify-center text-lg rounded-full transition-transform active:scale-125 hover:scale-125 cursor-pointer ${
                            hasReacted ? "bg-emerald-500/25 ring-1 ring-emerald-400" : "hover:bg-slate-800"
                          }`}
                          title={`React with ${emoji}`}
                        >
                          {emoji}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setFloatingReactionMsgId(null);
                        setSelectedMessageIds([]);
                      }}
                      className="p-1 text-slate-400 hover:text-white rounded-full hover:bg-slate-800 transition cursor-pointer"
                      title="Close reaction bar"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Sender Name & Role (Shown for non-self in groups & website visitor quick reply) */}
                {!isMe && (
                  <div className="flex items-center gap-1.5 mb-1 px-1 flex-wrap">
                    <span
                      className={`text-[11px] font-bold ${
                        activeWallpaper.isLight ? "text-slate-800 font-black drop-shadow-xs" : "text-slate-300"
                      }`}
                    >
                      {msg.senderName}
                    </span>
                    <span
                      className={`text-[9px] font-mono px-1.5 py-0.2 rounded font-bold uppercase ${
                        msg.studentId?.startsWith("web_adm_")
                          ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/30"
                          : msg.senderRole === "ADMIN"
                          ? "bg-blue-500/20 text-blue-500 border border-blue-500/30"
                          : msg.senderRole === "TEACHER"
                          ? "bg-purple-500/20 text-purple-500 border border-purple-500/30"
                          : "bg-emerald-500/20 text-emerald-500 border border-emerald-500/30"
                      }`}
                    >
                      {msg.studentId?.startsWith("web_adm_") ? "WEBSITE ADMISSIONS" : msg.senderRole}
                    </span>
                    {currentUserRole === "ADMIN" &&
                      activeTab === "school" &&
                      msg.studentId?.startsWith("web_adm_") &&
                      selectedStudentId !== msg.studentId && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedStudentId(msg.studentId!);
                          }}
                          className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300 underline cursor-pointer ml-1"
                        >
                          Reply directly →
                        </button>
                      )}
                  </div>
                )}

                {/* Message Bubble Box */}
                <div
                  data-nsta-bubble="true"
                  className={`rounded-2xl p-3 sm:p-3.5 shadow-md relative transition-all cursor-pointer ${
                    isSelected ? "ring-2 ring-emerald-400 ring-offset-2 ring-offset-slate-950 scale-[1.01]" : ""
                  } ${
                    isFeeSlip
                      ? isReceipt
                        ? "nst-isolated-modal bg-gradient-to-br from-emerald-950/95 to-slate-900 border-2 border-emerald-500/60 text-white w-full max-w-md shadow-lg"
                        : "nst-isolated-modal bg-gradient-to-br from-amber-950/95 to-slate-900 border-2 border-amber-500/60 text-white w-full max-w-md shadow-lg"
                      : isMe
                      ? activeWallpaper.isLight
                        ? "bg-[#d9fdd3] text-slate-950 rounded-tr-xs border border-emerald-300/70 shadow-xs"
                        : "bg-[#005c4b] text-white rounded-tr-xs shadow-md"
                      : activeWallpaper.isLight
                      ? "bg-white text-slate-950 rounded-tl-xs border border-slate-200/90 shadow-xs"
                      : "bg-[#202c33] text-slate-100 rounded-tl-xs shadow-md"
                  }`}
                >
                  {/* Forwarded Badge */}
                  {msg.isForwarded && (
                    <div className="flex items-center gap-1 mb-1 text-[10px] italic font-semibold text-slate-500 dark:text-slate-400 select-none">
                      <Share2 className="w-3 h-3 rotate-180 text-slate-400" />
                      <span>Forwarded</span>
                    </div>
                  )}

                  {/* Quoted Reply Preview inside bubble */}
                  {msg.replyTo && (
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        const el = document.getElementById(`msg-${msg.replyTo?.id}`);
                        if (el) {
                          el.scrollIntoView({ behavior: "smooth", block: "center" });
                          el.classList.add("ring-2", "ring-emerald-400", "animate-pulse");
                          setTimeout(() => el.classList.remove("ring-2", "ring-emerald-400", "animate-pulse"), 1500);
                        }
                      }}
                      className={`mb-2 p-2 rounded-xl text-left border-l-4 cursor-pointer transition select-none ${
                        isMe
                          ? activeWallpaper.isLight
                            ? "bg-emerald-100/70 border-emerald-600 text-slate-800"
                            : "bg-black/20 border-emerald-400 text-slate-100"
                          : activeWallpaper.isLight
                          ? "bg-slate-100 border-blue-500 text-slate-800"
                          : "bg-black/20 border-blue-400 text-slate-100"
                      }`}
                    >
                      <div className="flex items-center gap-1 text-[10px] font-black text-emerald-600 dark:text-emerald-400">
                        <CornerUpLeft className="w-3 h-3 shrink-0" />
                        <span className="truncate">{msg.replyTo.senderName}</span>
                      </div>
                      <p className="text-[11px] truncate opacity-85 mt-0.5 line-clamp-1">
                        {msg.replyTo.text}
                      </p>
                    </div>
                  )}

                  {/* Deleted for Everyone Banner */}
                  {msg.deletedForEveryone ? (
                    <div className="flex items-center gap-1.5 py-1 text-xs italic opacity-75 text-slate-500 dark:text-slate-400 select-none">
                      <AlertCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{isMe ? "🚫 You deleted this message" : "🚫 This message was deleted"}</span>
                    </div>
                  ) : (
                    <>
                      {/* ── SPECIAL RENDER: OFFICIAL SCHOOL WELCOME CARD ── */}
                      {(msg.attachmentType === "WELCOME" || msg.welcomeData) && (() => {
                        const enrichedWd = buildEnrichedWelcomeData(msg);
                        const isAcked = Boolean(enrichedWd.acknowledgedAt);
                        const isAckBusy = acknowledgingWelcomeMsgId === msg.id;
                        const ackDateStr = enrichedWd.acknowledgedAt
                          ? new Date(enrichedWd.acknowledgedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
                          : "";
                        const activatedDateStr = enrichedWd.qrIssuedAt
                          ? new Date(enrichedWd.qrIssuedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
                          : "";

                        return (
                          <div className="nst-isolated-modal space-y-2.5 pb-2 mb-2.5 p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-amber-950/90 via-slate-900 to-emerald-950/90 border border-amber-500/40 shadow-xl text-slate-100">
                            {/* Official Header */}
                            <div className="flex items-center justify-between gap-2 pb-2 border-b border-amber-500/30">
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center justify-center text-sm shadow-sm shrink-0">
                                  🎓
                                </div>
                                <div className="min-w-0">
                                  <span className="font-black text-xs uppercase tracking-wider block text-amber-300 truncate">
                                    Official Welcome &amp; ID Activation
                                  </span>
                                  <span className="text-[10px] text-emerald-300 block font-semibold truncate">
                                    {enrichedWd.schoolName}
                                  </span>
                                </div>
                              </div>
                              <span className="text-[10px] font-mono bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 px-2 py-0.5 rounded-lg font-bold uppercase shrink-0">
                                Active ID
                              </span>
                            </div>

                            {/* Student Info Box */}
                            <div className="p-2.5 rounded-xl bg-black/50 border border-white/15 space-y-1.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-black text-white text-sm flex items-center gap-1.5 truncate" style={{ color: "#ffffff" }}>
                                  <span className="truncate" style={{ color: "#ffffff" }}>{enrichedWd.studentName}</span>
                                  <span className="text-emerald-400 text-xs shrink-0">✅</span>
                                </span>
                                <span className="text-[10px] font-mono text-emerald-200 bg-emerald-950/90 border border-emerald-500/40 px-2 py-0.5 rounded-md font-bold shrink-0">
                                  {enrichedWd.className || "Class"}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-slate-200 font-mono pt-1 border-t border-white/10 tabular-nums" style={{ color: "#e2e8f0" }}>
                                <span>Adm No: <strong className="text-white" style={{ color: "#ffffff" }}>{enrichedWd.admissionNo}</strong></span>
                                <span>Roll No: <strong className="text-white" style={{ color: "#ffffff" }}>{enrichedWd.rollNo || "01"}</strong></span>
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-slate-300 font-mono pt-1 border-t border-white/10 tabular-nums">
                                <span>QR Token: <strong className="text-amber-300">{enrichedWd.verificationToken}</strong></span>
                                {activatedDateStr && <span>Activated: <strong className="text-emerald-300">{activatedDateStr}</strong></span>}
                              </div>
                            </div>

                            {/* Quick Highlights Badge */}
                            <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-100">
                              <div className="p-1.5 rounded-lg bg-emerald-950/80 border border-emerald-500/35 flex items-center gap-1.5">
                                <span>📚</span>
                                <span className="font-bold text-emerald-200">100% Free Notes</span>
                              </div>
                              <div className="p-1.5 rounded-lg bg-blue-950/80 border border-blue-500/35 flex items-center gap-1.5">
                                <span>⏱️</span>
                                <span className="font-bold text-blue-200">Live Attendance</span>
                              </div>
                            </div>

                            {/* Parent Acknowledgement Status / Action */}
                            {isAcked ? (
                              <div className="px-2.5 py-2 rounded-xl bg-emerald-950/80 border border-emerald-400/40 text-[11px] text-emerald-200 font-bold flex items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  <span>अभिभावक द्वारा पठित व स्वीकृत</span>
                                </span>
                                <span className="font-mono text-[10px] text-emerald-300 tabular-nums">{ackDateStr}</span>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isAckBusy}
                                onClick={async () => {
                                  setAcknowledgingWelcomeMsgId(msg.id);
                                  try {
                                    await acknowledgeSchoolWelcomeLetter({
                                      schoolId: enrichedWd.schoolId || school?.id || "",
                                      studentId: enrichedWd.studentId,
                                      messageId: msg.id,
                                      acknowledgedBy:
                                        currentUserRole === "ADMIN"
                                          ? `${currentUserName || "Admin"} (Admin)`
                                          : enrichedWd.fatherName
                                          ? `${enrichedWd.fatherName} (Parent)`
                                          : currentUserName || "Parent / Student",
                                      acknowledgedRole: currentUserRole === "ADMIN" ? "ADMIN" : "PARENT",
                                    });
                                    toast.success("✅ स्वागत पत्र स्वीकृति (Acknowledgement) दर्ज हो गई!");
                                  } catch {
                                    toast.error("स्वीकृति दर्ज करने में त्रुटि आई।");
                                  } finally {
                                    setAcknowledgingWelcomeMsgId(null);
                                  }
                                }}
                                className="w-full min-h-[38px] py-1.5 px-3 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/45 text-emerald-200 font-bold text-[11px] flex items-center justify-center gap-1.5 transition cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{isAckBusy ? "Recording..." : "अभिभावक स्वीकृति दर्ज करें (Acknowledge)"}</span>
                              </button>
                            )}

                            {/* Action Buttons: View Welcome Card & ID Card */}
                            <div className="space-y-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedWelcomeData(enrichedWd)}
                                className="w-full min-h-[42px] py-2 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md transition cursor-pointer active:scale-95"
                              >
                                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                                <span>स्वागत पत्र, QR व हिस्ट्री देखें</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => openWelcomeStudentIdCard(enrichedWd)}
                                className="w-full min-h-[38px] py-1.5 px-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/15 text-slate-100 font-bold text-[11px] flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                              >
                                <UserCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                                <span>ID Card देखें / Print</span>
                              </button>
                            </div>
                          </div>
                        );
                      })()}

                      {/* ── SPECIAL RENDER: OFFICIAL SCHOOL BIRTHDAY CARD ── */}
                      {(msg.attachmentType === "BIRTHDAY" || msg.birthdayData) && (
                        <div className="nst-isolated-modal space-y-2.5 pb-2 mb-2.5 p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-rose-950/90 via-slate-900 to-amber-950/90 border border-amber-500/50 shadow-xl text-slate-100">
                          {/* Header */}
                          <div className="flex items-center justify-between pb-2 border-b border-rose-500/30">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center text-sm shadow-sm shrink-0">
                                🎂
                              </div>
                              <div className="min-w-0">
                                <span className="font-black text-xs uppercase tracking-wider block text-amber-300 truncate">
                                  Official Birthday Greetings
                                </span>
                                <span className="text-[10px] text-rose-300 block font-semibold truncate">
                                  {msg.birthdayData?.schoolName || school?.name || "Official School Desk"}
                                </span>
                              </div>
                            </div>
                            <span className="text-[10px] font-mono bg-rose-500/20 text-rose-200 border border-rose-500/30 px-2 py-0.5 rounded-lg font-bold uppercase shrink-0">
                              Birthday VIP 🎉
                            </span>
                          </div>

                          {/* Student Info Box */}
                          <div className="p-2.5 rounded-xl bg-black/50 border border-white/15 space-y-1.5 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-black text-white text-sm flex items-center gap-1.5 truncate">
                                <span>{msg.birthdayData?.studentName || msg.studentName || "Student"}</span>
                                <span className="text-amber-400 text-xs">👑</span>
                              </span>
                              <span className="text-[10px] font-mono text-rose-200 bg-rose-950/90 border border-rose-500/40 px-2 py-0.5 rounded font-bold shrink-0">
                                {msg.birthdayData?.className || "Class 10"}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-200 font-mono pt-1 border-t border-white/10">
                              <span>Adm No: <strong className="text-white">{msg.birthdayData?.admissionNo || "ADM-001"}</strong></span>
                              <span>DOB: <strong className="text-amber-300">{msg.birthdayData?.dateOfBirth || "Today"}</strong></span>
                            </div>
                          </div>

                          {/* Principal Blessing Quote */}
                          <div className="p-2 rounded-xl bg-rose-950/50 border border-rose-500/25 text-[11px] text-slate-200 italic leading-snug">
                            "विद्यालय परिवार की ओर से जन्मदिवस पर असीम स्नेह व मंगलकामनाएं। आपका भविष्य ज्ञान, उत्तम स्वास्थ्य और सफलता से जगमगाए!"
                          </div>

                          {/* Action Button: View Full Birthday Card */}
                          <button
                            type="button"
                            onClick={() => {
                              const bd: NstaBirthdayData = msg.birthdayData || {
                                studentId: msg.studentId || "std",
                                studentName: msg.studentName || "Student",
                                admissionNo: "ADM-001",
                                rollNo: "01",
                                className: "Class 10",
                                schoolName: school?.name || "Official School Desk",
                                dateOfBirth: "Today",
                                wishedYear: new Date().getFullYear(),
                                issuedAt: msg.createdAt,
                              };
                              setSelectedBirthdayData(bd);
                            }}
                            className="w-full min-h-[42px] py-2 px-3 rounded-xl bg-gradient-to-r from-rose-600 via-rose-500 to-amber-600 hover:opacity-95 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md shadow-rose-950/40 transition cursor-pointer active:scale-95"
                          >
                            <span>🎉 जन्मदिन शुभकामना पत्र देखें (Birthday Greetings)</span>
                          </button>
                        </div>
                      )}

                      {/* ── SPECIAL RENDER: AUTOMATED A6 FEE SLIP OR RECEIPT CARD ── */}
                      {isFeeSlip && msg.feeSlip && (
                        <div className="space-y-2.5 pb-1">
                          {/* Official Document Banner */}
                          <div className="flex items-center justify-between pb-2 border-b border-white/10">
                            <div className="flex items-center gap-2">
                              <div
                                className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                                  isReceipt
                                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                    : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                }`}
                              >
                                <FileText className="w-4 h-4" />
                              </div>
                              <div>
                                <span className="font-black text-xs uppercase tracking-wider block text-white">
                                  {isReceipt ? "Official Fee Receipt" : "Official A6 Fee Demand Slip"}
                                </span>
                                <span className="text-[9px] text-slate-400 block font-mono">
                                  {isReceipt ? "Paid Receipt • 80mm POS Slip" : "A6 Size Document • 105×148.5mm"}
                                </span>
                              </div>
                            </div>
                            <span className="text-[10px] font-mono bg-white/10 px-2 py-0.5 rounded-full font-bold text-slate-200">
                              {msg.feeSlip.monthLabel || msg.feeSlip.month}
                            </span>
                          </div>

                          {/* Student Identity Badge */}
                          <div className="px-2.5 py-1.5 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between text-[11px] text-slate-200">
                            <span className="font-bold flex items-center gap-1.5 truncate max-w-[180px]">
                              <span className="text-amber-400">👤</span>
                              <span>{msg.studentName || msg.feeSlip.studentName || "Student"}</span>
                            </span>
                            <span className="text-[10px] font-mono font-bold text-slate-300 bg-white/10 px-2 py-0.5 rounded-md">
                              {msg.feeSlip.className ? msg.feeSlip.className : ""}
                              {msg.feeSlip.rollNo ? ` • Roll: ${msg.feeSlip.rollNo}` : ""}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs py-0.5">
                            <div className="p-2 rounded-xl bg-black/25">
                              <p className="text-[10px] text-slate-300 uppercase font-bold">
                                {isReceipt ? "Amount Received" : "Balance Due"}
                              </p>
                              <p
                                className={`text-base font-black tabular-nums ${
                                  isReceipt ? "text-emerald-400" : "text-amber-400"
                                }`}
                              >
                                ₹{((isReceipt ? msg.feeSlip.amount : msg.feeSlip.balanceDue) || 0).toLocaleString("en-IN")}
                              </p>
                            </div>
                            <div className="p-2 rounded-xl bg-black/25">
                              <p className="text-[10px] text-slate-300 uppercase font-bold">
                                {isReceipt ? "Receipt No" : "Due Date"}
                              </p>
                              <p className="text-xs font-mono font-bold text-white mt-1">
                                {isReceipt ? msg.feeSlip.receiptNo || "Auto-Gen" : msg.feeSlip.dueDate || "10 तारीख तक"}
                              </p>
                            </div>
                          </div>

                          {/* Date-Limited Multi-Tier Discount Slabs Callout */}
                          {!isReceipt &&
                            (() => {
                              const slipSlabs =
                                Array.isArray(msg.feeSlip.discountSlabs) && msg.feeSlip.discountSlabs.length > 0
                                  ? [...msg.feeSlip.discountSlabs].sort((a, b) => a.uptoDay - b.uptoDay)
                                  : getSchoolFeeDiscountSlabs(school?.id, school);
                              if (!slipSlabs || slipSlabs.length === 0) return null;
                              const todayNum = new Date().getDate();
                              const curFeeBase = Number(
                                msg.feeSlip.monthlyAmount || msg.feeSlip.amount || msg.feeSlip.balanceDue || 0
                              );
                              const totalDueAmt = Number(msg.feeSlip.balanceDue || 0);
                              const activeMatched = slipSlabs.find((s) => todayNum <= s.uptoDay) || null;
                              return (
                                <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-[11px] space-y-1.5">
                                  <div className="flex items-center justify-between font-black text-emerald-300">
                                    <span className="flex items-center gap-1">
                                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                                      तारीख के अनुसार छूट ऑफर
                                    </span>
                                    {activeMatched ? (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/30 text-emerald-200 text-[9px] font-black">
                                        ACTIVE TODAY
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded bg-rose-500/30 text-rose-200 text-[9px] font-black">
                                        तिथि समाप्त
                                      </span>
                                    )}
                                  </div>
                                  <div className="space-y-1">
                                    {slipSlabs.map((slab) => {
                                      const discAmt = computeSlabDiscountAmount(slab, curFeeBase);
                                      const netOnSlab = Math.max(0, totalDueAmt - discAmt);
                                      const isExpired = todayNum > slab.uptoDay;
                                      const isCurrent = activeMatched?.id === slab.id && activeMatched?.uptoDay === slab.uptoDay;
                                      const valTxt =
                                        slab.discountType === "fixed"
                                          ? `₹${slab.discountValue} OFF`
                                          : `${slab.discountValue}% OFF`;
                                      return (
                                        <div
                                          key={slab.id || slab.uptoDay}
                                          className={`flex items-center justify-between text-[10px] px-2 py-1 rounded-lg ${
                                            isCurrent
                                              ? "bg-emerald-500/25 border border-emerald-400/50 text-white font-bold"
                                              : isExpired
                                              ? "bg-black/20 text-slate-400 line-through opacity-70"
                                              : "bg-black/20 text-slate-200"
                                          }`}
                                        >
                                          <span>
                                            📅 {slab.uptoDay} तारीख तक ({valTxt})
                                          </span>
                                          <span className="font-mono font-black">
                                            देय: ₹{netOnSlab.toLocaleString("en-IN")}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                  <p className="text-[9px] text-amber-300/95 leading-tight font-medium">
                                    {activeMatched
                                      ? `* तय तिथि के भीतर जमा करने पर ही छूट मिलेगी, अन्यथा स्लिप की पूरी राशि ₹${totalDueAmt.toLocaleString("en-IN")} देय होगी।`
                                      : `⚠️ छूट की अंतिम तिथि समाप्त हो चुकी है — अब स्लिप की पूरी राशि ₹${totalDueAmt.toLocaleString("en-IN")} देय है।`}
                                  </p>
                                </div>
                              );
                            })()}

                          {/* Action buttons on Slip card: View PDF + WhatsApp Pay */}
                          <div className="flex items-center gap-2 pt-1 flex-wrap">
                            {!isReceipt && (
                              <button
                                type="button"
                                onClick={() => handleOpenA6Slip(msg.feeSlip, msg.studentId, msg.studentName)}
                                className="flex-1 min-w-[130px] py-2 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md shadow-amber-900/30 transition cursor-pointer active:scale-95"
                                title="Asli A6 Fee Demand Slip PDF dekhein aur download karein"
                              >
                                <FileText className="w-3.5 h-3.5 text-slate-950" />
                                <span>📄 View A6 PDF Slip</span>
                              </button>
                            )}
                            {!isReceipt && onOpenWhatsAppPay && (
                              <button
                                type="button"
                                onClick={() => onOpenWhatsAppPay(msg.feeSlip)}
                                className="flex-1 min-w-[120px] py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-md shadow-emerald-900/30 transition cursor-pointer active:scale-95"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                <span>WhatsApp Pay</span>
                              </button>
                            )}
                            {isReceipt && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (onOpenFeeReceipt) {
                                    onOpenFeeReceipt(msg.feeSlip);
                                  } else {
                                    handleOpenA6Slip(msg.feeSlip, msg.studentId, msg.studentName);
                                  }
                                }}
                                className="flex-1 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-md shadow-blue-900/30 transition cursor-pointer active:scale-95"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>View Official Receipt</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* ── ATTACHMENT: PHOTO / IMAGE ── */}
                      {msg.attachmentType === "IMAGE" && msg.attachmentUrl && (
                        <div className="mb-2 relative group rounded-xl overflow-hidden border border-black/15 bg-black/10">
                          {failedMediaIds[msg.id] ? (
                            <div className="p-3 flex items-center justify-between gap-2 bg-slate-900/70 text-white rounded-xl min-w-[210px]">
                              <div className="flex items-center gap-2 min-w-0">
                                <ImageIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                                <span className="text-[11px] font-bold truncate">Photo load nahi hui</span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setFailedMediaIds((prev) => ({ ...prev, [msg.id]: false }))}
                                  className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[10px] font-black cursor-pointer"
                                >
                                  Retry
                                </button>
                                <a
                                  href={resolveTelegramUrl(msg.attachmentUrl)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10px] font-bold"
                                >
                                  Open
                                </a>
                              </div>
                            </div>
                          ) : (
                            <>
                              <img
                                src={resolveTelegramUrl(msg.attachmentUrl)}
                                alt={msg.text || "Shared photo"}
                                className="w-full max-h-72 object-cover rounded-xl cursor-pointer hover:opacity-95 transition"
                                onClick={() =>
                                  setFullscreenMedia({ type: "IMAGE", url: resolveTelegramUrl(msg.attachmentUrl!), title: msg.text })
                                }
                                onError={(e) =>
                                  handleTelegramImageError(e.currentTarget, msg.attachmentUrl, () =>
                                    setFailedMediaIds((prev) => ({ ...prev, [msg.id]: true }))
                                  )
                                }
                                loading="lazy"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setFullscreenMedia({ type: "IMAGE", url: resolveTelegramUrl(msg.attachmentUrl!), title: msg.text })
                                }
                                className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 hover:bg-black/85 text-white backdrop-blur-xs transition cursor-pointer"
                                title="Badi screen me dekhein"
                              >
                                <Maximize2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      )}

                      {/* ── ATTACHMENT: VIDEO ── */}
                      {msg.attachmentType === "VIDEO" && msg.attachmentUrl && (
                        <div className="mb-2 relative rounded-xl overflow-hidden border border-black/15 bg-black">
                          <video
                            src={resolveTelegramUrl(msg.attachmentUrl)}
                            controls
                            playsInline
                            preload="metadata"
                            className="w-full max-h-72 rounded-xl object-contain bg-black"
                          />
                        </div>
                      )}

                      {/* ── ATTACHMENT: VOICE NOTE (AUDIO) ── */}
                      {msg.attachmentType === "AUDIO" && msg.attachmentUrl && (
                        <div className="mb-2">
                          <AudioBubblePlayer
                            url={resolveTelegramUrl(msg.attachmentUrl)}
                            duration={msg.audioDuration}
                            isMe={isMe}
                          />
                        </div>
                      )}

                      {/* ── ATTACHMENT: DOCUMENT / PDF / ZIP / HTML / FILE ── */}
                      {(msg.attachmentType === "PDF" ||
                        msg.attachmentType === "ZIP" ||
                        msg.attachmentType === "FILE" ||
                        msg.attachmentType === "DOCUMENT") &&
                        msg.attachmentUrl && (
                          <div
                            className={`p-3 rounded-2xl flex items-center gap-3 border ${
                              isMe
                                ? activeWallpaper.isLight
                                  ? "bg-emerald-900/15 border-emerald-600/30 text-slate-800"
                                  : "bg-black/30 border-emerald-500/30 text-white"
                                : activeWallpaper.isLight
                                ? "bg-slate-100 border-slate-300 text-slate-800"
                                : "bg-black/30 border-white/15 text-white"
                            } min-w-[210px] sm:min-w-[260px] max-w-sm mb-2`}
                          >
                            <div
                              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
                                msg.attachmentType === "PDF" || msg.fileName?.endsWith(".pdf")
                                  ? "bg-rose-500/20 text-rose-500 border border-rose-500/30"
                                  : msg.attachmentType === "ZIP" || msg.fileName?.match(/\.(zip|rar|7z|tar|gz)$/i)
                                  ? "bg-purple-500/20 text-purple-400 border border-purple-500/30"
                                  : msg.fileName?.match(/\.(html|htm|json|js|ts)$/i)
                                  ? "bg-amber-500/20 text-amber-500 border border-amber-500/30"
                                  : "bg-sky-500/20 text-sky-400 border border-sky-500/30"
                              }`}
                            >
                              {msg.attachmentType === "PDF" || msg.fileName?.endsWith(".pdf") ? (
                                <FileText className="w-5 h-5" />
                              ) : msg.attachmentType === "ZIP" || msg.fileName?.match(/\.(zip|rar|7z|tar|gz)$/i) ? (
                                <FileArchive className="w-5 h-5" />
                              ) : msg.fileName?.match(/\.(html|htm|json|js|ts)$/i) ? (
                                <FileCode className="w-5 h-5" />
                              ) : (
                                <FileGenericIcon className="w-5 h-5" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold truncate line-clamp-1" title={msg.fileName || msg.text}>
                                {msg.fileName || msg.text || "Document"}
                              </p>
                              <p className="text-[10px] opacity-75 font-mono mt-0.5">
                                {msg.fileSize
                                  ? msg.fileSize > 1024 * 1024
                                    ? `${(msg.fileSize / (1024 * 1024)).toFixed(1)} MB`
                                    : `${Math.round(msg.fileSize / 1024)} KB`
                                  : "Document"} • {
                                  msg.fileName?.split(".").pop()?.toUpperCase() || msg.attachmentType
                                }
                              </p>
                            </div>
                            <a
                              href={resolveTelegramUrl(msg.attachmentUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={msg.fileName}
                              className="w-9 h-9 rounded-xl bg-black/15 hover:bg-black/30 text-current flex items-center justify-center shrink-0 transition cursor-pointer"
                              title="Download / Open Karein"
                            >
                              <Download className="w-4 h-4" />
                            </a>
                          </div>
                        )}

                      {/* ── ATTACHMENT: CONTACT CARD ── */}
                      {msg.attachmentType === "CONTACT" && msg.contactData && (
                        <div
                          className={`p-3 rounded-2xl border ${
                            isMe
                              ? activeWallpaper.isLight
                                ? "bg-emerald-900/15 border-emerald-600/30 text-slate-900"
                                : "bg-black/35 border-emerald-500/30 text-white"
                              : activeWallpaper.isLight
                              ? "bg-slate-100 border-slate-300 text-slate-900"
                              : "bg-black/35 border-white/15 text-white"
                          } min-w-[220px] sm:min-w-[270px] max-w-sm mb-2 space-y-2.5`}
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="w-11 h-11 rounded-2xl bg-sky-500/20 text-sky-400 border border-sky-500/30 flex items-center justify-center font-black text-sm shrink-0">
                              {msg.contactData.avatarUrl ? (
                                <img
                                  src={msg.contactData.avatarUrl}
                                  alt={msg.contactData.name}
                                  className="w-full h-full object-cover rounded-2xl"
                                />
                              ) : (
                                <ContactIcon className="w-5 h-5" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-black truncate">{msg.contactData.name}</p>
                              <p className="text-[10px] opacity-75 truncate font-medium">
                                {msg.contactData.designation || msg.contactData.role || "Faculty / Staff"}
                              </p>
                              {msg.contactData.phone && (
                                <p className="text-[10px] font-mono opacity-85 mt-0.5">
                                  {msg.contactData.phone}
                                </p>
                              )}
                            </div>
                          </div>
                          {msg.contactData.phone && (
                            <a
                              href={`tel:${msg.contactData.phone.replace(/[^0-9+]/g, "")}`}
                              className="w-full py-1.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-sm active:scale-95"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>Call Contact</span>
                            </a>
                          )}
                        </div>
                      )}

                      {/* ── ATTACHMENT: LOCATION CARD ── */}
                      {msg.attachmentType === "LOCATION" && msg.locationData && (
                        <div
                          className={`p-3 rounded-2xl border ${
                            isMe
                              ? activeWallpaper.isLight
                                ? "bg-emerald-900/15 border-emerald-600/30 text-slate-900"
                                : "bg-black/35 border-emerald-500/30 text-white"
                              : activeWallpaper.isLight
                              ? "bg-slate-100 border-slate-300 text-slate-900"
                              : "bg-black/35 border-white/15 text-white"
                          } min-w-[220px] sm:min-w-[270px] max-w-sm mb-2 space-y-2`}
                        >
                          <div className="flex items-start gap-2.5">
                            <div className="w-10 h-10 rounded-2xl bg-rose-500/20 text-rose-500 border border-rose-500/30 flex items-center justify-center shrink-0">
                              <MapPin className="w-5 h-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-black truncate">{msg.locationData.name || "Shared Location"}</p>
                              <p className="text-[10px] opacity-80 line-clamp-2 leading-tight mt-0.5">
                                {msg.locationData.address || "GPS Coordinates"}
                              </p>
                              <span className="text-[9px] font-mono opacity-60 block mt-0.5">
                                {msg.locationData.latitude.toFixed(4)}, {msg.locationData.longitude.toFixed(4)}
                              </span>
                            </div>
                          </div>
                          <a
                            href={`https://www.google.com/maps?q=${msg.locationData.latitude},${msg.locationData.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-sm active:scale-95"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            <span>Open in Google Maps</span>
                          </a>
                        </div>
                      )}

                      {/* ── ATTACHMENT: CALL LOG CARD ── */}
                      {msg.attachmentType === "CALL" && msg.callData && (
                        <div
                          className={`p-3 rounded-2xl border ${
                            isMe
                              ? activeWallpaper.isLight
                                ? "bg-emerald-900/15 border-emerald-600/30 text-slate-900"
                                : "bg-black/35 border-emerald-500/30 text-white"
                              : activeWallpaper.isLight
                              ? "bg-slate-100 border-slate-300 text-slate-900"
                              : "bg-black/35 border-white/15 text-white"
                          } min-w-[210px] sm:min-w-[250px] max-w-xs mb-1.5 flex items-center justify-between gap-3`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                                msg.callData.status === "missed" || msg.callData.status === "rejected"
                                  ? "bg-rose-500/20 text-rose-400 border-rose-500/30"
                                  : "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                              }`}
                            >
                              {msg.callData.status === "missed" || msg.callData.status === "rejected" ? (
                                <PhoneMissed className="w-5 h-5" />
                              ) : msg.callData.callType === "video" ? (
                                <Video className="w-5 h-5" />
                              ) : (
                                <PhoneCall className="w-5 h-5" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold truncate">
                                {msg.callData.mode === "group"
                                  ? "Class Group Call"
                                  : msg.callData.callType === "video"
                                  ? "Video Call"
                                  : "Voice Call"}
                              </p>
                              <p className="text-[11px] opacity-80 font-mono tabular-nums truncate">
                                {msg.callData.status === "missed"
                                  ? "Missed Call"
                                  : msg.callData.status === "rejected"
                                  ? "Declined"
                                  : msg.callData.durationSec
                                  ? `${Math.floor(msg.callData.durationSec / 60)}:${String(msg.callData.durationSec % 60).padStart(2, "0")}`
                                  : "Ended"}
                              </p>
                            </div>
                          </div>
                          {canStartHeaderCall && canUseEliteCalls && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleLaunchThreadCall(msg.callData!.callType);
                              }}
                              className="min-h-[36px] min-w-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shrink-0 cursor-pointer transition active:scale-95"
                              title="Call Again"
                            >
                              {msg.callData.callType === "video" ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                            </button>
                          )}
                        </div>
                      )}

                      {/* Normal text */}
                      {msg.text && msg.attachmentType !== "CALL" && (
                        <p className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed break-words font-medium">
                          {msg.text}
                        </p>
                      )}
                    </>
                  )}

                  {/* Timestamp & Status Checkmarks & 1-Tap Voice Button */}
                  <div
                    className={`flex items-center justify-end gap-1.5 mt-1 text-[10px] select-none ${
                      isFeeSlip
                        ? "text-slate-400"
                        : isMe
                        ? activeWallpaper.isLight
                          ? "text-emerald-800/80"
                          : "text-slate-300"
                        : activeWallpaper.isLight
                        ? "text-slate-500"
                        : "text-slate-400"
                    }`}
                  >
                    {/* 1-Tap Voice Readout Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const callSpokenText =
                          msg.attachmentType === "CALL" && msg.callData
                            ? `${
                                msg.callData.mode === "group"
                                  ? "क्लास ग्रुप कॉल"
                                  : msg.callData.callType === "video"
                                  ? "वीडियो कॉल"
                                  : "वॉइस कॉल"
                              }, ${
                                msg.callData.status === "missed"
                                  ? "मिस्ड कॉल"
                                  : msg.callData.status === "rejected"
                                  ? "कॉल अस्वीकार की गई"
                                  : msg.callData.durationSec
                                  ? `${msg.callData.durationSec} सेकंड बात हुई`
                                  : "कॉल समाप्त हुई"
                              }`
                            : "";
                        if (msg.feeSlip) {
                          const isReceiptMsg = msg.feeSlip.type === "FEE_RECEIPT";
                          const slipAmt = Number(
                            (isReceiptMsg ? msg.feeSlip.amount : msg.feeSlip.balanceDue) ||
                              msg.feeSlip.amount ||
                              0
                          );
                          const rawFeeBody = `${
                            msg.feeSlip.monthLabel ? `${msg.feeSlip.monthLabel} की ` : ""
                          }${isReceiptMsg ? "फीस रसीद" : "फीस स्लिप"}${
                            slipAmt > 0 ? `, राशि ${slipAmt.toLocaleString("en-IN")} रुपये` : ""
                          } प्राप्त हुई है।`;
                          const safeFee = formatPrivacySafeFeeNotification({
                            type: isReceiptMsg ? "FEE_RECEIPT" : "MONTHLY_FEE",
                            title: msg.senderName || "स्कूल फीस",
                            body: rawFeeBody,
                            monthLabel: msg.feeSlip.monthLabel,
                            dueDate: msg.feeSlip.dueDate,
                            slipType: msg.feeSlip.type,
                            audience: currentUserRole === "STUDENT" ? "PARENT" : "STAFF",
                          });
                          speakNotification(safeFee.title, safeFee.body, { force: true });
                          return;
                        }
                        const speakText =
                          callSpokenText ||
                          msg.text ||
                          "नया संदेश";
                        speakNotification(msg.senderName || "संदेश", speakText, { force: true });
                      }}
                      className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded hover:bg-black/20 text-slate-400 hover:text-emerald-400 transition cursor-pointer"
                      title="बोलकर सुनें (Listen in voice)"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span className="text-[9px]">सुनें</span>
                    </button>

                    <span>
                      {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>

                    {/* WhatsApp-Style Delivery & Seen Ticks for Sender */}
                    {isMe && (
                      <span
                        className="inline-flex items-center ml-0.5"
                        title={
                          isRead
                            ? "Seen / Read by recipient (2 Blue Ticks)"
                            : isDelivered
                            ? "Delivered to device (2 Gray Ticks)"
                            : "Sent to server (1 Gray Tick)"
                        }
                      >
                        {isRead ? (
                          // Double Blue Tick (Seen / Read)
                          <CheckCheck className="w-3.5 h-3.5 text-sky-400 drop-shadow-xs" />
                        ) : isDelivered ? (
                          // Double Gray Tick (Delivered)
                          <CheckCheck
                            className={`w-3.5 h-3.5 ${
                              activeWallpaper.isLight ? "text-slate-400" : "text-slate-400/80"
                            }`}
                          />
                        ) : (
                          // Single Gray Tick (Sent)
                          <Check
                            className={`w-3.5 h-3.5 ${
                              activeWallpaper.isLight ? "text-slate-400" : "text-slate-400/80"
                            }`}
                          />
                        )}
                      </span>
                    )}
                  </div>

                  {/* Reaction Badges on Bubble Bottom */}
                  {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setReactionDetailsMsg(msg);
                      }}
                      className={`absolute -bottom-2.5 z-20 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-900/95 border border-slate-700/80 text-[11px] shadow-md cursor-pointer hover:scale-105 transition-transform ${
                        isMe ? "right-2" : "left-2"
                      }`}
                      title="Reactions dekhein"
                    >
                      {Object.entries(msg.reactions).map(([emoji, users]) => {
                        const count = Array.isArray(users) ? users.length : 0;
                        if (count === 0) return null;
                        return (
                          <span key={emoji} className="inline-flex items-center gap-0.5">
                            <span>{emoji}</span>
                            {count > 1 && (
                              <span className="text-[9px] font-bold text-slate-300 font-mono">{count}</span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Floating Jump to Bottom Button when scrolling up */}
        {showScrollBottomBtn && (
          <div className="sticky bottom-2 flex justify-center z-30 pointer-events-none">
            <button
              type="button"
              onClick={() => {
                isUserScrolledUpRef.current = false;
                setShowScrollBottomBtn(false);
                scrollToBottom("smooth", true);
              }}
              className="pointer-events-auto flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900/95 hover:bg-slate-800 text-emerald-400 border border-slate-700 shadow-2xl backdrop-blur-md text-xs font-bold transition transform active:scale-95 cursor-pointer animate-in fade-in zoom-in-95"
              title="Niche jayein (Jump to latest message)"
            >
              <ChevronDown className="w-4 h-4 text-emerald-400 animate-bounce" />
              <span className="text-white text-[11px] font-semibold">Niche jayein / Jump to latest</span>
            </button>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>
      </div>
      )}

      {/* ── BOTTOM INPUT / ACTION BAR (Hidden on Teachers Roster view until a teacher is tapped) ── */}
      {!isTeacherDirectoryView && (
      <div className="bg-slate-900 border-t border-slate-800 p-2.5 sm:p-3 shrink-0 z-20">
        {/* 1. Student Read-Only Lock in Class Group or School Desk */}
        {currentUserRole === "STUDENT" && (activeTab === "class" || activeTab === "school") ? (
          <div className="flex items-center justify-center gap-2 p-2.5 rounded-2xl bg-slate-950/80 border border-slate-800 text-slate-400 text-xs">
            <Lock className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              {activeTab === "class"
                ? "Keval Teachers aur School Admin hi is Class Group me message bhej sakte hain."
                : "Keval School Admin hi is School Desk par official circular, fee slips aur receipts bhej sakte hain."}
            </span>
          </div>
        ) : activeTab === "school" && currentUserRole !== "ADMIN" ? (
          <div className="flex items-center justify-center gap-2 p-2.5 rounded-2xl bg-slate-950/80 border border-slate-800 text-slate-400 text-xs">
            <Lock className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              Keval School Admin hi is School Desk par official sandesh bhej sakte hain.
            </span>
          </div>
        ) : activeTab === "friend" && currentUserRole === "STUDENT" && !friendChatEnabled ? (
          <div className="flex items-center justify-center gap-2 p-2.5 rounded-2xl bg-slate-950/80 border border-rose-500/30 text-rose-300 text-xs">
            <Lock className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              School Admin ne abhi Classmate Chat &amp; Call temporarily band kar rakha hai.
            </span>
          </div>
        ) : (
          /* 3. Standard Interactive WhatsApp Input */
          <form onSubmit={handleSendMessage} className="space-y-1.5">
            {activeTab === "teacher" && (
              <div className="flex items-center justify-between text-[11px] text-purple-300 px-1 font-semibold">
                <span>
                  {currentUserRole === "TEACHER"
                    ? `Chat with ${activeStudent?.name || "Student"}:`
                    : `Doubt Session with ${activeTeacher?.name || "Teacher"}:`}
                </span>
                <span className="font-mono bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/30 text-emerald-300">
                  Unlimited Messages
                </span>
              </div>
            )}

            {activeTab === "friend" && (
              <div className="flex items-center justify-between text-[11px] px-1 font-semibold">
                <span className={currentUserRole === "ADMIN" ? "text-amber-300" : "text-cyan-300"}>
                  {currentUserRole === "ADMIN"
                    ? `👁️ Monitoring ${activeMonitorPairInfo?.title || "Students"} · Notice Mode`
                    : `Friend: ${activeFriend?.name || "Classmate"} · Voice & Video Ready`}
                </span>
                <span className="font-mono bg-amber-500/15 px-2 py-0.5 rounded-full border border-amber-500/30 text-amber-300">
                  Admin Monitored
                </span>
              </div>
            )}

            {/* Quoted Reply Banner above input */}
            {replyingToMessage && (
              <div className="p-2.5 rounded-2xl bg-slate-950 border-l-4 border-emerald-500 border-r border-t border-b border-slate-800 flex items-center justify-between gap-2 animate-in fade-in slide-in-from-bottom-2 shadow-md">
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-black text-emerald-400 flex items-center gap-1">
                    <CornerUpLeft className="w-3.5 h-3.5" />
                    <span>Replying to {replyingToMessage.senderName}</span>
                  </p>
                  <p className="text-xs text-slate-300 truncate line-clamp-1 mt-0.5 font-medium">
                    {replyingToMessage.text ||
                      (replyingToMessage.attachmentType ? `[${replyingToMessage.attachmentType}]` : "Message")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingToMessage(null)}
                  className="p-1 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white shrink-0 cursor-pointer"
                  title="Cancel reply"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 sm:gap-2">
              {/* Single Attachment Menu Button & Popup */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAttachmentMenu((prev) => !prev)}
                  disabled={isSending || isUploadingMedia || isRecordingVoice}
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-2xl transition cursor-pointer active:scale-95 border flex items-center justify-center shrink-0 disabled:opacity-40 ${
                    showAttachmentMenu
                      ? "bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-900/40 rotate-45 transition-transform"
                      : "bg-slate-800 hover:bg-slate-700 text-emerald-400 hover:text-emerald-300 border-slate-750"
                  }`}
                  title="Attachment Menu (Image, Video, PDF, ZIP, HTML, Files)"
                >
                  <Plus className="w-5 h-5 transition-transform" />
                </button>

                {/* WhatsApp Style Attachment Popup Menu */}
                {showAttachmentMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setShowAttachmentMenu(false)}
                    />
                    <div className="absolute bottom-12 left-0 z-40 bg-slate-900/95 border border-slate-750 backdrop-blur-md rounded-3xl p-3 shadow-2xl w-64 sm:w-72 space-y-2 animate-in fade-in zoom-in-95 slide-in-from-bottom-3">
                      <div className="px-1.5 py-0.5 flex items-center justify-between border-b border-white/10 pb-1.5">
                        <span className="text-[11px] font-black text-slate-300 uppercase tracking-wider">
                          Attach Media &amp; Files
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAttachmentMenu(false)}
                          className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-2">
                        {/* 1. Photo / Image */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowAttachmentMenu(false);
                            imageInputRef.current?.click();
                          }}
                          className="flex flex-col items-center gap-1.5 p-2 rounded-2xl hover:bg-white/5 transition cursor-pointer group active:scale-95"
                        >
                          <div className="w-11 h-11 rounded-2xl bg-purple-500/20 group-hover:bg-purple-500/30 text-purple-400 border border-purple-500/30 flex items-center justify-center shadow-sm">
                            <ImageIcon className="w-5 h-5" />
                          </div>
                          <span className="text-[10px] font-bold text-slate-200">Image</span>
                        </button>

                        {/* 2. Video */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowAttachmentMenu(false);
                            videoInputRef.current?.click();
                          }}
                          className="flex flex-col items-center gap-1.5 p-2 rounded-2xl hover:bg-white/5 transition cursor-pointer group active:scale-95"
                        >
                          <div className="w-11 h-11 rounded-2xl bg-rose-500/20 group-hover:bg-rose-500/30 text-rose-400 border border-rose-500/30 flex items-center justify-center shadow-sm">
                            <Film className="w-5 h-5" />
                          </div>
                          <span className="text-[10px] font-bold text-slate-200">Video</span>
                        </button>

                        {/* 3. In-App Camera */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowAttachmentMenu(false);
                            startInAppCamera();
                          }}
                          className="flex flex-col items-center gap-1.5 p-2 rounded-2xl hover:bg-white/5 transition cursor-pointer group active:scale-95"
                        >
                          <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 group-hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shadow-sm">
                            <Camera className="w-5 h-5" />
                          </div>
                          <span className="text-[10px] font-bold text-slate-200">Camera</span>
                        </button>

                        {/* 4. Document */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowAttachmentMenu(false);
                            docInputRef.current?.click();
                          }}
                          className="flex flex-col items-center gap-1.5 p-2 rounded-2xl hover:bg-white/5 transition cursor-pointer group active:scale-95"
                        >
                          <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 group-hover:bg-indigo-500/30 text-indigo-400 border border-indigo-500/30 flex items-center justify-center shadow-sm">
                            <FileText className="w-5 h-5" />
                          </div>
                          <span className="text-[10px] font-bold text-slate-200">Document</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Hidden File Pickers */}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageSelected}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/ogg,video/quicktime,video/*"
                className="hidden"
                onChange={handleVideoSelected}
              />
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.txt,.xls,.xlsx,.ppt,.pptx,application/pdf"
                className="hidden"
                onChange={(e) => handleDocumentSelected(e, "PDF")}
              />
              <input
                ref={archiveInputRef}
                type="file"
                accept=".zip,.rar,.7z,.tar,.gz,application/zip,application/x-zip-compressed"
                className="hidden"
                onChange={(e) => handleDocumentSelected(e, "ZIP")}
              />
              <input
                ref={htmlInputRef}
                type="file"
                accept=".html,.htm,.json,.xml,.js,.ts,text/html"
                className="hidden"
                onChange={(e) => handleDocumentSelected(e, "FILE")}
              />
              <input
                ref={anyFileInputRef}
                type="file"
                accept="*/*"
                className="hidden"
                onChange={(e) => handleDocumentSelected(e, "DOCUMENT")}
              />

              {/* Input Area: Live Voice Recording Studio OR Audio Review OR Text Input */}
              {isRecordingVoice ? (
                <div className="flex-1 flex items-center justify-between gap-1.5 sm:gap-3 px-3 py-2 rounded-2xl bg-slate-900 border border-rose-500/50 animate-in fade-in slide-in-from-bottom-1 min-w-0 shadow-lg shadow-rose-950/20">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping shrink-0" />
                    <span className="text-xs font-mono font-black text-rose-400 shrink-0">
                      🔴 {Math.floor(recordingDuration / 60)}:{String(recordingDuration % 60).padStart(2, "0")}
                    </span>
                    {/* Dynamic Equalizer Bars */}
                    <div className="flex items-center gap-0.5 h-4 overflow-hidden">
                      {[30, 75, 100, 45, 85, 60, 95, 40, 80, 50, 90, 65, 35, 70].map((h, i) => (
                        <span
                          key={i}
                          className="w-0.5 sm:w-1 bg-rose-400 rounded-full animate-pulse"
                          style={{
                            height: `${h}%`,
                            animationDelay: `${i * 80}ms`,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleCancelVoiceRecording}
                      className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-950 text-slate-200 hover:text-rose-300 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer active:scale-95 border border-slate-700 hover:border-rose-700/50"
                      title="Recording Delete Karein"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                      <span>Delete</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStopAndSendVoiceRecording}
                      disabled={isSending}
                      className="px-3 sm:px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition flex items-center gap-1.5 shadow-md shadow-emerald-950/40 cursor-pointer active:scale-95"
                      title="Voice Note Bhejein (Send)"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </div>
                </div>
              ) : isReviewingVoice ? (
                <div className="flex-1 flex items-center justify-between gap-1.5 sm:gap-3 px-3 py-2 rounded-2xl bg-slate-900 border border-emerald-500/50 animate-in fade-in slide-in-from-bottom-1 min-w-0 shadow-lg shadow-emerald-950/20">
                  {recordedAudioUrl && (
                    <audio
                      ref={previewAudioRef}
                      src={recordedAudioUrl}
                      onEnded={() => setIsPreviewPlaying(false)}
                      className="hidden"
                    />
                  )}
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (!previewAudioRef.current) return;
                        if (isPreviewPlaying) {
                          previewAudioRef.current.pause();
                          setIsPreviewPlaying(false);
                        } else {
                          previewAudioRef.current.play().then(() => setIsPreviewPlaying(true)).catch(() => {});
                        }
                      }}
                      className="w-8 h-8 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white flex items-center justify-center shrink-0 cursor-pointer shadow active:scale-95 transition"
                      title={isPreviewPlaying ? "Pause Preview" : "Play Preview"}
                    >
                      {isPreviewPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                    </button>
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-bold text-white flex items-center gap-1">
                        <Volume2 className="w-3 h-3 text-emerald-400" />
                        <span className="truncate">Voice Review</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        Duration: {Math.floor(recordingDuration / 60)}:{String(recordingDuration % 60).padStart(2, "0")}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleCancelVoiceRecording}
                      className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-300 text-xs font-bold transition flex items-center gap-1 cursor-pointer active:scale-95"
                      title="Discard Voice Note"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSendReviewedVoice}
                      disabled={isSending}
                      className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition flex items-center gap-1.5 shadow-md shadow-emerald-950/40 cursor-pointer active:scale-95"
                      title="Send Voice Note"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </div>
                </div>
              ) : (
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    activeTab === "class"
                      ? "Class group me official notice ya sandesh likhein..."
                      : activeTab === "school"
                      ? "School desk ke liye sandesh ya enquiry likhein..."
                      : activeTab === "friend"
                      ? currentUserRole === "ADMIN"
                        ? "Dono students ko Admin Notice / Warning likhein..."
                        : "Apne classmate ko sandesh likhein..."
                      : "Teacher ko sandesh ya doubt likhein..."
                  }
                  className="flex-1 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-slate-800 border border-slate-700 text-white placeholder-slate-400 text-xs sm:text-sm focus:outline-none focus:border-emerald-500 transition min-w-0"
                />
              )}

              <input
                ref={cameraCaptureInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleImageSelected}
              />
              <input
                ref={galleryMediaInputRef}
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={handleGalleryMediaSelected}
              />
              <input
                ref={audioFileInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={handleAudioFileSelected}
              />

              {/* Camera Button: Right before Voice Mic / Send button */}
              {!isRecordingVoice && !isReviewingVoice && (
                <button
                  type="button"
                  onClick={() => startInAppCamera()}
                  disabled={isSending || isUploadingMedia}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0 active:scale-95 border border-slate-750 disabled:opacity-40"
                  title="In-App Camera se photo lein"
                >
                  <Camera className="w-4 h-4 sm:w-5 sm:h-5 text-slate-200" />
                </button>
              )}

              {/* Action Button: Dynamic Switch between Mic (default) and Send (when text or voice recorded) */}
              {inputText.trim() ? (
                <button
                  type="submit"
                  disabled={isSending}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shadow-md shadow-emerald-900/40 transition cursor-pointer shrink-0 active:scale-95 animate-in zoom-in-75"
                  title="Sandesh Bhejein (Send)"
                >
                  <Send className="w-4 h-4 ml-0.5" />
                </button>
              ) : isRecordingVoice ? (
                <button
                  type="button"
                  onClick={handleStopAndSendVoiceRecording}
                  disabled={isSending}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shadow-md shadow-emerald-900/40 transition cursor-pointer shrink-0 active:scale-95 animate-pulse"
                  title="Voice Note Bhejein (Send)"
                >
                  <Send className="w-4 h-4 ml-0.5" />
                </button>
              ) : isReviewingVoice ? (
                <button
                  type="button"
                  onClick={handleSendReviewedVoice}
                  disabled={isSending}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shadow-md shadow-emerald-900/40 transition cursor-pointer shrink-0 active:scale-95 animate-pulse"
                  title="Voice Note Bhejein (Send)"
                >
                  <Send className="w-4 h-4 ml-0.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartVoiceRecording}
                  disabled={isSending || isUploadingMedia}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shadow-md shadow-emerald-900/40 transition cursor-pointer shrink-0 active:scale-95 animate-in zoom-in-75"
                  title="Voice Note Record Karein (Mic)"
                >
                  <Mic className="w-5 h-5" />
                </button>
              )}
            </div>
          </form>
        )}
      </div>
      )}

      {/* ── DRAWER / MODAL: GROUP MEMBERS & CLASS TEACHER INFO ───────────── */}
      {showMemberDrawer && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-3xl max-w-md w-full border border-slate-800 shadow-2xl p-5 space-y-4 max-h-[85vh] flex flex-col animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-black">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-white text-base">
                    {activeClass?.name} Group Members
                  </h3>
                  <p className="text-xs text-slate-400">
                    {classStudents.length} Students • Official Class Group
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMemberDrawer(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Class Teacher Header */}
            <div className="p-3.5 rounded-2xl bg-purple-950/40 border border-purple-700/50 space-y-1">
              <span className="text-[10px] font-mono font-bold uppercase text-purple-300">
                Class Teacher (कक्षाध्यापक)
              </span>
              <p className="text-sm font-black text-white">
                {safeTeachers.find(t => (t.classes && t.classes.includes(activeClass?.id || "")) || (t as any).classId === activeClass?.id)?.name || "Assigned Faculty"}
              </p>
              <p className="text-xs text-purple-200/80">
                Authorized group admin for notices &amp; updates
              </p>
            </div>

            {/* Enrolled Students List */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              <p className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                Enrolled Classmates ({classStudents.length})
              </p>
              {classStudents.map((st, idx) => (
                <div
                  key={st.id || `st_${idx}`}
                  className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-750 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-slate-700 text-slate-200 font-black text-xs flex items-center justify-center shrink-0">
                      {st.rollNo || idx + 1}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        {st.name}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono truncate">
                        Adm: {st.admissionNo || "N/A"}
                      </p>
                    </div>
                  </div>
                  {st.id === student?.id && (
                    <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      You
                    </span>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowMemberDrawer(false)}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-white font-bold text-xs cursor-pointer active:scale-95"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* ── MODAL: WALLPAPER CUSTOMIZER (RESTRICTED STRICTLY TO SCHOOL ADMIN) ── */}
      {showWallpaperModal && currentUserRole === "ADMIN" && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-3xl max-w-md w-full border border-slate-750 shadow-2xl p-5 space-y-4 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-emerald-400" />
                <div>
                  <h3 className="font-black text-white text-sm">School Chat Wallpaper</h3>
                  <p className="text-[11px] text-slate-400">School Admin Control • Pure School me lagu hoga</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowWallpaperModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* ── OPTION 1: CHOOSE WALLPAPER FROM ADMIN GALLERY / DEVICE FILES ── */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-950/70 via-slate-800 to-indigo-950/70 border-2 border-emerald-500/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
                    <Camera className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-white text-xs font-black">Admin Gallery se Wallpaper</h4>
                    <p className="text-[10px] text-slate-300">Apne phone ya PC ki gallery se custom photo lagayein</p>
                  </div>
                </div>
                {wallpaperConfig.type === "custom" && (
                  <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 font-bold">
                    Active Gallery
                  </span>
                )}
              </div>

              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleGalleryUpload}
              />

              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                disabled={isUploadingGallery}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/40 transition cursor-pointer active:scale-95 disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                <span>{isUploadingGallery ? "Photo Process Ho Rahi Hai..." : "Gallery se Photo Chunein"}</span>
              </button>
            </div>

            {/* ── OPTION 2: CURATED PRESETS (WHITE DOODLE IS DEFAULT) ── */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Preset Wallpapers
                </span>
                <span className="text-[10px] text-slate-400 font-medium">
                  Default: Clean White Doodle
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {WALLPAPER_PRESETS.map((wp) => {
                  const isSelected = wallpaperConfig.type === "preset" && wallpaperConfig.presetId === wp.id;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => handleSelectPreset(wp.id)}
                      className={`h-20 rounded-2xl p-2.5 flex flex-col justify-between text-left border-2 transition cursor-pointer relative overflow-hidden ${
                        isSelected
                          ? "border-emerald-500 shadow-md shadow-emerald-500/25 ring-2 ring-emerald-500/30"
                          : "border-slate-800 hover:border-slate-600"
                      } ${wp.bgClass}`}
                      style={wp.style}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-black drop-shadow-sm truncate ${
                            wp.isLight ? "text-slate-900" : "text-white"
                          }`}
                        >
                          {wp.name}
                        </span>
                        {wp.tag && (
                          <span className="text-[8px] font-mono px-1.5 py-0.2 rounded font-bold bg-amber-500 text-slate-950">
                            {wp.tag}
                          </span>
                        )}
                      </div>
                      {isSelected && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 self-end drop-shadow-sm" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ── RESET TO DEFAULT WHITE DOODLE ── */}
            <div className="pt-2 border-t border-slate-800 flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetToWhiteDefault}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer border border-slate-700 active:scale-95"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span>Default White Doodle par Reset Karein</span>
              </button>
              <button
                type="button"
                onClick={() => setShowWallpaperModal(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-750 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer active:scale-95"
              >
                Band Karein
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: IMAGE PREVIEW & CAPTION (NSTA MESSENGER) ───────────── */}
      {selectedImageFile && imagePreviewUrl && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-slate-900 rounded-3xl max-w-lg w-full border border-slate-750 shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="p-3.5 sm:p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <ImageIcon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-white text-sm">Send Photo</h3>
                  <p className="text-[11px] text-slate-400">
                    {selectedImageFile.name} • {(selectedImageFile.size / 1024).toFixed(0)} KB
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedImageFile(null);
                  setImagePreviewUrl(null);
                }}
                disabled={isUploadingMedia}
                className="text-slate-400 hover:text-white p-1 cursor-pointer disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Image Preview Canvas */}
            <div className="p-3 sm:p-4 bg-slate-950 flex items-center justify-center max-h-[50vh] overflow-hidden">
              <img
                src={imagePreviewUrl}
                alt="Preview"
                className="max-h-[46vh] max-w-full rounded-2xl object-contain shadow-lg"
              />
            </div>

            {/* Caption & Actions */}
            <div className="p-3.5 sm:p-4 bg-slate-900 border-t border-slate-800 space-y-3">
              <input
                type="text"
                value={imageCaption}
                onChange={e => setImageCaption(e.target.value)}
                placeholder="Photo ke sath sandesh ya caption likhein..."
                disabled={isUploadingMedia}
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-800 border border-slate-700 text-white placeholder-slate-400 text-xs sm:text-sm focus:outline-none focus:border-emerald-500 transition"
              />

              {isUploadingMedia && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-emerald-400 font-bold">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Photo Upload Ho Rahi Hai...
                    </span>
                    <span className="font-mono">{mediaUploadProgress}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                      style={{ width: `${mediaUploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedImageFile(null);
                    setImagePreviewUrl(null);
                  }}
                  disabled={isUploadingMedia}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 font-bold text-xs cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSendImage}
                  disabled={isUploadingMedia}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-900/40 transition cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  {isUploadingMedia ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Send Photo</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: VIDEO PREVIEW & CAPTION (NSTA MESSENGER) ───────────── */}
      {selectedVideoFile && videoPreviewUrl && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-slate-900 rounded-3xl max-w-lg w-full border border-slate-750 shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="p-3.5 sm:p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center">
                  <Film className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-white text-sm">Send Video</h3>
                  <p className="text-[11px] text-slate-400">
                    {selectedVideoFile.name} • {(selectedVideoFile.size / (1024 * 1024)).toFixed(1)} MB
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedVideoFile(null);
                  setVideoPreviewUrl(null);
                }}
                disabled={isUploadingMedia}
                className="text-slate-400 hover:text-white p-1 cursor-pointer disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Video Player Preview */}
            <div className="p-3 sm:p-4 bg-black flex items-center justify-center max-h-[50vh] overflow-hidden">
              <video
                src={videoPreviewUrl}
                controls
                playsInline
                className="max-h-[46vh] max-w-full rounded-2xl bg-black"
              />
            </div>

            {/* Caption & Actions */}
            <div className="p-3.5 sm:p-4 bg-slate-900 border-t border-slate-800 space-y-3">
              <input
                type="text"
                value={videoCaption}
                onChange={e => setVideoCaption(e.target.value)}
                placeholder="Video ke sath sandesh ya caption likhein..."
                disabled={isUploadingMedia}
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-800 border border-slate-700 text-white placeholder-slate-400 text-xs sm:text-sm focus:outline-none focus:border-sky-500 transition"
              />

              {isUploadingMedia && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-sky-400 font-bold">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Video Upload Ho Raha Hai...
                    </span>
                    <span className="font-mono">{mediaUploadProgress}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-sky-500 rounded-full transition-all duration-300"
                      style={{ width: `${mediaUploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedVideoFile(null);
                    setVideoPreviewUrl(null);
                  }}
                  disabled={isUploadingMedia}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 font-bold text-xs cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSendVideo}
                  disabled={isUploadingMedia}
                  className="flex-1 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-sky-900/40 transition cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  {isUploadingMedia ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Send Video</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── FULLSCREEN MEDIA VIEWER (ZOOM & PLAYBACK) ─────────────────── */}
      {fullscreenMedia && (
        <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col justify-between p-3 sm:p-5">
          <div className="flex items-center justify-between gap-3 text-white z-10">
            <span className="text-xs sm:text-sm font-bold truncate">
              {fullscreenMedia.title || (fullscreenMedia.type === "IMAGE" ? "Photo Viewer" : "Video Player")}
            </span>
            <div className="flex items-center gap-2">
              <a
                href={fullscreenMedia.url}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                title="Download Media"
              >
                <Download className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => setFullscreenMedia(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                title="Band Karein"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center overflow-auto p-2">
            {fullscreenMedia.type === "IMAGE" ? (
              <img
                src={resolveTelegramUrl(fullscreenMedia.url)}
                alt={fullscreenMedia.title || "Full photo"}
                onError={(e) => handleTelegramImageError(e.currentTarget, fullscreenMedia.url)}
                className="max-h-[82vh] max-w-full rounded-2xl object-contain shadow-2xl"
              />
            ) : (
              <video
                src={fullscreenMedia.url}
                controls
                autoPlay
                playsInline
                className="max-h-[82vh] max-w-full rounded-2xl shadow-2xl bg-black"
              />
            )}
          </div>
        </div>
      )}

      {/* ── STANDALONE A6 FEE DEMAND SLIP / RECEIPT MODAL ── */}
      {activeA6SlipView && (
        <OfficialFeeReceiptModal
          isOpen={true}
          onClose={() => setActiveA6SlipView(null)}
          school={school}
          fee={activeA6SlipView.fee}
          student={activeA6SlipView.student}
          className={activeA6SlipView.student?.className || "Class"}
          sessionName="2026-2027"
          initialFormat={activeA6SlipView.fee?.isDueDemand ? "a6" : "pos"}
          isStudentView={currentUserRole === "STUDENT"}
        />
      )}

      {/* ── MODAL 1: DELETE MESSAGE (DELETE FOR EVERYONE VS DELETE FOR ME) ── */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-sm w-full p-5 shadow-2xl text-slate-100 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm text-white">
                  {selectedMessageIds.length === 1
                    ? "संदेश डिलीट करें (Delete message?)"
                    : `${selectedMessageIds.length} संदेश डिलीट करें`}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {canDeleteForEveryone
                    ? selectedMessageIds.length > 5
                      ? "चयनित सभी संदेश तेज़ बैच प्रक्रिया से सभी के लिए पूरी तरह हट जाएंगे।"
                      : "आप यह संदेश सभी के लिए या सिर्फ अपने लिए हटा सकते हैं।"
                    : "यह संदेश सिर्फ आपके चैट से हटाया जाएगा।"}
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              {/* If user is the sender (or Admin), show Delete for everyone / Permanent Delete! */}
              {canDeleteForEveryone && (
                <>
                  <button
                    type="button"
                    disabled={isDeletingMessages}
                    onClick={handleDeleteForEveryone}
                    className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-rose-900/30 transition cursor-pointer active:scale-95"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>
                      {selectedMessageIds.length > 5
                        ? `Delete All ${selectedMessageIds.length} Messages (सभी के लिए हटाएं)`
                        : "Delete for everyone (सभी के लिए हटाएं)"}
                    </span>
                  </button>
                  {selectedMessageIds.length <= 5 && currentUserRole === "ADMIN" && (
                    <button
                      type="button"
                      disabled={isDeletingMessages}
                      onClick={handleDeletePermanently}
                      className="w-full py-2 px-4 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 disabled:opacity-60 text-rose-200 border border-rose-700/60 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer active:scale-95"
                    >
                      <span>पूरी तरह मिटाएं (Remove Permanently)</span>
                    </button>
                  )}
                </>
              )}

              {/* Delete for me is ALWAYS available for receivers and senders */}
              <button
                type="button"
                disabled={isDeletingMessages}
                onClick={handleDeleteForMe}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 border border-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer active:scale-95"
              >
                <span>Delete for me ({selectedMessageIds.length} सिर्फ मेरे लिए हटाएं)</span>
              </button>

              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="w-full py-2 px-4 rounded-xl text-slate-400 hover:text-slate-200 text-xs font-semibold hover:bg-slate-800/60 transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 2: MESSAGE INFO (SEEN BY / DELIVERED TO RECEIPTS) ── */}
      {showMessageInfoMsg && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
            {/* Header */}
            <div className="p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                  <Info className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-white">Message Info</h3>
                  <p className="text-[10px] text-slate-400">Read &amp; Delivered receipts</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMessageInfoMsg(null)}
                className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Message Preview */}
            <div className="p-4 bg-slate-900/60 border-b border-slate-800/80">
              <div className="p-3 rounded-2xl bg-emerald-950/60 border border-emerald-500/30 text-white text-xs">
                <p className="font-medium whitespace-pre-wrap leading-relaxed">
                  {showMessageInfoMsg.text ||
                    (showMessageInfoMsg.attachmentType
                      ? `[${showMessageInfoMsg.attachmentType}]`
                      : "Message")}
                </p>
                <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-emerald-300/70 font-mono">
                  <span>
                    {new Date(showMessageInfoMsg.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit"
                    })}
                  </span>
                  <CheckCheck className="w-3.5 h-3.5 text-sky-400" />
                </div>
              </div>
            </div>

            {/* Receipts List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Read by (Double Blue Tick) */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-400">
                  <CheckCheck className="w-4 h-4 text-sky-400" />
                  <span>Read by ({showMessageInfoMsg.readBy?.length || 0})</span>
                </div>
                {showMessageInfoMsg.readBy && showMessageInfoMsg.readBy.length > 0 ? (
                  <div className="space-y-1.5 bg-slate-950/50 p-2 rounded-2xl border border-slate-800">
                    {showMessageInfoMsg.readBy.map((r, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-2 rounded-xl bg-slate-900/70 border border-slate-800/60 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-sky-500/20 text-sky-300 font-bold flex items-center justify-center text-[11px] shrink-0">
                            {r.userName?.slice(0, 1).toUpperCase() || "U"}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-white truncate text-xs">{r.userName}</p>
                            <span className="text-[9px] uppercase font-bold text-slate-400">
                              {r.role || "Member"}
                            </span>
                          </div>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono shrink-0">
                          {new Date(r.readAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 italic pl-6">
                    Abhi tak kisi ne nahi dekha (Not read yet)
                  </p>
                )}
              </div>

              {/* Delivered to (Double Gray Tick) */}
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
                  <CheckCheck className="w-4 h-4 text-slate-400" />
                  <span>Delivered to</span>
                </div>
                {(() => {
                  const deliveredNotRead = (showMessageInfoMsg.deliveredTo || []).filter(
                    (d) => !(showMessageInfoMsg.readBy || []).some((r) => r.userId === d.userId)
                  );
                  if (deliveredNotRead.length === 0) {
                    return (
                      <p className="text-xs text-slate-500 italic pl-6">
                        {showMessageInfoMsg.readBy && showMessageInfoMsg.readBy.length > 0
                          ? "Sabhi praptkartaon ne dekh liya hai (All delivered recipients have read)"
                          : "Delivered to recipient device"}
                      </p>
                    );
                  }
                  return (
                    <div className="space-y-1.5 bg-slate-950/50 p-2 rounded-2xl border border-slate-800">
                      {deliveredNotRead.map((d, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-2 rounded-xl bg-slate-900/70 border border-slate-800/60 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-lg bg-slate-800 text-slate-300 font-bold flex items-center justify-center text-[11px] shrink-0">
                              {d.userName?.slice(0, 1).toUpperCase() || "U"}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-white truncate text-xs">{d.userName}</p>
                              <span className="text-[9px] uppercase font-bold text-slate-400">
                                {d.role || "Member"}
                              </span>
                            </div>
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono shrink-0">
                            {new Date(d.deliveredAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit"
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 3: FORWARD MESSAGE (SINGLE MESSAGE ONLY) ── */}
      {forwardModalMsg && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <Forward className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-white">Forward Message</h3>
                  <p className="text-[10px] text-slate-400">Keval ek message forward hoga</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForwardModalMsg(null)}
                className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Target section selector */}
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Target Section Chunein:
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setForwardTarget((prev) => ({ ...prev, threadType: "class" }))}
                    className={`p-2 rounded-xl font-bold text-center border transition cursor-pointer ${
                      forwardTarget.threadType === "class"
                        ? "bg-emerald-600 border-emerald-400 text-white"
                        : "bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    Class
                  </button>
                  <button
                    type="button"
                    onClick={() => setForwardTarget((prev) => ({ ...prev, threadType: "school" }))}
                    className={`p-2 rounded-xl font-bold text-center border transition cursor-pointer ${
                      forwardTarget.threadType === "school"
                        ? "bg-blue-600 border-blue-400 text-white"
                        : "bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    School Desk
                  </button>
                  <button
                    type="button"
                    onClick={() => setForwardTarget((prev) => ({ ...prev, threadType: "teacher" }))}
                    className={`p-2 rounded-xl font-bold text-center border transition cursor-pointer ${
                      forwardTarget.threadType === "teacher"
                        ? "bg-purple-600 border-purple-400 text-white"
                        : "bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    Teacher
                  </button>
                </div>
              </div>

              {/* Dynamic target selector */}
              {forwardTarget.threadType === "class" && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Select Class:
                  </label>
                  <select
                    value={forwardTarget.classId || safeClasses[0]?.id || ""}
                    onChange={(e) => setForwardTarget((prev) => ({ ...prev, classId: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-medium"
                  >
                    {safeClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.section ? `(${c.section})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {forwardTarget.threadType === "school" && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Recipient:
                  </label>
                  <select
                    value={forwardTarget.studentId || "all"}
                    onChange={(e) => setForwardTarget((prev) => ({ ...prev, studentId: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-medium"
                  >
                    <option value="all">📢 Sabhi Chhatra (All Students)</option>
                    {safeStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.rollNo ? `Roll ${s.rollNo}` : "Std"})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {forwardTarget.threadType === "teacher" && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Select Teacher:
                  </label>
                  <select
                    value={forwardTarget.teacherId || safeTeachers[0]?.id || ""}
                    onChange={(e) => setForwardTarget((prev) => ({ ...prev, teacherId: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-medium"
                  >
                    {safeTeachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.subjects?.[0] || (t as any).subject || "Faculty"})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={handleExecuteForward}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/30 transition cursor-pointer active:scale-95"
              >
                <Forward className="w-4 h-4" />
                <span>Forward Message Now</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 4: REACTION DETAILS MODAL ── */}
      {reactionDetailsMsg && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-sm w-full p-4 shadow-2xl space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                <span>Reactions</span>
              </h3>
              <button
                type="button"
                onClick={() => setReactionDetailsMsg(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {Object.entries(reactionDetailsMsg.reactions || {}).map(([emoji, users]) => {
                if (!Array.isArray(users) || users.length === 0) return null;
                return (
                  <div
                    key={emoji}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                  >
                    <span className="text-xl">{emoji}</span>
                    <span className="font-bold text-slate-300">
                      {users.length} {users.length === 1 ? "reaction" : "reactions"}
                      {users.includes(currentUserId) ? " (Including You)" : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {/* ── MODAL: IN-APP LIVE CAMERA VIEWFINDER (Portal above all bottom navbars + isolated dark UI) ── */}
      {showInAppCamera &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="nst-isolated-modal fixed inset-0 z-[99999] bg-black flex flex-col justify-between select-none animate-in fade-in duration-200">
            {/* Top Bar */}
            <div className="relative z-10 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 bg-gradient-to-b from-black/85 via-black/45 to-transparent">
              <button
                type="button"
                onClick={stopInAppCamera}
                className="w-10 h-10 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/20 text-white hover:bg-slate-800 flex items-center justify-center cursor-pointer transition active:scale-95"
                title="Camera band karein"
              >
                <X className="w-5 h-5 text-white" />
              </button>

              <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/15 text-xs font-bold text-white">
                <Camera className="w-3.5 h-3.5 text-emerald-400" />
                <span>Camera</span>
              </div>

              <button
                type="button"
                onClick={flipInAppCamera}
                className="w-10 h-10 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/20 text-white hover:bg-slate-800 flex items-center justify-center cursor-pointer transition active:scale-95"
                title="Camera badlein (Flip)"
              >
                <RefreshCw className="w-5 h-5 text-white" />
              </button>
            </div>

            {/* Viewfinder Window */}
            <div className="relative flex-1 w-full min-h-0 flex items-center justify-center bg-black overflow-hidden">
              <video
                ref={inAppCameraVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-contain transition-transform ${
                  cameraFacingMode === "user" ? "-scale-x-100" : ""
                }`}
              />
              <canvas ref={inAppCameraCanvasRef} className="hidden" />

              {/* Loading state */}
              {isCameraStarting && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 gap-3 z-10">
                  <div className="w-10 h-10 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                  <p className="text-sm font-bold text-white">Camera shuru ho raha hai...</p>
                </div>
              )}

              {/* Camera Error / Permission Fallback */}
              {cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 p-6 text-center gap-4 z-20">
                  <div className="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
                    <Camera className="w-7 h-7" />
                  </div>
                  <div className="max-w-xs space-y-1">
                    <h4 className="font-extrabold text-white text-base">Camera Access Blocked</h4>
                    <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
                  </div>
                  <div className="flex flex-col gap-2 w-full max-w-xs">
                    <button
                      type="button"
                      onClick={() => {
                        stopInAppCamera();
                        cameraCaptureInputRef.current?.click();
                      }}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition cursor-pointer active:scale-95"
                    >
                      Device Camera Se Photo Lein
                    </button>
                    <button
                      type="button"
                      onClick={stopInAppCamera}
                      className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer"
                    >
                      Wapas Jayein
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Bar: Gallery shortcut + Big Shutter button + Flip button */}
            <div className="relative z-10 px-6 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black via-black/75 to-transparent flex items-center justify-around">
              {/* Gallery shortcut */}
              <button
                type="button"
                onClick={() => {
                  stopInAppCamera();
                  imageInputRef.current?.click();
                }}
                className="flex flex-col items-center gap-1.5 text-white hover:text-emerald-300 transition cursor-pointer group active:scale-95"
                title="Gallery se chunein"
              >
                <div className="w-12 h-12 rounded-2xl bg-slate-900/80 group-hover:bg-slate-800 border border-white/20 flex items-center justify-center backdrop-blur-md">
                  <ImageIcon className="w-6 h-6 text-white" />
                </div>
                <span className="text-[11px] font-bold text-slate-200">Gallery</span>
              </button>

              {/* Shutter Capture Button */}
              <button
                type="button"
                onClick={captureInAppPhoto}
                disabled={isCameraStarting || !!cameraError}
                className="w-20 h-20 rounded-full border-4 border-white p-1.5 flex items-center justify-center cursor-pointer transition active:scale-90 hover:scale-105 disabled:opacity-40"
                title="Photo khinchein"
              >
                <div className="w-full h-full rounded-full bg-white hover:bg-slate-100 transition shadow-lg shadow-white/30" />
              </button>

              {/* Flip Camera */}
              <button
                type="button"
                onClick={flipInAppCamera}
                className="flex flex-col items-center gap-1.5 text-white hover:text-emerald-300 transition cursor-pointer group active:scale-95"
                title="Camera switch karein"
              >
                <div className="w-12 h-12 rounded-2xl bg-slate-900/80 group-hover:bg-slate-800 border border-white/20 flex items-center justify-center backdrop-blur-md">
                  <RefreshCw className="w-6 h-6 text-white" />
                </div>
                <span className="text-[11px] font-bold text-slate-200">Flip</span>
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* ── OFFICIAL SCHOOL WELCOME MODAL ── */}
      <SchoolWelcomeModal
        isOpen={Boolean(selectedWelcomeData)}
        onClose={() => setSelectedWelcomeData(null)}
        welcomeData={selectedWelcomeData}
        onOpenSchoolDesk={() => setActiveTab("school")}
        onOpenIdCard={(wd) => {
          setSelectedWelcomeData(null);
          openWelcomeStudentIdCard(wd);
        }}
        defaultRoleForAck={currentUserRole === "ADMIN" ? "ADMIN" : "PARENT"}
        onAcknowledged={(ack) => {
          setSelectedWelcomeData((prev) =>
            prev
              ? {
                  ...prev,
                  acknowledgedAt: ack.acknowledgedAt,
                  acknowledgedBy: ack.acknowledgedBy,
                  acknowledgedRole: ack.acknowledgedRole,
                  activationHistory: ack.activationHistory,
                }
              : prev
          );
        }}
      />

      {/* ── DIRECT ID CARD MODAL FROM WELCOME CARD ── */}
      {welcomeIdCardStudent && (
        <StudentIdCardModal
          isOpen={Boolean(welcomeIdCardStudent)}
          onClose={() => setWelcomeIdCardStudent(null)}
          student={welcomeIdCardStudent}
          school={school}
          classes={safeClasses}
        />
      )}

      {/* ── OFFSCREEN A4 WELCOME PDF RENDERER ── */}
      {welcomePdfExportData && (() => {
        const wd = welcomePdfExportData;
        const ver = wd.verificationToken && wd.qrExpiresAt
          ? { token: wd.verificationToken, issuedAt: wd.qrIssuedAt || wd.issuedAt, expiresAt: wd.qrExpiresAt }
          : buildStudentVerificationToken({
              schoolId: wd.schoolId || school?.id,
              studentId: wd.studentId,
              admissionNo: wd.admissionNo,
              issuedAt: wd.qrIssuedAt || wd.issuedAt,
            });
        const qrUrl = buildStudentIdCardQrUrl({
          schoolId: wd.schoolId || school?.id || "",
          studentId: wd.studentId,
          rollNo: wd.rollNo || "",
          classId: wd.classId || "",
          studentName: wd.studentName,
          admissionNo: wd.admissionNo,
          className: wd.className || "",
          schoolName: wd.schoolName,
          verificationToken: ver.token,
          qrIssuedAt: ver.issuedAt,
          qrExpiresAt: ver.expiresAt,
        });
        return (
          <div
            aria-hidden="true"
            style={{ position: "fixed", left: "-10000px", top: 0, pointerEvents: "none", opacity: 0, zIndex: -1 }}
          >
            <div ref={welcomePdfSheetRef}>
              <WelcomeLetterA4Sheet
                welcomeData={wd}
                qrVerifyUrl={qrUrl}
                verificationToken={ver.token}
                qrIssuedAt={ver.issuedAt}
                qrExpiresAt={ver.expiresAt}
                isExpired={wd.qrStatus === "EXPIRED" || wd.qrStatus === "REVOKED"}
                acknowledgedAt={wd.acknowledgedAt}
                acknowledgedBy={wd.acknowledgedBy}
                history={buildNormalizedActivationHistory(
                  wd,
                  ver.token,
                  ver.issuedAt,
                  wd.acknowledgedAt,
                  wd.acknowledgedBy,
                  wd.activationHistory
                )}
              />
            </div>
          </div>
        );
      })()}

      {/* ── OFFICIAL SCHOOL BIRTHDAY MODAL ── */}
      <SchoolBirthdayModal
        isOpen={Boolean(selectedBirthdayData)}
        onClose={() => setSelectedBirthdayData(null)}
        birthdayData={selectedBirthdayData}
        onOpenSchoolDesk={() => setActiveTab("school")}
      />

      {/* ── LIVE VOICE & VIDEO CALL OVERLAY ── */}
      {canUseEliteCalls && <NstaCallPortalHost identity={callIdentity} />}
      </div>
    </div>
  );
};
