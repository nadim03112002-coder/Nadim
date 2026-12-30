// @ts-nocheck
import React, { useState, useEffect, useRef, lazy, Suspense } from "react";

const EMPTY_SESSIONS: any[] = [];
import {
  getSchoolUserProfile,
  saveSchoolUserProfile,
  getLocalStudents,
  getStudents,
  getActiveCloudStudents,
  getStudent,
  setLocalStudents,
  getTeachers,
  getAccountants,
  getLocalAccountants,
  getDeletedTeacherIds,
  isActiveSchoolTeacherRecord,
  isActiveStaffRecord,
  saveUserLinkedStudents,
  getUserLinkedStudents,
  getLocalUserLinkedStudents,
  setLocalUserLinkedStudents,
  getLocalLinkedTeacher,
  setLocalLinkedTeacher,
  getStudentLinkKey,
  verifyLinkedStudentsAuthoritative,
  findStudentInSchoolRemote,
  getSchool,
  updateSchool,
  subscribeToAllSchools,
  shouldUseDemoForSchool,
  getLocalSchools,
  getLocalClasses,
  isDemoRecord,
  detachUserFromSchool,
  deleteSchool,
  registerStudentIdCardLinkSlot,
  unregisterStudentIdCardLinkSlot,
  checkLinkedStudentsSlotValidity,
  subscribeToStudentLinkSlots,
} from "../../school-firebase";
import { saveUserToLive } from "../../firebase";
import { buildStudentVerificationToken, isQrVerificationExpired } from "../../utils/qrVerifyUrl";
import {
  computeDeviceAdminPinHash,
  getCachedSchoolAdminPinHash,
  syncSchoolAdminPinHashToNative,
  syncUninstallPinRequiredToNative,
} from "../../utils/androidDeviceAdmin";
import { toast } from "sonner";
import { getDemoSchoolDataset, isDemoDataEnabled, setDemoDataEnabled } from "./demoDataStore";
import { syncLinkedStudentsToPushSubscription } from "../../utils/schoolPushClient";
import { speakNotification } from "../../utils/voiceNotifyEngine";
import { formatPrivacySafeFeeNotification } from "../../utils/schoolCallerId";
import { QrScannerModal } from "../QrScannerModal";
import { PremiumLoadingState } from "./PremiumLoadingState";
import { useBackHandler } from "../../utils/backNavigation";
import { getInitialErpTheme } from "../../utils/schoolThemeEngine";
import {
  isDriverUser,
  isCorruptedDriverStudentRecord,
  looksLikeDriverIdString,
  promoteCorruptedUserToDriverIfApplicable,
  purgeCorruptedDriverEntriesFromLocalCache,
  resolveDriverFromLocalAndCloudStores,
} from "../../utils/driverIdentity";
import { logErrorToFirebase, setErrorLoggerContext, setErrorLoggerModule, extractFunctionName } from "../../utils/errorLogger";
import type { School, SchoolUserProfile } from "../../school-types";
import { getSchoolPlanTierName, getSchoolStudentAccountLimit } from "../../school-types";
import {
  Loader2,
  ShieldCheck,
  UserCheck,
  GraduationCap,
  ArrowLeft,
  RefreshCw,
  QrCode,
  ScanLine,
  Sparkles,
  Search,
  CheckCircle2,
  AlertCircle,
  School as SchoolIcon,
  ChevronRight,
  UserPlus,
  Users,
  X,
  Plus,
  Building2,
  Briefcase,
  LogOut,
  Globe,
} from "lucide-react";

import {
  clearStaleModuleCaches,
  isChunkLoadError,
  isViteHookMismatchError,
  recoverFromStaleChunkOrHooks,
} from "../../utils/lazyWithRetry";

// Resilient dynamic import helper with automatic retry, in-place retry, & stale-chunk recovery
function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<any>,
  moduleName: string = "Panel"
) {
  let retryListeners: Array<() => void> = [];

  const createLazyAttempt = () =>
    lazy(async () => {
      const offlineAtStart = typeof navigator !== "undefined" && navigator.onLine === false;
      const maxAttempts = offlineAtStart ? 1 : 4;
      let lastError: unknown;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          const m = await importer();
          const component =
            m?.default ||
            (m as any)?.[moduleName] ||
            (m as any)?.StudentSchoolPanel ||
            (m as any)?.SchoolAdminPanel ||
            (m as any)?.TeacherPanel ||
            (m as any)?.SuperAdminPanel;
          if (component) {
            return { default: component };
          }
          return m;
        } catch (err) {
          lastError = err;
          console.warn(`[lazyWithRetry] Attempt ${attempt + 1}/${maxAttempts} for ${moduleName} failed:`, err);
          if (typeof navigator !== "undefined" && navigator.onLine === false) break;
          await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
        }
      }

      if (isChunkLoadError(lastError) || isViteHookMismatchError(lastError)) {
        if (recoverFromStaleChunkOrHooks()) {
          return new Promise<never>(() => {});
        }
      }

      console.error(`[lazyWithRetry] All attempts failed for ${moduleName}:`, lastError);
      const FailureFallback: React.FC<any> = () => (
        <div className="flex-1 min-h-screen min-h-[100dvh] w-full flex flex-col items-center justify-center p-8 bg-slate-950 text-slate-100 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-2xl mb-4 text-amber-400">
            ⚠️
          </div>
          <h3 className="text-base font-bold text-white mb-2">Notice: {moduleName} Load Delay</h3>
          <p className="text-xs text-slate-400 max-w-sm mb-6">
            The connection was briefly interrupted while loading this section. Tap Retry or Reload below.
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                currentLazy = createLazyAttempt();
                retryListeners.forEach((fn) => fn());
              }}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl text-xs transition-colors shadow-lg cursor-pointer inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" /> Retry
            </button>
            <button
              type="button"
              onClick={() => void clearStaleModuleCaches().finally(() => window.location.reload())}
              className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium rounded-xl text-xs transition-colors cursor-pointer"
            >
              Reload Portal
            </button>
          </div>
        </div>
      );
      return { default: FailureFallback as any };
    });

  let currentLazy = createLazyAttempt();

  const ResilientPortalWrapper = React.forwardRef<any, any>((props, ref) => {
    const [, setTick] = useState(0);
    useEffect(() => {
      const listener = () => setTick((t) => t + 1);
      retryListeners.push(listener);
      return () => {
        retryListeners = retryListeners.filter((l) => l !== listener);
      };
    }, []);
    const ActiveComp = currentLazy as unknown as React.ComponentType<any>;
    return <ActiveComp {...props} ref={ref} />;
  });
  ResilientPortalWrapper.displayName = `PortalLazy(${moduleName})`;
  return ResilientPortalWrapper as unknown as React.LazyExoticComponent<T>;
}

const SchoolAdminPanel = lazyWithRetry(
  () => import("./SchoolAdminPanel").then(m => ({ default: m.SchoolAdminPanel || (m as any).default })),
  "SchoolAdminPanel"
);
const SuperAdminPanel = lazyWithRetry(() => import("./SuperAdminPanel"), "SuperAdminPanel");
const TeacherPanel = lazyWithRetry(() => import("./TeacherPanel"), "TeacherPanel");
const StudentSchoolPanel = lazyWithRetry(() => import("./StudentSchoolPanel"), "StudentSchoolPanel");
const AccountantPanel = lazyWithRetry(
  () => import("./AccountantPanel").then(m => ({ default: m.AccountantPanel || (m as any).default })),
  "AccountantPanel"
);
const OnlineAdmissionManager = lazyWithRetry(
  () => import("./OnlineAdmissionManager").then(m => ({ default: m.OnlineAdmissionManager || (m as any).default })),
  "OnlineAdmissionManager"
);
const DriverTripConsole = lazyWithRetry(
  () => import("./DriverTripConsole").then(m => ({ default: m.DriverTripConsole || (m as any).default })),
  "DriverTripConsole"
);

interface PanelErrorBoundaryProps {
  fallbackTitle?: string;
  children: React.ReactNode;
}

interface PanelErrorBoundaryState {
  hasError: boolean;
  error?: Error;
  retryCount: number;
}

class PanelErrorBoundary extends React.Component<PanelErrorBoundaryProps, PanelErrorBoundaryState> {
  constructor(props: PanelErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, retryCount: 0 };
  }

  static getDerivedStateFromError(error: Error): Partial<PanelErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidUpdate(prevProps: PanelErrorBoundaryProps) {
    if (this.state.hasError && prevProps.fallbackTitle !== this.props.fallbackTitle) {
      this.setState({ hasError: false, error: undefined, retryCount: 0 });
    }
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error("[PanelErrorBoundary] Caught error:", error, errorInfo);
    const isChunkOrHooks = isChunkLoadError(error) || isViteHookMismatchError(error);
    if (isChunkOrHooks) {
      if (this.state.retryCount < 2) {
        setTimeout(() => {
          this.setState((s) => ({ hasError: false, error: undefined, retryCount: s.retryCount + 1 }));
        }, 550);
        return;
      }
      if (recoverFromStaleChunkOrHooks()) return;
    }
    if (!isChunkLoadError(error)) {
      void logErrorToFirebase(error, {
        type: "react",
        severity: "critical",
        componentStack: errorInfo?.componentStack,
        moduleName: this.props.fallbackTitle || "School ERP Panel",
        functionName: extractFunctionName(error?.stack, errorInfo?.componentStack),
      });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 min-h-screen min-h-[100dvh] w-full flex flex-col items-center justify-center p-8 bg-slate-950 text-slate-100 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-2xl mb-4 text-amber-400">
            ⚠️
          </div>
          <h3 className="text-base font-bold text-white mb-2">
            {this.props.fallbackTitle || "Portal Loading Notice"}
          </h3>
          <p className="text-xs text-slate-400 max-w-sm mb-6">
            A temporary issue occurred while rendering this portal view. Tap below to retry.
          </p>
          <div className="flex items-center gap-3">
            <button
              onClick={() => this.setState({ hasError: false, error: undefined, retryCount: 0 })}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl text-xs transition-colors shadow-lg cursor-pointer inline-flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Try Again
            </button>
            <button
              onClick={() => void clearStaleModuleCaches().finally(() => window.location.reload())}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-xl text-xs transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

interface Props {
  uid: string;
  email: string;
  displayName: string;
  isSuperAdmin: boolean; // true if uid matches global super admin
  defaultSchoolId?: string;
  forceAdminView?: boolean;
  userRole?: string;
  user?: any;
  onBack?: () => void;
  onOpenPlatformContent?: (targetClass?: string) => void;
  onOpenStudentDashboard?: () => void;
  onLogout?: () => void;
  onOpenAdminDashboard?: () => void;
  onVisitWebsite?: (schoolId?: string) => void;
  onOpenPublicAdmission?: (schoolId?: string) => void;
  onOpenEntranceExam?: () => void;
  onOpenBoardTest?: () => void;
}

const isSuperAdminEmail = (emailStr?: string | null): boolean => {
  if (!emailStr) return false;
  return emailStr.trim().toLowerCase() === "nadimanwar794@gmail.com";
};

const isSchoolAdminEmail = (_emailStr?: string | null): boolean => {
  return false;
};

const PanelLoadingFallback = ({
  title,
  theme = "current",
}: {
  title: string;
  theme?: "current" | "white" | "black";
}) => {
  const isWhite = theme === "white";
  const bgClass = isWhite
    ? "bg-[#eef2f7] text-slate-900"
    : theme === "black"
    ? "bg-black text-slate-100"
    : "bg-[#08142c] text-slate-100";
  return (
    <PremiumLoadingState
      title={`Loading ${title}...`}
      subtitle="Synchronizing school data"
      tone={isWhite ? "light" : "dark"}
      variant="fullscreen"
      accent="emerald"
      className={bgClass}
    />
  );
};

export const SchoolEcosystem: React.FC<Props> = ({
  uid,
  email,
  displayName,
  isSuperAdmin,
  defaultSchoolId = "",
  forceAdminView = false,
  userRole = "STUDENT",
  user,
  onBack,
  onOpenPlatformContent,
  onOpenStudentDashboard,
  onLogout,
  onOpenAdminDashboard,
  onVisitWebsite,
  onOpenPublicAdmission,
  onOpenEntranceExam,
  onOpenBoardTest,
}) => {
  const [profile, setProfile] = useState<SchoolUserProfile | null | undefined>(undefined);
  const [loading, setLoading] = useState<boolean>(() => {
    try {
      const r = (userRole || user?.role || "").toUpperCase();
      const em = (email || user?.email || "").trim().toLowerCase();
      if (
        isSuperAdmin ||
        forceAdminView ||
        user?.provider === "qr_teacher_id" ||
        user?.provider === "qr_student_id" ||
        user?.provider === "face_recognition_login" ||
        user?.provider === "student_record" ||
        (user?.userType === "SCHOOL_STUDENT" && Boolean(user?.admissionNo || user?.studentId)) ||
        ["ADMIN", "SUPERADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "SCHOOL_SUB_ADMIN", "TEACHER", "STAFF", "ACCOUNTANT", "CASHIER"].includes(r) ||
        isSuperAdminEmail(em) ||
        isSchoolAdminEmail(em) ||
        Boolean(user?.schoolId) ||
        Boolean(getLocalLinkedTeacher(uid)) ||
        Boolean(getLocalUserLinkedStudents(uid)?.students?.length)
      ) {
        return false;
      }
    } catch {}
    return true;
  });
  const [hydratingLinkedAccount, setHydratingLinkedAccount] = useState<boolean>(() => {
    try {
      const r = (userRole || user?.role || "").toUpperCase();
      const em = (email || user?.email || "").trim().toLowerCase();
      if (
        isSuperAdmin ||
        forceAdminView ||
        user?.provider === "qr_teacher_id" ||
        user?.provider === "qr_student_id" ||
        user?.provider === "face_recognition_login" ||
        user?.provider === "student_record" ||
        (user?.userType === "SCHOOL_STUDENT" && Boolean(user?.admissionNo || user?.studentId)) ||
        ["ADMIN", "SUPERADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "SCHOOL_SUB_ADMIN", "TEACHER", "STAFF", "ACCOUNTANT", "CASHIER"].includes(r) ||
        isSuperAdminEmail(em) ||
        isSchoolAdminEmail(em) ||
        Boolean(getLocalLinkedTeacher(uid)) ||
        Boolean(getLocalUserLinkedStudents(uid)?.students?.length)
      ) {
        return false;
      }
      const lsRaw = localStorage.getItem(`nst_user_linked_students_${uid}`);
      if (lsRaw) {
        const parsed = JSON.parse(lsRaw);
        if (parsed && Array.isArray(parsed.students) && parsed.students.length > 0) {
          return false;
        }
      }
    } catch {}
    return Boolean(uid);
  });
  const [adminPreviewRole, setAdminPreviewRole] = useState<"ADMIN" | "TEACHER" | "STUDENT" | "ACCOUNTANT">("ADMIN");
  const [demoEnabled, setDemoEnabled] = useState<boolean>(() => isDemoDataEnabled());
  const [allSchools, setAllSchools] = useState<School[]>(() => {
    try {
      const list = getLocalSchools();
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  });
  const [selectedAdminSchoolId, setSelectedAdminSchoolId] = useState<string>("");
  const [showSuperAdminHub, setShowSuperAdminHub] = useState<boolean>(false);
  const [erpTheme, setErpTheme] = useState<"current" | "white" | "black">(() => getInitialErpTheme());

  useEffect(() => {
    const syncTheme = () => {
      setErpTheme(getInitialErpTheme());
    };
    window.addEventListener("nst-dark-theme-change", syncTheme);
    window.addEventListener("storage", syncTheme);
    return () => {
      window.removeEventListener("nst-dark-theme-change", syncTheme);
      window.removeEventListener("storage", syncTheme);
    };
  }, []);

  const shellThemeClass =
    erpTheme === "white"
      ? "bg-[#eef2f7] text-slate-900"
      : erpTheme === "black"
      ? "dark bg-black text-white"
      : "dark bg-[#08142c] text-slate-100";

  // Keep demo toggle state in sync across components
  useEffect(() => {
    const handleDemoChange = (e: any) => {
      if (typeof e?.detail?.enabled === "boolean") {
        setDemoEnabled(e.detail.enabled);
      }
    };
    window.addEventListener("nst_demo_toggle_changed", handleDemoChange);
    return () => window.removeEventListener("nst_demo_toggle_changed", handleDemoChange);
  }, []);

  const handleToggleDemo = (newVal: boolean) => {
    setDemoDataEnabled(newVal);
    setDemoEnabled(newVal);
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  // QR Modal and Gateway Linker States
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [qrScanMode, setQrScanMode] = useState<"AUTO" | "STUDENT" | "TEACHER">("AUTO");
  const [manualInput, setManualInput] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [showOnlineAdmission, setShowOnlineAdmission] = useState(false);
  const pendingSlotRegistrationKeysRef = useRef<Set<string>>(new Set());

  useBackHandler(isQrModalOpen, () => setIsQrModalOpen(false), 30);
  useBackHandler(showOnlineAdmission, () => setShowOnlineAdmission(false), 10);
  useBackHandler(showSuperAdminHub, () => setShowSuperAdminHub(false), 10);

  const effectiveEmail = (email || user?.email || "").trim().toLowerCase();
  const rawRole = (userRole || user?.role || "").toUpperCase();

  // ── PRECISE ROLE DETECTION ──────────────────────────────────────────────────
  // 1. IS ADMIN CHECK:
  const isExplicitAdmin =
    isSuperAdmin ||
    forceAdminView ||
    rawRole === "ADMIN" ||
    rawRole === "SUPERADMIN" ||
    rawRole === "SCHOOL_ADMIN" ||
    rawRole === "PRINCIPAL" ||
    rawRole === "SCHOOL_SUB_ADMIN" ||
    profile?.role === "SCHOOL_ADMIN" ||
    profile?.role === "SCHOOL_SUB_ADMIN" ||
    profile?.role === "PRINCIPAL";

  // 2. IS TEACHER CHECK:
  const isTeacherRole =
    !isExplicitAdmin &&
    (rawRole === "TEACHER" ||
    rawRole === "STAFF" ||
    profile?.role === "TEACHER" ||
    profile?.role === "STAFF" ||
    user?.provider === "qr_teacher_id");

  // 3. IS ACCOUNTANT CHECK:
  const isAccountantRole =
    !isExplicitAdmin &&
    (rawRole === "ACCOUNTANT" ||
    rawRole === "CASHIER" ||
    profile?.role === "ACCOUNTANT");

  // Guard against corrupt URLs / QR fragments ("https", "//ais-dev-...#NSTA-SCHOOL-DRIVER") entering student/teacher IDs or RTDB paths
  const isValidSafeEntityId = (val: unknown): boolean => {
    const s = String(val ?? "").trim();
    if (!s) return false;
    const lower = s.toLowerCase();
    if (lower === "http" || lower === "https") return false;
    if (lower.includes("://") || lower.includes("?verify=") || lower.includes("nsta-school")) return false;
    if (/[.#$[\]/:\r\n]/.test(s)) return false;
    return true;
  };

  // Helper to sanitize a linked student record
  const sanitizeStudentLink = (rec: any) => {
    if (!rec || !isValidSafeEntityId(rec.id)) return null;
    if (rec.schoolId && !isValidSafeEntityId(rec.schoolId)) return null;
    if (rec.classId && !isValidSafeEntityId(rec.classId)) return null;
    if (isCorruptedDriverStudentRecord(rec)) return null;
    const copy = { ...rec, type: "STUDENT" };
    if (copy.admissionNo && (copy.admissionNo.startsWith("NSTA-") || copy.admissionNo.includes(":"))) {
      copy.admissionNo = copy.id ? `ADM-${String(copy.id).slice(-6).toUpperCase()}` : `ADM-ROLL-${copy.rollNo || "01"}`;
    }
    if (copy.className && (copy.className === copy.rollNo || /^0\d+$/.test(String(copy.className).trim()))) {
      delete copy.className;
    }
    return copy;
  };

  // URL Deep-Link params from Lock Screen Push Notifications (?studentId=...&schoolTab=fees|notices|homework|exams)
  const [requestedTab, setRequestedTab] = useState<string | undefined>(() => {
    if (typeof window === "undefined") return undefined;
    const sp = new URLSearchParams(window.location.search);
    return sp.get("schoolTab") || undefined;
  });

  const [studentActiveTab, setStudentActiveTab] = useState<string>("overview");

  // 3. PERSISTENT MULTI-STUDENT LINKED LIST + TEACHER ENTITY
  const isDirectStudentLoginProvider =
    !isDriverUser(user) &&
    !isCorruptedDriverStudentRecord(user) &&
    (user?.provider === "qr_student_id" ||
      user?.provider === "face_recognition_login" ||
      user?.provider === "student_record" ||
      (user?.userType === "SCHOOL_STUDENT" && Boolean(user?.admissionNo || user?.studentId)));

  const [linkedStudents, setLinkedStudents] = useState<any[]>(() => {
    if (isDirectStudentLoginProvider) {
      const cleanClsName =
        user.className && user.className !== user.rollNo && !/^0\d+$/.test(String(user.className).trim())
          ? user.className
          : undefined;
      const directSingle = sanitizeStudentLink({
        type: "STUDENT",
        id: user.studentId || user.id || user.uid,
        name: user.name || "Student",
        classId: user.classId || user.classLevel || "cls_nursery",
        className: cleanClsName,
        rollNo: user.rollNo || "01",
        admissionNo:
          user.admissionNo && !user.admissionNo.startsWith("NSTA-") && !user.admissionNo.includes(":")
            ? user.admissionNo
            : `ADM-${String(user.studentId || user.id || user.uid || "26").slice(-6).toUpperCase()}`,
        fatherName: user.fatherName || "",
        motherName: user.motherName || "",
        bloodGroup: user.bloodGroup || "",
        dateOfBirth: user.dateOfBirth || "",
        address: user.address || "",
        phone: user.mobile || user.phone || "",
        monthlyFee: user.monthlyFee,
        photoUrl: user.avatar || user.photoURL || user.photoUrl || "",
        schoolId: user.schoolId || defaultSchoolId,
        schoolName: user.schoolName || "",
      });
      // For face/QR login, also preserve any other family students already bound to this account
      try {
        const localBundle = getLocalUserLinkedStudents(uid);
        if (localBundle && Array.isArray(localBundle.students) && localBundle.students.length > 0) {
          const map = new Map<string, any>();
          if (directSingle) map.set(getStudentLinkKey(directSingle, defaultSchoolId), directSingle);
          localBundle.students.map(sanitizeStudentLink).filter(Boolean).forEach((st: any) => {
            const k = getStudentLinkKey(st, defaultSchoolId);
            if (!map.has(k)) map.set(k, st);
          });
          return Array.from(map.values());
        }
      } catch {}
      return directSingle ? [directSingle] : [];
    }
    try {
      const localBundle = getLocalUserLinkedStudents(uid);
      if (localBundle && Array.isArray(localBundle.students) && localBundle.students.length > 0) {
        return localBundle.students.map(sanitizeStudentLink).filter(Boolean);
      }
      const lsRaw = localStorage.getItem(`nst_user_linked_students_${uid}`);
      if (lsRaw) {
        const parsed = JSON.parse(lsRaw);
        if (parsed && Array.isArray(parsed.students) && parsed.students.length > 0) {
          return parsed.students.map(sanitizeStudentLink).filter(Boolean);
        }
      }
    } catch {}
    return [];
  });

  const [activeStudentKey, setActiveStudentKey] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const urlStudentId = sp.get("studentId");
      const urlSchoolId = sp.get("schoolId");
      if (urlStudentId && urlSchoolId) return `${urlSchoolId}__${urlStudentId}`;
      if (urlStudentId) return urlStudentId;
    }
    try {
      const localBundle = getLocalUserLinkedStudents(uid);
      if (localBundle) {
        if (localBundle.activeStudentKey) return localBundle.activeStudentKey;
        if (localBundle.activeStudentId) return localBundle.activeStudentId;
        if (localBundle.students?.[0]) return getStudentLinkKey(localBundle.students[0], defaultSchoolId);
      }
    } catch {}
    return user?.id || user?.uid || "";
  });

  const [linkedTeacher, setLinkedTeacher] = useState<any>(() => {
    if (user?.provider === "qr_teacher_id") {
      const tid = user.id || user.uid;
      const tsch = user.schoolId || defaultSchoolId;
      if (isValidSafeEntityId(tid) && (!tsch || isValidSafeEntityId(tsch))) {
        return {
          type: "TEACHER",
          id: tid,
          name: user.name || "Teacher",
          schoolId: tsch,
        };
      }
    }
    try {
      const saved = getLocalLinkedTeacher(uid);
      if (saved) {
        if (isValidSafeEntityId(saved.id) && (!saved.schoolId || isValidSafeEntityId(saved.schoolId))) {
          return saved;
        }
        setLocalLinkedTeacher(uid, null);
      }
    } catch {}
    return null;
  });

  const [linkedDriver, setLinkedDriver] = useState<any>(() => {
    const promotedUser = promoteCorruptedUserToDriverIfApplicable(user);
    if (promotedUser && isValidSafeEntityId(promotedUser.schoolId) && isValidSafeEntityId(promotedUser.busId || promotedUser.id)) {
      return {
        type: "DRIVER",
        id: promotedUser.id,
        schoolId: promotedUser.schoolId,
        busId: promotedUser.busId,
        busNumber: promotedUser.busNumber || "School Bus",
        route: promotedUser.busRoute || promotedUser.route || "School Bus Route",
        driverName: promotedUser.name || "Bus Driver",
        driverPhone: promotedUser.mobile || "",
        schoolCode: promotedUser.schoolCode || "",
        schoolName: promotedUser.schoolName || "",
      };
    }
    try {
      const raw = uid ? localStorage.getItem(`nst_school_linked_driver_${uid}`) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && isValidSafeEntityId(parsed.schoolId) && isValidSafeEntityId(parsed.busId || parsed.id)) {
          return parsed;
        }
        if (uid) localStorage.removeItem(`nst_school_linked_driver_${uid}`);
      }
    } catch {}
    return null;
  });

  // Re-sync from IndexedDB if IndexedDB finishes hydrating after initial mount
  useEffect(() => {
    if (typeof window === "undefined" || !uid) return;
    const handleIdbHydrated = () => {
      if (!isDirectStudentLoginProvider) {
        const localBundle = getLocalUserLinkedStudents(uid);
        if (localBundle && Array.isArray(localBundle.students) && localBundle.students.length > 0) {
          const cleaned = localBundle.students.map(sanitizeStudentLink).filter(Boolean);
          if (cleaned.length < localBundle.students.length) {
            setLocalUserLinkedStudents(uid, cleaned, cleaned[0] ? getStudentLinkKey(cleaned[0], defaultSchoolId) : "");
          }
          if (cleaned.length > 0) {
            setLinkedStudents((prev) => (prev.length === 0 ? cleaned : prev));
            setActiveStudentKey((cur) =>
              cur || localBundle.activeStudentKey || localBundle.activeStudentId || getStudentLinkKey(cleaned[0], defaultSchoolId)
            );
          }
        }
      }
      if (user?.provider !== "qr_teacher_id") {
        const savedTeacher = getLocalLinkedTeacher(uid);
        if (savedTeacher) {
          if (isValidSafeEntityId(savedTeacher.id) && (!savedTeacher.schoolId || isValidSafeEntityId(savedTeacher.schoolId))) {
            setLinkedTeacher((prev: any) => prev || savedTeacher);
          } else {
            setLocalLinkedTeacher(uid, null);
          }
        }
      }
    };
    window.addEventListener("school-idb-hydrated", handleIdbHydrated);
    return () => window.removeEventListener("school-idb-hydrated", handleIdbHydrated);
  }, [uid, defaultSchoolId, isDirectStudentLoginProvider]);

  // Active student derived from multi-school + multi-student composite key
  const linkedEntity =
    linkedTeacher ||
    linkedStudents.find((s) => getStudentLinkKey(s, defaultSchoolId) === activeStudentKey) ||
    linkedStudents.find((s) => s.id === activeStudentKey) ||
    linkedStudents[0] ||
    null;

  // Hydrate linked students from Firebase AND prune any students deleted/deactivated in their school!
  useEffect(() => {
    purgeCorruptedDriverEntriesFromLocalCache(uid);
    if (!uid || isExplicitAdmin || isTeacherRole || isAccountantRole || user?.provider === "qr_teacher_id" || isDriverUser(user) || Boolean(linkedDriver)) {
      setHydratingLinkedAccount(false);
      return;
    }
    let mounted = true;
    const safetyTimer = window.setTimeout(() => {
      if (mounted) setHydratingLinkedAccount(false);
    }, 1400);

    const hydrateAndPrune = async () => {
      try {
        const [bundle, freshProfile] = await Promise.all([
          getUserLinkedStudents(uid),
          profile === undefined ? getSchoolUserProfile(uid, effectiveEmail).catch(() => null) : Promise.resolve(profile),
        ]);
        if (!mounted) return;

        const resolvedProf = freshProfile ?? profile;
        const rawRemoteStudents = Array.isArray(bundle?.students) ? bundle!.students : [];
        const cleanedRemote = rawRemoteStudents.map(sanitizeStudentLink).filter(Boolean);
        const prunedCorruptRemote = rawRemoteStudents.length > cleanedRemote.length;

        // Also clean any corrupted cached nst_current_user / nst_active_school_id entries
        try {
          const activeSid = localStorage.getItem("nst_active_school_id");
          if (activeSid && !isValidSafeEntityId(activeSid)) {
            localStorage.removeItem("nst_active_school_id");
          }
          ["nst_current_user", "nsta_cached_user"].forEach((key) => {
            const rawU = localStorage.getItem(key);
            if (!rawU) return;
            const parsedU = JSON.parse(rawU);
            let dirty = false;
            if (parsedU?.schoolId && !isValidSafeEntityId(parsedU.schoolId)) {
              delete parsedU.schoolId;
              dirty = true;
            }
            if (parsedU?.studentId && (!isValidSafeEntityId(parsedU.studentId) || looksLikeDriverIdString(parsedU.studentId))) {
              delete parsedU.studentId;
              dirty = true;
            }
            if (isCorruptedDriverStudentRecord(parsedU)) {
              delete parsedU.studentId;
              delete parsedU.admissionNo;
              delete parsedU.classId;
              delete parsedU.className;
              delete parsedU.rollNo;
              delete parsedU.userType;
              dirty = true;
            }
            if (dirty) localStorage.setItem(key, JSON.stringify(parsedU));
          });
        } catch {}

        // Build unified candidate list from remote + current state (without keeping students explicitly cleared in remote)
        const remoteHasExplicitList = Boolean(bundle && Array.isArray(bundle.students));
        const candidateMap = new Map<string, any>();

        cleanedRemote.forEach((s: any) => {
          const k = getStudentLinkKey(s, defaultSchoolId);
          if (k) candidateMap.set(k, s);
        });

        // Preserve any freshly initialized direct QR/Face login student or offline un-synced entries
        if (!remoteHasExplicitList || isDirectStudentLoginProvider || cleanedRemote.length === 0) {
          linkedStudents.forEach((s: any) => {
            const sanitizedLocal = sanitizeStudentLink(s);
            if (!sanitizedLocal) return;
            const k = getStudentLinkKey(sanitizedLocal, defaultSchoolId);
            if (k && !candidateMap.has(k)) candidateMap.set(k, sanitizedLocal);
          });
        }

        // Recovery fallback: if user account already has a studentRef/studentId bound on their profile, verify slot ownership first so displaced accounts never auto-relink!
        const rawRefCandidate = resolvedProf?.studentRef || user?.studentId || "";
        const rawProfClassId = resolvedProf?.classId || user?.classId || "";
        const isCorruptDriverRef =
          looksLikeDriverIdString(rawRefCandidate) || looksLikeDriverIdString(rawProfClassId);
        const fallbackStudentId = !isCorruptDriverRef && isValidSafeEntityId(resolvedProf?.studentRef)
          ? resolvedProf?.studentRef
          : !isCorruptDriverRef && isValidSafeEntityId(user?.studentId)
          ? user?.studentId
          : "";
        const fallbackSchoolId = isValidSafeEntityId(resolvedProf?.schoolId)
          ? resolvedProf?.schoolId
          : isValidSafeEntityId(user?.schoolId)
          ? user?.schoolId
          : defaultSchoolId;
        if (candidateMap.size === 0 && fallbackStudentId && fallbackSchoolId) {
          try {
            const slotRecoveryCheck = await checkLinkedStudentsSlotValidity({
              uid,
              students: [{ id: fallbackStudentId, schoolId: fallbackSchoolId }],
              defaultSchoolId: fallbackSchoolId,
            });
            if (slotRecoveryCheck.displacedStudents.length === 0) {
              const foundByRef = await findStudentInSchoolRemote(
                fallbackSchoolId,
                fallbackStudentId,
                user?.admissionNo
              );
              if (foundByRef && foundByRef.id) {
                const sanitized = sanitizeStudentLink({
                  ...foundByRef,
                  type: "STUDENT",
                  schoolId: foundByRef.schoolId || fallbackSchoolId,
                  schoolName: (foundByRef as any).schoolName || user?.schoolName || "",
                });
                if (sanitized) {
                  const rk = getStudentLinkKey(sanitized, fallbackSchoolId);
                  candidateMap.set(rk, sanitized);
                  void saveUserLinkedStudents(uid, [sanitized], rk);
                }
              }
            }
          } catch {}
        }

        const candidates = Array.from(candidateMap.values());
        if (candidates.length === 0) {
          if (prunedCorruptRemote || (remoteHasExplicitList && linkedStudents.length > 0 && !isDirectStudentLoginProvider)) {
            setLinkedStudents([]);
            setActiveStudentKey("");
            try {
              setLocalUserLinkedStudents(uid, [], "");
              localStorage.setItem("nst_linked_students", "[]");
              localStorage.setItem(`nst_user_linked_students_${uid}`, JSON.stringify({ students: [], activeStudentKey: "" }));
            } catch {}
            if (prunedCorruptRemote) {
              void saveUserLinkedStudents(uid, [], "");
            }
          }
          return;
        }

        // Verify every candidate against each school's authoritative cloud student roster AND ID-Card link slot limit (Lite=1, Elite=2, Ultra=4)
        const { validStudents, removedStudents: rosterRemoved, verifiedAnySchool } =
          await verifyLinkedStudentsAuthoritative(candidates, defaultSchoolId);

        const slotValidity = await checkLinkedStudentsSlotValidity({
          uid,
          students: validStudents,
          defaultSchoolId,
        });

        const displacedStudents = slotValidity.displacedStudents || [];
        const removedStudents = [...rosterRemoved, ...displacedStudents];

        if (!mounted) return;

        const cleanedValid = (slotValidity.activeStudents || []).map(sanitizeStudentLink).filter(Boolean);
        const removedIds = new Set(removedStudents.map((r: any) => getStudentLinkKey(r, defaultSchoolId)));

        setLinkedStudents(cleanedValid);

        // Pick a valid active student key
        let nextActiveKey = "";
        if (typeof window !== "undefined") {
          const sp = new URLSearchParams(window.location.search);
          const urlSid = sp.get("studentId");
          const urlSchId = sp.get("schoolId");
          if (urlSid) {
            const foundUrl = cleanedValid.find(
              (s: any) => s.id === urlSid && (!urlSchId || s.schoolId === urlSchId)
            );
            if (foundUrl) nextActiveKey = getStudentLinkKey(foundUrl, defaultSchoolId);
          } else if (urlSchId) {
            const foundBySchool = cleanedValid.find((s: any) => s.schoolId === urlSchId);
            if (foundBySchool) nextActiveKey = getStudentLinkKey(foundBySchool, defaultSchoolId);
          }
        }

        if (!nextActiveKey) {
          const preferredKey =
            (!removedIds.has(activeStudentKey) && activeStudentKey) ||
            bundle?.activeStudentKey ||
            bundle?.activeStudentId ||
            "";
          const stillValidPreferred = cleanedValid.find(
            (s: any) =>
              getStudentLinkKey(s, defaultSchoolId) === preferredKey || s.id === preferredKey
          );
          nextActiveKey = stillValidPreferred
            ? getStudentLinkKey(stillValidPreferred, defaultSchoolId)
            : cleanedValid[0]
            ? getStudentLinkKey(cleanedValid[0], defaultSchoolId)
            : "";
        }

        setActiveStudentKey(nextActiveKey);

        if (removedStudents.length > 0 || verifiedAnySchool || slotValidity.verifiedAny || cleanedValid.length > 0) {
          try {
            setLocalUserLinkedStudents(uid, cleanedValid, nextActiveKey);
            localStorage.setItem("nst_linked_students", JSON.stringify(cleanedValid));
            localStorage.setItem(
              `nst_user_linked_students_${uid}`,
              JSON.stringify({ students: cleanedValid, activeStudentKey: nextActiveKey })
            );
          } catch {}
          if (removedStudents.length > 0 || prunedCorruptRemote) {
            void saveUserLinkedStudents(uid, cleanedValid, nextActiveKey);
            void syncLinkedStudentsToPushSubscription(uid, cleanedValid);
            if (displacedStudents.length > 0) {
              const dispNames = displacedStudents.map((s: any) => s.name).filter(Boolean).slice(0, 2).join(", ");
              toast.warning(
                dispNames
                  ? `🔄 ${dispNames} ka ID Card doosre account/device me link hone se is ID se link hat gaya hai.`
                  : "🔄 Yeh ID Card doosre account me link hone se yahan se unlink ho gaya hai."
              );
              if (isDirectStudentLoginProvider && cleanedValid.length === 0 && onLogout) {
                setTimeout(() => {
                  try { onLogout(); } catch {}
                }, 700);
              }
            } else {
              const removedNames = rosterRemoved
                .map((s: any) => String(s?.name || "").trim())
                .filter((n: string) => Boolean(n) && n.toLowerCase() !== "name" && n.toLowerCase() !== "student")
                .slice(0, 2)
                .join(", ");
              toast.info(
                removedNames
                  ? `स्कूल से हटाए गए छात्र (${removedNames}) आपके अकाउंट से अपने-आप हटा दिए गए।`
                  : "स्कूल से हटाए गए छात्र आपके अकाउंट से हटा दिए गए।"
              );
            }
          }
        }
      } catch {}
      finally {
        window.clearTimeout(safetyTimer);
        if (mounted) setHydratingLinkedAccount(false);
      }
    };

    void hydrateAndPrune();
    return () => {
      mounted = false;
      window.clearTimeout(safetyTimer);
    };
  }, [uid, isExplicitAdmin, isTeacherRole, isAccountantRole, defaultSchoolId, isDirectStudentLoginProvider]);

  // Real-time ID Card link displacement listener (automatically unlinks from older account/device when linked elsewhere)
  const linkedSlotWatchSig = linkedStudents
    .map((s: any) => `${s?.schoolId || defaultSchoolId}__${s?.id || ""}`)
    .sort()
    .join("|");

  useEffect(() => {
    if (!uid || isExplicitAdmin || isTeacherRole || isAccountantRole || linkedStudents.length === 0) {
      return;
    }

    const unsub = subscribeToStudentLinkSlots({
      uid,
      students: linkedStudents,
      defaultSchoolId,
      onDisplaced: (displacedSt, record) => {
        const stSchool = String(displacedSt?.schoolId || defaultSchoolId || "").trim();
        const guardKey = `${stSchool}__${displacedSt?.id || ""}`;
        if (pendingSlotRegistrationKeysRef.current.has(guardKey)) return;

        setLinkedStudents((prev) => {
          const remaining = prev.filter(
            (item: any) =>
              !(
                String(item?.id) === String(displacedSt?.id) &&
                String(item?.schoolId || defaultSchoolId) === stSchool
              )
          );
          if (remaining.length === prev.length) return prev;

          const nextActive = remaining[0] ? getStudentLinkKey(remaining[0], defaultSchoolId) : "";
          setActiveStudentKey(nextActive);

          try {
            setLocalUserLinkedStudents(uid, remaining, nextActive);
            localStorage.setItem("nst_linked_students", JSON.stringify(remaining));
            localStorage.setItem(
              `nst_user_linked_students_${uid}`,
              JSON.stringify({ students: remaining, activeStudentKey: nextActive })
            );
            if (remaining[0]) {
              localStorage.setItem("nst_current_user", JSON.stringify(remaining[0]));
            }
          } catch {}

          void saveUserLinkedStudents(uid, remaining, nextActive);
          void syncLinkedStudentsToPushSubscription(uid, remaining);

          toast.warning(
            `🔄 ${displacedSt?.name || "Student"} ka ID Card doosre ID/device me link ho gaya (${record.planName} Plan limit: ${record.limit}). Is account se link automatic hata diya gaya.`
          );

          if (isDirectStudentLoginProvider && remaining.length === 0 && onLogout) {
            setTimeout(() => {
              try { onLogout(); } catch {}
            }, 800);
          }
          return remaining;
        });
      },
    });

    return () => {
      unsub();
    };
  }, [uid, isExplicitAdmin, isTeacherRole, isAccountantRole, defaultSchoolId, isDirectStudentLoginProvider, linkedSlotWatchSig]);

  // Auto-attach siblings linked via Admin (familyGroupId / siblingStudentIds) to the Parent's linkedStudents list
  useEffect(() => {
    const schoolIdToCheck = linkedEntity?.schoolId;
    if (!schoolIdToCheck || !linkedEntity?.id || isExplicitAdmin || isTeacherRole) return;
    let mounted = true;
    getStudents(schoolIdToCheck)
      .then((schoolList) => {
        if (!mounted || !Array.isArray(schoolList) || schoolList.length === 0) return;
        const freshSelf = schoolList.find((s) => s.id === linkedEntity.id) || linkedEntity;
        const famId = freshSelf.familyGroupId;
        const sibIds: string[] = Array.isArray(freshSelf.siblingStudentIds) ? freshSelf.siblingStudentIds : [];
        if (!famId && sibIds.length === 0) return;

        const matchingSiblings = schoolList.filter((s) => {
          if (!s || s.id === freshSelf.id) return false;
          if (sibIds.includes(s.id)) return true;
          if (famId && s.familyGroupId === famId) return true;
          return false;
        });
        if (matchingSiblings.length === 0) return;

        let manuallyUnlinked = new Set<string>();
        try {
          const rawUnlinked = uid ? localStorage.getItem(`nst_user_manual_unlink_${uid}`) : null;
          if (rawUnlinked) manuallyUnlinked = new Set(JSON.parse(rawUnlinked));
        } catch {}

        setLinkedStudents((prev) => {
          const map = new Map<string, any>();
          prev.forEach((s: any) => map.set(getStudentLinkKey(s, defaultSchoolId), s));
          let changed = false;
          matchingSiblings.forEach((sib) => {
            const sanitized = sanitizeStudentLink({ ...sib, schoolId: sib.schoolId || schoolIdToCheck });
            if (!sanitized) return;
            const k = getStudentLinkKey(sanitized, defaultSchoolId);
            if (manuallyUnlinked.has(k) || (sanitized.id && manuallyUnlinked.has(String(sanitized.id)))) {
              return;
            }
            if (!map.has(k)) {
              map.set(k, sanitized);
              changed = true;
            }
          });
          return changed ? Array.from(map.values()) : prev;
        });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [linkedEntity?.id, linkedEntity?.schoolId, isExplicitAdmin, isTeacherRole]);

  // Listen for ServiceWorker, Android Native Bridge, and In-App Banner push navigation while app is open
  useEffect(() => {
    if (typeof window === "undefined") return;

    const persistAndDispatchThread = (detail: {
      threadType: string;
      classId?: string;
      teacherId?: string;
      studentId?: string;
    }) => {
      try {
        sessionStorage.setItem("nsta_pending_open_thread", JSON.stringify(detail));
      } catch {}
      window.dispatchEvent(new CustomEvent("nsta-messenger-open-thread", { detail }));
    };

    const handlePushNavigationPayload = (data: any, skipVoice = false) => {
      if (!data) return;
      const suppressVoice =
        skipVoice ||
        data.voiceSpeak === false ||
        data.voiceSpeak === "0" ||
        String(data.voiceSpeak || "").toLowerCase() === "false" ||
        String(data.threadType || "").toUpperCase() === "TEACHER_CHAT" ||
        String(data.threadType || "").toUpperCase() === "STUDENT_CHAT" ||
        String(data.notifType || "").toUpperCase() === "TEACHER_CHAT" ||
        String(data.notifType || "").toUpperCase() === "STUDENT_CHAT" ||
        String(data.url || "").includes("subTab=teacher") ||
        String(data.url || "").includes("subTab=friend");
      if (!suppressVoice && (data.title || data.body)) {
        const safeFee = formatPrivacySafeFeeNotification({
          type: data.notifType,
          title: data.title,
          body: data.body,
        });
        speakNotification(safeFee.title || "स्कूल सूचना", safeFee.body || "", {
          dedupeKey: data.id || `tap_${safeFee.title || ""}_${safeFee.body || ""}`,
        });
      }

      if (data.studentId && data.schoolId) {
        setActiveStudentKey(`${data.schoolId}__${data.studentId}`);
      } else if (data.studentId) {
        setActiveStudentKey(data.studentId);
      } else if (data.schoolId) {
        const matchBySchool = linkedStudents.find((s) => s.schoolId === data.schoolId);
        if (matchBySchool) setActiveStudentKey(getStudentLinkKey(matchBySchool, defaultSchoolId));
      }

      let resolvedTab = "";
      let parsedSubTab = String(data.subTab || "").trim().toLowerCase();
      let parsedClassId = String(data.classId || "").trim();
      let parsedTeacherId = String(data.teacherId || "").trim();
      let parsedStudentId = String(data.studentId || "").trim();

      if (typeof data.url === "string" && data.url.trim()) {
        try {
          const u = new URL(data.url, window.location.origin);
          const t = u.searchParams.get("schoolTab") || u.searchParams.get("tab");
          if (t) resolvedTab = t;
          if (!parsedSubTab) parsedSubTab = String(u.searchParams.get("subTab") || u.searchParams.get("thread") || "").trim().toLowerCase();
          if (!parsedClassId) parsedClassId = String(u.searchParams.get("classId") || "").trim();
          if (!parsedTeacherId) parsedTeacherId = String(u.searchParams.get("teacherId") || "").trim();
          if (!parsedStudentId) parsedStudentId = String(u.searchParams.get("studentId") || "").trim();
        } catch {}
      }

      const notifTypeUpper = String(data.notifType || data.type || "").trim().toUpperCase();
      const threadTypeUpper = String(data.threadType || "").trim().toUpperCase();

      if (!resolvedTab && (data.schoolTab || data.tab)) {
        resolvedTab = String(data.schoolTab || data.tab);
      } else if (!resolvedTab) {
        if (
          notifTypeUpper === "MONTHLY_FEE" ||
          notifTypeUpper === "FEE_RECEIPT" ||
          notifTypeUpper === "FEE_DEMAND" ||
          notifTypeUpper === "FEES"
        ) {
          resolvedTab = "fees";
        } else if (
          notifTypeUpper === "MESSENGER" ||
          notifTypeUpper === "CHAT" ||
          notifTypeUpper === "NSTA_MESSAGE" ||
          notifTypeUpper === "NSTA_MESSENGER" ||
          notifTypeUpper === "CLASS_GROUP" ||
          notifTypeUpper === "SCHOOL_DESK" ||
          notifTypeUpper === "TEACHER_CHAT" ||
          notifTypeUpper === "STUDENT_CHAT" ||
          notifTypeUpper === "CALL_INCOMING" ||
          Boolean(parsedSubTab)
        ) {
          resolvedTab = "channel";
        } else if (notifTypeUpper === "HOMEWORK") {
          resolvedTab = "homework";
        } else if (
          notifTypeUpper === "ATTENDANCE" ||
          notifTypeUpper === "ABSENTEE" ||
          notifTypeUpper === "SCANNER_ATTENDANCE"
        ) {
          resolvedTab = "attendance";
        } else if (notifTypeUpper === "MARKS" || notifTypeUpper === "EXAM_RESULT" || notifTypeUpper === "MARKSHEET") {
          resolvedTab = "exams";
        } else if (notifTypeUpper === "SCHOOL_NOTICE" || notifTypeUpper === "SCHOOL_HOLIDAY") {
          resolvedTab = "holidays";
        }
      }

      if (resolvedTab) {
        setRequestedTab(resolvedTab);
        window.dispatchEvent(
          new CustomEvent("school-portal-navigate-tab", {
            detail: {
              tab: resolvedTab,
              subTab: parsedSubTab,
              classId: parsedClassId,
              teacherId: parsedTeacherId,
              studentId: parsedStudentId,
              notifType: notifTypeUpper,
            },
          })
        );
      }

      const isMessengerTarget =
        resolvedTab === "channel" ||
        resolvedTab === "messenger" ||
        Boolean(parsedSubTab) ||
        Boolean(threadTypeUpper);

      if (isMessengerTarget) {
        const mappedThread =
          parsedSubTab === "school" || parsedSubTab === "desk" || threadTypeUpper === "SCHOOL_DESK" || notifTypeUpper === "SCHOOL_DESK"
            ? "school"
            : parsedSubTab === "teacher" || threadTypeUpper === "TEACHER_CHAT" || notifTypeUpper === "TEACHER_CHAT"
            ? "teacher"
            : parsedSubTab === "friend" || threadTypeUpper === "STUDENT_CHAT" || notifTypeUpper === "STUDENT_CHAT"
            ? "friend"
            : "class";
        persistAndDispatchThread({
          threadType: mappedThread,
          classId: parsedClassId || undefined,
          teacherId: parsedTeacherId || undefined,
          studentId: parsedStudentId || undefined,
        });
      }
    };

    // Hydrate cold-start deep link thread from URL search params on initial mount
    try {
      const sp = new URLSearchParams(window.location.search);
      const subTab = (sp.get("subTab") || sp.get("thread") || "").trim().toLowerCase();
      const sTab = (sp.get("schoolTab") || "").trim().toLowerCase();
      if (subTab || sTab === "messenger" || sTab === "channel") {
        const mappedThread =
          subTab === "school" || subTab === "desk"
            ? "school"
            : subTab === "teacher"
            ? "teacher"
            : subTab === "friend"
            ? "friend"
            : "class";
        persistAndDispatchThread({
          threadType: mappedThread,
          classId: (sp.get("classId") || "").trim() || undefined,
          teacherId: (sp.get("teacherId") || "").trim() || undefined,
          studentId: (sp.get("studentId") || "").trim() || undefined,
        });
      }
    } catch {}

    const handleSwMsg = (event: MessageEvent) => {
      const data = event.data;
      if (data?.type === "SCHOOL_PUSH_NAVIGATE") {
        handlePushNavigationPayload(data, false);
      }
    };
    const handleAndroidNavigate = (event: Event) => {
      const detail = (event as CustomEvent)?.detail;
      if (detail) handlePushNavigationPayload(detail, false);
    };
    const handleBannerNavigate = (event: Event) => {
      const detail = (event as CustomEvent)?.detail;
      if (detail) handlePushNavigationPayload(detail, true);
    };

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleSwMsg);
    }
    window.addEventListener("android-push-navigate", handleAndroidNavigate);
    window.addEventListener("school-push-navigate", handleBannerNavigate);

    return () => {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleSwMsg);
      }
      window.removeEventListener("android-push-navigate", handleAndroidNavigate);
      window.removeEventListener("school-push-navigate", handleBannerNavigate);
    };
  }, [linkedStudents, defaultSchoolId]);

  const isRealSchoolAdmin = isExplicitAdmin;
  const isRealTeacher = isTeacherRole || linkedEntity?.type === "TEACHER";
  const isRealStudent = !isExplicitAdmin && !isRealTeacher && !!linkedEntity;

  const canManageMultiSchools = Boolean(
    isSuperAdmin || rawRole === "SUPERADMIN" || isSuperAdminEmail(effectiveEmail)
  );

  useEffect(() => {
    const unsub = subscribeToAllSchools((list) => {
      const arr = Array.isArray(list) ? list : [];
      if (arr.length > 0) {
        setAllSchools(arr);
      } else {
        const local = getLocalSchools();
        if (local.length > 0) setAllSchools(local);
      }
    });
    return () => unsub();
  }, []);

  const fetchProfile = () => {
    if (isSuperAdmin || user?.provider === "qr_teacher_id") {
      setLoading(false);
      return;
    }
    let settled = false;
    const safetyTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        setLoading(false);
      }
    }, 1500);

    getSchoolUserProfile(uid, effectiveEmail)
      .then(p => {
        if (!settled) {
          settled = true;
          clearTimeout(safetyTimer);
        }
        setProfile(p);
        setLoading(false);
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(safetyTimer);
        }
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchProfile();
  }, [uid, isSuperAdmin, effectiveEmail]);

  const rawEffectiveSchoolId =
    (isExplicitAdmin && selectedAdminSchoolId)
      ? selectedAdminSchoolId
      : (linkedEntity?.schoolId || profile?.schoolId || user?.schoolId || defaultSchoolId || (allSchools[0]?.id || ""));
  const effectiveSchoolId = isValidSafeEntityId(rawEffectiveSchoolId)
    ? String(rawEffectiveSchoolId).trim()
    : (isValidSafeEntityId(defaultSchoolId) ? defaultSchoolId : (allSchools[0]?.id || ""));

  // ── CENTRALIZED SCHOOL UNINSTALL GUARD PIN SYNC (ONE SCHOOL PIN FOR ALL ROLES & DEVICES) ──
  useEffect(() => {
    const targetSchoolId = (effectiveSchoolId || "").trim();
    if (!targetSchoolId) return;
    let cancelled = false;

    const applySchoolSecurityPin = async () => {
      try {
        let schoolObj: School | null =
          allSchools.find((s) => s.id === targetSchoolId) ||
          getLocalSchools().find((s) => s.id === targetSchoolId) ||
          null;

        if (!schoolObj || (!schoolObj.uninstallGuardPinHash && !schoolObj.lockCode && schoolObj.uninstallPinRequired === undefined)) {
          const remoteSchool = await getSchool(targetSchoolId).catch(() => null);
          if (remoteSchool) schoolObj = remoteSchool;
        }
        if (cancelled) return;

        const pinRequired = schoolObj?.uninstallPinRequired !== false;
        syncUninstallPinRequiredToNative(pinRequired, targetSchoolId);

        let targetHash = (schoolObj?.uninstallGuardPinHash || "").trim();
        if (!targetHash && schoolObj?.lockCode && schoolObj.lockCodeActive !== false) {
          targetHash = await computeDeviceAdminPinHash(String(schoolObj.lockCode).trim());
        }

        // Auto-migrate legacy local Admin PIN up to School cloud record so Student/Staff phones get it
        if (!targetHash && isExplicitAdmin) {
          const legacyHash = getCachedSchoolAdminPinHash(targetSchoolId);
          if (legacyHash) {
            targetHash = legacyHash;
            updateSchool(targetSchoolId, {
              uninstallGuardPinHash: legacyHash,
              uninstallGuardPinUpdatedAt: new Date().toISOString(),
            }).catch(() => {});
          }
        }

        if (!targetHash) {
          targetHash = getCachedSchoolAdminPinHash(targetSchoolId);
        }

        if (targetHash && !cancelled) {
          syncSchoolAdminPinHashToNative(targetHash, targetSchoolId);
        }
      } catch {}
    };

    void applySchoolSecurityPin();
    return () => {
      cancelled = true;
    };
  }, [effectiveSchoolId, allSchools, isExplicitAdmin]);

  const [dualPortalChoice, setDualPortalChoice] = useState<"AUTO" | "TEACHER" | "ACCOUNTANT">("AUTO");
  const [dualRoleMatch, setDualRoleMatch] = useState<{
    hasTeacher: boolean;
    hasAccountant: boolean;
    teacherRec?: any;
    accountantRec?: any;
  }>({ hasTeacher: false, hasAccountant: false });

  useEffect(() => {
    if (!effectiveSchoolId || isExplicitAdmin || (!isRealTeacher && !isAccountantRole)) {
      setDualRoleMatch({ hasTeacher: false, hasAccountant: false });
      return;
    }
    let cancelled = false;
    const normPhone = (p?: string) => String(p || "").replace(/[^0-9]/g, "").slice(-10);
    const normName = (n?: string) => String(n || "").trim().toLowerCase();
    const myId = linkedEntity?.id || profile?.teacherRef || uid || "";
    const myPhone = normPhone(user?.mobile || user?.phone || linkedEntity?.phone || "");
    const myName = normName(linkedEntity?.name || profile?.name || user?.name || displayName || "");

    const evaluateDual = (teacherPool: any[], accPool: any[]) => {
      if (cancelled) return;
      const tMatch = (teacherPool || []).find(
        (t) =>
          t &&
          isActiveSchoolTeacherRecord(t) &&
          (t.id === myId ||
            (myPhone.length >= 8 && normPhone(t.phone) === myPhone) ||
            (myName && normName(t.name) === myName))
      );
      const aMatch = (accPool || []).find(
        (a) =>
          a &&
          a.active !== false &&
          (a.id === myId ||
            a.teacherRef === myId ||
            (tMatch && (a.teacherRef === tMatch.id || a.id === tMatch.id)) ||
            (myPhone.length >= 8 && normPhone(a.phone) === myPhone) ||
            (myName && normName(a.name) === myName))
      );
      setDualRoleMatch({
        hasTeacher: Boolean(tMatch || isRealTeacher),
        hasAccountant: Boolean(aMatch || isAccountantRole),
        teacherRec: tMatch,
        accountantRec: aMatch,
      });
    };

    try {
      const delSet = getDeletedTeacherIds(effectiveSchoolId);
      const localTeachers: any[] = JSON.parse(
        localStorage.getItem(`nst_school_teachers_${effectiveSchoolId}`) || "[]"
      ).filter((t: any) => isActiveSchoolTeacherRecord(t) && !delSet.has(t.id));
      const localAccs = getLocalAccountants(effectiveSchoolId);
      evaluateDual(localTeachers, localAccs);
    } catch {}

    Promise.all([
      getTeachers(effectiveSchoolId).catch(() => []),
      getAccountants(effectiveSchoolId).catch(() => []),
    ])
      .then(([ts, accs]) => evaluateDual(ts || [], accs || []))
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [effectiveSchoolId, isExplicitAdmin, isRealTeacher, isAccountantRole, uid, linkedEntity?.id]);

  // ── QR SCAN & MANUAL INPUT HANDLER ──────────────────────────────────────────
  const handleLinkSuccess = async (decodedRaw: string, targetType: "AUTO" | "STUDENT" | "TEACHER" = "AUTO") => {
    setLinkError(null);
    const raw = (decodedRaw || "").trim();
    if (!raw) return;

    try {
      const isHttpUrl =
        /^https?:\/\//i.test(raw) ||
        raw.startsWith("/?") ||
        /[?&]verify=doc(?:&|#|$)/i.test(raw) ||
        /[?&]type=idcard(?:&|#|$)/i.test(raw);
      let parsedUrl: URL | null = null;
      if (isHttpUrl) {
        try {
          const normalizedUrl = /^https?:\/\//i.test(raw)
            ? raw
            : raw.startsWith("/")
            ? `https://nsta.app${raw}`
            : raw.startsWith("?")
            ? `https://nsta.app/${raw}`
            : `https://${raw}`;
          parsedUrl = new URL(normalizedUrl);
        } catch {}
      }
      const urlVerifyType = (parsedUrl?.searchParams.get("type") || "").toLowerCase();
      const urlSchoolParam = (parsedUrl?.searchParams.get("s") || parsedUrl?.searchParams.get("schoolId") || parsedUrl?.searchParams.get("school") || "").trim();
      const urlUserParam = (
        parsedUrl?.searchParams.get("u") ||
        parsedUrl?.searchParams.get("studentId") ||
        parsedUrl?.searchParams.get("student") ||
        parsedUrl?.searchParams.get("uid") ||
        ""
      ).trim();
      const urlRoleParam = (parsedUrl?.searchParams.get("role") || "").toLowerCase();

      // 0. Bus Driver ID Card QR / Driver Console URL Detection
      if (
        raw.includes("NSTA-SCHOOL-DRIVER") ||
        raw.includes("NSTA-DRIVER") ||
        urlVerifyType === "driver_id" ||
        /[?&]type=driver_id(?:&|#|$)/i.test(raw) ||
        /[?&]driverConsole=1(?:&|#|$)/i.test(raw)
      ) {
        if (targetType === "STUDENT") {
          setLinkError("यह Bus Driver ID Card है — भाई-बहन जोड़ने के लिए Student ID Card स्कैन करें।");
          return;
        }

        let drvSchoolId = urlSchoolParam && isValidSafeEntityId(urlSchoolParam) ? urlSchoolParam : effectiveSchoolId;
        let drvBusId = (parsedUrl?.searchParams.get("busId") || parsedUrl?.searchParams.get("driverId") || "").trim();
        let drvBusNumber = "School Bus";
        let drvRoute = "School Bus Route";
        let drvName = "Bus Driver";
        let drvPhone = "";
        let drvSchoolCode = "";
        let drvSchoolName = "";

        if (raw.includes("NSTA-SCHOOL-DRIVER:") || raw.includes("NSTA-DRIVER:")) {
          const drvPrefix = raw.includes("NSTA-SCHOOL-DRIVER:") ? "NSTA-SCHOOL-DRIVER:" : "NSTA-DRIVER:";
          const token = raw.split(drvPrefix)[1] || "";
          const cleanToken = token.split("\n")[0].split("\r")[0];
          const parts = cleanToken.split(":").map((p) => {
            try { return decodeURIComponent(p); } catch { return p; }
          });
          if (parts[0] && isValidSafeEntityId(parts[0])) drvSchoolId = parts[0];
          if (parts[1] && isValidSafeEntityId(parts[1])) drvBusId = parts[1];
          if (parts[2]) drvBusNumber = parts[2];
          if (parts[3]) drvRoute = parts[3];
          if (parts[4]) drvName = parts[4];
          if (parts[5]) drvPhone = parts[5];
          if (parts[6]) drvSchoolCode = parts[6];
          if (parts[7]) drvSchoolName = parts[7];
        }

        const safeBusId = drvBusId || "bus_driver";
        if (!isValidSafeEntityId(drvSchoolId) || !isValidSafeEntityId(safeBusId)) {
          setLinkError("अमान्य Driver QR कोड — कृपया सही Bus Driver ID Card स्कैन करें।");
          return;
        }

        const driverRec = {
          type: "DRIVER",
          id: `driver_${safeBusId}`,
          schoolId: drvSchoolId,
          busId: safeBusId,
          busNumber: drvBusNumber,
          route: drvRoute,
          driverName: drvName,
          driverPhone: drvPhone,
          schoolCode: drvSchoolCode,
          schoolName: drvSchoolName,
          linkedAt: new Date().toISOString(),
        };
        try {
          if (uid) localStorage.setItem(`nst_school_linked_driver_${uid}`, JSON.stringify(driverRec));
        } catch {}
        setLinkedDriver(driverRec);
        setHydratingLinkedAccount(false);
        setIsQrModalOpen(false);
        toast.success(`🚌 ${drvName} (${drvBusNumber}) — Driver Console खुल रहा है!`);
        return;
      }

      // 0B. Manual Driver ID / Mobile Number Detection (prevents Driver IDs from falling into Student Portal)
      if (
        targetType !== "TEACHER" &&
        !isHttpUrl &&
        !raw.includes("NSTA-SCHOOL:") &&
        !raw.includes("NSTA-SCHOOL-STAFF:") &&
        !raw.startsWith("DPS-RECEIPT") &&
        !raw.includes("AdmNo:")
      ) {
        if (looksLikeDriverIdString(raw) && targetType === "STUDENT") {
          setLinkError("यह Bus Driver ID है — कृपया Driver Portal से लॉगिन करें (भाई-बहन में सिर्फ Student ID जोड़ें)।");
          return;
        }
        const matchedDriver = await resolveDriverFromLocalAndCloudStores(
          raw,
          effectiveSchoolId,
          allSchools
        ).catch(() => null);
        if (matchedDriver) {
          if (targetType === "STUDENT") {
            // Check if the entered phone/text also matches a student; only block if it's purely a driver or looks like a driver ID
            const localStus = getLocalStudents(effectiveSchoolId);
            const digits10 = raw.replace(/\D/g, "").slice(-10);
            const matchesStu = !looksLikeDriverIdString(raw) && localStus.some((s: any) =>
              (s?.admissionNo && s.admissionNo.toLowerCase() === raw.toLowerCase()) ||
              (s?.rollNo && s.rollNo === raw) ||
              (digits10.length >= 10 && String(s?.phone || "").replace(/\D/g, "").slice(-10) === digits10)
            );
            if (!matchesStu) {
              setLinkError("यह नंबर / ID Bus Driver के नाम पर पंजीकृत है — कृपया Driver Portal से लॉगिन करें।");
              return;
            }
          } else {
            const driverRec = {
              type: "DRIVER",
              id: matchedDriver.id,
              schoolId: matchedDriver.schoolId || effectiveSchoolId,
              busId: matchedDriver.busId || matchedDriver.driverId || "bus_driver",
              busNumber: matchedDriver.busNumber || "School Bus",
              route: matchedDriver.busRoute || matchedDriver.route || "School Bus Route",
              driverName: matchedDriver.driverName || matchedDriver.name || "Bus Driver",
              driverPhone: matchedDriver.driverPhone || matchedDriver.mobile || "",
              schoolCode: matchedDriver.schoolCode || "",
              schoolName: matchedDriver.schoolName || "",
              linkedAt: new Date().toISOString(),
            };
            try {
              if (uid) localStorage.setItem(`nst_school_linked_driver_${uid}`, JSON.stringify(driverRec));
            } catch {}
            setLinkedDriver(driverRec);
            setHydratingLinkedAccount(false);
            setIsQrModalOpen(false);
            toast.success(`🚌 ${driverRec.driverName} (${driverRec.busNumber}) — Driver Console खुल रहा है!`);
            return;
          }
        }
      }

      // 1. Staff / Teacher Detection
      const isExplicitTeacher = targetType === "TEACHER";
      const hasStaffToken =
        raw.includes("NSTA-SCHOOL-STAFF:") ||
        raw.includes("NSTA-STAFF:") ||
        raw.includes("NSTA-SCHOOL-TEACHER:") ||
        (urlVerifyType === "idcard" && (urlRoleParam === "staff" || urlRoleParam === "admin"));
      const hasTeacherQrPrefix =
        hasStaffToken ||
        raw.startsWith("STAFF:") ||
        raw.startsWith("TEACHER:") ||
        (!isHttpUrl && raw.includes("TEACHER")) ||
        raw.toUpperCase().startsWith("TEA-") ||
        raw.toUpperCase().startsWith("EMP-");

      // Check whether entered text / code matches an existing teacher in cache
      let matchedTeacher: any = null;
      if (
        !hasTeacherQrPrefix &&
        targetType !== "STUDENT" &&
        !isHttpUrl &&
        !raw.includes("NSTA-SCHOOL:") &&
        !raw.startsWith("DPS-RECEIPT") &&
        !raw.includes("AdmNo:")
      ) {
        const qClean = raw.toLowerCase().trim();
        const cleanDigits = qClean.replace(/\D/g, "");
        try {
          const delSet = getDeletedTeacherIds(effectiveSchoolId);
          const cachedT: any[] = JSON.parse(localStorage.getItem(`nst_school_teachers_${effectiveSchoolId}`) || "[]")
            .filter((t: any) => isActiveSchoolTeacherRecord(t) && !delSet.has(t.id));
          const cachedS: any[] = JSON.parse(localStorage.getItem(`nst_school_staff_${effectiveSchoolId}`) || "[]")
            .filter((s: any) => isActiveStaffRecord(s) && !delSet.has(s.id));
          const pool = [...cachedT, ...cachedS];
          matchedTeacher = pool.find((t: any) => {
            if (!t) return false;
            const tPhone = (t.phone || "").replace(/\D/g, "");
            return (
              (t.id && t.id.toLowerCase() === qClean) ||
              (t.employeeId && t.employeeId.toLowerCase() === qClean) ||
              (t.name && t.name.toLowerCase() === qClean) ||
              (cleanDigits.length >= 10 && tPhone && (tPhone === cleanDigits || tPhone.endsWith(cleanDigits.slice(-10))))
            );
          });
        } catch {}
      }

      if (isExplicitTeacher || hasTeacherQrPrefix || matchedTeacher) {
        let teacherId = matchedTeacher?.id || "";
        let teacherName = matchedTeacher?.name || "Teacher";
        let schId = matchedTeacher?.schoolId || effectiveSchoolId;

        if (raw.includes("NSTA-SCHOOL-STAFF:") || raw.includes("NSTA-STAFF:") || raw.includes("NSTA-SCHOOL-TEACHER:")) {
          const prefix = raw.includes("NSTA-SCHOOL-STAFF:")
            ? "NSTA-SCHOOL-STAFF:"
            : raw.includes("NSTA-STAFF:")
            ? "NSTA-STAFF:"
            : "NSTA-SCHOOL-TEACHER:";
          const token = raw.split(prefix)[1] || "";
          const clean = token.split("\n")[0].split("\r")[0];
          const parts = clean.split(":").map((p) => {
            try { return decodeURIComponent(p); } catch { return p; }
          });
          if (parts[0]) schId = parts[0];
          if (parts[1]) teacherId = parts[1];
          if (parts[4]) teacherName = parts[4];
          else if (parts[2]) teacherName = parts[2];
        } else if (urlUserParam && isValidSafeEntityId(urlUserParam)) {
          teacherId = urlUserParam;
          if (urlSchoolParam && isValidSafeEntityId(urlSchoolParam)) schId = urlSchoolParam;
        } else if (!isHttpUrl && raw.includes(":") && !raw.startsWith("DPS-RECEIPT")) {
          const parts = raw.split(":").map((p) => {
            try { return decodeURIComponent(p); } catch { return p; }
          });
          if (parts[1]) schId = parts[1];
          if (parts[2]) teacherId = parts[2];
          if (parts[4]) teacherName = parts[4];
          else if (parts[3]) teacherName = parts[3];
        } else if (matchedTeacher) {
          teacherId = matchedTeacher.id;
          teacherName = matchedTeacher.name;
          if (matchedTeacher.schoolId) schId = matchedTeacher.schoolId;
        } else if (!isHttpUrl) {
          // Manual input: Mobile number, Emp ID, or Teacher Name
          const qClean = raw.toLowerCase().trim();
          const cleanDigits = qClean.replace(/\D/g, "");
          try {
            const delSet = getDeletedTeacherIds(schId);
            const cachedT: any[] = JSON.parse(localStorage.getItem(`nst_school_teachers_${schId}`) || "[]")
              .filter((t: any) => isActiveSchoolTeacherRecord(t) && !delSet.has(t.id));
            const cachedS: any[] = JSON.parse(localStorage.getItem(`nst_school_staff_${schId}`) || "[]")
              .filter((s: any) => isActiveStaffRecord(s) && !delSet.has(s.id));
            const pool = [...cachedT, ...cachedS];
            const found = pool.find((t: any) => {
              if (!t) return false;
              const tPhone = (t.phone || "").replace(/\D/g, "");
              return (
                (t.id && t.id.toLowerCase() === qClean) ||
                (t.employeeId && t.employeeId.toLowerCase() === qClean) ||
                (t.name && t.name.toLowerCase() === qClean) ||
                (cleanDigits.length >= 10 && tPhone && (tPhone === cleanDigits || tPhone.endsWith(cleanDigits.slice(-10))))
              );
            });
            if (found) {
              teacherId = found.id;
              teacherName = found.name;
              if (found.schoolId) schId = found.schoolId;
            }
          } catch {}
          if (!teacherId) teacherId = `staff_${Date.now()}`;
        }

        if (!isValidSafeEntityId(teacherId) || (schId && !isValidSafeEntityId(schId))) {
          setLinkError("अमान्य Teacher QR कोड — कृपया सही Teacher / Staff ID Card स्कैन करें।");
          return;
        }

        const teacherRecord = {
          type: "TEACHER",
          id: teacherId,
          name: teacherName,
          schoolId: schId,
          linkedAt: new Date().toISOString(),
        };

        setLocalLinkedTeacher(uid, teacherRecord);
        setLinkedTeacher(teacherRecord);
        setIsQrModalOpen(false);
        return;
      }

      // 2. Student Detection (ID Card QR, DPS-RECEIPT, or Admission No)
      let studentId = "";
      let studentName = "";
      let admNo = "";
      let rollNo = "01";
      let classId = "";
      let extractedClassName = "";
      let schId = effectiveSchoolId;
      let extractedSchoolName = "";
      let extractedPhone = "";
      let extractedFather = "";
      let extractedMother = "";
      let extractedBlood = "";
      let extractedDob = "";
      let extractedAddress = "";
      let extractedFee: number | undefined = undefined;
      let resolvedQrToken = "";
      let resolvedQrExp = "";
      let isManualPlainText = false;
      let preMatchedCloudStudent: any = null;
      let preCloudCheckVerified = false;

      if (raw.includes("NSTA-SCHOOL:")) {
        const token = raw.split("NSTA-SCHOOL:")[1] || "";
        const clean = token.split("\n")[0].split("\r")[0];
        const parts = clean.split(":").map((p) => {
          try { return decodeURIComponent(p); } catch { return p; }
        });
        if (parts[0]) schId = parts[0];
        if (parts[1]) studentId = parts[1];
        if (parts[2]) rollNo = parts[2];
        if (parts[3]) classId = parts[3];
        if (parts[4]) studentName = parts[4];
        if (parts[5] && !parts[5].startsWith("NSTA-") && !parts[5].includes(":")) admNo = parts[5];
        if (parts[6]) extractedPhone = parts[6];

        if (parts.length >= 14) {
          extractedFather = parts[7] || "";
          extractedMother = parts[8] || "";
          extractedBlood = parts[9] || "";
          extractedDob = parts[10] || "";
          extractedAddress = parts[11] || "";
          if (parts[12] && !isNaN(Number(parts[12])) && Number(parts[12]) > 0) {
            extractedFee = Number(parts[12]);
          }
          extractedClassName = (parts[13] || "").trim();
          extractedSchoolName = (parts[14] || "").trim();
          if (parts[15]) resolvedQrToken = parts[15].trim();
          if (parts[16]) resolvedQrExp = parts[16].trim();
        } else {
          // Legacy shorter QR format fallback — NEVER inspect parts[0..2] (schoolId, studentId, rollNo)
          for (let i = 3; i < parts.length; i++) {
            if (i === 4 || i === 5 || i === 6) continue;
            const p = parts[i]?.trim();
            if (!p) continue;
            if (/^Class\s*\d+/i.test(p) || /^(Nursery|LKG|UKG|KG|Play|Prep)/i.test(p) || /^\d+(st|nd|rd|th)(\s*[A-Z])?$/i.test(p)) {
              extractedClassName = p;
              break;
            }
          }
          if (parts[9] && !isNaN(Number(parts[9])) && Number(parts[9]) > 0) {
            extractedFee = Number(parts[9]);
          }
          const lastPart = parts[parts.length - 1]?.trim();
          if (lastPart && lastPart.length >= 3 && isNaN(Number(lastPart)) && lastPart !== extractedClassName) {
            extractedSchoolName = lastPart;
          }
        }
      } else if (isHttpUrl && parsedUrl) {
        // Chrome-clickable Verification URL (?verify=doc&type=idcard&s=...&t=VTR-... or Admit Card / Fee Receipt / Certificate ?data=...)
        const urlTokenParam = (
          parsedUrl.searchParams.get("t") ||
          parsedUrl.searchParams.get("vt") ||
          parsedUrl.searchParams.get("verificationToken") ||
          ""
        ).trim();
        const urlAdmParam = (
          parsedUrl.searchParams.get("adm") ||
          parsedUrl.searchParams.get("admissionNo") ||
          ""
        ).trim();
        const urlExpParam = (parsedUrl.searchParams.get("exp") || "").trim();
        const urlDataRaw = (parsedUrl.searchParams.get("data") || "").trim();

        if (urlTokenParam) resolvedQrToken = urlTokenParam;
        if (urlExpParam) resolvedQrExp = urlExpParam;

        if (urlExpParam && isQrVerificationExpired(urlExpParam)) {
          setLinkError("यह Verification QR लिंक समाप्त (Expired) हो चुका है। कृपया नया आधिकारिक ID Card स्कैन करें।");
          return;
        }

        if (urlSchoolParam && isValidSafeEntityId(urlSchoolParam)) {
          schId = urlSchoolParam;
        }
        if (urlUserParam && isValidSafeEntityId(urlUserParam)) {
          studentId = urlUserParam;
        }
        if (urlAdmParam) admNo = urlAdmParam;

        if (urlDataRaw) {
          try {
            const dJson = JSON.parse(urlDataRaw);
            if (dJson && typeof dJson === "object") {
              if (!urlSchoolParam && dJson.sid && isValidSafeEntityId(dJson.sid)) schId = String(dJson.sid).trim();
              if (!studentId && dJson.uid && isValidSafeEntityId(dJson.uid)) studentId = String(dJson.uid).trim();
              if (!admNo && dJson.adm) admNo = String(dJson.adm).trim();
              if (!studentName && dJson.nm) studentName = String(dJson.nm).trim();
              if (dJson.rl) rollNo = String(dJson.rl).trim();
              if (!extractedClassName && dJson.cl) extractedClassName = String(dJson.cl).trim();
              if (!extractedFather && dJson.fn) extractedFather = String(dJson.fn).trim();
              if (!extractedMother && dJson.mn) extractedMother = String(dJson.mn).trim();
              if (!extractedSchoolName && dJson.sn) extractedSchoolName = String(dJson.sn).trim();
              if (!extractedPhone && dJson.ph) extractedPhone = String(dJson.ph).trim();
            }
          } catch {}
        }

        // Helper to match a student record against a VT2-... token (including cards printed/downloaded without qrIssuedAt)
        const matchesStudentVt2Local = (s: any, token: string): boolean => {
          if (!token || !token.startsWith("VT2-") || !s?.id) return false;
          const adms = Array.from(new Set([String(s.admissionNo || "").trim(), ""]));
          const explicitDates = [s.qrIssuedAt, s.createdAt, s.updatedAt].filter(Boolean) as string[];
          for (const admCand of adms) {
            for (const dt of explicitDates) {
              try {
                if (
                  buildStudentVerificationToken({
                    schoolId: schId,
                    studentId: s.id,
                    admissionNo: admCand,
                    issuedAt: dt,
                    expiresAt: s.qrExpiresAt,
                  }).token === token
                ) {
                  return true;
                }
              } catch {}
            }
            const nowMs = Date.now();
            for (let offsetDays = -1; offsetDays <= 60; offsetDays++) {
              try {
                const dayIso = new Date(nowMs - offsetDays * 86_400_000).toISOString();
                if (
                  buildStudentVerificationToken({
                    schoolId: schId,
                    studentId: s.id,
                    admissionNo: admCand,
                    issuedAt: dayIso,
                  }).token === token
                ) {
                  return true;
                }
              } catch {}
            }
          }
          return false;
        };

        // 1) Local cache lookup by ID, verificationToken, or admissionNo
        if (schId && isValidSafeEntityId(schId)) {
          const localList = getLocalStudents(schId);
          if (urlTokenParam) {
            const revokedLocal = localList.find(
              (s: any) => Array.isArray(s?.previousVerificationTokens) && s.previousVerificationTokens.includes(urlTokenParam)
            );
            if (revokedLocal) {
              setLinkError("पुराने सत्र का QR कार्ड समाप्त/रद्द (Revoked) हो चुका है। कृपया नया डिजिटल ID कार्ड स्कैन करें।");
              return;
            }
          }
          const localMatch = localList.find((s: any) => {
            if (!s || !isValidSafeEntityId(s.id)) return false;
            if (studentId && s.id === studentId) return true;
            if (urlTokenParam && s.verificationToken === urlTokenParam) return true;
            if (admNo && s.admissionNo && String(s.admissionNo).trim().toLowerCase() === admNo.toLowerCase()) return true;
            if (urlTokenParam && matchesStudentVt2Local(s, urlTokenParam)) return true;
            return false;
          });
          if (localMatch) {
            preMatchedCloudStudent = localMatch;
            studentId = localMatch.id;
            if (!admNo && localMatch.admissionNo) admNo = localMatch.admissionNo;
            if (!studentName && localMatch.name) studentName = localMatch.name;
            if (!classId && localMatch.classId) classId = localMatch.classId;
          }
        }

        // 2) Authoritative server verification for opaque VTR-/VT2- Verification Link QRs (works on brand-new devices with empty local cache!)
        if (urlTokenParam || studentId || urlVerifyType === "idcard") {
          try {
            const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
            const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 10000) : null;
            const vRes = await fetch("/api/qr/verify-id", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              ...(ctrl ? { signal: ctrl.signal } : {}),
              body: JSON.stringify({
                schoolId: schId,
                studentId,
                admissionNo: admNo,
                t: urlTokenParam,
                vt: urlTokenParam,
                exp: urlExpParam,
              }),
            });
            if (timer) window.clearTimeout(timer);
            if (vRes.ok) {
              const serverVerifyResp = await vRes.json().catch(() => null);
              if (
                serverVerifyResp &&
                serverVerifyResp.verified === false &&
                (serverVerifyResp.status === "EXPIRED" ||
                  serverVerifyResp.status === "REVOKED" ||
                  serverVerifyResp.status === "TOKEN_MISMATCH")
              ) {
                setLinkError(serverVerifyResp.reason || "ID Card QR सत्यापन विफल रहा (Expired/Revoked)।");
                return;
              }
              if (serverVerifyResp?.verified && serverVerifyResp?.studentId && isValidSafeEntityId(serverVerifyResp.studentId)) {
                studentId = serverVerifyResp.studentId;
                if (serverVerifyResp.schoolId && isValidSafeEntityId(serverVerifyResp.schoolId)) {
                  schId = serverVerifyResp.schoolId;
                }
                if (!studentName && serverVerifyResp.studentName) studentName = serverVerifyResp.studentName;
                if ((!rollNo || rollNo === "01") && serverVerifyResp.rollNo) rollNo = serverVerifyResp.rollNo;
                if (!classId && serverVerifyResp.classId && isValidSafeEntityId(serverVerifyResp.classId)) classId = serverVerifyResp.classId;
                if (!extractedClassName && serverVerifyResp.className) extractedClassName = serverVerifyResp.className;
                if (!extractedSchoolName && serverVerifyResp.schoolName) extractedSchoolName = serverVerifyResp.schoolName;
                if (!resolvedQrToken && serverVerifyResp.verificationToken) resolvedQrToken = serverVerifyResp.verificationToken;
                if (!resolvedQrExp && serverVerifyResp.qrExpiresAt) resolvedQrExp = serverVerifyResp.qrExpiresAt;
              }
            }
          } catch {}
        }

        // 3) Direct cloud roster fallback lookup if /api/qr/verify-id didn't resolve studentId (e.g. token stored only in Firestore/Supabase or local network hiccup)
        if (!studentId && schId && isValidSafeEntityId(schId)) {
          try {
            const cloudRes = await getActiveCloudStudents(schId, true);
            preCloudCheckVerified = cloudRes.cloudVerified;
            if (urlTokenParam) {
              const revokedRemote = cloudRes.rawAllRecords.find(
                (s: any) =>
                  (Array.isArray(s?.previousVerificationTokens) && s.previousVerificationTokens.includes(urlTokenParam)) ||
                  (s?.verificationToken === urlTokenParam && (s?.active === false || s?.isDeleted || s?.tcIssued || String(s?.qrStatus || "").toUpperCase() === "REVOKED"))
              );
              if (revokedRemote) {
                setLinkError("यह Student ID Card समाप्त/रद्द (Revoked/Inactive) हो चुका है। कृपया स्कूल से नया कार्ड प्राप्त करें।");
                return;
              }
            }
            const cloudMatch = cloudRes.students.find((s: any) => {
              if (!s || !isValidSafeEntityId(s.id)) return false;
              if (urlUserParam && s.id === urlUserParam) return true;
              if (urlTokenParam && s.verificationToken === urlTokenParam) return true;
              if (admNo && s.admissionNo && String(s.admissionNo).trim().toLowerCase() === admNo.toLowerCase()) return true;
              if (urlTokenParam && matchesStudentVt2Local(s, urlTokenParam)) return true;
              return false;
            });
            if (cloudMatch) {
              preMatchedCloudStudent = cloudMatch;
              studentId = cloudMatch.id;
              if (!admNo && cloudMatch.admissionNo) admNo = cloudMatch.admissionNo;
              if (!studentName && cloudMatch.name) studentName = cloudMatch.name;
              if (!classId && cloudMatch.classId) classId = cloudMatch.classId;
            }
          } catch {}
        }

        if (!studentId) {
          setLinkError("यह Student ID Card / Verification QR स्कूल रिकॉर्ड में नहीं मिला। कृपया नया आधिकारिक ID Card स्कैन करें या पंजीकृत Mobile No / Admission No डालें।");
          return;
        }
      } else if (raw.includes("AdmNo:") || raw.includes("ReceiptNo:") || raw.startsWith("DPS-RECEIPT")) {
        const lines = raw.split(/\r?\n/);
        const map: Record<string, string> = {};
        lines.forEach(l => {
          const idx = l.indexOf(":");
          if (idx !== -1) map[l.slice(0, idx).trim().toLowerCase()] = l.slice(idx + 1).trim();
        });
        if (map["schoolid"]) schId = map["schoolid"];
        if (map["school"] || map["schoolname"]) extractedSchoolName = map["school"] || map["schoolname"] || "";
        admNo = map["admno"] || map["admissionno"] || "";
        studentName = map["student"] || "Student";
        classId = map["classid"] || map["class"] || "";
        extractedClassName = map["class"] || "";
        studentId = map["studentid"] || (admNo ? `std_${admNo.replace(/[^a-zA-Z0-9]/g, "_")}` : `std_${Date.now()}`);
      } else {
        // Plain text Admission No, Roll No, or 10-digit Mobile No entered manually — NEVER mint a fake student from Driver IDs or unmatched text
        if (looksLikeDriverIdString(raw)) {
          setLinkError("यह Bus Driver ID स्कूल रिकॉर्ड में नहीं मिला। कृपया सही Driver QR या पंजीकृत मोबाइल नंबर दर्ज करें।");
          return;
        }
        isManualPlainText = true;
        admNo = raw;
      }

      // Enrich with authentic student data STRICTLY scoped to schId (never leak data across schools!)
      const rawDigits = raw.replace(/\D/g, "").slice(-10);
      const matchStudentInList = (pool: any[]) =>
        (studentId ? pool.find(s => s && s.id === studentId && (!s.schoolId || s.schoolId === schId)) : undefined) ||
        (admNo ? pool.find(s => s && s.admissionNo && String(s.admissionNo).trim().toLowerCase() === admNo.toLowerCase() && (!s.schoolId || s.schoolId === schId)) : undefined) ||
        (raw ? pool.find(s => {
          if (!s || (s.schoolId && s.schoolId !== schId)) return false;
          if (s.id === raw) return true;
          if (s.admissionNo && String(s.admissionNo).trim().toLowerCase() === raw.toLowerCase()) return true;
          if (s.rollNo && String(s.rollNo).trim() === raw) return true;
          if (rawDigits.length === 10) {
            const sp = String(s.phone || "").replace(/\D/g, "").slice(-10);
            const sw = String(s.whatsappNo || "").replace(/\D/g, "").slice(-10);
            if (sp === rawDigits || sw === rawDigits) return true;
          }
          if (studentName && s.name && String(s.name).trim().toLowerCase() === studentName.toLowerCase()) return true;
          return false;
        }) : undefined);

      const localStudents = getLocalStudents(schId).filter(s => !s.schoolId || s.schoolId === schId);
      const demoStudents = shouldUseDemoForSchool(schId)
        ? (getDemoSchoolDataset()?.students || [])
        : [];
      const allKnown = [...(preMatchedCloudStudent ? [preMatchedCloudStudent] : []), ...localStudents, ...demoStudents];
      let found = matchStudentInList(allKnown);

      if (!found && (!found?.name || isManualPlainText || (isHttpUrl && studentId))) {
        try {
          if (studentId) {
            const directSt = await getStudent(schId, studentId).catch(() => null);
            if (directSt) found = directSt as any;
          }
          if (!found) {
            const cloudRes = await getActiveCloudStudents(schId, true);
            preCloudCheckVerified = preCloudCheckVerified || cloudRes.cloudVerified;
            found = matchStudentInList(cloudRes.students);
          }
          // If still not found for manual input and user may belong to another known school, check other local/cloud schools
          if (!found && isManualPlainText && allSchools.length > 1) {
            for (const candSchool of allSchools.slice(0, 6)) {
              if (!candSchool?.id || candSchool.id === schId) continue;
              const remoteHit = await findStudentInSchoolRemote(
                candSchool.id,
                raw,
                raw,
                rawDigits.length === 10 ? rawDigits : undefined
              ).catch(() => null);
              if (remoteHit && remoteHit.id) {
                found = remoteHit as any;
                schId = found.schoolId || candSchool.id;
                break;
              }
            }
          }
        } catch {}
      }

      if (isManualPlainText && !found) {
        setLinkError(
          preCloudCheckVerified
            ? "यह Admission No / Roll No / Mobile No इस स्कूल के सक्रिय रिकॉर्ड में नहीं मिला। कृपया सही जानकारी डालें या Student ID Card QR स्कैन करें।"
            : "ऑफ़लाइन होने के कारण छात्र रिकॉर्ड सत्यापित नहीं हो सका। कृपया इंटरनेट चालू करें या Student ID Card QR स्कैन करें।"
        );
        return;
      }

      if (found) {
        if (found.id && (!studentId || studentId.startsWith("std_"))) studentId = found.id;
        if (found.name && (!studentName || studentName === "Student")) studentName = found.name;
        if (found.admissionNo) admNo = found.admissionNo;
      }

      const cleanAdmNo =
        found?.admissionNo ||
        (admNo && !admNo.startsWith("NSTA-") && !admNo.includes(":") && !admNo.includes("***") ? admNo : "") ||
        `ADM-${(studentId || "26").slice(-6).toUpperCase()}`;

      const safeFoundClassName =
        (found as any)?.className &&
        (found as any).className !== found?.rollNo &&
        !/^0\d+$/.test(String((found as any).className).trim())
          ? (found as any).className
          : "";

      const resolvedSchoolId = found?.schoolId || schId;
      const resolvedStudentId = found?.id || studentId || `std_${Date.now()}`;
      if (!isValidSafeEntityId(resolvedStudentId) || (resolvedSchoolId && !isValidSafeEntityId(resolvedSchoolId))) {
        setLinkError("अमान्य QR कोड — कृपया सही Student ID Card स्कैन करें।");
        return;
      }

      const safeResolvedName =
        String(studentName || found?.name || "").trim() &&
        String(studentName || found?.name || "").trim().toLowerCase() !== "name"
          ? String(studentName || found?.name).trim()
          : "Student";

      const finalRecord = {
        type: "STUDENT",
        id: resolvedStudentId,
        name: safeResolvedName,
        admissionNo: cleanAdmNo,
        rollNo: found?.rollNo || rollNo || "01",
        classId: found?.classId || classId || "cls_nursery",
        className: extractedClassName || safeFoundClassName || undefined,
        fatherName: extractedFather || found?.fatherName || "",
        motherName: extractedMother || found?.motherName || "",
        bloodGroup: extractedBlood || found?.bloodGroup || "",
        dateOfBirth: extractedDob || found?.dateOfBirth || "",
        address: extractedAddress || found?.address || "",
        phone: extractedPhone || found?.phone || "",
        monthlyFee: found?.monthlyFee ?? extractedFee,
        photoUrl: found?.photoUrl || "",
        verificationToken: resolvedQrToken || (found as any)?.verificationToken || undefined,
        qrExpiresAt: resolvedQrExp || (found as any)?.qrExpiresAt || undefined,
        schoolId: resolvedSchoolId,
        schoolName: extractedSchoolName || (found as any)?.schoolName || "",
        linkedAt: new Date().toISOString()
      };

      const recordCompositeKey = getStudentLinkKey(finalRecord, resolvedSchoolId);

      // Register into THAT school's isolated IndexedDB students cache without clobbering existing live database fields
      try {
        const curLocals = getLocalStudents(resolvedSchoolId);
        const existingLocal = curLocals.find(s => s.id === finalRecord.id || (s.admissionNo && s.admissionNo === finalRecord.admissionNo));
        const mergedStudent = {
          ...(existingLocal || {}),
          ...finalRecord,
          className: extractedClassName || safeFoundClassName || (existingLocal as any)?.className,
          monthlyFee: existingLocal?.monthlyFee ?? finalRecord.monthlyFee,
        };
        const updatedLocals = [mergedStudent, ...curLocals.filter(s => s.id !== mergedStudent.id)];
        setLocalStudents(resolvedSchoolId, updatedLocals as any);
      } catch {}

      // Persist updated user metadata locally + to cloud so future logins go straight to Student Portal without re-scanning QR
      const persistStudentBinding = (studentList: any[], primaryStudent: any) => {
        void saveUserLinkedStudents(uid, studentList, recordCompositeKey);
        void syncLinkedStudentsToPushSubscription(uid, studentList);
        void saveSchoolUserProfile({
          uid,
          schoolId: resolvedSchoolId,
          role: "SCHOOL_STUDENT",
          name: primaryStudent?.name || user?.name || displayName || "Student",
          email: effectiveEmail || user?.email || "",
          studentRef: primaryStudent?.id,
          classId: primaryStudent?.classId || "cls_nursery",
          sessionId: primaryStudent?.sessionId || getLocalSchools().find((s) => s.id === resolvedSchoolId)?.activeSessionId || profile?.sessionId || "",
        });
        try {
          const curRaw = localStorage.getItem("nst_current_user");
          const curObj = curRaw ? JSON.parse(curRaw) : (user || { id: uid, uid });
          const nextUserObj = {
            ...curObj,
            schoolId: resolvedSchoolId,
            schoolName: primaryStudent?.schoolName || curObj?.schoolName || "",
            studentId: primaryStudent?.id || curObj?.studentId,
            admissionNo: primaryStudent?.admissionNo || curObj?.admissionNo,
            classId: primaryStudent?.classId || curObj?.classId,
            className: primaryStudent?.className || curObj?.className,
            rollNo: primaryStudent?.rollNo || curObj?.rollNo,
            userType: "SCHOOL_STUDENT",
          };
          localStorage.setItem("nst_current_user", JSON.stringify(nextUserObj));
          localStorage.setItem("nsta_cached_user", JSON.stringify(nextUserObj));
          localStorage.setItem("nst_active_school_id", resolvedSchoolId);
          void saveUserToLive(nextUserObj, { immediate: true }).catch(() => {});
        } catch {}
      };

      const mergeLinkedList = (prevList: any[], recordToMerge: any) => {
        const filtered = prevList.filter((item) => {
          const itemSchool = item.schoolId || defaultSchoolId;
          if (itemSchool !== resolvedSchoolId) return true; // NEVER collide across different schools!
          if (item.id === recordToMerge.id) return false;
          if (
            item.admissionNo &&
            recordToMerge.admissionNo &&
            item.admissionNo.toLowerCase() === recordToMerge.admissionNo.toLowerCase()
          ) {
            return false;
          }
          return true;
        });
        return [...filtered, recordToMerge];
      };

      const guardKeyInitial = `${resolvedSchoolId}__${finalRecord.id}`;
      pendingSlotRegistrationKeysRef.current.add(guardKeyInitial);

      // Clear any previous manual unlink mark if user explicitly re-links this student
      try {
        if (uid) {
          const rawUnlinked = localStorage.getItem(`nst_user_manual_unlink_${uid}`);
          if (rawUnlinked) {
            const nextUnlinked = (JSON.parse(rawUnlinked) as string[]).filter(
              (x) => x !== recordCompositeKey && x !== String(finalRecord.id)
            );
            localStorage.setItem(`nst_user_manual_unlink_${uid}`, JSON.stringify(nextUnlinked));
          }
        }
      } catch {}

      // Append or update in multi-school + multi-student list using strict composite key (schoolId__studentId)
      const initialUpdatedList = mergeLinkedList(linkedStudents, finalRecord);
      setLinkedStudents(initialUpdatedList);
      setActiveStudentKey(recordCompositeKey);
      setHydratingLinkedAccount(false);
      setIsQrModalOpen(false);
      persistStudentBinding(initialUpdatedList, finalRecord);

      if (finalRecord.schoolName) {
        localStorage.setItem('nst_last_school_name', finalRecord.schoolName);
      }
      try {
        window.dispatchEvent(new CustomEvent('user-signed-up-prompt-notifications'));
      } catch {}

      // Live Remote Enrichment + Permanent Plan-Scoped Slot Registration (Lite=1, Elite=2, Ultra=4)
      void Promise.all([
        findStudentInSchoolRemote(resolvedSchoolId, finalRecord.id, finalRecord.admissionNo).catch(() => null),
        getSchool(resolvedSchoolId).catch(() => null),
      ]).then(async ([remoteSt, remoteSch]) => {
        const canonicalId = remoteSt?.id || finalRecord.id;
        const guardKeyCanonical = `${resolvedSchoolId}__${canonicalId}`;
        pendingSlotRegistrationKeysRef.current.add(guardKeyCanonical);
        try {
          const enrichedRecord = (remoteSt || remoteSch)
            ? {
                ...finalRecord,
                ...(remoteSt || {}),
                id: canonicalId,
                schoolId: resolvedSchoolId,
                schoolName: finalRecord.schoolName || remoteSch?.name || (remoteSt as any)?.schoolName || "",
                className: finalRecord.className || (remoteSt as any)?.className,
                monthlyFee: remoteSt?.monthlyFee ?? finalRecord.monthlyFee,
              }
            : finalRecord;

          const slotRes = await registerStudentIdCardLinkSlot({
            schoolId: resolvedSchoolId,
            studentId: enrichedRecord.id,
            studentName: enrichedRecord.name,
            uid,
            school: remoteSch,
            holderLabel: effectiveEmail || displayName || user?.name || uid,
          });

          const enrichedKey = getStudentLinkKey(enrichedRecord, resolvedSchoolId);
          const enrichedList = mergeLinkedList(initialUpdatedList, enrichedRecord);
          setLinkedStudents(enrichedList);
          if (enrichedKey) setActiveStudentKey(enrichedKey);
          persistStudentBinding(enrichedList, enrichedRecord);

          if (slotRes.ok) {
            if (slotRes.evicted.length > 0) {
              toast.success(
                `✅ ${enrichedRecord.name} is account se permanently link ho gaya! (${slotRes.planName} Plan limit ${slotRes.limit}: pichhle ${slotRes.evicted.length} account se link automatic hat gaya)`
              );
            } else {
              toast.success(
                `✅ ${enrichedRecord.name} is account se permanently link ho gaya (${slotRes.slots.length}/${slotRes.limit} · ${slotRes.planName} Plan)`
              );
            }
          }
        } finally {
          setTimeout(() => {
            pendingSlotRegistrationKeysRef.current.delete(guardKeyInitial);
            pendingSlotRegistrationKeysRef.current.delete(guardKeyCanonical);
          }, 800);
        }
      }).catch(() => {
        pendingSlotRegistrationKeysRef.current.delete(guardKeyInitial);
      });
    } catch (err: any) {
      setLinkError("QR code decode nahi ho saka. Sahi QR image chunein ya Admission No dalein.");
    }
  };

  const handleSelectLinkedStudent = (studentKeyToActivate: string) => {
    setActiveStudentKey(studentKeyToActivate);
    void saveUserLinkedStudents(uid, linkedStudents, studentKeyToActivate);
    const chosen =
      linkedStudents.find((s) => getStudentLinkKey(s, defaultSchoolId) === studentKeyToActivate) ||
      linkedStudents.find((s) => s.id === studentKeyToActivate || s.admissionNo === studentKeyToActivate);
    if (chosen) {
      try {
        const curRaw = localStorage.getItem("nst_current_user");
        const curObj = curRaw ? JSON.parse(curRaw) : (user ? { ...user } : { id: uid, uid });
        const nextUserObj = {
          ...curObj,
          schoolId: chosen.schoolId || curObj?.schoolId || defaultSchoolId,
          schoolName: chosen.schoolName || curObj?.schoolName || "",
          studentId: chosen.id || curObj?.studentId,
          admissionNo: chosen.admissionNo || curObj?.admissionNo,
          classId: chosen.classId || curObj?.classId,
          className: chosen.className || curObj?.className,
          rollNo: chosen.rollNo || curObj?.rollNo,
          userType: "SCHOOL_STUDENT",
        };
        localStorage.setItem("nst_current_user", JSON.stringify(nextUserObj));
        localStorage.setItem("nsta_cached_user", JSON.stringify(nextUserObj));
        if (nextUserObj.schoolId) {
          localStorage.setItem("nst_active_school_id", String(nextUserObj.schoolId));
        }
      } catch {}
    }
  };

  const handleRemoveLinkedStudent = (studentKeyToRemove: string) => {
    const matchesKey = (s: any) => {
      const k = getStudentLinkKey(s, defaultSchoolId);
      return (
        k === studentKeyToRemove ||
        s?.id === studentKeyToRemove ||
        s?.admissionNo === studentKeyToRemove
      );
    };

    const removedTargets = linkedStudents.filter(matchesKey);
    const remaining = linkedStudents.filter((s) => !matchesKey(s));
    const nextActive = remaining[0] ? getStudentLinkKey(remaining[0], defaultSchoolId) : "";

    setLinkedStudents(remaining);
    setActiveStudentKey(nextActive);

    try {
      if (uid) {
        const rawUnlinked = localStorage.getItem(`nst_user_manual_unlink_${uid}`);
        const unlinkedSet = new Set<string>(rawUnlinked ? JSON.parse(rawUnlinked) : []);
        removedTargets.forEach((rm) => {
          const k = getStudentLinkKey(rm, defaultSchoolId);
          if (k) unlinkedSet.add(k);
          if (rm?.id) unlinkedSet.add(String(rm.id));
        });
        localStorage.setItem(`nst_user_manual_unlink_${uid}`, JSON.stringify(Array.from(unlinkedSet)));
      }
    } catch {}

    try {
      setLocalUserLinkedStudents(uid, remaining, nextActive);
      localStorage.setItem("nst_linked_students", JSON.stringify(remaining));
      localStorage.setItem(
        `nst_user_linked_students_${uid}`,
        JSON.stringify({ students: remaining, activeStudentKey: nextActive })
      );

      const curRaw = localStorage.getItem("nst_current_user");
      const curObj = curRaw ? JSON.parse(curRaw) : (user ? { ...user } : { id: uid, uid });

      if (remaining.length > 0 && remaining[0]) {
        const nextPrimary = remaining[0];
        const nextUserObj = {
          ...curObj,
          schoolId: nextPrimary.schoolId || curObj?.schoolId || defaultSchoolId,
          schoolName: nextPrimary.schoolName || curObj?.schoolName || "",
          studentId: nextPrimary.id,
          admissionNo: nextPrimary.admissionNo,
          classId: nextPrimary.classId,
          className: nextPrimary.className,
          rollNo: nextPrimary.rollNo,
          userType: "SCHOOL_STUDENT",
        };
        localStorage.setItem("nst_current_user", JSON.stringify(nextUserObj));
        localStorage.setItem("nsta_cached_user", JSON.stringify(nextUserObj));
        if (nextUserObj.schoolId) {
          localStorage.setItem("nst_active_school_id", String(nextUserObj.schoolId));
        }
        void saveSchoolUserProfile({
          uid,
          schoolId: nextPrimary.schoolId || defaultSchoolId,
          role: "SCHOOL_STUDENT",
          name: nextPrimary.name || curObj?.name || displayName || "Student",
          email: effectiveEmail || curObj?.email || "",
          studentRef: nextPrimary.id,
          classId: nextPrimary.classId || "cls_nursery",
          sessionId: nextPrimary.sessionId || getLocalSchools().find((s) => s.id === (nextPrimary.schoolId || defaultSchoolId))?.activeSessionId || profile?.sessionId || "",
        });
      } else {
        localStorage.removeItem("nst_active_student");
        const cleanedUserObj: any = { ...curObj };
        delete cleanedUserObj.studentId;
        delete cleanedUserObj.admissionNo;
        delete cleanedUserObj.classId;
        delete cleanedUserObj.className;
        delete cleanedUserObj.rollNo;
        delete cleanedUserObj.userType;
        if (cleanedUserObj.schoolRole === "STUDENT") {
          delete cleanedUserObj.schoolRole;
        }
        localStorage.setItem("nst_current_user", JSON.stringify(cleanedUserObj));
        localStorage.setItem("nsta_cached_user", JSON.stringify(cleanedUserObj));
        void saveUserToLive(cleanedUserObj, { immediate: true }).catch(() => {});
        setProfile((prevProf) =>
          prevProf ? { ...prevProf, studentRef: "", classId: "" } : prevProf
        );
        if (profile || uid) {
          void saveSchoolUserProfile({
            uid,
            schoolId: profile?.schoolId || defaultSchoolId || "",
            role: (profile?.role as any) || "SCHOOL_STUDENT",
            name: curObj?.name || displayName || "Student",
            email: effectiveEmail || curObj?.email || "",
            studentRef: "",
            classId: "",
            sessionId: profile?.sessionId || getLocalSchools().find((s) => s.id === (profile?.schoolId || defaultSchoolId))?.activeSessionId || "",
          });
        }
      }
    } catch {}

    void saveUserLinkedStudents(uid, remaining, nextActive);
    void syncLinkedStudentsToPushSubscription(uid, remaining);
    removedTargets.forEach((rm) => {
      if (rm?.id) {
        void unregisterStudentIdCardLinkSlot({
          schoolId: rm.schoolId || defaultSchoolId,
          studentId: rm.id,
          uid,
        });
      }
    });

    const removedNames = removedTargets.map((s) => s?.name).filter(Boolean).join(", ");
    if (remaining.length === 0) {
      const isPureDirectStudentAuth =
        user?.provider === "qr_student_id" ||
        user?.provider === "face_recognition_login" ||
        user?.provider === "student_record";
      if (isPureDirectStudentAuth && onLogout) {
        toast.success(
          removedNames
            ? `✅ ${removedNames} ko is ID se hata diya gaya. Ab aap sahi Student ID se login / QR scan kar sakte hain.`
            : "✅ Student ko ID se hata diya gaya. Ab sahi Student ID se login karein."
        );
        setTimeout(() => {
          try {
            onLogout();
          } catch {}
        }, 700);
      } else {
        toast.success(
          removedNames
            ? `✅ ${removedNames} ko aapki ID se hata diya gaya. Ab aap sahi Student ID Card QR scan karke jod sakte hain.`
            : "✅ Student ko aapki ID se hata diya gaya. Ab aap sahi Student jod sakte hain."
        );
      }
    } else {
      toast.success(
        removedNames
          ? `✅ ${removedNames} ko aapki ID se hata diya gaya.`
          : "✅ Student ko aapki ID se hata diya gaya."
      );
    }
  };

  const handleUnlinkTeacher = () => {
    setLocalLinkedTeacher(uid, null);
    setLinkedTeacher(null);
  };

  if (
    loading ||
    (hydratingLinkedAccount &&
      !linkedEntity &&
      !linkedDriver &&
      !isExplicitAdmin &&
      !isTeacherRole &&
      !isAccountantRole)
  ) {
    return (
      <PremiumLoadingState
        title={hydratingLinkedAccount ? "Loading linked school account..." : "Verifying school credentials..."}
        subtitle="Securing your school session"
        tone={erpTheme === "white" ? "light" : "dark"}
        variant="fullscreen"
        accent="emerald"
        className={shellThemeClass}
      />
    );
  }

  // 1. SUPER ADMIN ACCESS ONLY (or when Platform Owner opens Multi-School Hub)
  const isSuperAdminUser = isSuperAdmin || rawRole === "SUPERADMIN" || isSuperAdminEmail(effectiveEmail);
  if (isSuperAdminUser || (canManageMultiSchools && showSuperAdminHub)) {
    return (
      <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col ${shellThemeClass}`}>
        <PanelErrorBoundary fallbackTitle="Super Admin Panel">
          <Suspense fallback={<PanelLoadingFallback title="Super Admin Panel" theme={erpTheme} />}>
            <SuperAdminPanel
              adminUid={uid}
              onBack={showSuperAdminHub ? () => setShowSuperAdminHub(false) : (onOpenAdminDashboard || onBack)}
              onLogout={onLogout}
            />
          </Suspense>
        </PanelErrorBoundary>
      </div>
    );
  }

  // 2. SCHOOL ADMIN / PRINCIPAL ACCESS (TOP PRIORITY FOR ADMIN LOGINS)
  if (isRealSchoolAdmin) {
    if (adminPreviewRole === "STUDENT") {
      return (
        <div className={`min-h-screen flex flex-col ${shellThemeClass}`}>
          <div className={`sticky top-0 z-50 px-4 py-2 border-b backdrop-blur-md flex items-center justify-between ${
            erpTheme === "white"
              ? "bg-indigo-50/95 border-indigo-200 text-indigo-900"
              : "bg-indigo-950/90 border-indigo-700/50 text-indigo-200"
          }`}>
            <div className="flex items-center gap-2 text-xs font-bold">
              <GraduationCap className={`w-4 h-4 ${erpTheme === "white" ? "text-indigo-700" : "text-indigo-400"}`} />
              <span>Admin Preview Mode: Student View</span>
            </div>
            <button
              onClick={() => setAdminPreviewRole("ADMIN")}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Back to School Admin ERP
            </button>
          </div>
          <PanelErrorBoundary fallbackTitle="Student Portal (Preview)">
            <Suspense fallback={<PanelLoadingFallback title="Student Portal" theme={erpTheme} />}>
              <StudentSchoolPanel
                schoolId={effectiveSchoolId}
                studentId={profile?.studentRef || user?.studentId || uid}
                studentName={profile?.name || user?.name || displayName}
                classId={profile?.classId || user?.classLevel || "cls_10"}
                sessionId={profile?.sessionId || getLocalSchools().find((s) => s.id === effectiveSchoolId)?.activeSessionId || ""}
                onOpenPlatformContent={onOpenPlatformContent}
                onVisitWebsite={onVisitWebsite ? () => onVisitWebsite(effectiveSchoolId) : undefined}
                onOpenEntranceExam={onOpenEntranceExam}
                onOpenBoardTest={onOpenBoardTest}
                onBack={() => setAdminPreviewRole("ADMIN")}
              />
            </Suspense>
          </PanelErrorBoundary>
        </div>
      );
    }

    if (adminPreviewRole === "TEACHER") {
      return (
        <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col ${shellThemeClass}`}>
          <div className={`sticky top-0 z-50 px-4 py-2 border-b backdrop-blur-md flex items-center justify-between ${
            erpTheme === "white"
              ? "bg-purple-50/95 border-purple-200 text-purple-900"
              : "bg-purple-950/90 border-purple-700/50 text-purple-200"
          }`}>
            <div className="flex items-center gap-2 text-xs font-bold">
              <UserCheck className={`w-4 h-4 ${erpTheme === "white" ? "text-purple-700" : "text-purple-400"}`} />
              <span>Admin Preview Mode: Teacher View</span>
            </div>
            <button
              onClick={() => setAdminPreviewRole("ADMIN")}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Back to School Admin ERP
            </button>
          </div>
          <PanelErrorBoundary fallbackTitle="Teacher Portal (Preview)">
            <Suspense fallback={<PanelLoadingFallback title="Teacher Portal" theme={erpTheme} />}>
              <TeacherPanel
                schoolId={effectiveSchoolId}
                teacherId={profile?.teacherRef || uid}
                teacherName={profile?.name || user?.name || displayName}
                onBack={() => setAdminPreviewRole("ADMIN")}
                onOpenPlatformContent={onOpenPlatformContent}
                onOpenEntranceExam={onOpenEntranceExam}
                onOpenBoardTest={onOpenBoardTest}
              />
            </Suspense>
          </PanelErrorBoundary>
        </div>
      );
    }

    if (adminPreviewRole === "ACCOUNTANT") {
      return (
        <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col ${shellThemeClass}`}>
          <div className={`sticky top-0 z-50 px-4 py-2 border-b backdrop-blur-md flex items-center justify-between ${
            erpTheme === "white"
              ? "bg-amber-50/95 border-amber-200 text-amber-900"
              : "bg-amber-950/90 border-amber-700/50 text-amber-200"
          }`}>
            <div className="flex items-center gap-2 text-xs font-bold">
              <Briefcase className={`w-4 h-4 ${erpTheme === "white" ? "text-amber-700" : "text-amber-400"}`} />
              <span>Admin Preview Mode: Accountant View (Accounts & Cash Desk)</span>
            </div>
            <button
              onClick={() => setAdminPreviewRole("ADMIN")}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Back to School Admin ERP
            </button>
          </div>
          <PanelErrorBoundary fallbackTitle="Accountant Portal (Preview)">
            <Suspense fallback={<PanelLoadingFallback title="Accountant Portal" theme={erpTheme} />}>
              <AccountantPanel
                schoolId={effectiveSchoolId}
                onBack={() => setAdminPreviewRole("ADMIN")}
                onOpenPlatformContent={onOpenPlatformContent}
                onOpenEntranceExam={onOpenEntranceExam}
                onOpenBoardTest={onOpenBoardTest}
              />
            </Suspense>
          </PanelErrorBoundary>
        </div>
      );
    }

    const handleLeaveSchoolForAdmin = async () => {
      setSelectedAdminSchoolId("");
      if (user) {
        user.schoolId = "";
        user.schoolName = null;
        user.schoolRole = null;
        user.schoolCode = null;
      }
      try {
        await detachUserFromSchool(uid, effectiveEmail);
      } catch {}
      setShowSuperAdminHub(true);
    };

    // If Super Admin has opened the hub, or no school is selected, or no schools exist:
    if (isSuperAdmin && (showSuperAdminHub || !effectiveSchoolId || allSchools.length === 0)) {
      return (
        <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col ${shellThemeClass}`}>
          <PanelErrorBoundary fallbackTitle="Super Admin Panel">
            <Suspense fallback={<PanelLoadingFallback title="Super Admin Panel" theme={erpTheme} />}>
              <SuperAdminPanel
                adminUid={uid}
                onBack={() => {
                  if (allSchools.length > 0 && allSchools[0]?.id) {
                    setShowSuperAdminHub(false);
                    setSelectedAdminSchoolId(allSchools[0].id);
                  } else if (onOpenAdminDashboard) {
                    onOpenAdminDashboard();
                  } else if (onBack) {
                    onBack();
                  }
                }}
                onLogout={onLogout}
              />
            </Suspense>
          </PanelErrorBoundary>
        </div>
      );
    }

    // Default: Render SchoolAdminPanel directly without exposing Multi-School Switcher / Leave bar
    return (
      <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col ${shellThemeClass}`}>

        <PanelErrorBoundary fallbackTitle="School Admin ERP">
          <Suspense fallback={<PanelLoadingFallback title="School Admin ERP" theme={erpTheme} />}>
            <SchoolAdminPanel
              key={effectiveSchoolId}
              schoolId={effectiveSchoolId}
              adminUid={uid}
              isSuperAdmin={isSuperAdmin}
              onBack={isSuperAdmin ? (onOpenAdminDashboard || onBack) : undefined}
              onLeaveSchool={isSuperAdmin ? handleLeaveSchoolForAdmin : undefined}
              onOpenPlatformContent={onOpenPlatformContent}
              onVisitWebsite={onVisitWebsite ? () => onVisitWebsite(effectiveSchoolId) : undefined}
              onOpenEntranceExam={onOpenEntranceExam}
              onOpenBoardTest={onOpenBoardTest}
              onLogout={onLogout}
              onPreviewTeacher={() => setAdminPreviewRole("TEACHER")}
              onPreviewAccountant={() => setAdminPreviewRole("ACCOUNTANT")}
              onPreviewStudent={() => setAdminPreviewRole("STUDENT")}
            />
          </Suspense>
        </PanelErrorBoundary>
      </div>
    );
  }

  // ── 2.5 ONLINE ADMISSION VIEW (FOR NEW APPLICANTS) ──
  if (showOnlineAdmission) {
    const demoData = getDemoSchoolDataset();
    const currentSchool =
      allSchools.find((s) => s.id === effectiveSchoolId) ||
      getLocalSchools().find((s) => s.id === effectiveSchoolId) ||
      allSchools[0] ||
      getLocalSchools()[0] ||
      demoData?.school || { id: effectiveSchoolId, name: "School" };

    const schoolClasses = getLocalClasses(currentSchool.id);
    const realClasses = schoolClasses.filter((c: any) => !isDemoRecord(c));
    const activeClasses = realClasses.length > 0
      ? realClasses
      : (shouldUseDemoForSchool(currentSchool.id) ? (schoolClasses.length > 0 ? schoolClasses : (demoData?.classes || [])) : []);

    return (
      <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col ${shellThemeClass}`}>
        <Suspense fallback={<PanelLoadingFallback title="Online Admission Form" theme={erpTheme} />}>
          <OnlineAdmissionManager
            school={currentSchool as any}
            classes={activeClasses}
            sessions={demoData?.sessions || EMPTY_SESSIONS}
            activeSession={demoData?.sessions?.[0] || null}
            isAdmin={false}
            onBack={() => setShowOnlineAdmission(false)}
            onStudentEnrolledAndLink={(student) => {
              const resolvedSchoolId = student.schoolId || currentSchool.id;
              const finalRecord = {
                type: "STUDENT",
                id: student.id,
                name: student.name,
                admissionNo: student.admissionNo,
                rollNo: student.rollNo || "1",
                classId: student.classId,
                className: student.className,
                fatherName: student.fatherName || "",
                motherName: student.motherName || "",
                bloodGroup: student.bloodGroup || "",
                dateOfBirth: student.dateOfBirth || "",
                address: student.address || "",
                phone: student.phone || "",
                monthlyFee: student.monthlyFee ?? 0,
                photoUrl: student.photoUrl || "",
                schoolId: resolvedSchoolId,
                schoolName: currentSchool.name || "",
                linkedAt: new Date().toISOString(),
              };

              const recordCompositeKey = getStudentLinkKey(finalRecord, resolvedSchoolId);

              try {
                const curLocals = getLocalStudents(resolvedSchoolId);
                const updatedLocals = [
                  { ...student, ...finalRecord },
                  ...curLocals.filter((s) => s.id !== finalRecord.id),
                ];
                setLocalStudents(resolvedSchoolId, updatedLocals as any);
              } catch {}

              const filteredPrev = linkedStudents.filter((item) => {
                const itemSchool = item.schoolId || defaultSchoolId;
                if (itemSchool !== resolvedSchoolId) return true;
                if (item.id === finalRecord.id) return false;
                if (
                  item.admissionNo &&
                  finalRecord.admissionNo &&
                  item.admissionNo.toLowerCase() === finalRecord.admissionNo.toLowerCase()
                ) {
                  return false;
                }
                return true;
              });
              const enrollGuardKey = `${resolvedSchoolId}__${finalRecord.id}`;
              pendingSlotRegistrationKeysRef.current.add(enrollGuardKey);
              const updatedList = [...filteredPrev, finalRecord];
              setLinkedStudents(updatedList);
              setActiveStudentKey(recordCompositeKey);
              void saveUserLinkedStudents(uid, updatedList, recordCompositeKey);
              void syncLinkedStudentsToPushSubscription(uid, updatedList);
              void registerStudentIdCardLinkSlot({
                schoolId: resolvedSchoolId,
                studentId: finalRecord.id,
                studentName: finalRecord.name,
                uid,
                school: currentSchool,
                holderLabel: effectiveEmail || displayName || finalRecord.name,
              }).finally(() => {
                setTimeout(() => {
                  pendingSlotRegistrationKeysRef.current.delete(enrollGuardKey);
                }, 800);
              });
              void saveSchoolUserProfile({
                uid,
                schoolId: resolvedSchoolId,
                role: "SCHOOL_STUDENT",
                name: finalRecord.name,
                email: effectiveEmail || user?.email || "",
                studentRef: finalRecord.id,
                classId: finalRecord.classId,
                sessionId: student?.sessionId || currentSchool?.activeSessionId || profile?.sessionId || "",
              });

              if (finalRecord.schoolName) {
                try {
                  localStorage.setItem("nst_last_school_name", finalRecord.schoolName);
                } catch {}
              }
              setShowOnlineAdmission(false);
            }}
          />
        </Suspense>
      </div>
    );
  }

  // ── 2B. IF USER SCANNED A BUS DRIVER ID CARD QR OR HAS DRIVER ROLE: SHOW LIVE DRIVER TRIP CONSOLE ──
  const activeDriverMeta =
    linkedDriver ||
    (isDriverUser(user)
      ? {
          type: "DRIVER",
          id: user.id || user.uid || "driver_active",
          schoolId: user.schoolId || effectiveSchoolId,
          busId: user.busId || "bus_driver",
          busNumber: user.busNumber || "School Bus",
          route: user.busRoute || user.route || "School Bus Route",
          driverName: user.name || "Driver",
          driverPhone: user.mobile || "",
          schoolCode: user.schoolCode || "",
          schoolName: user.schoolName || "School Bus Fleet",
        }
      : null);

  if (activeDriverMeta && !isExplicitAdmin && !isRealTeacher && !isAccountantRole) {
    const driverSchoolObj =
      allSchools.find((s) => s.id === activeDriverMeta.schoolId) ||
      getLocalSchools().find((s) => s.id === activeDriverMeta.schoolId) ||
      ({
        id: activeDriverMeta.schoolId || "",
        code: activeDriverMeta.schoolCode || "",
        name: activeDriverMeta.schoolName || "School Bus Fleet",
      } as any);

    const handleDriverExit = () => {
      try {
        if (uid) localStorage.removeItem(`nst_school_linked_driver_${uid}`);
      } catch {}
      setLinkedDriver(null);
      if (onLogout) onLogout();
      else if (onBack) onBack();
    };

    return (
      <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col ${shellThemeClass}`}>
        <PanelErrorBoundary fallbackTitle="Driver GPS Dashboard">
          <Suspense fallback={<PanelLoadingFallback title="Driver GPS" theme={erpTheme} />}>
            <DriverTripConsole
              school={driverSchoolObj}
              initialBusId={activeDriverMeta.busId || undefined}
              initialBusMeta={{
                id: activeDriverMeta.busId || "bus_driver",
                busNumber: activeDriverMeta.busNumber || "School Bus",
                route: activeDriverMeta.route || "School Bus Route",
                driverName: activeDriverMeta.driverName || "Driver",
                driverPhone: activeDriverMeta.driverPhone || "",
              }}
              standaloneMode={true}
              onBack={() => {
                try {
                  if (uid) localStorage.removeItem(`nst_school_linked_driver_${uid}`);
                } catch {}
                setLinkedDriver(null);
              }}
              onLogout={handleDriverExit}
            />
          </Suspense>
        </PanelErrorBoundary>
      </div>
    );
  }

  // ── 3. IF NON-ADMIN USER HAS NOT LINKED AN ID CARD YET: SHOW SCAN/CONNECT GATEWAY ──
  if (!linkedEntity) {
    const currentSchool =
      allSchools.find((s) => s.id === effectiveSchoolId) ||
      getLocalSchools().find((s) => s.id === effectiveSchoolId) ||
      allSchools[0] ||
      getLocalSchools()[0] ||
      null;

    return (
      <div className={`min-h-screen flex flex-col ${shellThemeClass}`}>
        {/* Header */}
        <div className={`px-5 py-4 border-b backdrop-blur-md flex items-center justify-between ${
          erpTheme === "white"
            ? "bg-white/95 border-slate-200 text-slate-900"
            : "bg-slate-900/80 border-slate-800 text-slate-100"
        }`}>
          {(onOpenStudentDashboard || onOpenPlatformContent || onBack) ? (
            <button
              onClick={() => {
                if (onOpenStudentDashboard) onOpenStudentDashboard();
                else if (onOpenPlatformContent) onOpenPlatformContent();
                else if (onBack) onBack();
              }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer ${
                erpTheme === "white"
                  ? "bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800"
                  : "bg-slate-800/90 hover:bg-slate-800 border-slate-700/70 text-slate-200 hover:text-white"
              }`}
            >
              <ArrowLeft className={`w-4 h-4 ${erpTheme === "white" ? "text-emerald-600" : "text-emerald-400"}`} />
              <span>Back to App</span>
            </button>
          ) : (
            <div className="w-1" />
          )}
          <div className="flex items-center gap-2">
            <div className={`w-7 h-7 rounded-xl border flex items-center justify-center ${
              erpTheme === "white"
                ? "bg-emerald-50 border-emerald-300"
                : "bg-emerald-500/10 border-emerald-500/30"
            }`}>
              <SchoolIcon className={`w-4 h-4 ${erpTheme === "white" ? "text-emerald-600" : "text-emerald-400"}`} />
            </div>
            <span className={`font-bold text-sm ${erpTheme === "white" ? "text-slate-900" : "text-slate-200"}`}>School ERP Portal</span>
          </div>
          <div className="flex items-center gap-2">
            {onVisitWebsite && (
              <button
                type="button"
                onClick={() => onVisitWebsite(effectiveSchoolId)}
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  erpTheme === "white"
                    ? "bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800"
                    : "bg-emerald-600/20 hover:bg-emerald-600/35 border-emerald-400/50 text-emerald-200 hover:text-white"
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Visit Our Website</span>
              </button>
            )}
            {onLogout ? (
              <button
                type="button"
                onClick={onLogout}
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shrink-0 ${
                  erpTheme === "white"
                    ? "bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700"
                    : "bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/35 text-rose-300 hover:text-rose-200"
                }`}
                title="Account Logout"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xs:inline">Logout</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Content Container */}
        <div className="flex-1 max-w-lg w-full mx-auto p-5 flex flex-col justify-center space-y-6 animate-in fade-in">
          {/* Hero */}
          <div className="text-center space-y-2">
            <div className={`w-16 h-16 mx-auto rounded-3xl border flex items-center justify-center shadow-lg ${
              erpTheme === "white"
                ? "bg-gradient-to-tr from-emerald-100 via-indigo-100 to-violet-100 border-emerald-300 shadow-emerald-200/50"
                : "bg-gradient-to-tr from-emerald-500/20 via-indigo-500/20 to-violet-500/20 border-emerald-500/30 shadow-emerald-500/10"
            }`}>
              <QrCode className={`w-8 h-8 ${erpTheme === "white" ? "text-emerald-600" : "text-emerald-400"}`} />
            </div>
            <h1 className={`text-xl font-black tracking-tight ${erpTheme === "white" ? "text-slate-900" : "text-white"}`}>
              School ID Card से जुड़ें
            </h1>
            <p className={`text-xs max-w-xs mx-auto leading-relaxed ${erpTheme === "white" ? "text-slate-600" : "text-slate-400"}`}>
              अपना Live Student, Teacher या Bus Driver Dashboard देखने के लिए ID Card या फीस रसीद का QR कोड स्कैन करें।
            </p>
            <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
              erpTheme === "white"
                ? "bg-slate-100 border-slate-200 text-slate-700"
                : "bg-slate-900/90 border-slate-700/80 text-slate-300"
            }`}>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>
                Plan Limit ({getSchoolPlanTierName(currentSchool)}): {getSchoolStudentAccountLimit(currentSchool)} {getSchoolStudentAccountLimit(currentSchool) === 1 ? "Account / ID" : "Accounts / Persons"}
              </span>
            </div>
          </div>

          {linkError && (
            <div className={`p-3 rounded-2xl border text-xs flex items-center gap-2 ${
              erpTheme === "white"
                ? "bg-rose-50 border-rose-300 text-rose-800"
                : "bg-rose-950/60 border-rose-800/80 text-rose-300"
            }`}>
              <AlertCircle className={`w-4 h-4 shrink-0 ${erpTheme === "white" ? "text-rose-600" : "text-rose-400"}`} />
              <span>{linkError}</span>
            </div>
          )}

          {/* Action Cards */}
          <div className="space-y-3">
            {/* 1. Unified Scan ID Card / Fees QR Button for Student, Teacher & Driver */}
            <button
              onClick={() => {
                setQrScanMode("AUTO");
                setIsQrModalOpen(true);
              }}
              className={`w-full p-4 rounded-2xl border transition-all text-left flex items-center justify-between group shadow-md cursor-pointer active:scale-[0.99] ${
                erpTheme === "white"
                  ? "bg-white hover:bg-emerald-50/70 border-emerald-300 hover:border-emerald-500"
                  : "bg-gradient-to-r from-emerald-950/50 via-slate-900 to-indigo-950/40 border-emerald-500/50 hover:border-emerald-400 hover:bg-slate-900/90"
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center group-hover:scale-105 transition-transform shadow-inner ${
                  erpTheme === "white"
                    ? "bg-emerald-50 border-emerald-200"
                    : "bg-gradient-to-br from-emerald-500/25 to-indigo-500/25 border-emerald-400/40"
                }`}>
                  <QrCode className={`w-6 h-6 ${erpTheme === "white" ? "text-emerald-600" : "text-emerald-400"}`} />
                </div>
                <div>
                  <h3 className={`font-bold text-sm flex items-center gap-1.5 ${erpTheme === "white" ? "text-slate-900" : "text-white"}`}>
                    Scan Student / Teacher / Driver ID Card
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  </h3>
                  <p className={`text-[11px] ${erpTheme === "white" ? "text-slate-600" : "text-slate-400"}`}>
                    ID Card, फीस रसीद, Teacher या Bus Driver Card का QR कोड कैमरा से स्कैन करें
                  </p>
                </div>
              </div>
              <ChevronRight className={`w-5 h-5 group-hover:translate-x-1 transition-all shrink-0 ml-2 ${
                erpTheme === "white" ? "text-slate-500 group-hover:text-emerald-600" : "text-slate-400 group-hover:text-emerald-400"
              }`} />
            </button>

            {/* 2. Visit School Website (Web Only) or Online Admission (APK) */}
            {onVisitWebsite ? (
              <button
                type="button"
                onClick={() => onVisitWebsite(effectiveSchoolId)}
                className={`w-full p-4 rounded-2xl border transition-all text-left flex items-center justify-between group shadow-md cursor-pointer active:scale-[0.99] ${
                  erpTheme === "white"
                    ? "bg-white hover:bg-emerald-50/70 border-emerald-300 hover:border-emerald-500"
                    : "bg-gradient-to-r from-emerald-950/40 via-slate-900 to-cyan-950/30 border-emerald-600/40 hover:border-emerald-400 hover:bg-slate-900/90"
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center group-hover:scale-105 transition-transform ${
                    erpTheme === "white"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-600"
                      : "bg-emerald-500/20 border-emerald-500/30 text-emerald-400"
                  }`}>
                    <Globe className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className={`font-bold text-sm flex items-center gap-1.5 ${erpTheme === "white" ? "text-slate-900" : "text-white"}`}>
                      Visit School Website
                    </h3>
                    <p className={`text-[11px] ${erpTheme === "white" ? "text-slate-600" : "text-slate-400"}`}>
                      स्कूल की वेबसाइट, मेमोरीज़ गैलरी व ऑनलाइन एडमिशन 2027-28 देखें
                    </p>
                  </div>
                </div>
                <ChevronRight className={`w-5 h-5 group-hover:translate-x-1 transition-all shrink-0 ml-2 ${
                  erpTheme === "white" ? "text-slate-500 group-hover:text-emerald-600" : "text-slate-400 group-hover:text-emerald-400"
                }`} />
              </button>
            ) : onOpenPublicAdmission ? (
              <button
                type="button"
                onClick={() => onOpenPublicAdmission(effectiveSchoolId)}
                className={`w-full p-4 rounded-2xl border transition-all text-left flex items-center justify-between group shadow-md cursor-pointer active:scale-[0.99] ${
                  erpTheme === "white"
                    ? "bg-white hover:bg-emerald-50/70 border-emerald-300 hover:border-emerald-500"
                    : "bg-gradient-to-r from-emerald-950/40 via-slate-900 to-cyan-950/30 border-emerald-600/40 hover:border-emerald-400 hover:bg-slate-900/90"
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center group-hover:scale-105 transition-transform ${
                    erpTheme === "white"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-600"
                      : "bg-emerald-500/20 border-emerald-500/30 text-emerald-400"
                  }`}>
                    <UserPlus className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className={`font-bold text-sm flex items-center gap-1.5 ${erpTheme === "white" ? "text-slate-900" : "text-white"}`}>
                      Online Admission Form
                    </h3>
                    <p className={`text-[11px] ${erpTheme === "white" ? "text-slate-600" : "text-slate-400"}`}>
                      नए सत्र के लिए ऑनलाइन एडमिशन फॉर्म व स्टेटस देखें
                    </p>
                  </div>
                </div>
                <ChevronRight className={`w-5 h-5 group-hover:translate-x-1 transition-all shrink-0 ml-2 ${
                  erpTheme === "white" ? "text-slate-500 group-hover:text-emerald-600" : "text-slate-400 group-hover:text-emerald-400"
                }`} />
              </button>
            ) : null}

            {/* 3. Account Logout / Switch Account */}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className={`w-full p-4 rounded-2xl border transition-all text-left flex items-center justify-between group shadow-md cursor-pointer active:scale-[0.99] ${
                  erpTheme === "white"
                    ? "bg-white hover:bg-rose-50/70 border-rose-200 hover:border-rose-400"
                    : "bg-gradient-to-r from-rose-950/35 via-slate-900 to-slate-900 border-rose-500/35 hover:border-rose-400/70 hover:bg-slate-900/90"
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center group-hover:scale-105 transition-transform shrink-0 ${
                    erpTheme === "white"
                      ? "bg-rose-50 border-rose-200 text-rose-600"
                      : "bg-rose-500/15 border-rose-500/30 text-rose-400"
                  }`}>
                    <LogOut className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className={`font-bold text-sm flex items-center gap-1.5 ${erpTheme === "white" ? "text-slate-900" : "text-white"}`}>
                      Account Logout
                    </h3>
                    <p className={`text-[11px] truncate ${erpTheme === "white" ? "text-slate-600" : "text-slate-400"}`}>
                      {email || user?.mobile || (displayName && displayName !== "Student" ? displayName : "")
                        ? `${email || user?.mobile || displayName} से लॉग आउट करें`
                        : "इस अकाउंट से लॉग आउट करके दूसरा अकाउंट लॉगिन करें"}
                    </p>
                  </div>
                </div>
                <ChevronRight className={`w-5 h-5 group-hover:translate-x-1 transition-all shrink-0 ml-2 ${
                  erpTheme === "white" ? "text-slate-500 group-hover:text-rose-600" : "text-slate-400 group-hover:text-rose-400"
                }`} />
              </button>
            )}
          </div>
        </div>

        {/* QR Scanner Modal with built-in Manual ID / Mobile Number fallback */}
        <QrScannerModal
          isOpen={isQrModalOpen}
          onClose={() => setIsQrModalOpen(false)}
          mode="LOGIN"
          onScanSuccess={(decodedText) => handleLinkSuccess(decodedText, qrScanMode)}
          manualTitle="कैमरा काम न करे तो ID या मोबाइल नंबर से जुड़ें"
          manualPlaceholder="Mobile / Student ID / Teacher ID / Driver ID"
          manualSubmitText="जुड़ें"
          title={
            qrScanMode === "TEACHER"
              ? "Scan Teacher / Staff Card"
              : qrScanMode === "STUDENT"
              ? "Scan Student ID Card"
              : "Scan Student / Teacher / Driver ID Card"
          }
        />
      </div>
    );
  }

  // ── 4 & 4.5. TEACHER & ACCOUNTANT PORTALS (WITH DUAL-ROLE SWITCHER) ──
  const canSwitchDualPortal = dualRoleMatch.hasTeacher && dualRoleMatch.hasAccountant;
  const activeDualDesk: "TEACHER" | "ACCOUNTANT" =
    dualPortalChoice !== "AUTO"
      ? dualPortalChoice
      : isAccountantRole
      ? "ACCOUNTANT"
      : "TEACHER";

  const renderDualPortalSwitcherBar = () => {
    if (!canSwitchDualPortal) return null;
    return (
      <div
        className={`sticky top-0 z-50 px-3 sm:px-4 py-1.5 border-b backdrop-blur-md flex items-center justify-between gap-2 ${
          erpTheme === "white"
            ? "bg-slate-50/95 border-slate-200 text-slate-800"
            : "bg-slate-900/95 border-slate-700/70 text-slate-100"
        }`}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-bold truncate">
          <RefreshCw className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span className="truncate">Dual Role Active (Teacher + Accountant)</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setDualPortalChoice("TEACHER")}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer flex items-center gap-1 ${
              activeDualDesk === "TEACHER"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-100"
            }`}
          >
            <GraduationCap className="w-3 h-3" />
            <span>Teacher Desk</span>
          </button>
          <button
            type="button"
            onClick={() => setDualPortalChoice("ACCOUNTANT")}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer flex items-center gap-1 ${
              activeDualDesk === "ACCOUNTANT"
                ? "bg-amber-500 text-slate-950 shadow-xs"
                : "bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-amber-100"
            }`}
          >
            <Briefcase className="w-3 h-3" />
            <span>Accountant Desk</span>
          </button>
        </div>
      </div>
    );
  };

  if (isRealTeacher || isAccountantRole) {
    const handleTeacherExit = () => {
      handleUnlinkTeacher();
      if (onLogout) onLogout();
      else if (onBack) onBack();
    };

    if (activeDualDesk === "ACCOUNTANT" && (isAccountantRole || dualRoleMatch.hasAccountant)) {
      return (
        <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col ${shellThemeClass}`}>
          {renderDualPortalSwitcherBar()}
          <PanelErrorBoundary fallbackTitle="Accountant Portal">
            <Suspense fallback={<PanelLoadingFallback title="Accountant Portal" theme={erpTheme} />}>
              <AccountantPanel
                schoolId={effectiveSchoolId}
                accountantId={dualRoleMatch.accountantRec?.id || uid}
                onLogout={onLogout || onBack}
                onOpenPlatformContent={onOpenPlatformContent}
                onVisitWebsite={onVisitWebsite ? () => onVisitWebsite(effectiveSchoolId) : undefined}
                onOpenEntranceExam={onOpenEntranceExam}
                onOpenBoardTest={onOpenBoardTest}
              />
            </Suspense>
          </PanelErrorBoundary>
        </div>
      );
    }

    return (
      <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col ${shellThemeClass}`}>
        {renderDualPortalSwitcherBar()}
        <PanelErrorBoundary fallbackTitle="Teacher Portal">
          <Suspense fallback={<PanelLoadingFallback title="Teacher Portal" theme={erpTheme} />}>
            <TeacherPanel
              schoolId={effectiveSchoolId}
              teacherId={dualRoleMatch.teacherRec?.id || linkedEntity?.id || profile?.teacherRef || uid}
              teacherName={dualRoleMatch.teacherRec?.name || linkedEntity?.name || profile?.name || user?.name || displayName}
              onLogout={handleTeacherExit}
              onOpenPlatformContent={onOpenPlatformContent}
              onVisitWebsite={onVisitWebsite ? () => onVisitWebsite(effectiveSchoolId) : undefined}
              onOpenEntranceExam={onOpenEntranceExam}
              onOpenBoardTest={onOpenBoardTest}
            />
          </Suspense>
        </PanelErrorBoundary>
      </div>
    );
  }

  // ── 5. STUDENT PANEL (PERMANENT MULTI-STUDENT FAMILY MODE) ──
  // IMPORTANT: Logging out keeps linkedStudents bound to this User ID in Firebase so next login opens them automatically!
  const handleStudentExit = () => {
    if (onLogout) onLogout();
    else if (onBack) onBack();
  };

  return (
    <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col ${shellThemeClass}`}>
      <PanelErrorBoundary fallbackTitle="Student Portal">
        <Suspense fallback={<PanelLoadingFallback title="Student Portal" theme={erpTheme} />}>
          <StudentSchoolPanel
            key={getStudentLinkKey(linkedEntity, defaultSchoolId) || "active-student"}
            uid={uid}
            schoolId={linkedEntity?.schoolId || effectiveSchoolId}
            studentId={linkedEntity?.id || user?.studentId || user?.id || uid}
            studentName={linkedEntity?.name || user?.name || displayName}
            classId={linkedEntity?.classId || user?.classId || user?.classLevel || "cls_nursery"}
            sessionId={linkedEntity?.sessionId || getLocalSchools().find((s) => s.id === (linkedEntity?.schoolId || effectiveSchoolId))?.activeSessionId || profile?.sessionId || ""}
            linkedStudent={linkedEntity}
            allLinkedStudents={linkedStudents}
            initialTab={requestedTab as any}
            onTabChange={setStudentActiveTab}
            onRemoveLinkedStudent={handleRemoveLinkedStudent}
            onSwitchStudent={handleSelectLinkedStudent}
            onAddAnotherStudentQr={() => {
              setQrScanMode("STUDENT");
              setIsQrModalOpen(true);
            }}
            onOpenPlatformContent={onOpenPlatformContent}
            onVisitWebsite={onVisitWebsite ? () => onVisitWebsite(linkedEntity?.schoolId || effectiveSchoolId) : undefined}
            onOpenEntranceExam={onOpenEntranceExam}
            onOpenBoardTest={onOpenBoardTest}
            onLogout={handleStudentExit}
          />
        </Suspense>
      </PanelErrorBoundary>

      {/* QR Scanner Modal for adding additional sibling Student ID Cards */}
      <QrScannerModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        mode="LOGIN"
        onScanSuccess={(decodedText) => handleLinkSuccess(decodedText, "STUDENT")}
        manualTitle="कैमरा काम न करे तो ID या मोबाइल नंबर से जुड़ें"
        manualPlaceholder="Mobile / Student Roll No / Admission No"
        manualSubmitText="जुड़ें"
        title="Add Another Student ID Card (QR Scan)"
      />
    </div>
  );
};

export default SchoolEcosystem;
