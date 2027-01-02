import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PremiumLoadingState } from "./PremiumLoadingState";
import { useBackHandler } from "../../utils/backNavigation";
import type {
  AdmissionApplication,
  AnnualActivityWing,
  ClassSeatConfig,
  ExamEntry,
  NstaMessage,
  School,
  SchoolCertificate,
  SchoolClass,
  SchoolSession,
  SchoolStudent,
  SchoolTeacher,
  SchoolWebsiteHighlight,
} from "../../school-types";
import { sortSchoolClasses, hasCustomWebsiteCmsAccess, hasEntranceExamAccess, isEntranceExamFeatureEnabled, isSchoolEliteCurriculum } from "../../school-types";
import {
  ACADEMIC_MONTHS,
  ANNUAL_CATEGORY_META,
  ANNUAL_WING_META,
  buildStandardAnnualActivityTemplate,
  getOrderedAcademicMonths,
  resolveAnnualActivityPlan,
  sortAnnualActivities,
} from "../../utils/annualActivityMaster";
import { getSessionStartMonthNum } from "../../utils/reAdmissionUtils";
import {
  darkenHex,
  getContrastInk,
  hexWithAlpha,
  resolveFontStacks,
  resolveRadiusPx,
  resolveWebsiteTheme,
} from "../../utils/schoolThemeEngine";
import { getInstituteTerms, isCoachingInstitute } from "../../utils/instituteMode";
import {
  MapPin,
  Phone,
  Mail,
  ShieldCheck,
  CheckCircle2,
  UserPlus,
  Search,
  Send,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Tag,
  Percent,
  Calendar,
  Camera,
  Calculator,
  AlertCircle,
  MessageCircle,
  MessageSquare,
  ExternalLink,
  RotateCcw,
  User as UserIcon,
  LayoutDashboard,
  Building2,
  ScanFace,
  QrCode,
  ReceiptText,
  X,
  PlayCircle,
  Clock,
  ArrowRight,
  GraduationCap,
  Upload,
  Loader2,
  RefreshCw,
  Code2,
  Megaphone,
  Bus,
  BookOpen,
  ShoppingBag,
  FileCheck2,
  Bell,
  Lock,
  Video,
  Sparkles,
  Crown,
  Download,
  LogOut,
  Trash2,
  Users,
  Smartphone,
  ClipboardCheck,
} from "lucide-react";
import {
  DEFAULT_SCHOOL_ID,
  generateId,
  getAdmissionApplications,
  getCertificates,
  getClasses,
  getExams,
  getLocalClasses,
  getLocalSchools,
  getLocalStudents,
  getLocalTeachers,
  getLocalUserLinkedStudents,
  getSchoolGallery,
  getSessions,
  getStudentFees,
  getStudents,
  getTeachers,
  getUserLinkedStudents,
  isDemoRecord,
  isStudentInClass,
  saveNstaMessage,
  saveSchoolPublicInquiry,
  saveSchoolUserProfile,
  saveUserLinkedStudents,
  setLocalUserLinkedStudents,
  shouldUseDemoForSchool,
  subscribeToNstaMessages,
  unregisterStudentIdCardLinkSlot,
} from "../../school-firebase";
import { loadSchoolSubcollection } from "../../utils/schoolCloudSync";
import { getLocalRoutes } from "../../utils/schoolTransportStore";
import { sendSchoolPushNotification, syncLinkedStudentsToPushSubscription } from "../../utils/schoolPushClient";
import { toast } from "sonner";
import { getSavedSchoolLogo, getVisibleSchoolRegNo, isAppLogo } from "../../utils/schoolLogoUtils";
import {
  DEFAULT_GLOBAL_DEVELOPER,
  subscribeToGlobalDeveloperConfig,
  type GlobalWebsiteDeveloperConfig,
} from "../../utils/globalDeveloperConfig";
import {
  buildDefaultSchoolTickerItems,
  parseCustomTickerItems,
} from "../../utils/schoolTickerUtils";
import {
  formatCleanSessionName,
  getDynamicAcademicSessionLabel,
  normalizeSocialUrl,
  resolveWebsiteAdmissionSessionLabel,
  safeOpenExternalUrl,
  type SocialPlatformKey,
} from "../../utils/safeBrowserActions";
import { renderSocialPlatformIcon } from "./SchoolSocialIcons";
import {
  computeClassAdmissionOfferBreakdown,
  isAdmissionOfferActive,
} from "../../utils/admissionOfferUtils";
import {
  LIFE_MAKER_2027_28_FEE_CHART,
  buildDefaultClassesFrom2027Chart,
  calculateAdmissionPaymentPlan,
  getDevelopmentFeeBreakup,
  getExamDiscountMeta,
  getPosterFeeRowForClass,
  getRegistrationDiscountMeta,
  isLifeMakerSchool,
  normalizeClassNameForChart,
  resolveEffectiveClassForAdmission,
  type AdmissionPaymentPlanType,
} from "../../utils/schoolFeeChart2027";
const campusHeroImg = "/images/school_campus_hero_1794756374517.jpg";
const smartLabImg = "/images/smart_classroom_lab_1794756374079.jpg";
const sportsArenaImg = "/images/school_sports_arena_1794756373791.jpg";
import { resolveTelegramUrl } from "../../services/telegramStorageService";
import { SchoolOfficialAppSection } from "./SchoolOfficialAppSection";
import {
  buildSchoolApkFileName,
  getSchoolApkQueryKey,
  getSchoolDirectApkDownloadPath,
  getSchoolNativeSafeApkHref,
  isAndroidNativeWebView,
  isLegacyTwaApkUrl,
  triggerAndroidApkDownloadHandoff,
} from "../../utils/schoolApkUtils";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
const EntranceTestModal = lazyWithRetry(
  () => import("./EntranceTestModal").then((m) => ({ default: m.EntranceTestModal })),
  "Entrance Test Modal"
);
const BoardPracticeModal = lazyWithRetry(
  () => import("./BoardPracticeModal").then((m) => ({ default: m.BoardPracticeModal })),
  "Board Practice Modal"
);
const TeacherParticleRevealModal = lazyWithRetry(
  () => import("./ParticleRevealStage").then((m) => ({ default: m.TeacherParticleRevealModal })),
  "3D Faculty Showcase"
);

interface Props {
  school: School;
  schools?: School[];
  selectedSchoolId?: string;
  onSelectSchool?: (schoolId: string) => void;
  classes?: SchoolClass[];
  sessions?: SchoolSession[];
  teachers?: SchoolTeacher[];
  students?: SchoolStudent[];
  isAuthenticated?: boolean;
  currentUser?: any;
  portalButtonLabel?: string;
  onSwitchToPortal?: () => void;
  onLogout?: () => void;
  onOpenAccount?: () => void;
  onBack?: () => void;
  onBackToHub?: () => void;
  onOpenAdmission?: () => void;
  onOpenVerification?: (type: string, data?: string) => void;
  websiteOnlyMode?: boolean;
  initialSection?: WebsiteSection;
  onSectionChange?: (section: WebsiteSection) => void;
}

export type WebsiteSection = "home" | "about" | "campus" | "gallery" | "admissions" | "verify" | "contact";
type WingFilter = "ALL" | "PRE_PRIMARY" | "PRIMARY" | "SENIOR";

const DEFAULT_USPS: SchoolWebsiteHighlight[] = [
  {
    title: "Biometric & AI Face Attendance Desk",
    description:
      "Instant morning arrival verification at campus gates with automatic digital attendance records and parent notifications.",
    badge: "Attendance Precision",
  },
  {
    title: "QR Verified Marksheets & Academic Credentials",
    description:
      "Every report card, transfer certificate, and student ID carries a scannable QR code backed by the school registry.",
    badge: "Verified Trust",
  },
  {
    title: "Transparent Monthly Fee Ledger",
    description:
      "Clear tuition breakdown, itemized fee receipts, scholarship concessions, and instant digital passbook access.",
    badge: "Financial Clarity",
  },
];

const getClassWing = (className: string): WingFilter => {
  const key = normalizeClassNameForChart(className);
  if (key === "NURSERY" || key === "LKG" || key === "UKG") return "PRE_PRIMARY";
  const n = className.toLowerCase();
  if (/(nur|nursery|nursary|lkg|ukg|kg|prep|play)/i.test(n)) return "PRE_PRIMARY";
  const num = Number(key);
  if (!Number.isNaN(num) && num >= 1) {
    return num <= 5 ? "PRIMARY" : "SENIOR";
  }
  const m = n.match(/\d+/);
  const parsed = m ? Number(m[0]) : 0;
  if (parsed >= 1 && parsed <= 5) return "PRIMARY";
  if (parsed >= 6) return "SENIOR";
  return "PRIMARY";
};

const EMPTY_SCHOOLS: School[] = [];
const EMPTY_CLASSES: SchoolClass[] = [];
const EMPTY_SESSIONS: SchoolSession[] = [];
const EMPTY_TEACHERS: SchoolTeacher[] = [];
const EMPTY_STUDENTS: SchoolStudent[] = [];

export const PublicSchoolWebsite: React.FC<Props> = ({
  school,
  schools = EMPTY_SCHOOLS,
  selectedSchoolId,
  onSelectSchool,
  classes: classesProp = EMPTY_CLASSES,
  sessions: sessionsProp = EMPTY_SESSIONS,
  teachers: teachersProp = EMPTY_TEACHERS,
  students: studentsProp = EMPTY_STUDENTS,
  isAuthenticated = false,
  currentUser = null,
  portalButtonLabel = "Switch to Student Portal",
  onSwitchToPortal,
  onLogout,
  onOpenAccount,
  onBack,
  onBackToHub,
  onOpenAdmission,
  onOpenVerification,
  websiteOnlyMode = !isAndroidNativeWebView(),
  initialSection,
  onSectionChange,
}) => {
  const isCoaching = isCoachingInstitute(school);
  const terms = getInstituteTerms(school);
  const [activeSection, setActiveSection] = useState<WebsiteSection>(() => {
    try {
      const target = sessionStorage.getItem("nst_website_target_section") as WebsiteSection | null;
      if (target && ["home", "about", "campus", "gallery", "admissions", "verify", "contact"].includes(target)) {
        sessionStorage.removeItem("nst_website_target_section");
        return target;
      }
    } catch {}
    if (initialSection && ["home", "about", "campus", "gallery", "admissions", "verify", "contact"].includes(initialSection)) {
      return initialSection;
    }
    return "home";
  });

  useEffect(() => {
    if (
      initialSection &&
      ["home", "about", "campus", "gallery", "admissions", "verify", "contact"].includes(initialSection)
    ) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);
  const [websiteLinkedStudents, setWebsiteLinkedStudents] = useState<any[]>([]);
  const [loadingWebsiteLinked, setLoadingWebsiteLinked] = useState<boolean>(false);
  const [confirmWebsiteRemoveKey, setConfirmWebsiteRemoveKey] = useState<string | null>(null);
  const [confirmWebsiteLogout, setConfirmWebsiteLogout] = useState<boolean>(false);
  const [removingStudentKey, setRemovingStudentKey] = useState<string | null>(null);
  const [botAppDownloadInfo, setBotAppDownloadInfo] = useState<{
    available: boolean;
    url: string;
    isExternal: boolean;
    fileName: string;
  }>({
    available: false,
    url: "",
    isExternal: false,
    fileName: "",
  });

  useEffect(() => {
    let active = true;
    const key = getSchoolApkQueryKey(school);
    const fallbackName = buildSchoolApkFileName(school?.name, school?.websiteConfig?.customApkFileName);
    const isApkUrl = (raw: string) => {
      const u = raw.trim().toLowerCase();
      return (
        u.includes("/api/telegram/file") ||
        u.includes("mediafire.com/") ||
        u.includes("drive.google.com/") ||
        u.includes("docs.google.com/") ||
        /\.apk(?:[?#]|$)/i.test(u) ||
        /github\.com\/[^/]+\/[^/]+\/releases\/download\//i.test(u)
      );
    };

    const apiReq = fetch(`/api/school-apk-info?school=${encodeURIComponent(key)}`)
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);
    const subReq = school?.id
      ? loadSchoolSubcollection<any>(
          school.id,
          "whatsapp_bot_config",
          `school_whatsapp_bot_cfg_${school.id}`,
          true
        ).catch(() => [])
      : Promise.resolve([]);

    Promise.all([apiReq, subReq]).then(([apiData, botDocs]) => {
      if (!active) return;
      if (apiData?.ok && apiData?.available && apiData?.downloadUrl) {
        setBotAppDownloadInfo({
          available: true,
          url: String(apiData.downloadUrl),
          isExternal: Boolean(apiData.isStoreLink),
          fileName: String(apiData.fileName || fallbackName),
        });
        return;
      }
      const mainDoc = Array.isArray(botDocs)
        ? botDocs.find((d: any) => d?.id === "main") || botDocs[0]
        : null;
      const localUrl = String(mainDoc?.appDownloadUrl || "").trim();
      if (localUrl && !isLegacyTwaApkUrl(localUrl) && (/^https?:\/\//i.test(localUrl) || localUrl.startsWith("/"))) {
        setBotAppDownloadInfo({
          available: true,
          url: localUrl,
          isExternal: !isApkUrl(localUrl),
          fileName: fallbackName,
        });
      } else {
        setBotAppDownloadInfo({ available: false, url: "", isExternal: false, fileName: fallbackName });
      }
    });

    return () => {
      active = false;
    };
  }, [school?.id, school?.code, school?.name, school?.websiteConfig?.customApkFileName]);

  const resolvedUserUid = useMemo(() => {
    if (currentUser?.uid) return String(currentUser.uid);
    if (currentUser?.id) return String(currentUser.id);
    try {
      const raw = localStorage.getItem("nst_current_user") || localStorage.getItem("nsta_cached_user");
      if (raw) {
        const parsed = JSON.parse(raw);
        return String(parsed?.uid || parsed?.id || "");
      }
    } catch {}
    return "";
  }, [currentUser]);

  const getWebsiteStudentLinkKey = (st: any) => {
    const sid = st?.schoolId || school?.id || DEFAULT_SCHOOL_ID;
    const idPart = st?.id || st?.studentId || st?.admissionNo || "";
    return `${sid}::${idPart}`;
  };

  useEffect(() => {
    if (!isAuthenticated || !resolvedUserUid) {
      setWebsiteLinkedStudents([]);
      return;
    }
    let cancelled = false;

    const collectLocalLinked = (): any[] => {
      const list: any[] = [];
      try {
        const bundle = getLocalUserLinkedStudents(resolvedUserUid);
        if (Array.isArray(bundle?.students) && bundle.students.length > 0) {
          list.push(...bundle.students);
        }
      } catch {}
      try {
        const rawUserLinked = localStorage.getItem(`nst_user_linked_students_${resolvedUserUid}`);
        if (rawUserLinked) {
          const parsed = JSON.parse(rawUserLinked);
          const arr = Array.isArray(parsed?.students) ? parsed.students : Array.isArray(parsed) ? parsed : [];
          if (arr.length > 0) list.push(...arr);
        }
      } catch {}
      try {
        const rawGlobal = localStorage.getItem("nst_linked_students");
        if (rawGlobal) {
          const parsed = JSON.parse(rawGlobal);
          if (Array.isArray(parsed) && parsed.length > 0) list.push(...parsed);
        }
      } catch {}

      // Fallback to direct student fields on currentUser if no multi-student bundle exists yet
      if (list.length === 0 && (currentUser?.studentId || currentUser?.admissionNo)) {
        list.push({
          id: currentUser.studentId || currentUser.id,
          name: currentUser.studentName || currentUser.name || "Student",
          admissionNo: currentUser.admissionNo || "",
          classId: currentUser.classId || "",
          className: currentUser.className || "",
          rollNo: currentUser.rollNo || "",
          schoolId: currentUser.schoolId || school?.id || DEFAULT_SCHOOL_ID,
          schoolName: currentUser.schoolName || school?.name || "",
        });
      }

      const seen = new Set<string>();
      return list.filter((st) => {
        if (!st || (!st.id && !st.studentId && !st.admissionNo)) return false;
        const k = getWebsiteStudentLinkKey(st);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    };

    const initialLocal = collectLocalLinked();
    setWebsiteLinkedStudents(initialLocal);

    setLoadingWebsiteLinked(true);
    getUserLinkedStudents(resolvedUserUid)
      .then((remote) => {
        if (cancelled) return;
        if (Array.isArray(remote?.students)) {
          setWebsiteLinkedStudents(remote.students);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingWebsiteLinked(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, resolvedUserUid, currentUser, school?.id, school?.name]);

  const handleRemoveStudentFromWebsite = async (studentKeyToRemove: string) => {
    if (!resolvedUserUid) return;
    setRemovingStudentKey(studentKeyToRemove);
    try {
      const matchesKey = (s: any) => {
        const k = getWebsiteStudentLinkKey(s);
        return (
          k === studentKeyToRemove ||
          String(s?.id || "") === studentKeyToRemove ||
          String(s?.admissionNo || "") === studentKeyToRemove
        );
      };

      const removedTargets = websiteLinkedStudents.filter(matchesKey);
      const remaining = websiteLinkedStudents.filter((s) => !matchesKey(s));
      const nextActive = remaining[0] ? getWebsiteStudentLinkKey(remaining[0]) : "";

      setWebsiteLinkedStudents(remaining);
      setConfirmWebsiteRemoveKey(null);

      try {
        const rawUnlinked = localStorage.getItem(`nst_user_manual_unlink_${resolvedUserUid}`);
        const unlinkedSet = new Set<string>(rawUnlinked ? JSON.parse(rawUnlinked) : []);
        removedTargets.forEach((rm) => {
          const k = getWebsiteStudentLinkKey(rm);
          if (k) unlinkedSet.add(k);
          if (rm?.id) unlinkedSet.add(String(rm.id));
        });
        localStorage.setItem(
          `nst_user_manual_unlink_${resolvedUserUid}`,
          JSON.stringify(Array.from(unlinkedSet))
        );
      } catch {}

      try {
        setLocalUserLinkedStudents(resolvedUserUid, remaining, nextActive);
        localStorage.setItem("nst_linked_students", JSON.stringify(remaining));
        localStorage.setItem(
          `nst_user_linked_students_${resolvedUserUid}`,
          JSON.stringify({ students: remaining, activeStudentKey: nextActive })
        );

        const curRaw = localStorage.getItem("nst_current_user");
        const curObj = curRaw ? JSON.parse(curRaw) : currentUser ? { ...currentUser } : { id: resolvedUserUid, uid: resolvedUserUid };

        if (remaining.length > 0 && remaining[0]) {
          const nextPrimary = remaining[0];
          const nextUserObj = {
            ...curObj,
            schoolId: nextPrimary.schoolId || curObj?.schoolId || school?.id || DEFAULT_SCHOOL_ID,
            schoolName: nextPrimary.schoolName || curObj?.schoolName || school?.name || "",
            studentId: nextPrimary.id,
            admissionNo: nextPrimary.admissionNo,
            classId: nextPrimary.classId,
            className: nextPrimary.className,
            rollNo: nextPrimary.rollNo,
            userType: "SCHOOL_STUDENT",
          };
          localStorage.setItem("nst_current_user", JSON.stringify(nextUserObj));
          localStorage.setItem("nsta_cached_user", JSON.stringify(nextUserObj));
          void saveSchoolUserProfile({
            uid: resolvedUserUid,
            schoolId: nextPrimary.schoolId || school?.id || DEFAULT_SCHOOL_ID,
            role: "SCHOOL_STUDENT",
            name: nextPrimary.name || curObj?.name || "Student",
            email: curObj?.email || "",
            studentRef: nextPrimary.id,
            classId: nextPrimary.classId || "cls_nursery",
            sessionId:
              nextPrimary.sessionId ||
              getLocalSchools().find((s) => s.id === (nextPrimary.schoolId || school?.id))?.activeSessionId ||
              "",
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
          void saveSchoolUserProfile({
            uid: resolvedUserUid,
            schoolId: curObj?.schoolId || school?.id || "",
            role: "SCHOOL_STUDENT",
            name: curObj?.name || "Parent",
            email: curObj?.email || "",
            studentRef: "",
            classId: "",
            sessionId:
              getLocalSchools().find((s) => s.id === (curObj?.schoolId || school?.id))?.activeSessionId || "",
          });
        }
      } catch {}

      await Promise.allSettled([
        saveUserLinkedStudents(resolvedUserUid, remaining, nextActive),
        syncLinkedStudentsToPushSubscription(resolvedUserUid, remaining),
        ...removedTargets
          .filter((rm) => rm?.id)
          .map((rm) =>
            unregisterStudentIdCardLinkSlot({
              schoolId: rm.schoolId || school?.id || DEFAULT_SCHOOL_ID,
              studentId: rm.id,
              uid: resolvedUserUid,
            })
          ),
      ]);

      const removedNames = removedTargets.map((s) => s?.name).filter(Boolean).join(", ");
      if (remaining.length === 0) {
        const isPureDirectStudentAuth =
          currentUser?.provider === "qr_student_id" ||
          currentUser?.provider === "face_recognition_login" ||
          currentUser?.provider === "student_record";
        if (isPureDirectStudentAuth && onLogout) {
          toast.success(
            removedNames
              ? `${removedNames} ko aapki ID se hata diya gaya. Ab aap naye Student ID se login kar sakte hain.`
              : "Student ko aapki ID se hata diya gaya."
          );
          setTimeout(() => {
            try {
              onLogout();
            } catch {}
          }, 600);
        } else {
          toast.success(
            removedNames
              ? `${removedNames} ko aapki ID se hata diya gaya.`
              : "Student ko aapki ID se hata diya gaya."
          );
        }
      } else {
        toast.success(
          removedNames
            ? `${removedNames} ko aapki ID se hata diya gaya.`
            : "Student ko aapki ID se hata diya gaya."
        );
      }
    } catch {
      toast.error("Student hatane me samasya aayi. Kripya dubara koshish karein.");
    } finally {
      setRemovingStudentKey(null);
    }
  };
  const isStandalonePublicSite = !onBack || Boolean(onSwitchToPortal);
  const pinnedTopBarRef = useRef<HTMLDivElement | null>(null);
  const [pinnedTopBarHeight, setPinnedTopBarHeight] = useState<number>(126);
  const [isSchoolDrawerOpen, setIsSchoolDrawerOpen] = useState(false);
  const [schoolSearchQuery, setSchoolSearchQuery] = useState("");
  const [galleryFilter, setGalleryFilter] = useState<string>("ALL");
  const [wingFilter, setWingFilter] = useState<WingFilter>("ALL");
  const [publicActivityMonth, setPublicActivityMonth] = useState<number | "ALL">(() => new Date().getMonth() + 1);
  const [publicActivityWing, setPublicActivityWing] = useState<AnnualActivityWing | "ALL_WINGS">("ALL_WINGS");
  const [erpShowcaseTab, setErpShowcaseTab] = useState<"ALL" | "USP" | "PARENTS">("ALL");
  const [activeMemoryPreview, setActiveMemoryPreview] = useState<any | null>(null);
  const [isEntranceTestOpen, setIsEntranceTestOpen] = useState(false);
  const [isBoardPracticeOpen, setIsBoardPracticeOpen] = useState(false);
  const [teacherShowcaseState, setTeacherShowcaseState] = useState<{
    isOpen: boolean;
    teacherId: string | null;
    autoPlayAll: boolean;
  }>({ isOpen: false, teacherId: null, autoPlayAll: true });
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const [logoImgLoaded, setLogoImgLoaded] = useState(false);
  const [heroBannerFailed, setHeroBannerFailed] = useState(false);
  const [heroImgLoaded, setHeroImgLoaded] = useState(false);
  const [heroFallbackFailed, setHeroFallbackFailed] = useState(false);
  const [failedMediaMap, setFailedMediaMap] = useState<Record<string, boolean>>({});
  const [loadedMediaMap, setLoadedMediaMap] = useState<Record<string, boolean>>({});
  const markMediaFailed = (key: string) => {
    if (!key) return;
    setFailedMediaMap((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };
  const markMediaLoaded = (key: string) => {
    if (!key) return;
    setLoadedMediaMap((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  // Live Campus Data (auto-loads if parent only passed school object)
  const [classesList, setClassesList] = useState<SchoolClass[]>(classesProp);
  const [sessionsList, setSessionsList] = useState<SchoolSession[]>(sessionsProp);
  const [teachersList, setTeachersList] = useState<SchoolTeacher[]>(teachersProp);
  const [studentsList, setStudentsList] = useState<SchoolStudent[]>(studentsProp);
  const [galleryItems, setGalleryItems] = useState<any[]>([]);
  const [seatConfigs, setSeatConfigs] = useState<ClassSeatConfig[]>([]);
  const [applications, setApplications] = useState<AdmissionApplication[]>([]);
  const [examsList, setExamsList] = useState<ExamEntry[]>([]);
  const [certificatesList, setCertificatesList] = useState<SchoolCertificate[]>([]);

  // Verification State (QR Code + Manual Lookup & Home Exam Result Checker)
  const [verifyType, setVerifyType] = useState<"marksheet" | "certificate" | "idcard">("marksheet");
  const [verifySearchQuery, setVerifySearchQuery] = useState("");
  const [verifyDob, setVerifyDob] = useState("");
  const [verifySearched, setVerifySearched] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifiedResult, setVerifiedResult] = useState<any>(null);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [qrCameraError, setQrCameraError] = useState<string | null>(null);
  const [qrIsScanning, setQrIsScanning] = useState(false);
  const [qrFileScanning, setQrFileScanning] = useState(false);
  const qrScannerRef = useRef<any>(null);
  const qrFileInputRef = useRef<HTMLInputElement>(null);

  useBackHandler(isQrScannerOpen, () => setIsQrScannerOpen(false), 30);
  useBackHandler(Boolean(activeMemoryPreview), () => setActiveMemoryPreview(null), 25);
  useBackHandler(isEntranceTestOpen, () => setIsEntranceTestOpen(false), 20);
  useBackHandler(isBoardPracticeOpen, () => setIsBoardPracticeOpen(false), 20);
  useBackHandler(isSchoolDrawerOpen, () => setIsSchoolDrawerOpen(false), 18);
  useBackHandler(activeSection !== "home", () => {
    setActiveSection("home");
    onSectionChange?.("home");
    try {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {}
  }, 5);

  // Admission Status Lookup
  const [statusQuery, setStatusQuery] = useState("");
  const [statusSearched, setStatusSearched] = useState(false);
  const [matchedApps, setMatchedApps] = useState<AdmissionApplication[]>([]);

  // Global Developer Profile (Managed exclusively by Life Maker Super Admin across all schools)
  const [globalDeveloper, setGlobalDeveloper] = useState<GlobalWebsiteDeveloperConfig>(
    DEFAULT_GLOBAL_DEVELOPER
  );

  // Top Publicity Scrolling & Swipeable Ticker Refs
  const tickerScrollRef = useRef<HTMLDivElement | null>(null);
  const tickerPausedRef = useRef<boolean>(false);
  const tickerResumeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsub = subscribeToGlobalDeveloperConfig((cfg) => {
      setGlobalDeveloper(cfg);
    });
    return () => unsub();
  }, []);

  const [liveThemeOverride, setLiveThemeOverride] = useState<{
    schoolId: string;
    brandTheme?: School["brandTheme"];
    websiteTheme?: NonNullable<School["websiteConfig"]>["websiteTheme"];
  } | null>(null);

  useEffect(() => {
    const onThemeSync = (evt: Event) => {
      const detail = (evt as CustomEvent).detail;
      if (!detail || !school?.id || detail.schoolId !== school.id) return;
      setLiveThemeOverride({
        schoolId: detail.schoolId,
        brandTheme: detail.brandTheme,
        websiteTheme: detail.websiteTheme,
      });
    };
    window.addEventListener("nst-school-theme-updated", onThemeSync);
    return () => window.removeEventListener("nst-school-theme-updated", onThemeSync);
  }, [school?.id]);

  const effectiveThemedSchool = useMemo(() => {
    if (!school) return school;
    if (liveThemeOverride && liveThemeOverride.schoolId === school.id) {
      return {
        ...school,
        brandTheme: liveThemeOverride.brandTheme ?? school.brandTheme,
        websiteConfig: {
          ...(school.websiteConfig || {}),
          websiteTheme: liveThemeOverride.websiteTheme ?? school.websiteConfig?.websiteTheme,
        },
      };
    }
    return school;
  }, [school, liveThemeOverride]);

  const webTheme = useMemo(() => resolveWebsiteTheme(effectiveThemedSchool), [effectiveThemedSchool]);
  const webFonts = useMemo(() => resolveFontStacks(webTheme.fontMood), [webTheme.fontMood]);
  const webRadius = resolveRadiusPx(webTheme.cardRadius);
  const webAccentInk = getContrastInk(webTheme.accentColor);
  const webPrimaryInk = getContrastInk(webTheme.primaryColor);
  const isLightWebsite = webTheme.surfaceMode === "clean_light";
  const isObsidianWebsite = webTheme.surfaceMode === "dark_obsidian";
  const heroBgColor = isLightWebsite
    ? "#F8FAFC"
    : isObsidianWebsite
      ? "#09090B"
      : darkenHex(webTheme.primaryColor, 0.52);
  const tickerBgColor = isLightWebsite
    ? webTheme.primaryColor
    : isObsidianWebsite
      ? "#09090B"
      : darkenHex(webTheme.primaryColor, 0.55);

  const orderedPublicMonths = useMemo(() => {
    const valid = sessionsList.filter(
      (s) => shouldUseDemoForSchool(school?.id) || (!isDemoRecord(s) && !String(s?.id || "").toLowerCase().startsWith("demo_"))
    );
    const active = valid.find((s) => s.active) || sessionsList.find((s) => s.active) || valid[0] || sessionsList[0] || null;
    return getOrderedAcademicMonths(active);
  }, [sessionsList, school?.id]);

  const publicSessionStartMonth = orderedPublicMonths[0]?.monthIndex || 4;
  const publicCycleSpanLabel = `${orderedPublicMonths[0]?.name || "April"} – ${orderedPublicMonths[orderedPublicMonths.length - 1]?.name || "March"}`;

  const publicAnnualPlanState = useMemo(() => {
    const resolved = resolveAnnualActivityPlan(effectiveThemedSchool);
    const showOnWeb = resolved.publishedToWebsite !== false;
    const rawItems =
      resolved.items.length > 0
        ? resolved.items.filter((i) => i.showOnWebsite !== false)
        : buildStandardAnnualActivityTemplate(resolved.sessionLabel || undefined, publicSessionStartMonth).filter(
            (i) => i.showOnWebsite !== false
          );
    return {
      visible: showOnWeb,
      isCustomSaved: resolved.items.length > 0,
      sessionLabel: resolved.sessionLabel || "",
      items: sortAnnualActivities(rawItems, publicSessionStartMonth),
    };
  }, [effectiveThemedSchool, publicSessionStartMonth]);

  // Measure fixed top bar height so page content starts right below it with zero overlap
  useLayoutEffect(() => {
    if (!isStandalonePublicSite) return;
    const el = pinnedTopBarRef.current;
    if (!el) return;
    const measure = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) setPinnedTopBarHeight(h);
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [isStandalonePublicSite, school?.id, school?.name]);

  // Sync props when parent updates them
  useEffect(() => {
    if (classesProp.length > 0) {
      setClassesList((prev) =>
        prev === classesProp || (prev.length === classesProp.length && prev.every((c, i) => c === classesProp[i]))
          ? prev
          : classesProp
      );
    }
  }, [classesProp]);

  useEffect(() => {
    if (sessionsProp.length > 0) {
      setSessionsList((prev) =>
        prev === sessionsProp || (prev.length === sessionsProp.length && prev.every((s, i) => s === sessionsProp[i]))
          ? prev
          : sessionsProp
      );
    }
  }, [sessionsProp]);

  useEffect(() => {
    if (teachersProp.length > 0) {
      setTeachersList((prev) =>
        prev === teachersProp || (prev.length === teachersProp.length && prev.every((t, i) => t === teachersProp[i]))
          ? prev
          : teachersProp
      );
    }
  }, [teachersProp]);

  useEffect(() => {
    if (studentsProp.length > 0) {
      setStudentsList((prev) =>
        prev === studentsProp || (prev.length === studentsProp.length && prev.every((s, i) => s === studentsProp[i]))
          ? prev
          : studentsProp
      );
    }
  }, [studentsProp]);

  // Active academic session detection + deduplication so multi-session classes NEVER appear twice
  const activeSessionObj = useMemo(() => {
    if (!sessionsList || sessionsList.length === 0) return null;
    const allowDemo = shouldUseDemoForSchool(school?.id);
    const validSessions = sessionsList.filter(
      (s) => allowDemo || (!isDemoRecord(s) && !String(s?.id || "").toLowerCase().startsWith("demo_"))
    );
    const pool = validSessions.length > 0 ? validSessions : sessionsList;
    const explicitActive = pool.find((s) => s.active);
    if (explicitActive) {
      // Ensure the active session actually has classes if classes carry sessionId
      const hasClasses = classesList.some((c) => c.sessionId === explicitActive.id);
      if (hasClasses || !classesList.some((c) => Boolean(c.sessionId))) {
        return explicitActive;
      }
    }
    const sorted = [...pool].sort((a, b) =>
      String(b.name || b.startDate || "").localeCompare(String(a.name || a.startDate || ""))
    );
    return (
      sorted.find((s) => classesList.some((c) => c.sessionId === s.id)) ||
      explicitActive ||
      sorted[0] ||
      null
    );
  }, [sessionsList, classesList, school?.id]);

  const sortedClasses = useMemo(() => {
    const allowDemo = shouldUseDemoForSchool(school?.id);
    const rawFiltered = (Array.isArray(classesList) ? classesList : []).filter(
      (c) => allowDemo || !isDemoRecord(c)
    );
    const isLifeMaker =
      isLifeMakerSchool(school) ||
      school?.id === DEFAULT_SCHOOL_ID ||
      String(school?.name || "").toLowerCase().includes("life maker");
    const defaultPosterClasses =
      isLifeMaker && school?.id ? buildDefaultClassesFrom2027Chart(school.id) : [];
    const raw = rawFiltered.length > 0 ? rawFiltered : defaultPosterClasses;
    if (raw.length === 0) return [];

    // 1. Prefer classes belonging to the configured website admission session (or active session)
    const cleanTargetName = resolveWebsiteAdmissionSessionLabel({
      school,
      activeSession: activeSessionObj,
      sessions: sessionsList,
    });
    const matchingTargetSession = sessionsList.find(
      (s) =>
        formatCleanSessionName(s?.name) === cleanTargetName &&
        raw.some((c) => c.sessionId === s.id)
    );
    const activeSid = matchingTargetSession?.id || activeSessionObj?.id;
    const sessionMatched =
      activeSid ? raw.filter((c) => c.sessionId === activeSid) : [];
    const candidatePool = sessionMatched.length > 0 ? [...sessionMatched] : [...raw];

    // Ensure no class (especially Nursery) is dropped if it lives in another session or wasn't created yet on Life Maker
    if (isLifeMaker) {
      const existingKeys = new Set(
        candidatePool.map((c) => normalizeClassNameForChart(c.name) || c.name.trim().toLowerCase())
      );
      for (const fallbackCls of raw) {
        const k = normalizeClassNameForChart(fallbackCls.name) || fallbackCls.name.trim().toLowerCase();
        if (k && !existingKeys.has(k)) {
          candidatePool.push(fallbackCls);
          existingKeys.add(k);
        }
      }
      for (const posterCls of defaultPosterClasses) {
        const k = normalizeClassNameForChart(posterCls.name);
        if (k && !existingKeys.has(k)) {
          candidatePool.push(posterCls);
          existingKeys.add(k);
        }
      }
    }

    // 2. Deduplicate by normalized (chartKey/name + section + stream) and resolve 2027-28 fee structure
    const deduped = new Map<string, SchoolClass>();
    for (const rawCls of candidatePool) {
      const cls = resolveEffectiveClassForAdmission(rawCls, school);
      const chartKey = normalizeClassNameForChart(cls.name);
      const normName =
        chartKey ||
        String(cls.name || "")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, " ");
      const normSection = String(cls.section || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
      const normStream = String(cls.stream || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
      const key = `${normName}|${normSection}|${normStream}`;
      if (!normName) continue;

      // Prefer clean canonical displayName "Nursery" if DB had "Nur."
      const normalizedCls =
        chartKey === "NURSERY" && /^nur\.?$/i.test((cls.name || "").trim())
          ? { ...cls, name: "Nursery" }
          : cls;

      const existing = deduped.get(key);
      if (!existing) {
        deduped.set(key, normalizedCls);
      } else {
        const clsScore =
          (activeSid && normalizedCls.sessionId === activeSid ? 4 : 0) +
          (Number(normalizedCls.feeStructure?.tuitionFee ?? normalizedCls.defaultFee ?? 0) > 0 ? 2 : 0) +
          (normalizedCls.feeStructure ? 1 : 0);
        const existingScore =
          (activeSid && existing.sessionId === activeSid ? 4 : 0) +
          (Number(existing.feeStructure?.tuitionFee ?? existing.defaultFee ?? 0) > 0 ? 2 : 0) +
          (existing.feeStructure ? 1 : 0);
        if (clsScore > existingScore) {
          deduped.set(key, normalizedCls);
        }
      }
    }

    return sortSchoolClasses(Array.from(deduped.values()));
  }, [classesList, sessionsList, activeSessionObj?.id, activeSessionObj?.name, school]);

  // Scholarship & Sibling Fee Estimator (Monthly Tuition Included by Default)
  const [calcClassId, setCalcClassId] = useState<string>(sortedClasses[0]?.id || "");
  const [calcSiblings, setCalcSiblings] = useState<number>(1);
  const [calcMeritPct, setCalcMeritPct] = useState<number>(0);
  const [calcUseBus, setCalcUseBus] = useState<boolean>(false);
  const [calcIncludeAdvanceTuition] = useState<boolean>(true);

  // Visit Booking & General Inquiry
  const [inquiryParent, setInquiryParent] = useState("");
  const [inquiryStudent, setInquiryStudent] = useState("");
  const [inquiryPhone, setInquiryPhone] = useState("");
  const [inquiryClass, setInquiryClass] = useState(sortedClasses[0]?.name || "Class 1");
  const [inquiryVisitDate, setInquiryVisitDate] = useState("");
  const [inquiryVisitTime, setInquiryVisitTime] = useState("10:30 AM");
  const [inquiryMessage, setInquiryMessage] = useState("");
  const [inquirySending, setInquirySending] = useState(false);
  const [inquirySent, setInquirySent] = useState(false);

  // NSTA Messenger Direct Chat with School Admin (Contact Admissions Office)
  const [isNstaChatOpen, setIsNstaChatOpen] = useState(false);
  const [nstaVisitorName, setNstaVisitorName] = useState("");
  const [nstaVisitorPhone, setNstaVisitorPhone] = useState("");
  const [nstaVisitorClass, setNstaVisitorClass] = useState("");
  const [nstaVisitorId, setNstaVisitorId] = useState("");
  const [nstaVisitorReady, setNstaVisitorReady] = useState(false);
  const [nstaChatMessages, setNstaChatMessages] = useState<NstaMessage[]>([]);
  const [nstaChatInput, setNstaChatInput] = useState("");
  const [nstaChatSending, setNstaChatSending] = useState(false);

  // Load saved website visitor NSTA identity per school
  useEffect(() => {
    if (!school?.id) return;
    try {
      const savedRaw = localStorage.getItem(`nsta_web_visitor_${school.id}`);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        if (parsed?.visitorId && parsed?.name && parsed?.phone) {
          setNstaVisitorId(parsed.visitorId);
          setNstaVisitorName(parsed.name);
          setNstaVisitorPhone(parsed.phone);
          setNstaVisitorClass(parsed.studentClass || "");
          setNstaVisitorReady(true);
          return;
        }
      }
    } catch {}
    setNstaVisitorId("");
    setNstaVisitorReady(false);
    setNstaChatMessages([]);
  }, [school?.id]);

  // Live subscription to Visitor <-> School Admin NSTA Messenger thread
  useEffect(() => {
    if (!isNstaChatOpen || !school?.id || !nstaVisitorReady || !nstaVisitorId) return;
    const unsub = subscribeToNstaMessages(
      school.id,
      { threadType: "SCHOOL_DESK", studentId: nstaVisitorId },
      (msgs) => {
        const strictlyOwn = (msgs || []).filter(
          (m) => m && m.threadType === "SCHOOL_DESK" && m.studentId === nstaVisitorId
        );
        setNstaChatMessages(strictlyOwn);
      }
    );
    return () => unsub();
  }, [isNstaChatOpen, school?.id, nstaVisitorReady, nstaVisitorId]);

  // Keep selected class IDs synced whenever deduplicated classes change or school switches
  useEffect(() => {
    if (sortedClasses.length === 0) return;
    const firstId = sortedClasses[0]?.id || "";
    const firstName = sortedClasses[0]?.name || "";
    if (firstId && (!calcClassId || !sortedClasses.some((c) => c.id === calcClassId))) {
      setCalcClassId(firstId);
    }
    if (firstName && (!inquiryClass || !sortedClasses.some((c) => c.name === inquiryClass))) {
      setInquiryClass(firstName);
    }
    if (firstName && !nstaVisitorClass) {
      setNstaVisitorClass(firstName);
    }
  }, [sortedClasses, calcClassId, inquiryClass, nstaVisitorClass]);

  useEffect(() => {
    let active = true;
    const sid = school?.id;
    if (!sid) return;

    const allowDemo = shouldUseDemoForSchool(sid);
    if (classesProp.length > 0) {
      setClassesList(classesProp.filter((c) => allowDemo || !isDemoRecord(c)));
    } else {
      const localC = getLocalClasses(sid).filter((c) => allowDemo || !isDemoRecord(c));
      setClassesList(localC);
      getClasses(sid)
        .then((c) => {
          if (!active || !Array.isArray(c)) return;
          const clean = c.filter((x) => allowDemo || !isDemoRecord(x));
          if (clean.length > 0) setClassesList(clean);
        })
        .catch(() => {});
    }

    if (sessionsProp.length > 0) {
      setSessionsList(
        sessionsProp.filter(
          (s) => allowDemo || (!isDemoRecord(s) && !String(s?.id || "").toLowerCase().startsWith("demo_"))
        )
      );
    } else {
      getSessions(sid)
        .then((sess) => {
          if (!active || !Array.isArray(sess)) return;
          const clean = sess.filter(
            (s) => allowDemo || (!isDemoRecord(s) && !String(s?.id || "").toLowerCase().startsWith("demo_"))
          );
          setSessionsList(clean);
        })
        .catch(() => {});
    }

    if (teachersProp.length > 0) {
      setTeachersList(teachersProp.filter((t) => allowDemo || !isDemoRecord(t)));
    } else {
      const localT = getLocalTeachers(sid).filter((t) => allowDemo || !isDemoRecord(t));
      setTeachersList(localT);
      getTeachers(sid)
        .then((t) => active && setTeachersList(Array.isArray(t) ? t.filter((x) => allowDemo || !isDemoRecord(x)) : []))
        .catch(() => {});
    }

    if (studentsProp.length > 0) {
      setStudentsList(studentsProp.filter((s) => allowDemo || !isDemoRecord(s)));
    } else {
      const localS = getLocalStudents(sid).filter((s) => allowDemo || !isDemoRecord(s));
      setStudentsList(localS);
    }

    getSchoolGallery(sid)
      .then((items) => {
        if (!active) return;
        let merged: any[] = [...items];
        const pushLegacyMemory = (m: any) => {
          const mediaUrl = m?.url || m?.imageUrl || "";
          if (!mediaUrl && !m?.videoUrl) return;
          if (!merged.some((x) => x.id === m.id || (mediaUrl && x.imageUrl === mediaUrl))) {
            merged.push({
              id: m.id || `mem_${merged.length}`,
              schoolId: sid,
              title: m.title || "Campus Highlight",
              category: m.category || "CAMPUS",
              imageUrl: mediaUrl || campusHeroImg,
              videoUrl: m.videoUrl || "",
              mediaType: m.type === "VIDEO" || m.mediaType === "VIDEO" ? "VIDEO" : "IMAGE",
              description: m.description || "",
              date: m.date || new Date().toISOString().slice(0, 10),
            });
          }
        };

        try {
          const primaryRaw = localStorage.getItem(`school_memories_${sid}`);
          if (primaryRaw) {
            const parsed = JSON.parse(primaryRaw);
            if (Array.isArray(parsed)) parsed.forEach(pushLegacyMemory);
          }
          const altRaw = localStorage.getItem(`memories_${sid}`);
          if (altRaw) {
            const parsed = JSON.parse(altRaw);
            if (Array.isArray(parsed)) parsed.forEach(pushLegacyMemory);
          }
        } catch {}

        setGalleryItems(merged);
      })
      .catch(() => {});

    loadSchoolSubcollection<ClassSeatConfig>(sid, "class_seat_configs", `nst_class_seats_${sid}`).then((seats) => {
      if (active) setSeatConfigs(seats);
    });

    return () => {
      active = false;
    };
  }, [school?.id, classesProp.length, sessionsProp.length, teachersProp.length, studentsProp.length]);

  // Defer admissions & verification cloud queries until the user visits those sections (or shortly after idle)
  useEffect(() => {
    let active = true;
    const sid = school?.id;
    if (!sid) return;
    if (activeSection !== "admissions" && activeSection !== "verify") return;

    if (activeSection === "admissions" && applications.length === 0) {
      getAdmissionApplications(sid).then((apps) => active && setApplications(apps)).catch(() => {});
    }
    if (activeSection === "verify") {
      if (examsList.length === 0) {
        getExams(sid).then((ex) => active && setExamsList(ex)).catch(() => {});
      }
      if (certificatesList.length === 0) {
        getCertificates(sid).then((certs) => active && setCertificatesList(certs)).catch(() => {});
      }
    }
    return () => {
      active = false;
    };
  }, [school?.id, activeSection]);

  const configuredRoutes = useMemo(() => (school?.id ? getLocalRoutes(school.id) : []), [school?.id]);

  // Website CMS config + automatic rich fallbacks (Custom CMS & Entrance Exam only on Elite / White-Label)
  const allowCustomWebsite = hasCustomWebsiteCmsAccess(school);
  const canUseEntranceExam = hasEntranceExamAccess(school);
  const showEntranceExamOnSite = isEntranceExamFeatureEnabled(school);
  const websiteCfg = allowCustomWebsite ? (school?.websiteConfig || {}) : {};
  const sessionLabel = resolveWebsiteAdmissionSessionLabel({
    school,
    activeSession: activeSessionObj,
    sessions: sessionsList,
  });
  const currentSessionLabel = sessionLabel;
  const admissionsOpen = allowCustomWebsite ? (websiteCfg.admissionsOpen ?? true) : true;
  const heroBadge =
    allowCustomWebsite && websiteCfg.heroBadgeText && websiteCfg.heroBadgeText.trim()
      ? websiteCfg.heroBadgeText.trim()
      : `Admissions Open · Session ${sessionLabel}`;
  const heroHeadline =
    websiteCfg.heroHeadline ||
    `Shaping Confident Scholars at ${school?.name || "Our Academy"}`;
  const heroSubheadline =
    websiteCfg.heroSubheadline ||
    (allowCustomWebsite ? school?.tagline : "") ||
    `${school?.name || "Our institution"}${school?.address ? `, ${school.address},` : ""} unites structured K–12 academics with verifiable digital records, transparent fee ledgers, and responsive parent communication.`;
  const rawCustomHeroBanner =
    allowCustomWebsite && typeof websiteCfg.heroBannerUrl === "string"
      ? websiteCfg.heroBannerUrl.trim()
      : "";
  const isRenderableCustomHero = Boolean(
    rawCustomHeroBanner &&
      !rawCustomHeroBanner.startsWith("fbmedia://") &&
      !rawCustomHeroBanner.startsWith("rtdbmedia://")
  );
  const heroBannerUrl = isRenderableCustomHero ? rawCustomHeroBanner : campusHeroImg;
  useEffect(() => {
    setHeroBannerFailed(false);
    setHeroFallbackFailed(false);
    setHeroImgLoaded(false);
  }, [heroBannerUrl]);
  const campusFacilitiesList = useMemo(() => {
    const customList =
      allowCustomWebsite && Array.isArray(websiteCfg.campusFacilities)
        ? websiteCfg.campusFacilities
        : [];
    if (customList.length > 0) {
      return customList;
    }
    return [
      {
        id: "fac_academic",
        title: "Safe Academic Block",
        description:
          "CCTV-monitored campus gates, spacious ventilated classrooms, and clean drinking water stations.",
        imageUrl: isRenderableCustomHero && !heroBannerFailed ? rawCustomHeroBanner : "",
        defaultSlot: "academic" as const,
      },
      {
        id: "fac_stem",
        title: "Smart Classrooms & STEM Labs",
        description:
          "Interactive digital boards, computer workspace, and hands-on science experiment kits.",
        imageUrl: "",
        defaultSlot: "stem" as const,
      },
      {
        id: "fac_sports",
        title: "Sports & Athletics Arena",
        description:
          "Dedicated running track, outdoor games ground, and trained physical education mentors.",
        imageUrl: "",
        defaultSlot: "sports" as const,
      },
    ];
  }, [allowCustomWebsite, websiteCfg.campusFacilities, isRenderableCustomHero, heroBannerFailed, rawCustomHeroBanner]);
  const principalMessage =
    websiteCfg.principalMessage ||
    `Dear Parents and Students, at ${school?.name || "our school"}, every child receives personal mentorship, disciplined study habits, and complete digital transparency so families remain closely connected with academic progress.`;
  const aboutSchoolText =
    websiteCfg.aboutSchool ||
    `${school?.name || "Our institution"} offers structured K-12 education supported by experienced faculty, safe campus monitoring, and parent-first digital communication.`;
  const usps = useMemo(
    () =>
      allowCustomWebsite && Array.isArray(websiteCfg.highlights) && websiteCfg.highlights.length > 0
        ? websiteCfg.highlights
        : DEFAULT_USPS,
    [allowCustomWebsite, websiteCfg.highlights]
  );

  const hasCustomNonDefaultHighlights = useMemo(() => {
    if (!allowCustomWebsite || !Array.isArray(websiteCfg.highlights) || websiteCfg.highlights.length === 0) {
      return false;
    }
    const defaultTitles = new Set([
      "ai face attendance",
      "qr verified marksheets & id cards",
      "transparent fee passbook",
      "biometric & ai face attendance desk",
      "qr verified marksheets & academic credentials",
      "transparent monthly fee ledger",
    ]);
    return websiteCfg.highlights.some(
      (h) => h?.title && !defaultTitles.has(h.title.trim().toLowerCase())
    );
  }, [allowCustomWebsite, websiteCfg.highlights]);

  const visibleTeachers = useMemo(() => {
    if (!allowCustomWebsite) return teachersList;
    const hidden = new Set(websiteCfg.hiddenTeacherIds || []);
    return teachersList.filter((t) => !hidden.has(t.id));
  }, [allowCustomWebsite, teachersList, websiteCfg.hiddenTeacherIds]);

  const is3dFacultyShowcaseEnabled = allowCustomWebsite && websiteCfg.enable3dTeacherReveal !== false;

  const openTeacher3dShowcase = (teacherId?: string | null, autoPlayAll = false) => {
    if (!allowCustomWebsite) {
      toast.info("✨ 3D Particle Faculty Showcase केवल Elite / Ultra Plan वाले स्कूलों की वेबसाइट पर उपलब्ध है।");
      return;
    }
    if (websiteCfg.enable3dTeacherReveal === false) {
      toast.info("School Website CMS से 3D Teacher Showcase चालू किया जा सकता है।");
      return;
    }
    if (visibleTeachers.length === 0) return;
    setTeacherShowcaseState({
      isOpen: true,
      teacherId: teacherId || null,
      autoPlayAll,
    });
  };

  const filteredTableClasses = useMemo(() => {
    if (wingFilter === "ALL") return sortedClasses;
    return sortedClasses.filter((c) => getClassWing(c.name) === wingFilter);
  }, [sortedClasses, wingFilter]);

  const calcSelectedClass = useMemo(
    () => sortedClasses.find((c) => c.id === calcClassId) || sortedClasses[0],
    [sortedClasses, calcClassId]
  );

  const admissionOfferCfg = school?.websiteConfig?.admissionOffer;

  const feeEstimate = useMemo(() => {
    const posterRow = getPosterFeeRowForClass(calcSelectedClass?.name);
    const baseMonthly = Number(
      calcSelectedClass?.feeStructure?.tuitionFee ??
        calcSelectedClass?.defaultFee ??
        posterRow?.tuitionFee ??
        1800
    );
    const pkgBreakdown = computeClassAdmissionOfferBreakdown(calcSelectedClass, admissionOfferCfg, {
      includeBus: calcUseBus,
    });
    const fullPkg =
      pkgBreakdown.items.length > 0
        ? pkgBreakdown.discountedTotal
        : Number(calcSelectedClass?.feeStructure?.admissionFee ?? posterRow?.totalWithTuition ?? 2500);
    const planRegSummary = calculateAdmissionPaymentPlan({
      fullPackageTotal: fullPkg,
      firstMonthTuitionAmount: pkgBreakdown.firstMonthTuitionAmount || baseMonthly,
      registrationFeeAmount: pkgBreakdown.registrationFeeAmount || posterRow?.registrationFee || 300,
      includeAdvanceTuition: calcIncludeAdvanceTuition,
      paymentPlan: "registration_only",
    });
    const planHalfSummary = calculateAdmissionPaymentPlan({
      fullPackageTotal: fullPkg,
      firstMonthTuitionAmount: pkgBreakdown.firstMonthTuitionAmount || baseMonthly,
      registrationFeeAmount: pkgBreakdown.registrationFeeAmount || posterRow?.registrationFee || 300,
      includeAdvanceTuition: calcIncludeAdvanceTuition,
      paymentPlan: "half_payment",
    });
    const admFee = planRegSummary.activePackageTotal;
    const admOriginalFee =
      pkgBreakdown.items.length > 0
        ? calcIncludeAdvanceTuition
          ? pkgBreakdown.originalTotal
          : Math.max(0, pkgBreakdown.originalTotal - pkgBreakdown.firstMonthTuitionAmount)
        : admFee;
    const admOfferSavings = pkgBreakdown.offerDiscountTotal;
    const admOfferPct = pkgBreakdown.discountPercent;
    const busFee = calcUseBus
      ? Number(configuredRoutes[0]?.monthlyFee ?? calcSelectedClass?.feeStructure?.busFee ?? 900)
      : 0;
    const siblingPct = calcSiblings >= 2 ? 10 : 0;
    const meritPct = calcMeritPct >= 90 ? 25 : calcMeritPct >= 80 ? 15 : 0;
    const totalPct = Math.min(35, siblingPct + meritPct);
    const monthlySavings = Math.round((baseMonthly * totalPct) / 100);
    const netMonthly = Math.max(0, baseMonthly - monthlySavings) + busFee;
    return {
      baseMonthly,
      admFee,
      admOriginalFee,
      admOfferSavings,
      admOfferPct,
      busFee,
      siblingPct,
      meritPct,
      monthlySavings,
      netMonthly,
      regPayNow: planRegSummary.term1PayNow,
      halfPayNow: planHalfSummary.term1PayNow,
      deferredTuition: planRegSummary.deferredTuitionAmount,
    };
  }, [
    calcSelectedClass,
    admissionOfferCfg,
    calcUseBus,
    calcIncludeAdvanceTuition,
    configuredRoutes,
    calcSiblings,
    calcMeritPct,
  ]);

  const showcaseGallery = useMemo(() => {
    if (allowCustomWebsite && galleryItems.length > 0) return galleryItems;
    return [
      {
        id: "g_default_1",
        schoolId: school?.id || "",
        title: `${school?.name || "School"} Main Campus`,
        category: "CAMPUS",
        mediaType: "IMAGE",
        imageUrl: heroBannerUrl || campusHeroImg,
        description: "Safe academic blocks, clean classrooms, and disciplined morning assemblies.",
        date: currentSessionLabel,
      },
      {
        id: "g_default_2",
        schoolId: school?.id || "",
        title: "Smart Classrooms & STEM Lab",
        category: "EXPO",
        mediaType: "IMAGE",
        imageUrl: smartLabImg,
        description: "Interactive digital lessons and hands-on science learning activities.",
        date: currentSessionLabel,
      },
      {
        id: "g_default_3",
        schoolId: school?.id || "",
        title: "Annual Sports & Athletics Arena",
        category: "SPORTS",
        mediaType: "IMAGE",
        imageUrl: sportsArenaImg,
        description: "Physical fitness, team sportsmanship, and annual athletics events.",
        date: currentSessionLabel,
      },
    ];
  }, [allowCustomWebsite, galleryItems, school?.id, school?.name, heroBannerUrl, currentSessionLabel]);

  const filteredGallery = useMemo(() => {
    return showcaseGallery.filter((item) => {
      if (galleryFilter === "ALL") return true;
      if (galleryFilter === "PHOTOS") return item.mediaType !== "VIDEO";
      if (galleryFilter === "VIDEOS") return item.mediaType === "VIDEO";
      return String(item.category || "").toUpperCase() === galleryFilter;
    });
  }, [showcaseGallery, galleryFilter]);

  const filteredSchoolsForSwitcher = useMemo(() => {
    const q = schoolSearchQuery.trim().toLowerCase();
    if (!q) return schools;
    return schools.filter(
      (s) =>
        s.name?.toLowerCase().includes(q) ||
        s.code?.toLowerCase().includes(q) ||
        s.address?.toLowerCase().includes(q)
    );
  }, [schools, schoolSearchQuery]);

  // Admission Offer (% OFF + Multi-Image Swipe Carousel + Full Class Package Breakdown)
  const offerActive = isAdmissionOfferActive(admissionOfferCfg);
  const offerDiscountPct = offerActive
    ? Math.max(0, Math.min(90, Math.round(Number(admissionOfferCfg?.discountPercent || 0))))
    : 0;
  const [offerSlideIdx, setOfferSlideIdx] = useState(0);
  const [offerCarouselPaused, setOfferCarouselPaused] = useState(false);
  const [offerDragOffsetPx, setOfferDragOffsetPx] = useState(0);
  const [isOfferDragging, setIsOfferDragging] = useState(false);
  const offerTouchStartXRef = useRef<number | null>(null);
  const offerTouchStartYRef = useRef<number | null>(null);
  const offerSectionRef = useRef<HTMLElement | null>(null);
  const [offerSelectedClassId, setOfferSelectedClassId] = useState<string>("");
  const [offerIncludeBus, setOfferIncludeBus] = useState<boolean>(false);
  const [offerIncludeAdvanceTuition] = useState<boolean>(true);
  const [offerPaymentPlan, setOfferPaymentPlan] =
    useState<AdmissionPaymentPlanType>("registration_only");
  const [expandedOfferDevKey, setExpandedOfferDevKey] = useState<string | null>(null);
  const [expandedTableDevClassId, setExpandedTableDevClassId] = useState<string | null>(null);

  const offerSlides = useMemo(() => {
    const customImgs = Array.isArray(admissionOfferCfg?.images)
      ? admissionOfferCfg!.images.filter((im) => Boolean(im?.url?.trim()))
      : [];
    if (customImgs.length > 0) {
      return customImgs.map((im, idx) => ({
        id: im.id || `offer_slide_${idx}`,
        url: im.url,
        caption: im.caption || admissionOfferCfg?.title || `${school?.name || "School"} Admission Offer`,
      }));
    }
    return [
      {
        id: "offer_fallback_1",
        url: heroBannerUrl || campusHeroImg,
        caption: `${school?.name || "Campus"} · Session ${sessionLabel} Admissions`,
      },
      {
        id: "offer_fallback_2",
        url: smartLabImg,
        caption: "Smart Classrooms & Interactive STEM Labs",
      },
      {
        id: "offer_fallback_3",
        url: sportsArenaImg,
        caption: "Holistic Academics, Sports & Co-Curricular Campus",
      },
    ];
  }, [admissionOfferCfg, heroBannerUrl, school?.name, sessionLabel]);

  useEffect(() => {
    if (offerSlideIdx >= offerSlides.length) {
      setOfferSlideIdx(0);
    }
  }, [offerSlideIdx, offerSlides.length]);

  useEffect(() => {
    if (offerSlides.length <= 1 || offerCarouselPaused || isOfferDragging) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setOfferSlideIdx((prev) => (prev + 1) % offerSlides.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [offerSlides.length, offerCarouselPaused, isOfferDragging]);

  useEffect(() => {
    if (sortedClasses.length === 0) return;
    setOfferSelectedClassId((prev) =>
      prev && sortedClasses.some((c) => c.id === prev) ? prev : sortedClasses[0].id
    );
  }, [sortedClasses]);

  const offerActiveClass = useMemo(
    () => sortedClasses.find((c) => c.id === offerSelectedClassId) || sortedClasses[0] || null,
    [sortedClasses, offerSelectedClassId]
  );

  const offerPackageBreakdown = useMemo(
    () =>
      computeClassAdmissionOfferBreakdown(offerActiveClass, admissionOfferCfg, {
        includeBus: offerIncludeBus,
        excludeTuition: !offerIncludeAdvanceTuition,
        customBusFee:
          configuredRoutes[0]?.monthlyFee !== undefined
            ? Number(configuredRoutes[0].monthlyFee)
            : undefined,
      }),
    [
      offerActiveClass,
      admissionOfferCfg,
      offerIncludeBus,
      offerIncludeAdvanceTuition,
      configuredRoutes,
    ]
  );

  const offerFullPackageBreakdown = useMemo(
    () =>
      computeClassAdmissionOfferBreakdown(offerActiveClass, admissionOfferCfg, {
        includeBus: offerIncludeBus,
        excludeTuition: false,
        customBusFee:
          configuredRoutes[0]?.monthlyFee !== undefined
            ? Number(configuredRoutes[0].monthlyFee)
            : undefined,
      }),
    [offerActiveClass, admissionOfferCfg, offerIncludeBus, configuredRoutes]
  );

  const offerPaymentSummary = useMemo(
    () =>
      calculateAdmissionPaymentPlan({
        fullPackageTotal: offerFullPackageBreakdown.discountedTotal,
        firstMonthTuitionAmount: offerFullPackageBreakdown.firstMonthTuitionAmount,
        registrationFeeAmount: offerFullPackageBreakdown.registrationFeeAmount,
        includeAdvanceTuition: offerIncludeAdvanceTuition,
        paymentPlan: offerPaymentPlan,
      }),
    [offerFullPackageBreakdown, offerIncludeAdvanceTuition, offerPaymentPlan]
  );

  const goOfferSlide = (nextIdx: number) => {
    if (offerSlides.length === 0) return;
    const normalized = ((nextIdx % offerSlides.length) + offerSlides.length) % offerSlides.length;
    setOfferSlideIdx(normalized);
  };

  const handleOfferSwipeStart = (clientX: number, clientY?: number) => {
    offerTouchStartXRef.current = clientX;
    offerTouchStartYRef.current = clientY ?? null;
    setIsOfferDragging(true);
    setOfferCarouselPaused(true);
    setOfferDragOffsetPx(0);
  };

  const handleOfferSwipeMove = (clientX: number, clientY?: number) => {
    if (offerTouchStartXRef.current === null) return;
    const dx = clientX - offerTouchStartXRef.current;
    if (clientY !== undefined && offerTouchStartYRef.current !== null) {
      const dy = Math.abs(clientY - offerTouchStartYRef.current);
      if (dy > Math.abs(dx) && Math.abs(dx) < 12) return;
    }
    setOfferDragOffsetPx(dx);
  };

  const handleOfferSwipeEnd = () => {
    if (offerTouchStartXRef.current === null) return;
    const dx = offerDragOffsetPx;
    offerTouchStartXRef.current = null;
    offerTouchStartYRef.current = null;
    setIsOfferDragging(false);
    setOfferDragOffsetPx(0);
    if (Math.abs(dx) >= 42 && offerSlides.length > 1) {
      if (dx < 0) goOfferSlide(offerSlideIdx + 1);
      else goOfferSlide(offerSlideIdx - 1);
    }
    window.setTimeout(() => setOfferCarouselPaused(false), 2600);
  };

  const scrollToOfferShowcase = () => {
    if (activeSection !== "home") {
      setActiveSection("home");
      onSectionChange?.("home");
      window.setTimeout(() => {
        offerSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    } else {
      offerSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const bannerColor = school?.bannerColor || "#1e3a8a";
  const savedLogo = getSavedSchoolLogo(school?.logoUrl, school?.id);
  const resolvedSavedLogo = savedLogo ? resolveTelegramUrl(savedLogo) : "";
  const isRenderableSavedLogo = Boolean(
    resolvedSavedLogo &&
      !isAppLogo(resolvedSavedLogo) &&
      !resolvedSavedLogo.startsWith("fbmedia://") &&
      !resolvedSavedLogo.startsWith("rtdbmedia://")
  );
  const hasValidLogo = Boolean(isRenderableSavedLogo && !logoImgFailed);

  useEffect(() => {
    setLogoImgFailed(false);
    setLogoImgLoaded(false);
  }, [resolvedSavedLogo, school?.id]);

  useEffect(() => {
    setHeroBannerFailed(false);
    setHeroFallbackFailed(false);
    setHeroImgLoaded(false);
  }, [heroBannerUrl, school?.id]);
  const cleanPhoneDigits = (websiteCfg.whatsappNumber || school?.phone || "").replace(/\D/g, "");
  const primaryPhone = (school?.phone || "").split(",")[0]?.trim() || "";
  const regNo = school ? getVisibleSchoolRegNo(school) : "";
  const hasMultipleSchools = schools.length > 1;

  // Top Publicity Scrolling Ticker (Admin-editable via school.websiteConfig; excludes email ID)
  const rawWebsiteCfg = school?.websiteConfig || {};
  const socialChannels = useMemo(
    () => [
      {
        key: "instagram" as SocialPlatformKey,
        label: "Instagram",
        actionLabel: "Official Page",
        url: normalizeSocialUrl(rawWebsiteCfg.instagramUrl, "instagram"),
        activeBorder: "border-pink-300 dark:border-pink-800 hover:border-pink-500",
        activeIconBg: "bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 text-white shadow-sm",
      },
      {
        key: "youtube" as SocialPlatformKey,
        label: "YouTube",
        actionLabel: "Official Channel",
        url: normalizeSocialUrl(rawWebsiteCfg.youtubeUrl, "youtube"),
        activeBorder: "border-rose-300 dark:border-rose-800 hover:border-rose-500",
        activeIconBg: "bg-[#FF0000] text-white shadow-sm",
      },
      {
        key: "facebook" as SocialPlatformKey,
        label: "Facebook",
        actionLabel: "Official Page",
        url: normalizeSocialUrl(rawWebsiteCfg.facebookUrl, "facebook"),
        activeBorder: "border-blue-300 dark:border-blue-800 hover:border-blue-500",
        activeIconBg: "bg-[#1877F2] text-white shadow-sm",
      },
      {
        key: "whatsapp_group" as SocialPlatformKey,
        label: "WhatsApp Group",
        actionLabel: "Join Group",
        url: normalizeSocialUrl(rawWebsiteCfg.whatsappGroupUrl, "whatsapp_group"),
        activeBorder: "border-emerald-300 dark:border-emerald-800 hover:border-emerald-500",
        activeIconBg: "bg-[#25D366] text-white shadow-sm",
      },
    ],
    [
      rawWebsiteCfg.instagramUrl,
      rawWebsiteCfg.youtubeUrl,
      rawWebsiteCfg.facebookUrl,
      rawWebsiteCfg.whatsappGroupUrl,
    ]
  );

  const topTickerEnabled = rawWebsiteCfg.topTickerEnabled ?? true;
  const topTickerSpeed = rawWebsiteCfg.topTickerSpeed || "slow";
  const topTickerItems = useMemo(() => {
    const custom = parseCustomTickerItems(rawWebsiteCfg.topTickerText);
    if (custom.length > 0) return custom;
    if (!school) return [];
    return buildDefaultSchoolTickerItems({
      school,
      sessionLabel,
      admissionsOpen,
      regNo,
      highlights: usps,
    });
  }, [rawWebsiteCfg.topTickerText, school, sessionLabel, admissionsOpen, regNo, usps]);

  useEffect(() => {
    if (!topTickerEnabled || topTickerItems.length === 0) return;
    const el = tickerScrollRef.current;
    if (!el) return;

    const pxPerSec = topTickerSpeed === "fast" ? 72 : topTickerSpeed === "normal" ? 46 : 26;
    let rafId = 0;
    let lastTime = performance.now();
    let accum = el.scrollLeft;

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (!tickerPausedRef.current && el) {
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > el.clientWidth) {
          // Sync with manual scrollLeft if user swiped earlier
          if (Math.abs(el.scrollLeft - accum) > 2) {
            accum = el.scrollLeft;
          }
          accum += pxPerSec * dt;
          if (accum >= halfWidth) {
            accum -= halfWidth;
          }
          el.scrollLeft = accum;
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (tickerResumeTimerRef.current) {
        window.clearTimeout(tickerResumeTimerRef.current);
      }
    };
  }, [topTickerEnabled, topTickerSpeed, topTickerItems]);

  const pauseTickerTemporarily = (resumeAfterMs?: number) => {
    tickerPausedRef.current = true;
    if (tickerResumeTimerRef.current) {
      window.clearTimeout(tickerResumeTimerRef.current);
      tickerResumeTimerRef.current = null;
    }
    if (typeof resumeAfterMs === "number") {
      tickerResumeTimerRef.current = window.setTimeout(() => {
        tickerPausedRef.current = false;
      }, resumeAfterMs);
    }
  };

  const jumpToEstimateClass = (classId: string) => {
    setCalcClassId(classId);
    setActiveSection("admissions");
    onSectionChange?.("admissions");
    try {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {}
  };

  const navigateSection = (sec: WebsiteSection) => {
    setActiveSection(sec);
    onSectionChange?.(sec);
    try {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {}
  };

  const scrollToOfficialAppSection = () => {
    const attemptScroll = () => {
      const target =
        document.getElementById("official-school-app") ||
        document.getElementById("contact-school-app");
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        return true;
      }
      return false;
    };
    if (activeSection !== "home") {
      setActiveSection("home");
      onSectionChange?.("home");
      window.setTimeout(() => {
        if (!attemptScroll()) {
          try {
            window.scrollTo({ top: 0, behavior: "smooth" });
          } catch {}
        }
      }, 150);
      return;
    }
    attemptScroll();
  };

  useEffect(() => {
    try {
      const scrollTarget = sessionStorage.getItem("nst_website_scroll_target");
      if (scrollTarget === "official-school-app") {
        sessionStorage.removeItem("nst_website_scroll_target");
        window.setTimeout(() => {
          const target =
            document.getElementById("official-school-app") ||
            document.getElementById("contact-school-app");
          if (target) {
            target.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }, 180);
      }
    } catch {}
  }, [school?.id]);

  const handleInquirySubmit = async (e: React.FormEvent, isVisit = false) => {
    e.preventDefault();
    if (!inquiryParent.trim() || !inquiryPhone.trim()) {
      toast.error("Please enter parent name and phone number.");
      return;
    }
    setInquirySending(true);
    try {
      await saveSchoolPublicInquiry(school.id, {
        id: generateId("inq"),
        schoolId: school.id,
        name: inquiryParent.trim(),
        studentName: inquiryStudent.trim() || undefined,
        phone: inquiryPhone.trim(),
        studentClass: inquiryClass,
        inquiryType: isVisit ? "campus_visit" : "admission",
        source: "website",
        status: isVisit && inquiryVisitDate ? "visit_scheduled" : "new",
        visitDate: isVisit ? inquiryVisitDate || undefined : undefined,
        visitTime: isVisit ? inquiryVisitTime || undefined : undefined,
        message: inquiryMessage.trim() || (isVisit ? (isCoaching ? "Requested Free Demo Class" : "Requested Campus Visit") : "Admission Inquiry"),
        createdAt: new Date().toISOString(),
      });
      setInquirySent(true);
      setInquiryParent("");
      setInquiryStudent("");
      setInquiryPhone("");
      setInquiryMessage("");
      toast.success(
        isVisit
          ? isCoaching
            ? "Free Demo Class booked! Counselling desk notified."
            : "Campus Visit scheduled! Admissions desk notified."
          : "Inquiry sent to admissions desk."
      );
    } catch {
      toast.error("Failed to submit inquiry. Please call school office.");
    } finally {
      setInquirySending(false);
    }
  };

  const handleStartNstaVisitorSession = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nstaVisitorName.trim();
    const cleanPhone = nstaVisitorPhone.replace(/\D/g, "");
    if (!cleanName || cleanPhone.length < 10) {
      toast.error("Please enter your valid name and 10-digit mobile number.");
      return;
    }
    const vid = `web_adm_${cleanPhone.slice(-10)}`;
    setNstaVisitorId(vid);
    setNstaVisitorName(cleanName);
    setNstaVisitorPhone(cleanPhone.slice(-10));
    setNstaVisitorReady(true);
    try {
      localStorage.setItem(
        `nsta_web_visitor_${school.id}`,
        JSON.stringify({
          visitorId: vid,
          name: cleanName,
          phone: cleanPhone.slice(-10),
          studentClass: nstaVisitorClass,
        })
      );
    } catch {}
  };

  const handleSendNstaVisitorMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = nstaChatInput.trim();
    if (!text || nstaChatSending || !nstaVisitorId || !nstaVisitorName.trim()) return;
    setNstaChatSending(true);
    const cleanName = nstaVisitorName.trim();
    const cleanPhone = nstaVisitorPhone.trim();
    const msgId = generateId("msg");
    try {
      const msgPayload: NstaMessage = {
        id: msgId,
        schoolId: school.id,
        threadType: "SCHOOL_DESK",
        studentId: nstaVisitorId,
        studentName: `${cleanName} (${cleanPhone}) · Website Admission`,
        className: nstaVisitorClass || undefined,
        senderId: nstaVisitorId,
        senderName: `${cleanName} (${cleanPhone})`,
        senderRole: "STUDENT",
        text,
        createdAt: new Date().toISOString(),
        status: "sent",
      };
      await saveNstaMessage(msgPayload);

      // Sync to School Admin Admission Enquiries CRM as well
      await saveSchoolPublicInquiry(school.id, {
        id: `inq_${nstaVisitorId}`,
        schoolId: school.id,
        name: cleanName,
        phone: cleanPhone,
        studentClass: nstaVisitorClass || undefined,
        inquiryType: "admission",
        source: "nsta_messenger",
        status: "new",
        message: text,
        createdAt: new Date().toISOString(),
      });

      // Notify School Admin directly
      void sendSchoolPushNotification({
        schoolId: school.id,
        userId: "STAFF_ADMIN",
        senderId: nstaVisitorId,
        senderName: cleanName,
        title: `💬 NSTA Messenger · ${cleanName} (${cleanPhone})`,
        body: nstaVisitorClass ? `[${nstaVisitorClass}] ${text}` : text,
        type: "NSTA_MESSAGE",
        icon: school.logoUrl || "",
        senderPhoto: school.logoUrl || "",
        url: `/?schoolPortal=1&schoolTab=messenger&subTab=school`,
        urgent: true,
      });

      setNstaChatInput("");
      toast.success("Message sent to School Admin on NSTA Messenger.");
    } catch {
      toast.error("Could not send message. Please try again.");
    } finally {
      setNstaChatSending(false);
    }
  };

  const stopDocQrScanner = async () => {
    if (qrScannerRef.current) {
      try {
        if (qrScannerRef.current.isScanning) {
          await qrScannerRef.current.stop();
        }
        await qrScannerRef.current.clear();
      } catch (e) {
        console.warn("[WebsiteDocVerify] stop error:", e);
      } finally {
        qrScannerRef.current = null;
        setQrIsScanning(false);
      }
    }
  };

  const verifyDecodedQrPayload = async (rawQrText: string) => {
    const trimmed = String(rawQrText || "").trim();
    if (!trimmed) return;
    setVerifySearched(true);
    setVerifyError(null);

    const checkSchoolOwnership = (qrSchoolId?: string, qrSchoolName?: string) => {
      const cleanSid = String(qrSchoolId || "").trim().toLowerCase();
      const thisSid = String(school?.id || "").trim().toLowerCase();
      const thisCode = String(school?.code || "").trim().toLowerCase();
      if (cleanSid && cleanSid !== thisSid && cleanSid !== thisCode) {
        const cleanSName = String(qrSchoolName || "").trim().toLowerCase();
        const thisName = String(school?.name || "").trim().toLowerCase();
        if (!cleanSName || cleanSName !== thisName) {
          return false;
        }
      }
      return true;
    };

    // 0. NSTA-SCHOOL-DRIVER: Bus Driver ID Card QR format
    if (trimmed.includes("NSTA-SCHOOL-DRIVER:") || trimmed.includes("NSTA-DRIVER:")) {
      const prefix = trimmed.includes("NSTA-SCHOOL-DRIVER:") ? "NSTA-SCHOOL-DRIVER:" : "NSTA-DRIVER:";
      const body = (trimmed.split(prefix)[1] || "").split(/[\r\n]/)[0];
      const parts = body.split(":").map((p) => {
        try {
          return decodeURIComponent(p);
        } catch {
          return p;
        }
      });
      const [
        qrSchoolId,
        qrBusId,
        qrBusNumber,
        qrRoute,
        qrDriverName,
        qrDriverPhone,
        _qrSchoolCode,
        qrSchoolName,
      ] = parts;

      if (!checkSchoolOwnership(qrSchoolId, qrSchoolName)) {
        setVerifiedResult(null);
        setVerifyError(`This Driver ID Card QR belongs to ${qrSchoolName || "another school"}, not ${school.name}.`);
        return;
      }

      setVerifyType("idcard");
      setVerifySearchQuery(qrBusNumber || qrDriverName || qrBusId || "");
      setVerifiedResult({
        found: true,
        qrVerified: true,
        type: "driver_id",
        officialVerified: true,
        school: qrSchoolName || school.name,
        schoolCode: school.code || regNo || "",
        student: qrDriverName || "Authorized Bus Driver",
        roll: qrBusNumber || "BUS",
        regNo: qrBusId || "DRIVER",
        class: qrRoute ? `Transport • ${qrRoute}` : "Authorized Transport Driver",
        phone: qrDriverPhone || "",
        status: "Verified Official Bus Driver ID",
        total: qrBusNumber ? `Bus: ${qrBusNumber}` : "Authorized Transport Pass",
        date: new Date().toISOString().slice(0, 10),
        session: currentSessionLabel,
      });
      toast.success("Driver ID QR verified successfully!");
      return;
    }

    // 1. NSTA-SCHOOL: or NSTA-SCHOOL-STAFF: ID Card QR format (raw OR inside Chrome URL #hash)
    if (trimmed.includes("NSTA-SCHOOL:") || trimmed.includes("NSTA-SCHOOL-STAFF:")) {
      const isStaff = trimmed.includes("NSTA-SCHOOL-STAFF:");
      const body = (isStaff ? trimmed.split("NSTA-SCHOOL-STAFF:")[1] : trimmed.split("NSTA-SCHOOL:")[1] || "").split(/[\r\n]/)[0];
      const parts = body.split(":").map((p) => {
        try {
          return decodeURIComponent(p);
        } catch {
          return p;
        }
      });
      const [
        qrSchoolId,
        qrStudentId,
        qrRoll,
        _qrClassId,
        qrName,
        qrAdmNo,
        qrPhone,
        qrFather,
        _qrMother,
        _qrBlood,
        _qrDob,
        _qrAddress,
        _qrFee,
        qrClassName,
        qrSchoolName,
      ] = parts;

      if (!checkSchoolOwnership(qrSchoolId, qrSchoolName)) {
        setVerifiedResult(null);
        setVerifyError(`This ID Card QR belongs to ${qrSchoolName || "another school"}, not ${school.name}.`);
        return;
      }

      const matchedStudent = studentsList.find(
        (s) =>
          (qrStudentId && s.id === qrStudentId) ||
          (qrAdmNo && s.admissionNo?.toLowerCase() === qrAdmNo.toLowerCase()) ||
          (qrRoll && s.rollNo?.toLowerCase() === qrRoll.toLowerCase())
      );

      setVerifyType("idcard");
      setVerifySearchQuery(qrAdmNo || qrRoll || qrName || "");
      setVerifiedResult({
        found: true,
        qrVerified: true,
        type: "idcard",
        officialVerified: true,
        school: matchedStudent ? school.name : qrSchoolName || school.name,
        schoolCode: school.code || regNo || "",
        student: matchedStudent?.name || qrName || "Registered Student",
        roll: matchedStudent?.rollNo || qrRoll || "—",
        regNo: matchedStudent?.admissionNo || qrAdmNo || qrStudentId || "ACTIVE",
        class: matchedStudent?.className || qrClassName || (isStaff ? "Faculty / Staff" : "Enrolled Class"),
        fatherName: matchedStudent?.fatherName || qrFather || "",
        phone: matchedStudent?.phone || qrPhone || "",
        photoUrl: matchedStudent?.photoUrl || "",
        status: isStaff ? "Verified Official Staff ID" : "Verified Official Campus ID",
        total: (matchedStudent?.fatherName || qrFather) ? `Guardian: ${matchedStudent?.fatherName || qrFather}` : "QR Authentic ID",
        date: matchedStudent?.joinDate || new Date().toISOString().slice(0, 10),
        session: currentSessionLabel,
      });
      toast.success("QR verified successfully!");
      return;
    }

    // 2. ADM-VERIFY| Admission Receipt QR format
    if (trimmed.startsWith("ADM-VERIFY|")) {
      const kv: Record<string, string> = {};
      trimmed
        .split("|")
        .slice(1)
        .forEach((seg) => {
          const idx = seg.indexOf(":");
          if (idx > 0) {
            kv[seg.slice(0, idx).trim().toLowerCase()] = seg.slice(idx + 1).trim();
          }
        });
      const qrAdmNo = kv["admno"] || kv["appno"] || "";
      const qrName = kv["name"] || "";
      const qrClass = kv["class"] || "";
      const qrRcpt = kv["rcpt"] || "";
      const qrPaid = kv["paid"] || "";
      const qrSchool = kv["school"] || school.name;

      const matchedApp = applications.find(
        (a) => qrAdmNo && a.applicationNo?.toLowerCase() === qrAdmNo.toLowerCase()
      );
      const matchedSt = studentsList.find(
        (s) => qrAdmNo && (s.admissionNo?.toLowerCase() === qrAdmNo.toLowerCase() || s.rollNo?.toLowerCase() === qrAdmNo.toLowerCase())
      );

      setVerifyType("idcard");
      setVerifySearchQuery(qrAdmNo || qrRcpt || qrName);
      setVerifiedResult({
        found: true,
        qrVerified: true,
        type: "idcard",
        officialVerified: true,
        school: qrSchool,
        student: matchedSt?.name || matchedApp?.studentName || qrName || "Verified Applicant",
        roll: matchedSt?.rollNo || qrRcpt || qrAdmNo || "VERIFIED",
        regNo: matchedSt?.admissionNo || matchedApp?.applicationNo || qrAdmNo || "RECEIPT",
        class: matchedSt?.className || matchedApp?.className || qrClass || "Admitted Class",
        status: qrPaid ? `Official Receipt Verified · Paid ₹${qrPaid}` : "Official Admission Receipt Verified",
        total: qrRcpt ? `Receipt: ${qrRcpt}` : "Authentic School Receipt",
        date: new Date().toISOString().slice(0, 10),
        session: sessionLabel,
      });
      toast.success("Admission Receipt QR verified!");
      return;
    }

    // 3. URL-based Verification QRs (Marksheet, Certificate, Student ID, Fee Receipt, Admit Card, Admission, Gate Pass)
    let parsedUrl: URL | null = null;
    try {
      if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/?") || trimmed.includes("verify=") || trimmed.includes("v=id")) {
        parsedUrl = new URL(trimmed, window.location.origin);
      }
    } catch {}

    if (parsedUrl) {
      const p = parsedUrl.searchParams;
      const dataStr = p.get("data");
      if (dataStr) {
        try {
          const decodedData = JSON.parse(decodeURIComponent(dataStr));
          const rawType = decodedData.type || decodedData.t || p.get("type") || "marksheet";
          const docType = rawType === "certificate" ? "certificate" : (rawType === "idcard" || rawType === "driver_id" || rawType === "fee_receipt" || rawType === "admission" || rawType === "gate_pass") ? "idcard" : "marksheet";
          setVerifyType(docType);
          const resolvedStudent = decodedData.student || decodedData.studentName || decodedData.nm || decodedData.name || "Verified Student";
          const resolvedRoll = decodedData.roll || decodedData.rollNo || decodedData.rl || decodedData.rno || "—";
          const resolvedReg = decodedData.regNo || decodedData.admNo || decodedData.adm || decodedData.cno || "—";
          setVerifySearchQuery(resolvedRoll !== "—" ? resolvedRoll : resolvedStudent);
          setVerifiedResult({
            found: true,
            qrVerified: true,
            officialVerified: true,
            ...decodedData,
            type: docType,
            school: decodedData.school || decodedData.sn || school.name,
            student: resolvedStudent,
            roll: resolvedRoll,
            regNo: resolvedReg,
            class: decodedData.class || decodedData.className || decodedData.cl || "—",
            status: decodedData.status || (decodedData.grade ? `PASSED · Grade ${decodedData.grade}` : rawType === "fee_receipt" ? `Fee Receipt Verified (${decodedData.rno || ""})` : "Verified Authentic Record"),
            total: decodedData.total || (decodedData.tp !== undefined ? `Paid: ₹${decodedData.tp}` : "Verified Academic Record"),
            date: decodedData.date || decodedData.dt || new Date().toISOString().slice(0, 10),
          });
          toast.success("Document QR verified!");
          return;
        } catch {}
      }

      const qrTypeParam = p.get("type") || (p.get("v") === "id" ? "idcard" : "");
      const urlName = p.get("n") || p.get("student") || p.get("name") || p.get("studentName") || "";
      const urlRoll = p.get("r") || p.get("roll") || p.get("rollNo") || "";
      const urlAdm = p.get("adm") || p.get("admNo") || p.get("regNo") || "";
      const urlCertNo = p.get("cNo") || p.get("certNo") || p.get("dispatchNo") || "";
      const urlSchoolId = p.get("s") || p.get("schoolId") || "";
      const urlSchoolName = p.get("school") || p.get("schoolName") || "";
      const urlCertTitle = p.get("certTitle") || p.get("title") || "";
      const urlSession = p.get("session") || currentSessionLabel;
      const urlGrade = p.get("grade") || "";
      const urlStudentId = p.get("u") || p.get("uid") || p.get("studentId") || p.get("id") || "";

      if (!checkSchoolOwnership(urlSchoolId, urlSchoolName)) {
        setVerifiedResult(null);
        setVerifyError(`This QR document belongs to ${urlSchoolName || "another school"}, not ${school.name}.`);
        return;
      }

      if (urlCertNo || qrTypeParam === "certificate") {
        const matchedCert = certificatesList.find(
          (c) =>
            (urlCertNo && c.dispatchNo?.toLowerCase() === urlCertNo.toLowerCase()) ||
            (urlRoll && c.rollNo?.toLowerCase() === urlRoll.toLowerCase())
        );
        setVerifyType("certificate");
        setVerifySearchQuery(urlCertNo || urlRoll || urlName);
        setVerifiedResult({
          found: true,
          qrVerified: true,
          officialVerified: true,
          type: "certificate",
          school: urlSchoolName || school.name,
          student: matchedCert?.studentName || urlName || "Verified Student",
          roll: matchedCert?.rollNo || urlRoll || urlCertNo || "—",
          regNo: matchedCert?.dispatchNo || urlCertNo || urlAdm || "—",
          certificateNo: matchedCert?.dispatchNo || urlCertNo || "—",
          certificateType: urlCertTitle || (matchedCert ? `${matchedCert.certificateType} Certificate` : "Official Certificate"),
          class: matchedCert?.className || "Certified Scholar",
          session: urlSession,
          status: `${urlCertTitle || matchedCert?.certificateType?.toUpperCase() || "Official"} Certificate · QR Verified`,
          total: matchedCert?.remarks || "Authentic School Registry Record",
          date: matchedCert?.issueDate || new Date().toISOString().slice(0, 10),
        });
        toast.success("Certificate QR verified!");
        return;
      }

      if (urlName || urlRoll || urlAdm || urlStudentId) {
        const matchedSt = studentsList.find(
          (s) =>
            (urlStudentId && s.id === urlStudentId) ||
            (urlAdm && s.admissionNo?.toLowerCase() === urlAdm.toLowerCase()) ||
            (urlRoll && s.rollNo?.toLowerCase() === urlRoll.toLowerCase())
        );
        const resolvedType = qrTypeParam === "idcard" ? "idcard" : "marksheet";
        setVerifyType(resolvedType);
        setVerifySearchQuery(urlRoll || urlAdm || urlName);
        setVerifiedResult({
          found: true,
          qrVerified: true,
          officialVerified: true,
          type: resolvedType,
          school: urlSchoolName || school.name,
          student: matchedSt?.name || urlName || "Verified Student",
          roll: matchedSt?.rollNo || urlRoll || "—",
          regNo: matchedSt?.admissionNo || urlAdm || urlStudentId || "VERIFIED",
          class: matchedSt?.className || "Enrolled Class",
          session: urlSession,
          grade: urlGrade || undefined,
          status: urlGrade ? `PASSED · Grade ${urlGrade} (QR Verified)` : "QR Verified Authentic Record",
          total: matchedSt?.fatherName ? `Guardian: ${matchedSt.fatherName}` : "Verified Campus Record",
          date: matchedSt?.joinDate || new Date().toISOString().slice(0, 10),
        });
        toast.success("Document QR verified!");
        return;
      }
    }

    // 4. Direct Roll / Admission / Dispatch number encoded in QR
    const directFound = await lookupManualDocument(trimmed, verifyType, verifyDob);
    if (directFound) {
      setVerifySearchQuery(trimmed);
      setVerifiedResult({ ...directFound, qrVerified: true });
      toast.success("Record found from QR code!");
      return;
    }
    const matchedStudentRoll = studentsList.some(
      (s) =>
        s.rollNo?.toLowerCase() === trimmed.toLowerCase() ||
        s.admissionNo?.toLowerCase() === trimmed.toLowerCase() ||
        s.id?.toLowerCase() === trimmed.toLowerCase()
    );
    if (matchedStudentRoll && verifyType === "marksheet") {
      setVerifySearchQuery(trimmed);
      setVerifiedResult(null);
      return;
    }

    setVerifiedResult(null);
    setVerifyError("Invalid or unrecognized document QR code. Scan an official Marksheet, Certificate, or Student ID QR issued by this school.");
  };

  const startDocQrScanner = async () => {
    setQrCameraError(null);
    setQrIsScanning(true);
    try {
      await stopDocQrScanner();
      const { Html5Qrcode } = await import("html5-qrcode");
      const html5QrCode = new Html5Qrcode("website-doc-qr-reader");
      qrScannerRef.current = html5QrCode;
      await html5QrCode.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 }, aspectRatio: 1.0 },
        (decodedText) => {
          setIsQrScannerOpen(false);
          void stopDocQrScanner();
          void verifyDecodedQrPayload(decodedText);
        },
        () => {}
      );
    } catch {
      setQrIsScanning(false);
      setQrCameraError("Camera access was not granted. Allow camera permission or upload the document QR photo below.");
    }
  };

  useEffect(() => {
    if (!isQrScannerOpen) {
      void stopDocQrScanner();
      setQrCameraError(null);
      return;
    }
    const timer = setTimeout(() => {
      void startDocQrScanner();
    }, 200);
    return () => {
      clearTimeout(timer);
      void stopDocQrScanner();
    };
  }, [isQrScannerOpen]);

  const handleDocQrFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setQrFileScanning(true);
    setQrCameraError(null);
    setVerifyError(null);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const fileScanner = new Html5Qrcode("website-doc-qr-file-helper");
      const decoded = await fileScanner.scanFile(file, true);
      await fileScanner.clear();
      setIsQrScannerOpen(false);
      await verifyDecodedQrPayload(decoded);
    } catch {
      setVerifyError("Could not detect a clear QR code in the selected image. Please upload a sharper document QR photo.");
      setQrCameraError("Could not detect a QR code in that image. Try cropping closer to the QR square.");
    } finally {
      setQrFileScanning(false);
    }
  };

  const lookupManualDocument = async (
    queryText: string,
    docKind: "marksheet" | "certificate" | "idcard",
    dobInput?: string
  ) => {
    const q = queryText.trim().toLowerCase();
    if (!q) return null;

    if (docKind === "certificate") {
      const cert = certificatesList.find(
        (c) =>
          c.dispatchNo?.toLowerCase() === q ||
          c.studentName?.toLowerCase().includes(q) ||
          c.rollNo?.toLowerCase() === q
      );
      if (cert) {
        return {
          found: true,
          type: "certificate",
          officialVerified: true,
          school: school.name,
          student: cert.studentName,
          roll: cert.rollNo || cert.dispatchNo,
          regNo: cert.dispatchNo,
          certificateNo: cert.dispatchNo,
          certificateType: `${cert.certificateType} Certificate`,
          class: cert.className,
          session: currentSessionLabel,
          status: `${cert.certificateType.toUpperCase()} Certificate · Issued ${cert.issueDate}`,
          total: cert.remarks || "Verified Original Record",
          date: cert.issueDate,
        };
      }
    }

    const st = studentsList.find(
      (s) =>
        s.rollNo?.toLowerCase() === q ||
        s.admissionNo?.toLowerCase() === q ||
        s.id?.toLowerCase() === q
    );

    if (st) {
      if (docKind === "marksheet") {
        const storedDob = String(st.dateOfBirth || "").trim();
        const enteredDob = String(dobInput || "").trim();
        if (storedDob) {
          if (!enteredDob) {
            setVerifyError("Kripya Date of Birth (DOB) bhi daalein taaki marks surakshit roop se check ho sakein.");
            return null;
          }
          if (enteredDob !== storedDob) {
            setVerifyError("Date of Birth (DOB) match nahi hui. Kripya sahi janm tithi daalein.");
            return null;
          }
        }

        const blockIfDue = Boolean(school?.notificationRules?.resultPublished?.blockResultIfFeeDue);
        if (blockIfDue) {
          try {
            const stFees = await getStudentFees(school.id, st.id);
            const pendingSum = stFees
              .filter((f) => {
                if (f.cancelled || f.paid) return false;
                const rem = Number(
                  f.balanceDue !== undefined
                    ? f.balanceDue
                    : Math.max(0, Number(f.amount || 0) - Number(f.paidAmount || 0))
                );
                return rem > 0;
              })
              .reduce((sum, f) => {
                const rem = Number(
                  f.balanceDue !== undefined
                    ? f.balanceDue
                    : Math.max(0, Number(f.amount || 0) - Number(f.paidAmount || 0))
                );
                return sum + rem;
              }, 0);
            if (pendingSum > 0) {
              return {
                found: true,
                type: "marksheet",
                feeBlocked: true,
                pendingDues: pendingSum,
                officialVerified: true,
                school: school.name,
                student: st.name,
                roll: st.rollNo,
                regNo: st.admissionNo || st.id.slice(0, 10),
                class: st.className || "Enrolled Class",
                session: currentSessionLabel,
                status: "FEE DUES PENDING",
                total: `Fee Baki: ₹${pendingSum.toLocaleString("en-IN")}`,
                date: new Date().toISOString().slice(0, 10),
              };
            }
          } catch {}
        }

        let obtained = 0;
        let max = 0;
        const subjectRows: Array<{
          examName: string;
          subjectName: string;
          obtained: number;
          maxMarks: number;
          absent: boolean;
        }> = [];
        examsList.forEach((ex) => {
          const mk = ex.studentMarks?.[st.id];
          if (mk) {
            const obtVal = mk.absent ? 0 : Number(mk.marks || 0);
            const mxVal = Number(ex.maxMarks || 100);
            subjectRows.push({
              examName: ex.examName,
              subjectName: ex.subjectName,
              obtained: obtVal,
              maxMarks: mxVal,
              absent: Boolean(mk.absent),
            });
            if (!mk.absent) {
              obtained += obtVal;
              max += mxVal;
            }
          }
        });
        const pct = max > 0 ? Math.round((obtained / max) * 100) : null;
        return {
          found: true,
          type: "marksheet",
          officialVerified: true,
          school: school.name,
          student: st.name,
          fatherName: st.fatherName || "",
          roll: st.rollNo,
          regNo: st.admissionNo || st.id.slice(0, 10),
          class: st.className || "Enrolled Class",
          session: currentSessionLabel,
          status: pct !== null ? (pct >= 33 ? `PASSED (${pct}%)` : `APPEARED (${pct}%)`) : "Enrolled Academic Record",
          total: max > 0 ? `${obtained} / ${max}` : "Marks Pending Entry",
          subjectRows,
          date: st.joinDate || new Date().toISOString().slice(0, 10),
        };
      }

      return {
        found: true,
        type: "idcard",
        officialVerified: true,
        school: school.name,
        student: st.name,
        roll: st.rollNo,
        regNo: st.admissionNo || "ACTIVE",
        class: st.className || "Student",
        session: currentSessionLabel,
        fatherName: st.fatherName || "",
        photoUrl: st.photoUrl || "",
        status: st.active !== false ? "Active Verified Student" : "Alumni / Inactive",
        total: st.fatherName ? `Guardian: ${st.fatherName}` : "Verified Campus ID",
        date: st.joinDate || new Date().toISOString().slice(0, 10),
      };
    }

    return null;
  };

  const handleVerifySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = verifySearchQuery.trim();
    if (!q) return;
    setVerifySearched(true);
    setVerifyError(null);
    const result = await lookupManualDocument(q, verifyType, verifyDob);
    setVerifiedResult(result);
  };

  const handleTrackStatus = (e: React.FormEvent) => {
    e.preventDefault();
    const q = statusQuery.trim().toLowerCase();
    const cleanQ = q.replace(/\D/g, "");
    if (!q) return;
    setStatusSearched(true);
    const hits = applications.filter(
      (a) =>
        a.applicationNo?.toLowerCase() === q ||
        (cleanQ.length >= 6 && (a.phone || "").replace(/\D/g, "").includes(cleanQ))
    );
    setMatchedApps(hits);
  };

  const getUspIcon = (idx: number) => {
    if (idx === 0) return <ScanFace className="w-5 h-5 text-amber-500" />;
    if (idx === 1) return <QrCode className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />;
    return <ReceiptText className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />;
  };

  const NAV_ITEMS: { id: WebsiteSection; label: string; mobileLabel?: string }[] = [
    { id: "home", label: "Home" },
    { id: "about", label: "About" },
    { id: "campus", label: "Campus & Fees", mobileLabel: "Fees" },
    { id: "gallery", label: "Memories" },
    { id: "admissions", label: "Admissions" },
    { id: "verify", label: "Verify" },
    { id: "contact", label: "Contact" },
  ];

  if (!school) {
    return (
      <PremiumLoadingState
        title="Loading School Website..."
        subtitle="Preparing official digital campus"
        tone="dark"
        variant="fullscreen"
        accent="amber"
        actions={
          onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2 rounded-lg bg-white/10 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              Back
            </button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div
      className={`nst-isolated-modal min-h-screen antialiased selection:bg-amber-400/30 ${
        isLightWebsite
          ? "bg-[#F8FAFC] text-slate-900"
          : isObsidianWebsite
            ? "dark bg-[#09090B] text-slate-100"
            : "bg-[#FAFBFD] dark:bg-[#070D19] text-slate-900 dark:text-slate-100"
      }`}
      style={{
        fontFamily: webFonts.body,
        ["--web-primary" as any]: webTheme.primaryColor,
        ["--web-accent" as any]: webTheme.accentColor,
      }}
    >
      {/* Pinned Top Bar (Ticker + Brand Header + Nav Tabs) — Fixed on Public Website so it NEVER scrolls away */}
      <div
        ref={pinnedTopBarRef}
        className={
          isStandalonePublicSite
            ? "fixed top-0 left-0 right-0 z-40 shadow-xs"
            : "sticky top-0 z-40 shadow-xs"
        }
      >
      {/* Top Slow-Scrolling & Swipeable School Publicity Ticker (Email ID Excluded, Admin Editable) */}
      {topTickerEnabled ? (
        <div
          className="text-slate-200 text-[11px] sm:text-xs border-b border-white/10"
          style={{ backgroundColor: tickerBgColor }}
        >
          <div className="max-w-6xl mx-auto flex items-center gap-1.5 px-2 sm:px-3">
            {onBack && !onSwitchToPortal && (
              <button
                type="button"
                onClick={onBack}
                className="flex items-center gap-1 my-1.5 px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-300 hover:text-sky-200 font-bold whitespace-nowrap shrink-0 z-10 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                <span>Back to Admin</span>
              </button>
            )}

            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-2 text-amber-400 font-bold whitespace-nowrap shrink-0 border-r border-white/10">
              <Megaphone className="w-3.5 h-3.5" />
              <span>Campus Updates</span>
            </div>

            <div
              ref={tickerScrollRef}
              onMouseEnter={() => pauseTickerTemporarily()}
              onMouseLeave={() => pauseTickerTemporarily(400)}
              onTouchStart={() => pauseTickerTemporarily()}
              onTouchEnd={() => pauseTickerTemporarily(1400)}
              onPointerDown={() => pauseTickerTemporarily()}
              onPointerUp={() => pauseTickerTemporarily(1400)}
              style={{
                maskImage: "linear-gradient(to right, transparent 0%, black 18px, black calc(100% - 18px), transparent 100%)",
                WebkitMaskImage: "linear-gradient(to right, transparent 0%, black 18px, black calc(100% - 18px), transparent 100%)",
              }}
              className="flex-1 min-w-0 overflow-x-auto no-scrollbar touch-pan-x select-none cursor-grab active:cursor-grabbing py-2 px-3"
              title="Swipe or scroll horizontally to read all school publicity details"
            >
              <div className="inline-flex items-center whitespace-nowrap w-max pl-3">
                {[0, 1].map((dupIdx) => (
                  <div key={dupIdx} className="inline-flex items-center gap-4 pr-6">
                    {topTickerItems.map((itemText, idx) => {
                      const lower = itemText.toLowerCase();
                      const isPhoneItem = Boolean(primaryPhone && itemText.includes(primaryPhone));
                      const isAdmissionItem =
                        !isPhoneItem &&
                        admissionsOpen &&
                        onOpenAdmission &&
                        (lower.includes("admission") || lower.includes("apply"));
                      return (
                        <React.Fragment key={`${dupIdx}-${idx}`}>
                          {isPhoneItem ? (
                            <a
                              href={`tel:${primaryPhone}`}
                              className="inline-flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200 font-semibold whitespace-nowrap tabular-nums"
                            >
                              <Phone className="w-3 h-3 text-amber-400 shrink-0" />
                              <span>{itemText}</span>
                            </a>
                          ) : isAdmissionItem ? (
                            <button
                              type="button"
                              onClick={onOpenAdmission}
                              className="inline-flex items-center gap-1.5 text-amber-300 hover:text-amber-200 font-semibold whitespace-nowrap cursor-pointer"
                            >
                              <span>{itemText}</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-white/90 font-medium whitespace-nowrap">
                              {itemText}
                            </span>
                          )}
                          <span className="text-amber-400/80 font-bold select-none" aria-hidden="true">
                            ✦
                          </span>
                        </React.Fragment>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {admissionsOpen && onOpenAdmission && (
              <button
                type="button"
                onClick={onOpenAdmission}
                className="hidden md:inline-flex items-center px-3 py-2 font-bold whitespace-nowrap shrink-0 border-l border-white/10 cursor-pointer transition-opacity hover:opacity-85"
                style={{ backgroundColor: tickerBgColor, color: webTheme.accentColor }}
              >
                Apply {sessionLabel} →
              </button>
            )}
          </div>
        </div>
      ) : (
        onBack &&
        !onSwitchToPortal && (
          <div
            className="text-slate-200 text-[11px] py-1.5 px-4 border-b border-white/10"
            style={{ backgroundColor: tickerBgColor }}
          >
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onBack}
                className="flex items-center gap-1 text-sky-400 hover:text-sky-300 font-semibold whitespace-nowrap cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Back to Admin</span>
              </button>
              {admissionsOpen && onOpenAdmission && (
                <button
                  type="button"
                  onClick={onOpenAdmission}
                  className="text-amber-400 hover:text-amber-300 font-semibold whitespace-nowrap cursor-pointer"
                >
                  Admissions Open {sessionLabel} →
                </button>
              )}
            </div>
          </div>
        )
      )}

      {/* Primary Top Navigation Header (Clean 3-Zone Contract, Compact Mobile Height) */}
      <header className="bg-white/95 dark:bg-[#0B1324]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/90">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 h-13 sm:h-15 flex items-center justify-between gap-3 sm:gap-6">
          {/* Zone 1: Brand Wordmark + Multi-School Drawer Trigger */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 lg:flex-initial">
            {onBackToHub && (
              <button
                type="button"
                onClick={onBackToHub}
                className="min-w-[36px] min-h-[36px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1 text-xs font-semibold transition-colors cursor-pointer shrink-0"
                title="Back to Main Screen"
                aria-label="Back to Main Screen"
              >
                <ChevronLeft className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Home</span>
              </button>
            )}
            <div
              className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-lg text-white font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden border border-slate-200/80 dark:border-slate-700/80"
              style={{ backgroundColor: bannerColor }}
            >
              <span aria-hidden={hasValidLogo && logoImgLoaded}>
                {(school.name || "SC").slice(0, 2).toUpperCase()}
              </span>
              {hasValidLogo && (
                <img
                  src={resolvedSavedLogo}
                  alt={school.name}
                  referrerPolicy="no-referrer"
                  onLoad={(e) => {
                    if (e.currentTarget.naturalWidth > 0) setLogoImgLoaded(true);
                    else setLogoImgFailed(true);
                  }}
                  onError={() => setLogoImgFailed(true)}
                  className={`absolute inset-0 w-full h-full object-contain bg-white p-0.5 transition-opacity duration-200 ${
                    logoImgLoaded ? "opacity-100" : "opacity-0"
                  }`}
                />
              )}
            </div>

            {hasMultipleSchools && onSelectSchool ? (
              <button
                type="button"
                onClick={() => setIsSchoolDrawerOpen(true)}
                className="flex items-center gap-1 text-left min-w-0 py-1 px-1.5 -ml-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer group"
                title="Switch School Campus"
              >
                <span className="text-[13px] sm:text-[15px] font-bold tracking-tight text-slate-950 dark:text-white truncate max-w-[205px] sm:max-w-[260px]">
                  {school.name}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white shrink-0" />
              </button>
            ) : (
              <span className="text-[13px] sm:text-[15px] font-bold tracking-tight text-slate-950 dark:text-white truncate max-w-[210px] sm:max-w-[270px]">
                {school.name}
              </span>
            )}
          </div>

          {/* Zone 2: Desktop Single-Line Typography Navigation */}
          <nav className="hidden lg:flex items-center gap-6">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateSection(item.id)}
                  className={`py-2 text-[13px] font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? "text-slate-950 dark:text-white"
                      : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
                  }`}
                  style={
                    isActive
                      ? { borderColor: isLightWebsite ? webTheme.primaryColor : webTheme.accentColor }
                      : undefined
                  }
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {isAuthenticated && onSwitchToPortal ? (
              <button
                type="button"
                onClick={onSwitchToPortal}
                className="px-3 py-1.5 sm:py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white font-semibold text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{portalButtonLabel}</span>
                <span className="sm:hidden">Portal</span>
              </button>
            ) : websiteOnlyMode ? (
              <button
                type="button"
                onClick={scrollToOfficialAppSection}
                className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Get App</span>
              </button>
            ) : (
              onOpenAccount && (
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 font-semibold text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span>Account</span>
                </button>
              )
            )}

            {admissionsOpen && onOpenAdmission && (
              <button
                type="button"
                onClick={onOpenAdmission}
                className="px-3 sm:px-4 py-1.5 sm:py-2 font-bold text-xs whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: webTheme.accentColor,
                  color: webAccentInk,
                  borderRadius: webRadius,
                }}
              >
                <UserPlus className="w-3.5 h-3.5 hidden sm:inline" />
                <span className="hidden sm:inline">Apply Online</span>
                <span className="sm:hidden">Apply</span>
              </button>
            )}
          </div>
        </div>

        {/* Sleek Single-Line Mobile Nav Strip */}
        <div className="lg:hidden border-t border-slate-200/70 dark:border-slate-800 px-3 pr-5 flex items-center justify-between sm:justify-start sm:gap-5 gap-3 overflow-x-auto no-scrollbar">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateSection(item.id)}
                className={`py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? "text-slate-950 dark:text-white"
                    : "border-transparent text-slate-600 dark:text-slate-400"
                }`}
                style={
                  isActive
                    ? { borderColor: isLightWebsite ? webTheme.primaryColor : webTheme.accentColor }
                    : undefined
                }
              >
                {item.mobileLabel || item.label}
              </button>
            );
          })}
        </div>
      </header>
      </div>

      {/* Exact-height spacer when top bar is fixed on public website */}
      {isStandalonePublicSite && (
        <div style={{ height: `${pinnedTopBarHeight}px` }} aria-hidden="true" />
      )}

      {/* MULTI-SCHOOL SWITCHER DRAWER */}
      {isSchoolDrawerOpen && hasMultipleSchools && onSelectSchool && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-start">
          <div className="w-full max-w-sm bg-white dark:bg-[#0B1324] h-full border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-amber-500" />
                <div>
                  <h2 className="text-sm font-bold text-slate-950 dark:text-white">Select School Campus</h2>
                  <p className="text-[11px] text-slate-500">Switch public website across registered schools</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSchoolDrawerOpen(false)}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                aria-label="Close school switcher"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-200 dark:border-slate-800">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={schoolSearchQuery}
                  onChange={(e) => setSchoolSearchQuery(e.target.value)}
                  placeholder="Search school name or city..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredSchoolsForSwitcher.map((item) => {
                const isSelected = (selectedSchoolId || school.id) === item.id;
                const itemLogo = getSavedSchoolLogo(item.logoUrl, item.id);
                const validLogo = Boolean(itemLogo && !isAppLogo(itemLogo));
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectSchool(item.id);
                      setIsSchoolDrawerOpen(false);
                      navigateSection("home");
                    }}
                    className={`w-full p-3 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-amber-50/70 dark:bg-amber-950/30 border-amber-500/60 text-slate-950 dark:text-white"
                        : "bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    {validLogo && !failedMediaMap[`drawer_logo_${item.id}`] ? (
                      <img
                        src={resolveTelegramUrl(itemLogo)}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        onError={() => markMediaFailed(`drawer_logo_${item.id}`)}
                        className="w-10 h-10 rounded-lg object-contain bg-white border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div
                        className="w-10 h-10 rounded-lg text-white font-bold text-xs flex items-center justify-center shrink-0"
                        style={{ backgroundColor: item.bannerColor || "#1e3a8a" }}
                      >
                        {(item.name || "SC").slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{item.name}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.address || item.code || "Official Campus Portal"}
                      </div>
                    </div>
                    {isSelected && <CheckCircle2 className="w-4 h-4 text-amber-500 shrink-0" />}
                  </button>
                );
              })}
              {filteredSchoolsForSwitcher.length === 0 && (
                <p className="text-center text-xs text-slate-500 py-8">No matching school found.</p>
              )}
            </div>
          </div>
          <div className="flex-1" onClick={() => setIsSchoolDrawerOpen(false)} />
        </div>
      )}

      {/* SECTION 1: HOME */}
      {activeSection === "home" && (
        <div className="space-y-16 sm:space-y-20 pb-16">
          {/* Prestigious Institutional Hero */}
          <section
            className={`relative overflow-hidden border-b ${
              isLightWebsite
                ? "text-slate-900 border-slate-200"
                : "text-white border-white/10"
            }`}
            style={{
              backgroundColor: heroBgColor,
              backgroundImage: isLightWebsite
                ? `radial-gradient(ellipse 65% 55% at 85% 10%, ${hexWithAlpha(webTheme.accentColor, 0.14)}, transparent 70%), radial-gradient(ellipse 50% 45% at 10% 90%, ${hexWithAlpha(webTheme.primaryColor, 0.10)}, transparent 70%)`
                : `radial-gradient(ellipse 65% 55% at 85% 10%, ${hexWithAlpha(webTheme.accentColor, 0.18)}, transparent 70%), radial-gradient(ellipse 50% 45% at 10% 90%, ${hexWithAlpha(webTheme.primaryColor, 0.28)}, transparent 70%)`,
            }}
          >
            <div className="max-w-6xl mx-auto px-4 pt-6 pb-7 lg:pt-14 lg:pb-12 space-y-6 lg:space-y-10">
              <div
                className={
                  webTheme.heroStyle === "centered_banner" || webTheme.heroStyle === "heritage_crest"
                    ? "max-w-4xl mx-auto flex flex-col items-center text-center gap-6"
                    : "grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch"
                }
              >
                <div
                  className={
                    webTheme.heroStyle === "centered_banner" || webTheme.heroStyle === "heritage_crest"
                      ? "flex flex-col items-center space-y-3.5 sm:space-y-5"
                      : "lg:col-span-6 flex flex-col justify-center space-y-3.5 sm:space-y-5"
                  }
                >
                  <div className="space-y-2">
                    <div
                      className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold ${
                        webTheme.heroStyle === "centered_banner" || webTheme.heroStyle === "heritage_crest"
                          ? "justify-center"
                          : ""
                      }`}
                    >
                      <span
                        className="font-bold tracking-wide"
                        style={{ color: isLightWebsite ? webTheme.primaryColor : webTheme.accentColor }}
                      >
                        {admissionsOpen ? heroBadge : school.name}
                      </span>
                      {school.address && (
                        <>
                          <span aria-hidden="true" className={isLightWebsite ? "text-slate-300" : "text-white/25"}>
                            ·
                          </span>
                          <span className={`inline-flex items-center gap-1 font-medium ${isLightWebsite ? "text-slate-600" : "text-white/75"}`}>
                            <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: webTheme.accentColor }} />
                            <span className="leading-snug">{school.address}</span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <h1
                    className={`text-3xl sm:text-4xl lg:text-[3.15rem] font-bold tracking-tight leading-[1.12] ${
                      isLightWebsite ? "text-slate-950" : "text-white"
                    }`}
                    style={{
                      fontFamily: "'Playfair Display', Georgia, serif",
                      textWrap: "balance",
                      color: isLightWebsite ? "#0F172A" : "#ffffff",
                    }}
                  >
                    {heroHeadline}
                  </h1>

                  <p className={`text-sm sm:text-[15px] leading-relaxed max-w-xl ${isLightWebsite ? "text-slate-600" : "text-white/75"}`}>
                    {heroSubheadline}
                  </p>

                  {/* Primary Action Row (1 Dominant Primary CTA + 1 Quiet Secondary CTA) */}
                  <div
                    className={`grid ${
                      admissionsOpen && onOpenAdmission ? "grid-cols-2" : "grid-cols-1"
                    } sm:flex sm:flex-wrap items-center gap-2.5 pt-1 w-full ${
                      webTheme.heroStyle === "centered_banner" || webTheme.heroStyle === "heritage_crest"
                        ? "sm:justify-center max-w-md"
                        : "max-w-lg"
                    }`}
                  >
                    {admissionsOpen && onOpenAdmission ? (
                      <button
                        type="button"
                        onClick={onOpenAdmission}
                        className="px-4 sm:px-6 py-2.5 sm:py-3 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-sm transition-opacity hover:opacity-92 cursor-pointer"
                        style={{
                          backgroundColor: webTheme.accentColor,
                          color: webAccentInk,
                          borderRadius: webRadius,
                        }}
                      >
                        <UserPlus className="w-4 h-4 shrink-0" />
                        <span>Apply Online</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => navigateSection("campus")}
                      className="px-4 sm:px-5 py-2.5 sm:py-3 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer border"
                      style={{
                        backgroundColor: isLightWebsite ? "#ffffff" : "rgba(255,255,255,0.06)",
                        borderColor: isLightWebsite ? "#CBD5E1" : "rgba(255,255,255,0.16)",
                        color: isLightWebsite ? "#0F172A" : "#ffffff",
                        borderRadius: webRadius,
                      }}
                    >
                      <span>Fees &amp; Seats</span>
                      <ArrowRight
                        className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0"
                        style={{ color: isLightWebsite ? webTheme.primaryColor : webTheme.accentColor }}
                      />
                    </button>

                    {showEntranceExamOnSite && (
                      <button
                        type="button"
                        onClick={() => setIsEntranceTestOpen(true)}
                        className={`${
                          admissionsOpen && onOpenAdmission ? "col-span-2 sm:col-span-1" : ""
                        } px-4 sm:px-5 py-2.5 sm:py-3 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer border`}
                        style={{
                          backgroundColor: isLightWebsite ? "#F1F5F9" : "rgba(255,255,255,0.10)",
                          borderColor: isLightWebsite ? "#CBD5E1" : "rgba(255,255,255,0.22)",
                          color: isLightWebsite ? "#0F172A" : "#ffffff",
                          borderRadius: webRadius,
                        }}
                      >
                        <ClipboardCheck
                          className="w-4 h-4 shrink-0"
                          style={{ color: isLightWebsite ? webTheme.primaryColor : webTheme.accentColor }}
                        />
                        <span>{isCoaching ? "Daily / Demo Test" : "Entrance Exam"}</span>
                      </button>
                    )}
                  </div>


                  {offerActive && (
                    <div className="pt-0.5">
                      <button
                        type="button"
                        onClick={scrollToOfferShowcase}
                        className={`group inline-flex items-center gap-2.5 text-left text-xs transition-colors cursor-pointer ${
                          isLightWebsite
                            ? "text-slate-700 hover:text-slate-950"
                            : "text-amber-200/90 hover:text-amber-200"
                        }`}
                      >
                        <span
                          className="font-mono font-extrabold tabular-nums"
                          style={{ color: webTheme.accentColor }}
                        >
                          {offerDiscountPct > 0 ? `${offerDiscountPct}% OFF` : "ADMISSION OFFER"}
                        </span>
                        <span aria-hidden="true" className="opacity-40">·</span>
                        <span className="font-medium underline underline-offset-4 decoration-white/25 truncate">
                          {admissionOfferCfg?.title || "View Admission Package & Offer Gallery"}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Right Editorial Campus Frame (Zero-Broken-Image resilient rendering) */}
                <div
                  className={
                    webTheme.heroStyle === "centered_banner" || webTheme.heroStyle === "heritage_crest"
                      ? "w-full max-w-3xl flex"
                      : "lg:col-span-6 flex"
                  }
                >
                  <div
                    className="w-full rounded-2xl overflow-hidden border border-white/15 bg-slate-950 shadow-2xl shadow-black/40 relative aspect-[16/10] lg:aspect-auto lg:min-h-[360px]"
                    style={{
                      backgroundImage: `radial-gradient(circle at 25% 25%, ${hexWithAlpha(webTheme.primaryColor, 0.55)}, transparent 60%), radial-gradient(circle at 80% 80%, ${hexWithAlpha(webTheme.accentColor, 0.25)}, transparent 55%), linear-gradient(135deg, #0B1324 0%, #111C33 100%)`,
                    }}
                  >
                    {/* Subtle Architectural Fallback Emblem (always visible until photo loads cleanly) */}
                    {(!heroImgLoaded || heroFallbackFailed) && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center pointer-events-none">
                        <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-amber-300 mb-3">
                          <Building2 className="w-7 h-7" />
                        </div>
                        <p
                          className="text-base sm:text-lg font-bold text-white/90 max-w-xs leading-snug"
                          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                        >
                          {school.name}
                        </p>
                        {school.address && (
                          <p className="text-[11px] text-white/55 mt-1 max-w-xs truncate">
                            {school.address}
                          </p>
                        )}
                      </div>
                    )}

                    {!heroFallbackFailed && (
                      <img
                        src={heroBannerFailed ? campusHeroImg : resolveTelegramUrl(heroBannerUrl)}
                        alt={`${school.name} Campus`}
                        referrerPolicy="no-referrer"
                        onLoad={(e) => {
                          if (e.currentTarget.naturalWidth > 0) {
                            setHeroImgLoaded(true);
                          } else if (!heroBannerFailed && heroBannerUrl !== campusHeroImg) {
                            setHeroBannerFailed(true);
                          } else {
                            setHeroFallbackFailed(true);
                          }
                        }}
                        onError={() => {
                          if (!heroBannerFailed && heroBannerUrl !== campusHeroImg) {
                            setHeroBannerFailed(true);
                          } else {
                            setHeroFallbackFailed(true);
                          }
                        }}
                        className={`w-full h-full object-cover transition-opacity duration-300 ${
                          heroImgLoaded ? "opacity-100" : "opacity-0"
                        }`}
                      />
                    )}

                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#040811]/90 via-[#040811]/25 to-transparent" />

                    <div className="absolute bottom-0 inset-x-0 p-4 sm:p-5 flex items-end justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-amber-300/95 inline-flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>Verified Campus</span>
                          <span aria-hidden="true" className="text-white/35">·</span>
                          <span className="text-white/75 font-medium">Session {sessionLabel}</span>
                        </p>
                        <p
                          className="text-sm sm:text-base font-bold text-white leading-snug truncate mt-0.5"
                          style={{ color: "#ffffff" }}
                        >
                          {school.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateSection("gallery")}
                        style={{ color: "#ffffff" }}
                        className="px-3.5 py-2 rounded-xl bg-white/14 hover:bg-white/24 border border-white/25 backdrop-blur-md text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <span>Gallery</span>
                        <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Full-Width 4-Column Architectural KPI & Trust Strip */}
              <div
                className={`grid grid-cols-2 lg:grid-cols-4 border-t pt-6 gap-5 sm:gap-6 ${
                  isLightWebsite ? "border-slate-200" : "border-white/15"
                }`}
              >
                <div className="space-y-1">
                  <p className={`text-[11px] font-medium ${isLightWebsite ? "text-slate-500" : "text-white/60"}`}>
                    Principal / Academic Head
                  </p>
                  <p
                    className={`text-sm sm:text-base font-bold truncate ${
                      isLightWebsite ? "text-slate-950" : "text-white"
                    }`}
                  >
                    {school.principalName || "Academic Principal"}
                  </p>
                </div>
                <div
                  className={`space-y-1 lg:border-l lg:pl-6 ${
                    isLightWebsite ? "lg:border-slate-200" : "lg:border-white/10"
                  }`}
                >
                  <p className={`text-[11px] font-medium ${isLightWebsite ? "text-slate-500" : "text-white/60"}`}>
                    Dedicated Faculty
                  </p>
                  <p
                    className={`text-sm sm:text-base font-bold tabular-nums ${
                      isLightWebsite ? "text-slate-950" : "text-white"
                    }`}
                  >
                    {visibleTeachers.length || teachersList.length} Subject Mentors
                  </p>
                </div>
                <div
                  className={`space-y-1 lg:border-l lg:pl-6 ${
                    isLightWebsite ? "lg:border-slate-200" : "lg:border-white/10"
                  }`}
                >
                  <p className={`text-[11px] font-medium ${isLightWebsite ? "text-slate-500" : "text-white/60"}`}>
                    Academic Classes
                  </p>
                  <p
                    className={`text-sm sm:text-base font-bold tabular-nums ${
                      isLightWebsite ? "text-slate-950" : "text-white"
                    }`}
                  >
                    {sortedClasses.length > 0 ? `${sortedClasses.length} Structured Classes` : "Nursery to Class 12"}
                  </p>
                </div>
                <div
                  className={`space-y-1 lg:border-l lg:pl-6 ${
                    isLightWebsite ? "lg:border-slate-200" : "lg:border-white/10"
                  }`}
                >
                  <p className={`text-[11px] font-medium ${isLightWebsite ? "text-slate-500" : "text-white/60"}`}>
                    Verification &amp; Registry
                  </p>
                  <p
                    className="text-sm sm:text-base font-bold font-mono tabular-nums truncate"
                    style={{ color: isLightWebsite ? webTheme.primaryColor : webTheme.accentColor }}
                  >
                    {regNo || "QR Registry Active"}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* COMPLETE ADMISSION PACKAGE & CLASS-WISE FEE BREAKDOWN SHOWCASE (Always visible with or without discount) */}
            <section
              id="admission-offer-showcase"
              ref={offerSectionRef}
              className="max-w-6xl mx-auto px-4 space-y-6 scroll-mt-20"
            >
              {/* Section Editorial Header */}
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wider uppercase text-amber-600 dark:text-amber-400">
                    <Tag className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {offerActive
                        ? admissionOfferCfg?.badgeText || "Special Admission Offer"
                        : "Complete Admission Package"}
                    </span>
                    {offerActive && admissionOfferCfg?.validTill && (
                      <>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="text-slate-600 dark:text-slate-300">
                          Valid till {admissionOfferCfg.validTill}
                        </span>
                      </>
                    )}
                  </div>
                  <h2
                    className="text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white tracking-tight"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    {offerActive && admissionOfferCfg?.title
                      ? admissionOfferCfg.title
                      : `Complete Admission Package · Session ${sessionLabel}`}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {offerActive && admissionOfferCfg?.subtitle
                      ? admissionOfferCfg.subtitle
                      : "Transparent class-wise itemized admission fee structure with flexible 2-term payment plans."}
                  </p>
                </div>

                {offerDiscountPct > 0 && (
                  <div className="shrink-0 bg-[#070D19] text-white border border-amber-400/40 rounded-xl px-5 py-3 flex items-center gap-3.5">
                    <div className="w-9 h-9 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-400 flex items-center justify-center shrink-0">
                      <Percent className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold block">
                        Instant Admission Discount
                      </span>
                      <span className="text-xl sm:text-2xl font-black text-amber-400 font-mono tabular-nums leading-none">
                        {offerDiscountPct}% OFF
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* 2-Column Editorial Spotlight: Swipeable Multi-Photo Carousel + Full Class Admission Package */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* LEFT COLUMN: Touch-Swipeable Multi-Image Carousel */}
                <div className="lg:col-span-6 space-y-3">
                  <div
                    className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/15 bg-[#070D19] select-none touch-pan-y group"
                    onMouseEnter={() => setOfferCarouselPaused(true)}
                    onMouseLeave={() => {
                      setOfferCarouselPaused(false);
                      if (isOfferDragging) handleOfferSwipeEnd();
                    }}
                    onTouchStart={(e) =>
                      handleOfferSwipeStart(e.touches[0].clientX, e.touches[0].clientY)
                    }
                    onTouchMove={(e) =>
                      handleOfferSwipeMove(e.touches[0].clientX, e.touches[0].clientY)
                    }
                    onTouchEnd={handleOfferSwipeEnd}
                    onPointerDown={(e) => {
                      if (e.pointerType === "mouse") {
                        handleOfferSwipeStart(e.clientX, e.clientY);
                      }
                    }}
                    onPointerMove={(e) => {
                      if (e.pointerType === "mouse" && isOfferDragging) {
                        handleOfferSwipeMove(e.clientX, e.clientY);
                      }
                    }}
                    onPointerUp={(e) => {
                      if (e.pointerType === "mouse" && isOfferDragging) {
                        handleOfferSwipeEnd();
                      }
                    }}
                  >
                    {/* Sliding Horizontal Track */}
                    <div
                      className="flex aspect-[4/3] sm:aspect-[16/11]"
                      style={{
                        transform: `translate3d(calc(-${offerSlideIdx * 100}% + ${offerDragOffsetPx}px), 0, 0)`,
                        transition: isOfferDragging
                          ? "none"
                          : "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)",
                      }}
                    >
                      {offerSlides.map((slide, idx) => (
                        <div key={slide.id} className="w-full h-full shrink-0 relative bg-slate-950">
                          <img
                            src={failedMediaMap[`offer_${slide.id}`] ? campusHeroImg : resolveTelegramUrl(slide.url)}
                            alt={slide.caption || `Offer Slide ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            draggable={false}
                            onError={() => markMediaFailed(`offer_${slide.id}`)}
                            onClick={() => {
                              if (Math.abs(offerDragOffsetPx) < 6) {
                                setActiveMemoryPreview({
                                  id: slide.id,
                                  title: slide.caption || (offerActive ? admissionOfferCfg?.title : "") || "Admission Package",
                                  category: offerDiscountPct > 0 ? `${offerDiscountPct}% OFF OFFER` : "ADMISSION PACKAGE",
                                  imageUrl: slide.url,
                                  date: (offerActive && admissionOfferCfg?.validTill) || `Session ${sessionLabel}`,
                                });
                              }
                            }}
                            className="w-full h-full object-cover cursor-zoom-in"
                          />
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                        </div>
                      ))}
                    </div>

                    {/* Top Discount Plaque (Single clean hairline badge, no clutter) */}
                    {offerDiscountPct > 0 && (
                      <div className="pointer-events-none absolute top-3.5 left-3.5 px-3 py-1.5 rounded-lg bg-[#070D19]/85 backdrop-blur-md border border-amber-400/50 text-amber-300 text-xs font-mono font-bold tabular-nums">
                        {offerDiscountPct}% OFF · {sessionLabel}
                      </div>
                    )}

                    {/* Left / Right Slide Arrows */}
                    {offerSlides.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            goOfferSlide(offerSlideIdx - 1);
                          }}
                          aria-label="Previous offer photo"
                          className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 border border-white/25 backdrop-blur-md text-white flex items-center justify-center transition cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            goOfferSlide(offerSlideIdx + 1);
                          }}
                          aria-label="Next offer photo"
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 border border-white/25 backdrop-blur-md text-white flex items-center justify-center transition cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </>
                    )}

                    {/* Bottom Caption & Interactive Slide Indicators */}
                    <div className="absolute bottom-0 inset-x-0 p-4 flex items-end justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-mono text-amber-300 tabular-nums">
                          {String(offerSlideIdx + 1).padStart(2, "0")} /{" "}
                          {String(offerSlides.length).padStart(2, "0")}
                        </p>
                        <p className="text-xs sm:text-sm font-bold text-white truncate mt-0.5">
                          {offerSlides[offerSlideIdx]?.caption || (offerActive ? admissionOfferCfg?.title : "") || school.name}
                        </p>
                      </div>

                      {offerSlides.length > 1 && (
                        <div className="flex items-center gap-1.5 shrink-0 pb-1">
                          {offerSlides.map((s, i) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                goOfferSlide(i);
                              }}
                              aria-label={`Go to slide ${i + 1}`}
                              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                i === offerSlideIdx
                                  ? "w-6 bg-amber-400"
                                  : "w-1.5 bg-white/45 hover:bg-white/75"
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {offerSlides.length > 1 && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between px-1">
                      <span>← Swipe photo or tap arrows to view more offer slides →</span>
                      <span className="font-mono tabular-nums">{offerSlides.length} Slides</span>
                    </p>
                  )}
                </div>

                {/* RIGHT COLUMN: Complete Class-Wise Admission Package & Live % OFF Calculator */}
                <div className="lg:col-span-6 bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                  {/* Card Header + Class Selector */}
                  <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                          Complete Admission Package
                        </p>
                        <h3 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white mt-0.5">
                          Class-Wise Itemized Fee Breakdown
                        </h3>
                      </div>

                      {sortedClasses.length > 0 && (
                        <select
                          value={offerActiveClass?.id || ""}
                          onChange={(e) => setOfferSelectedClassId(e.target.value)}
                          aria-label="Select class for admission package breakdown"
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-950 dark:text-white cursor-pointer"
                        >
                          {sortedClasses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} {c.section ? `(${c.section})` : ""}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* Quick Horizontal Class Tabs */}
                    {sortedClasses.length > 1 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        {sortedClasses.map((cls) => {
                          const isCur = offerActiveClass?.id === cls.id;
                          return (
                            <button
                              key={cls.id}
                              type="button"
                              onClick={() => setOfferSelectedClassId(cls.id)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                                isCur
                                  ? "bg-[#070D19] text-amber-400 border-[#070D19] dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400"
                                  : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400"
                              }`}
                            >
                              {cls.name}
                              {cls.section ? ` (${cls.section})` : ""}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Itemized Breakdown Rows (kis chijh ka kitna paisa lag raha) */}
                  {sortedClasses.length === 0 ? (
                    <div className="p-6 text-xs text-slate-500">
                      Class fee structure will appear once configured by School Administration.
                    </div>
                  ) : (
                    <>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[360px] overflow-y-auto">
                        {offerPackageBreakdown.items.map((item, idx) => {
                          const hasDevBreakup =
                            Array.isArray(item.developmentBreakup) &&
                            item.developmentBreakup.length > 0;
                          const isDevOpen = expandedOfferDevKey === `${offerActiveClass?.id}_${item.key}`;
                          const headDiscountPct =
                            item.registrationDiscountPct || item.prePrimaryExamDiscountPct || 0;
                          const headOriginalFee =
                            item.registrationOriginalFee || item.prePrimaryExamOriginalFee || 0;
                          return (
                            <div key={item.key} className="px-4 sm:px-5 py-3 text-xs space-y-2">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                                      <span className="font-mono text-slate-400 mr-1.5 tabular-nums">
                                        {String(idx + 1).padStart(2, "0")}.
                                      </span>
                                      {item.label}
                                    </p>
                                    {headDiscountPct > 0 ? (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                        {headDiscountPct}% OFF
                                      </span>
                                    ) : null}
                                    {hasDevBreakup && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedOfferDevKey(
                                            isDevOpen ? null : `${offerActiveClass?.id}_${item.key}`
                                          )
                                        }
                                        className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-amber-400 text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
                                      >
                                        <span>Breakup</span>
                                        <ChevronDown
                                          className={`w-3 h-3 transition-transform ${
                                            isDevOpen ? "rotate-180" : ""
                                          }`}
                                        />
                                      </button>
                                    )}
                                  </div>
                                  {item.hint && (
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                      {item.hint}
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                                  {headOriginalFee > item.originalAmount ? (
                                    <span className="text-[11px] text-slate-400 line-through">
                                      ₹{headOriginalFee.toLocaleString("en-IN")}
                                    </span>
                                  ) : null}
                                  {item.discountAmount > 0 && (
                                    <span className="text-[11px] text-slate-400 line-through">
                                      ₹{item.originalAmount.toLocaleString("en-IN")}
                                    </span>
                                  )}
                                  <span className="text-sm font-bold text-slate-950 dark:text-white">
                                    ₹{item.finalAmount.toLocaleString("en-IN")}
                                  </span>
                                </div>
                              </div>

                              {hasDevBreakup && isDevOpen && (
                                <div className="ml-5 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-1">
                                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    Development &amp; Activity Fund Breakup
                                  </p>
                                  {item.developmentBreakup!.map((sub) => (
                                    <div
                                      key={sub.id}
                                      className="flex items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-slate-300"
                                    >
                                      <span>
                                        • {sub.label}{" "}
                                        <span className="text-slate-400">({sub.hindiLabel})</span>
                                      </span>
                                      <span className="font-mono font-bold tabular-nums shrink-0">
                                        ₹{sub.amount.toLocaleString("en-IN")}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {!offerIncludeAdvanceTuition &&
                          offerFullPackageBreakdown.firstMonthTuitionAmount > 0 && (
                            <div className="px-4 sm:px-5 py-2.5 bg-amber-50/60 dark:bg-amber-950/20 flex items-center justify-between gap-3 text-xs">
                              <div className="min-w-0">
                                <p className="font-semibold text-amber-900 dark:text-amber-200">
                                  1st Month Tuition Fee (Deferred to 1st Active Month)
                                </p>
                                <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
                                  Optional at seat booking — pay when regular classes commence
                                </p>
                              </div>
                              <span className="font-mono font-bold text-amber-800 dark:text-amber-300 tabular-nums shrink-0">
                                ₹{offerFullPackageBreakdown.firstMonthTuitionAmount.toLocaleString("en-IN")} (Later)
                              </span>
                            </div>
                          )}

                        {offerPackageBreakdown.items.length === 0 && (
                          <div className="px-5 py-4 text-xs text-slate-500">
                            No one-time admission heads enabled for {offerActiveClass?.name}. Monthly Tuition: ₹
                            {offerPackageBreakdown.monthlyTuition.toLocaleString("en-IN")}/mo
                          </div>
                        )}
                      </div>

                      {/* Optional School Bus & 1st Month Advance Tuition Toggles */}
                      <div className="bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800/70">
                        {offerFullPackageBreakdown.firstMonthTuitionAmount > 0 && (
                          <div className="px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 text-xs bg-emerald-50/60 dark:bg-emerald-950/20">
                            <label className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200 cursor-not-allowed">
                              <input
                                type="checkbox"
                                checked={true}
                                disabled
                                readOnly
                                className="w-4 h-4 accent-emerald-600 cursor-not-allowed"
                              />
                              <span>
                                1st Month Advance Tuition Fee{" "}
                                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                  (Mandatory / अनिवार्य — Admission में शामिल)
                                </span>
                              </span>
                            </label>
                            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
                              +₹{offerFullPackageBreakdown.firstMonthTuitionAmount.toLocaleString("en-IN")}
                            </span>
                          </div>
                        )}

                        {offerPackageBreakdown.busAvailable && offerPackageBreakdown.busFee > 0 && (
                          <div className="px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 text-xs">
                            <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={offerIncludeBus}
                                onChange={(e) => setOfferIncludeBus(e.target.checked)}
                                className="w-4 h-4 accent-amber-500"
                              />
                              <span>Include Optional School Bus (1st Month)</span>
                            </label>
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
                              +₹{offerPackageBreakdown.busFee.toLocaleString("en-IN")}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Obsidian 2-Term Flexible Payment Plan & Summary Footer */}
                      <div className="bg-[#070D19] text-white p-4 sm:p-5 space-y-4 border-t border-slate-800">
                        {/* 3 Payment Options Selector */}
                        <div className="space-y-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                            Choose Admission Payment Plan (2-Term Flexible)
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {(
                              [
                                {
                                  id: "registration_only" as AdmissionPaymentPlanType,
                                  title: "1. Seat Reservation",
                                  sub: "Registration Fee Only",
                                  amt: calculateAdmissionPaymentPlan({
                                    fullPackageTotal: offerFullPackageBreakdown.discountedTotal,
                                    firstMonthTuitionAmount:
                                      offerFullPackageBreakdown.firstMonthTuitionAmount,
                                    registrationFeeAmount:
                                      offerFullPackageBreakdown.registrationFeeAmount,
                                    includeAdvanceTuition: offerIncludeAdvanceTuition,
                                    paymentPlan: "registration_only",
                                  }).term1PayNow,
                                },
                                {
                                  id: "half_payment" as AdmissionPaymentPlanType,
                                  title: "2. 2-Term Half",
                                  sub: "50% Term 1 + 50% Term 2",
                                  amt: calculateAdmissionPaymentPlan({
                                    fullPackageTotal: offerFullPackageBreakdown.discountedTotal,
                                    firstMonthTuitionAmount:
                                      offerFullPackageBreakdown.firstMonthTuitionAmount,
                                    registrationFeeAmount:
                                      offerFullPackageBreakdown.registrationFeeAmount,
                                    includeAdvanceTuition: offerIncludeAdvanceTuition,
                                    paymentPlan: "half_payment",
                                  }).term1PayNow,
                                },
                                {
                                  id: "full_payment" as AdmissionPaymentPlanType,
                                  title: "3. Full Payment (100%)",
                                  sub: offerIncludeAdvanceTuition
                                    ? "100% Complete Package (Incl. Tuition)"
                                    : "Registration + All Charges (Tuition at Joining)",
                                  amt: calculateAdmissionPaymentPlan({
                                    fullPackageTotal: offerFullPackageBreakdown.discountedTotal,
                                    firstMonthTuitionAmount:
                                      offerFullPackageBreakdown.firstMonthTuitionAmount,
                                    registrationFeeAmount:
                                      offerFullPackageBreakdown.registrationFeeAmount,
                                    includeAdvanceTuition: offerIncludeAdvanceTuition,
                                    paymentPlan: "full_payment",
                                  }).term1PayNow,
                                },
                              ]
                            ).map((opt) => {
                              const active = offerPaymentPlan === opt.id;
                              const regPlanMeta =
                                opt.id === "registration_only"
                                  ? getRegistrationDiscountMeta(offerActiveClass?.name, opt.amt)
                                  : null;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setOfferPaymentPlan(opt.id)}
                                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                                    active
                                      ? "bg-amber-400/15 border-amber-400 text-white"
                                      : "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <p className="text-[11px] font-bold leading-tight">{opt.title}</p>
                                    {regPlanMeta?.hasDiscount && (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[9px] font-black whitespace-nowrap">
                                        {regPlanMeta.discountPct}% OFF
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[10px] text-slate-400 mt-0.5">{opt.sub}</p>
                                  <div className="flex items-center gap-1.5 mt-1 font-mono tabular-nums">
                                    {regPlanMeta?.hasDiscount && (
                                      <span className="text-[11px] text-slate-400 line-through">
                                        ₹{regPlanMeta.originalAmount.toLocaleString("en-IN")}
                                      </span>
                                    )}
                                    <span className="text-sm font-black text-amber-400">
                                      ₹{opt.amt.toLocaleString("en-IN")}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-end justify-between gap-3 pt-1 border-t border-white/10">
                          <div className="space-y-1">
                            {offerPackageBreakdown.offerDiscountTotal > 0 && (
                              <div className="flex items-center gap-2 text-xs">
                                <span className="text-slate-400">Original:</span>
                                <span className="font-mono line-through text-slate-400 tabular-nums">
                                  ₹{offerPackageBreakdown.originalTotal.toLocaleString("en-IN")}
                                </span>
                                <span className="text-emerald-400 font-bold font-mono tabular-nums">
                                  Save ₹{offerPackageBreakdown.offerDiscountTotal.toLocaleString("en-IN")} (
                                  {offerPackageBreakdown.discountPercent}% OFF)
                                </span>
                              </div>
                            )}
                            <p className="text-xs text-white font-semibold">
                              Term 1 Payable Today ({offerPaymentSummary.planBadge})
                            </p>
                            <p className="text-[11px] text-slate-300 font-mono tabular-nums">
                              Package Total: ₹
                              {offerPaymentSummary.activePackageTotal.toLocaleString("en-IN")}
                              {offerPaymentSummary.term2Balance > 0
                                ? ` · Term 2 Balance at Joining: ₹${offerPaymentSummary.term2Balance.toLocaleString("en-IN")}`
                                : " · Zero Remaining Joining Balance"}
                            </p>
                          </div>

                          <div className="text-right">
                            <div className="text-2xl sm:text-3xl font-black text-amber-400 font-mono tabular-nums leading-none">
                              ₹{offerPaymentSummary.term1PayNow.toLocaleString("en-IN")}
                            </div>
                            <p className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
                              Monthly Tuition: ₹{offerPackageBreakdown.monthlyTuition.toLocaleString("en-IN")}/mo
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          {admissionsOpen && onOpenAdmission ? (
                            <button
                              type="button"
                              onClick={onOpenAdmission}
                              className="flex-1 sm:flex-initial px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <UserPlus className="w-4 h-4 shrink-0" />
                              <span>
                                {offerPaymentPlan === "registration_only"
                                  ? `Book Seat with ₹${offerPaymentSummary.term1PayNow.toLocaleString("en-IN")}`
                                  : offerDiscountPct > 0
                                  ? `Apply Online with ${offerDiscountPct}% OFF`
                                  : "Apply Online Now"}
                              </span>
                            </button>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => navigateSection("campus")}
                            className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <span>Compare All Classes</span>
                            <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
                          </button>
                        </div>

                        {offerActive && admissionOfferCfg?.termsNote ? (
                          <p className="text-[11px] text-slate-400 pt-2 border-t border-white/10">
                            {admissionOfferCfg.termsNote}
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-400 pt-2 border-t border-white/10">
                            Applicable on new &amp; online portal admissions for Session {sessionLabel}.
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </section>

          {/* Asymmetric Editorial Pillars (01, 02, 03) */}
          <section className="max-w-6xl mx-auto px-4 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
              <div className="space-y-1.5 max-w-2xl">
                <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  Institutional Standards
                </p>
                <h2
                  className="text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white tracking-tight"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  Built for Academic Discipline &amp; Complete Parent Clarity
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
                {aboutSchoolText}
              </p>
            </div>

            {hasCustomNonDefaultHighlights && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Marquee Capability Card */}
                  <div className="lg:col-span-7 bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-slate-400 tabular-nums">01.</span>
                        {getUspIcon(0)}
                      </div>
                      <h3 className="text-xl sm:text-2xl font-bold text-slate-950 dark:text-white tracking-tight">
                        {usps[0]?.title || DEFAULT_USPS[0].title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                        {usps[0]?.description || DEFAULT_USPS[0].description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                        <span>Session {currentSessionLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>Verified Campus Ledger</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateSection("verify")}
                        className="text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>Verify Student Record</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Right Stacked Editorial Capabilities */}
                  <div className="lg:col-span-5 flex flex-col gap-5">
                    {usps.slice(1, 3).map((usp, idx) => (
                      <div
                        key={idx}
                        className="flex-1 bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-bold text-slate-400 tabular-nums">
                              0{idx + 2}.
                            </span>
                            {getUspIcon(idx + 1)}
                          </div>
                          <h3 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                            {usp.title}
                          </h3>
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            {usp.description}
                          </p>
                        </div>
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => navigateSection(idx === 0 ? "verify" : "campus")}
                            className="text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-amber-400 inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <span>{idx === 0 ? "Open Verification Desk" : "Inspect Class Fee Chart"}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* Academic Stages / Wings Architectural Strip */}
            <div className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                { stage: "Pre-Primary", grades: "Nursery · KG-1 · KG-2", focus: "Phonics, early numeracy & activity care" },
                { stage: "Primary Wing", grades: "Class 1 – Class 5", focus: "Foundational literacy, math & curiosity" },
                { stage: "Middle School", grades: "Class 6 – Class 8", focus: "STEM labs, languages & analytical reasoning" },
                { stage: "Senior Academy", grades: "Class 9 – Class 12", focus: "Board readiness, mentoring & career clarity" },
              ].map((wing, i) => (
                <div
                  key={wing.stage}
                  className={i > 0 ? "sm:border-l sm:border-slate-200 sm:dark:border-slate-800 sm:pl-6 space-y-1.5" : "space-y-1.5"}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400">{wing.grades}</span>
                    <GraduationCap className="w-4 h-4 text-slate-400" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-950 dark:text-white">{wing.stage}</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{wing.focus}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 1 & 2: SMART CAMPUS ERP SHOWCASE (1. Hero / USP Innovations & 2. For Parents & Students) */}
          <section className="max-w-6xl mx-auto px-4 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
              <div className="space-y-1.5 max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Smart School ERP Ecosystem
                </p>
                <h2
                  className="text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white tracking-tight"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  Next-Gen Campus Technology &amp; Parent Convenience
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Real-time safety, zero-cost parent communication, online admissions, and verified academic records powered directly inside our School ERP.
                </p>
              </div>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 self-start md:self-auto">
                {[
                  { id: "ALL" as const, label: "All (1 & 2)" },
                  { id: "USP" as const, label: "1. Smart USPs" },
                  { id: "PARENTS" as const, label: "2. Parents & Students" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setErpShowcaseTab(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      erpShowcaseTab === tab.id
                        ? "bg-[#070D19] text-amber-400 dark:bg-amber-400 dark:text-slate-950 shadow-2xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* PART 1: Hero / USP Innovations */}
            {(erpShowcaseTab === "ALL" || erpShowcaseTab === "USP") && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-amber-400/15 text-amber-700 dark:text-amber-300 border border-amber-400/30">
                      01
                    </span>
                    <h3 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                      Smart Campus USP Highlights
                    </h3>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    ₹0 Biometric Hardware · ₹0 WhatsApp API Fees
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* USP 1: AI Face & QR Attendance */}
                  <div className="bg-[#070D19] text-white rounded-2xl p-5 sm:p-6 border border-slate-800 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/35 text-amber-400 flex items-center justify-center shrink-0">
                          <ScanFace className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          2-Sec Check-In
                        </span>
                      </div>
                      <h4 className="text-lg font-bold text-white">
                        AI Face Recognition &amp; QR Attendance
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        Contactless morning gate check-in via smartphone or tablet — no expensive biometric hardware needed. Parents receive instant arrival push alerts and automated absentee follow-up.
                      </p>
                    </div>
                    <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                      <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5" />
                        Instant Parent Gate Alert
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateSection("verify")}
                        className="font-bold text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Verify Student ID</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* USP 2: NSTA Messenger */}
                  <div className="bg-white dark:bg-[#0B1324] rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <MessageSquare className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                          Zero API Cost
                        </span>
                      </div>
                      <h4 className="text-lg font-bold text-slate-950 dark:text-white">
                        NSTA Messenger (School-Controlled Chat)
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        Built-in WhatsApp-style suite featuring Class-wise Notice Broadcasts, Official School Desk, and secure 1-on-1 Teacher-Parent messaging without third-party SMS or WhatsApp API fees.
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">
                        Direct School Desk Support
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsNstaChatOpen(true)}
                        className="font-bold text-indigo-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Open NSTA Messenger</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* USP 3: Live GPS Bus Tracking */}
                  <div className="bg-white dark:bg-[#0B1324] rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/25 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                          <Bus className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                          Live GPS &amp; Siren
                        </span>
                      </div>
                      <h4 className="text-lg font-bold text-slate-950 dark:text-white">
                        Live GPS Bus Tracking &amp; Proximity Alert
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        Track real-time school bus location on Google Maps from the Driver Console and receive an automatic 1km arrival proximity siren before the bus reaches your pickup stop.
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">
                        {configuredRoutes.length > 0
                          ? `${configuredRoutes.length} Active Bus Route${configuredRoutes.length > 1 ? "s" : ""}`
                          : "Route Safety Active"}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateSection("campus")}
                        className="font-bold text-indigo-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>View Bus &amp; Fee Details</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* USP 4: 1-Click QR Fee, Receipts & Passbook */}
                  <div className="bg-white dark:bg-[#0B1324] rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <ReceiptText className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          Instant PDF Slip
                        </span>
                      </div>
                      <h4 className="text-lg font-bold text-slate-950 dark:text-white">
                        1-Click Fee Receipts, QR Pay &amp; Passbook
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        Automated monthly demand slips with sibling &amp; early-bird discounts, direct QR fee scanning, 3-inch thermal POS receipts, and a 12-month digital fee passbook for parents.
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">
                        100% Transparent Ledger
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateSection("campus")}
                        className="font-bold text-indigo-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Open Fee Calculator</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* PART 2: For Parents & Students */}
            {(erpShowcaseTab === "ALL" || erpShowcaseTab === "PARENTS") && (
              <div className="space-y-4 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                      02
                    </span>
                    <h3 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                      Built for Parents &amp; Students
                    </h3>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Admissions · Academics · Verified Records
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* Parent Feature 1: Online Admission & Entrance Test */}
                  <div className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <UserPlus className="w-5 h-5 text-amber-500" />
                        <span className="font-mono text-[11px] font-bold text-slate-400">01.</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h4 className="text-base font-bold text-slate-950 dark:text-white">
                          Online Admission &amp; Status Tracker
                        </h4>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        Apply from home, upload student documents, review transparent class-wise fees, and track live application approval status.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenAdmission ? onOpenAdmission() : navigateSection("admissions")
                        }
                        className="text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>{admissionsOpen ? "Apply Online Now" : "Check Admission Portal"}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      {showEntranceExamOnSite && (
                        <button
                          type="button"
                          onClick={() => setIsEntranceTestOpen(true)}
                          className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          <span>{isCoaching ? "Take Demo Test" : "Entrance Exam"}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Parent Feature 2: Live Homework, Smart Class & Video Lectures */}
                  <div className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                        <span className="font-mono text-[11px] font-bold text-slate-400">02.</span>
                      </div>
                      <h4 className="text-base font-bold text-slate-950 dark:text-white">
                        Homework, Smart Class &amp; Video Lectures
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        Daily class homework, chapter-wise study notes, syllabus pacing, and recorded YouTube classroom lectures accessible anytime inside the Student Portal.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isAuthenticated && websiteOnlyMode) {
                          scrollToOfficialAppSection();
                          toast.info(
                            "Student Portal ke liye Official School App (.APK) download karein. Desktop/iPhone login neeche Footer me hai."
                          );
                          return;
                        }
                        (onSwitchToPortal || onOpenAccount)?.();
                      }}
                      className="text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer self-start"
                    >
                      <span>
                        {isAuthenticated
                          ? portalButtonLabel
                          : websiteOnlyMode
                            ? "Download School App (.APK)"
                            : "Open Student Portal"}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Parent Feature 3: QR-Verified Marksheets & Certificates */}
                  <div className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <FileCheck2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                        <span className="font-mono text-[11px] font-bold text-slate-400">03.</span>
                      </div>
                      <h4 className="text-base font-bold text-slate-950 dark:text-white">
                        QR-Verified Marksheets &amp; Certificates
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        Instant access to exam report cards, admit cards, Transfer Certificates (TC), and Bonafide records — each secured with scannable QR verification.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setVerifyType("marksheet");
                        navigateSection("verify");
                      }}
                      className="text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer self-start"
                    >
                      <span>Check Exam Result / Verify</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Parent Feature 4: Parent-Teacher Query, Leave & PTM Desk */}
                  <div className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <MessageCircle className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                        <span className="font-mono text-[11px] font-bold text-slate-400">04.</span>
                      </div>
                      <h4 className="text-base font-bold text-slate-950 dark:text-white">
                        Parent Leave, PTM &amp; Teacher Query Desk
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        Submit planned student leaves with return dates, book PTM slots, and ask subject queries directly to class teachers with tracked replies.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsNstaChatOpen(true)}
                      className="text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer self-start"
                    >
                      <span>Chat with School Desk</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Parent Feature 5: School Store & Uniform/Book Reservations */}
                  <div className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <ShoppingBag className="w-5 h-5 text-violet-600 dark:text-violet-400" />
                        <span className="font-mono text-[11px] font-bold text-slate-400">05.</span>
                      </div>
                      <h4 className="text-base font-bold text-slate-950 dark:text-white">
                        Live School Store &amp; 24-Hour Pickup
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        Check live campus inventory for uniforms, textbooks, notebooks, and ID badges. Reserve online with zero upfront payment and pick up within 24 hours.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isAuthenticated && websiteOnlyMode) {
                          scrollToOfficialAppSection();
                          toast.info(
                            "School Store aur uniform booking Official School App (.APK) me milti hai. Desktop/iPhone login neeche Footer me hai."
                          );
                          return;
                        }
                        (onSwitchToPortal || onOpenAccount)?.();
                      }}
                      className="text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer self-start"
                    >
                      <span>
                        {isAuthenticated
                          ? "Open School Store"
                          : websiteOnlyMode
                            ? "Download School App (.APK)"
                            : "Open School Store"}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Feature 6: Free Class 6 to 10 Lesson-Wise & 100-MCQ Mix Practice */}
                  <div className="bg-gradient-to-br from-indigo-50/90 via-white to-amber-50/70 dark:from-[#0E172E] dark:via-[#0B1324] dark:to-[#111C33] border border-indigo-200 dark:border-indigo-800/80 rounded-2xl p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <GraduationCap className="w-5 h-5 text-indigo-600 dark:text-amber-400" />
                        <span className="font-mono text-[11px] font-bold text-indigo-500 dark:text-amber-300">06 · FREE</span>
                      </div>
                      <h4 className="text-base font-bold text-slate-950 dark:text-white">
                        1st–12th Quiz · CBSE &amp; BSEB Prep
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        Class 1 se 12 (Board &amp; Inter +2) CBSE aur BSEB taiyari janchne ke liye Physics, Chemistry, Biology, Maths, History, Geography, Polity &amp; Economics ke lesson-wise MCQ Pro aur Mega Mix quizzes — instant answer, explanation aur Galat Sawal revision ke saath.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsBoardPracticeOpen(true)}
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer self-start"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>Start 1st–12th Quiz</span>
                    </button>
                  </div>
                </div>

                {/* Elite-Only Future Academic Rollout Showcase (Life Maker & Elite Schools ONLY) */}
                {isSchoolEliteCurriculum(school) && (
                  <div className="mt-5 rounded-2xl border-2 border-amber-400/50 dark:border-amber-500/40 bg-gradient-to-br from-amber-50/90 via-white to-indigo-50/70 dark:from-[#0E172E] dark:via-[#0B1324] dark:to-[#131B35] p-5 sm:p-6 space-y-4 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-amber-200/80 dark:border-amber-500/20">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                            <Crown className="w-3 h-3" />
                            <span>Elite Campus Digital Vision</span>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-black uppercase tracking-wider">
                            <Sparkles className="w-3 h-3" />
                            <span>Expected Session 2028–29 · Fully Apply</span>
                          </span>
                        </div>
                        <h4 className="text-base sm:text-lg font-black text-slate-950 dark:text-white mt-1">
                          Upcoming Elite Digital Learning Suite (Session 2028–29)
                        </h4>
                      </div>
                      <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                        Exclusive for {school.name || "Elite Campus"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Elite Feature 1: Class Video Archive */}
                      <div className="bg-white dark:bg-[#081021] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                              <Video className="w-5 h-5" />
                            </div>
                            <span className="px-2.5 py-1 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-[10px] font-black">
                              Expected Session 2028–29 · Fully Apply
                            </span>
                          </div>
                          <h5 className="text-base font-black text-slate-950 dark:text-white flex items-center gap-1.5 flex-wrap">
                            <span>Class Video Archive</span>
                            <span className="text-[10px] font-black px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300">
                              Elite Feature
                            </span>
                          </h5>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            Chapter-wise recorded classroom lectures and smart-board revision sessions organized by Class &amp; Subject — enabling students to revise missed classes anytime from home.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] font-bold text-indigo-600 dark:text-amber-400">
                          <span>Status: Roadmap Rollout</span>
                          <span>Expected Session 2028–29 Fully Apply</span>
                        </div>
                      </div>

                      {/* Elite Feature 2: Class 1–12 Notes Manager */}
                      <div className="bg-white dark:bg-[#081021] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                              <BookOpen className="w-5 h-5" />
                            </div>
                            <span className="px-2.5 py-1 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-[10px] font-black">
                              Expected Session 2028–29 · Fully Apply
                            </span>
                          </div>
                          <h5 className="text-base font-black text-slate-950 dark:text-white flex items-center gap-1.5 flex-wrap">
                            <span>Class 1–12 Notes Manager</span>
                            <span className="text-[10px] font-black px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300">
                              Elite Feature
                            </span>
                          </h5>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            Structured curriculum digital notes, chapter-wise PDFs, practice MCQs, and revision packs from Class 1 to 12 synced directly inside the Student Portal.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] font-bold text-indigo-600 dark:text-amber-400">
                          <span>Status: Roadmap Rollout</span>
                          <span>Expected Session 2028–29 Fully Apply</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Official Per-School Android App (.APK) Download Section */}
          <SchoolOfficialAppSection
            school={school}
            logoUrl={savedLogo}
            hasValidLogo={hasValidLogo}
            bannerColor={bannerColor}
            id="official-school-app"
          />

          {/* Principal Message (Editorial Broadsheet — Separated from Director) */}
          <section className="max-w-6xl mx-auto px-4">
            <div className="bg-[#070D19] text-white rounded-2xl p-6 sm:p-10 border border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
              <div className="md:col-span-3 flex flex-col items-center md:items-start gap-3.5">
                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden bg-slate-900 border border-white/15 flex items-center justify-center">
                  {allowCustomWebsite && school.principalPhotoUrl && !failedMediaMap["principal_photo"] ? (
                    <img
                      src={resolveTelegramUrl(school.principalPhotoUrl)}
                      alt={school.principalName || "Principal"}
                      referrerPolicy="no-referrer"
                      onError={() => markMediaFailed("principal_photo")}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span
                      className="text-3xl font-bold text-amber-400"
                      style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                    >
                      {(school.principalName || school.name || "PR").slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="text-center md:text-left">
                  <div className="text-sm font-bold text-white">{school.principalName || (isCoaching ? "Academic Director" : "Academic Principal")}</div>
                  <div className="text-xs text-amber-400 font-medium mt-0.5">{terms.headTitle}</div>
                </div>
              </div>
              <div className="md:col-span-9 space-y-3">
                <p className="text-xs font-semibold text-amber-400 tracking-wide">
                  {isCoaching ? "From the Director's Desk" : "From the Principal's Desk"}
                </p>
                <blockquote
                  className="text-base sm:text-xl text-slate-100 leading-relaxed italic"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  “{principalMessage}”
                </blockquote>
              </div>
            </div>
          </section>

          {/* Separated Institutional Leadership, Website Team & Global Developer */}
          {(() => {
            const subPrincipalNameVal = (
              allowCustomWebsite
                ? school.subPrincipalName || websiteCfg.subPrincipalName
                : school.subPrincipalName
            )?.trim();
            const subPrincipalPhotoVal = allowCustomWebsite
              ? school.subPrincipalPhotoUrl || websiteCfg.subPrincipalPhotoUrl || ""
              : "";

            const directorNameVal = (school.directorName || "").trim();
            const directorPhotoVal = allowCustomWebsite
              ? school.directorPhotoUrl || websiteCfg.directorPhotoUrl || ""
              : "";

            const managerNameVal = (school.managerName || "").trim();
            const managerPhotoVal = allowCustomWebsite
              ? school.managerPhotoUrl || websiteCfg.managerPhotoUrl || ""
              : "";

            // Accountant on Website uses ONLY websiteConfig fields (separate from ERP school.accountantName)
            const websiteAccountantNameVal = allowCustomWebsite
              ? (websiteCfg.websiteAccountantName || "").trim()
              : "";
            const websiteAccountantPhotoVal = allowCustomWebsite
              ? websiteCfg.websiteAccountantPhotoUrl || ""
              : "";

            const digitalCreatorNameVal = (
              allowCustomWebsite
                ? school.digitalCreatorName || websiteCfg.digitalCreatorName
                : school.digitalCreatorName
            )?.trim();
            const digitalCreatorPhotoVal = allowCustomWebsite
              ? school.digitalCreatorPhotoUrl || websiteCfg.digitalCreatorPhotoUrl || ""
              : "";

            const roleCards: {
              id: string;
              role: string;
              name: string;
              photoUrl: string;
              subText?: string;
              isDeveloper?: boolean;
            }[] = [];

            if (directorNameVal || directorPhotoVal) {
              roleCards.push({
                id: "director",
                role: "Director",
                name: directorNameVal || "School Director",
                photoUrl: directorPhotoVal,
              });
            }
            if (subPrincipalNameVal || subPrincipalPhotoVal) {
              roleCards.push({
                id: "sub_principal",
                role: "Sub Principal",
                name: subPrincipalNameVal || "Sub Principal",
                photoUrl: subPrincipalPhotoVal,
              });
            }
            if (managerNameVal || managerPhotoVal) {
              roleCards.push({
                id: "manager",
                role: "Manager",
                name: managerNameVal || "School Manager",
                photoUrl: managerPhotoVal,
              });
            }
            if (websiteAccountantNameVal || websiteAccountantPhotoVal) {
              roleCards.push({
                id: "accountant",
                role: "Accountant",
                name: websiteAccountantNameVal || "Accounts Desk",
                photoUrl: websiteAccountantPhotoVal,
              });
            }
            if (digitalCreatorNameVal || digitalCreatorPhotoVal) {
              roleCards.push({
                id: "digital_creator",
                role: "Tech & Digital Media Incharge",
                name: digitalCreatorNameVal || "Tech & Digital Media Incharge",
                photoUrl: digitalCreatorPhotoVal,
              });
            }

            const customApkDevName = (school.apkDeveloperName || "").trim();
            roleCards.push({
              id: "developer",
              role: "Developer",
              name: customApkDevName || globalDeveloper.name,
              photoUrl: customApkDevName ? "" : globalDeveloper.photoUrl,
              subText: customApkDevName ? school.name : globalDeveloper.organization,
              isDeveloper: true,
            });

            return (
              <section className="max-w-6xl mx-auto px-4 space-y-5">
                <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
                  <h3
                    className="text-2xl font-bold text-slate-950 dark:text-white tracking-tight"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    School Leadership &amp; Digital Team
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    Administration, campus management, and platform engineering pillars.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {roleCards.map((card) => (
                    <div
                      key={card.id}
                      className={`rounded-xl p-4 flex items-center gap-4 border ${
                        card.isDeveloper
                          ? "bg-[#070D19] text-white border-slate-800"
                          : "bg-white dark:bg-[#0B1324] border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div
                        className={`w-14 h-14 rounded-xl flex items-center justify-center shrink-0 overflow-hidden font-bold ${
                          card.isDeveloper
                            ? "bg-slate-900 border border-amber-400/40 text-amber-400"
                            : "bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-amber-400"
                        }`}
                      >
                        {card.photoUrl && !failedMediaMap[`role_${card.id}`] ? (
                          <img
                            src={resolveTelegramUrl(card.photoUrl)}
                            alt={`${card.name} - ${card.role}`}
                            referrerPolicy="no-referrer"
                            onError={() => markMediaFailed(`role_${card.id}`)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-base">{card.name.slice(0, 2).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[11px] font-bold uppercase tracking-wider ${
                              card.isDeveloper
                                ? "text-amber-400"
                                : "text-indigo-600 dark:text-amber-400"
                            }`}
                          >
                            {card.role}
                          </span>
                          {card.isDeveloper && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-amber-300 text-[10px] font-bold shrink-0">
                              <Code2 className="w-2.5 h-2.5" />
                              <span>{card.subText || "Life Maker"}</span>
                            </span>
                          )}
                        </div>
                        <h4
                          className={`text-sm font-bold truncate mt-0.5 ${
                            card.isDeveloper ? "text-white" : "text-slate-950 dark:text-white"
                          }`}
                        >
                          {card.name}
                        </h4>
                        {card.isDeveloper && globalDeveloper.roleTitle && (
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {globalDeveloper.roleTitle}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })()}

          {/* Featured Faculty Directory */}
          {visibleTeachers.length > 0 && (
            <section className="max-w-6xl mx-auto px-4 space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <h3
                    className="text-2xl font-bold text-slate-950 dark:text-white tracking-tight"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    Faculty &amp; Subject Mentors
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    Dedicated educators guiding every classroom with consistency and care.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(is3dFacultyShowcaseEnabled || !allowCustomWebsite) && (
                    <button
                      type="button"
                      onClick={() => openTeacher3dShowcase(null, true)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                        is3dFacultyShowcaseEnabled
                          ? "bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white shadow-sm"
                          : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                      }`}
                    >
                      {is3dFacultyShowcaseEnabled ? (
                        <>
                          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                          <span>3D Faculty Showcase</span>
                        </>
                      ) : (
                        <>
                          <Crown className="w-3.5 h-3.5 text-amber-500" />
                          <span>3D Showcase (Elite)</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigateSection("campus")}
                    className="text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    View All Faculty ({visibleTeachers.length}) →
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {visibleTeachers.slice(0, 8).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => openTeacher3dShowcase(t.id, false)}
                    className={`w-full text-left bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center gap-3.5 transition ${
                      is3dFacultyShowcaseEnabled
                        ? "hover:border-purple-400 dark:hover:border-purple-500 hover:shadow-md cursor-pointer group"
                        : "cursor-pointer"
                    }`}
                  >
                    <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-amber-400 font-bold flex items-center justify-center shrink-0 overflow-hidden">
                      {allowCustomWebsite && t.photoUrl && !failedMediaMap[`teacher_${t.id}`] ? (
                        <img
                          src={resolveTelegramUrl(t.photoUrl)}
                          alt={t.name}
                          referrerPolicy="no-referrer"
                          onError={() => markMediaFailed(`teacher_${t.id}`)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        t.name.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <h4 className="text-sm font-bold text-slate-950 dark:text-white truncate">{t.name}</h4>
                        {is3dFacultyShowcaseEnabled && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 shrink-0 opacity-85 group-hover:opacity-100">
                            ✨ 3D
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-indigo-600 dark:text-amber-400 font-medium truncate">
                        {t.designation || t.qualification || "Faculty"}
                      </p>
                      {t.experience && <p className="text-[11px] text-slate-500 truncate">{t.experience}</p>}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* School Memories & Photo Gallery Preview */}
          <section className="max-w-6xl mx-auto px-4 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3
                  className="text-2xl font-bold text-slate-950 dark:text-white tracking-tight"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  Campus Memories &amp; Life
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Annual functions, science exhibitions, sports tournaments, and daily campus moments.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateSection("gallery")}
                className="text-xs font-bold text-indigo-600 dark:text-amber-400 hover:underline cursor-pointer"
              >
                Open Full Gallery ({showcaseGallery.length}) →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {showcaseGallery.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveMemoryPreview(item)}
                  className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden text-left hover:border-slate-400 dark:hover:border-slate-600 transition-colors cursor-pointer group"
                >
                  <div className="aspect-[4/3] bg-slate-950 relative overflow-hidden">
                    <img
                      src={failedMediaMap[`gal_home_${item.id}`] ? campusHeroImg : resolveTelegramUrl(item.imageUrl || campusHeroImg)}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={() => markMediaFailed(`gal_home_${item.id}`)}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                    {item.mediaType === "VIDEO" && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                        <PlayCircle className="w-10 h-10" />
                      </span>
                    )}
                    <div className="absolute bottom-3 left-4 right-4 text-white">
                      <div className="text-[11px] text-amber-300 font-medium">
                        {item.category} {item.date ? `· ${item.date}` : ""}
                      </div>
                      <h4 className="text-sm font-bold truncate mt-0.5">{item.title}</h4>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Official Social Pages & WhatsApp Group Community Strip */}
          <section className="max-w-6xl mx-auto px-4 space-y-5">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3
                  className="text-2xl font-bold text-slate-950 dark:text-white tracking-tight"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  Official Social Pages &amp; Community
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Tap any active channel below to visit {school.name}&apos;s official page or join our WhatsApp community.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {socialChannels.map((ch) => {
                const isActive = Boolean(ch.url);
                if (isActive) {
                  return (
                    <a
                      key={ch.key}
                      href={ch.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`rounded-xl p-4 border bg-white dark:bg-[#0B1324] flex items-center gap-3.5 transition shadow-2xs hover:shadow-md group ${ch.activeBorder}`}
                    >
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${ch.activeIconBg}`}
                      >
                        {renderSocialPlatformIcon(ch.key, "w-5 h-5")}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-slate-950 dark:text-white truncate">
                            {ch.label}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 truncate flex items-center gap-1 mt-0.5">
                          <span>{ch.actionLabel}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </p>
                      </div>
                    </a>
                  );
                }

                return (
                  <div
                    key={ch.key}
                    aria-disabled="true"
                    title={`${ch.label} link not added yet`}
                    className="rounded-xl p-4 border border-slate-200 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-900/40 flex items-center gap-3.5 opacity-60 select-none"
                  >
                    <div className="w-11 h-11 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 flex items-center justify-center shrink-0">
                      {renderSocialPlatformIcon(ch.key, "w-5 h-5")}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-sm font-bold text-slate-600 dark:text-slate-400 truncate block">
                        {ch.label}
                      </span>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">Link Not Added</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SECTION 2: VIRTUAL CAMPUS TOUR, TRANSPARENT FEE STRUCTURE & FACULTY */}
      {activeSection === "campus" && (
        <div className="max-w-6xl mx-auto px-4 py-10 space-y-12">
          <section className="space-y-5">
            <div>
              <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">Learning Environment</p>
              <h2
                className="text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white tracking-tight mt-1"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Campus Facilities &amp; Infrastructure
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {campusFacilitiesList.map((spot, idx) => {
                const cardKey = spot.id || `fac_${idx}`;
                const fallbackImg =
                  spot.defaultSlot === "stem"
                    ? smartLabImg
                    : spot.defaultSlot === "sports"
                    ? sportsArenaImg
                    : campusHeroImg;
                const rawUrl = typeof spot.imageUrl === "string" ? spot.imageUrl.trim() : "";
                const usableCustom = Boolean(
                  rawUrl &&
                    !rawUrl.startsWith("fbmedia://") &&
                    !rawUrl.startsWith("rtdbmedia://")
                );
                const primaryFailed = Boolean(failedMediaMap[`spot_primary_${cardKey}`]);
                const fallbackFailed = Boolean(failedMediaMap[`spot_fallback_${cardKey}`]);
                const resolvedImg =
                  usableCustom && !primaryFailed ? resolveTelegramUrl(rawUrl) : fallbackImg;
                const isLoaded = Boolean(loadedMediaMap[`spot_${cardKey}_${resolvedImg}`]);

                return (
                  <div
                    key={cardKey}
                    className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden group"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (!fallbackFailed) {
                          setActiveMemoryPreview({
                            id: cardKey,
                            title: spot.title,
                            category: "Campus Infrastructure",
                            description: spot.description || "",
                            imageUrl: resolvedImg,
                          });
                        }
                      }}
                      className="block w-full text-left aspect-[4/3] bg-slate-950 relative overflow-hidden cursor-pointer"
                      style={{
                        backgroundImage: `radial-gradient(circle at 25% 25%, ${hexWithAlpha(webTheme.primaryColor, 0.45)}, transparent 60%), linear-gradient(135deg, #0B1324 0%, #111C33 100%)`,
                      }}
                    >
                      {(!isLoaded || fallbackFailed) && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center pointer-events-none">
                          <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-amber-300 mb-2">
                            <Building2 className="w-5 h-5" />
                          </div>
                          <p className="text-xs font-bold text-white/85 line-clamp-2 max-w-[220px]">
                            {spot.title}
                          </p>
                        </div>
                      )}

                      {!fallbackFailed && (
                        <img
                          src={resolvedImg}
                          alt={spot.title}
                          referrerPolicy="no-referrer"
                          onLoad={(e) => {
                            if (e.currentTarget.naturalWidth > 0) {
                              markMediaLoaded(`spot_${cardKey}_${resolvedImg}`);
                            } else if (usableCustom && !primaryFailed) {
                              markMediaFailed(`spot_primary_${cardKey}`);
                            } else {
                              markMediaFailed(`spot_fallback_${cardKey}`);
                            }
                          }}
                          onError={() => {
                            if (usableCustom && !primaryFailed) {
                              markMediaFailed(`spot_primary_${cardKey}`);
                            } else {
                              markMediaFailed(`spot_fallback_${cardKey}`);
                            }
                          }}
                          className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-[1.02] ${
                            isLoaded ? "opacity-100" : "opacity-0"
                          }`}
                        />
                      )}
                    </button>
                    <div className="p-5 space-y-1.5">
                      <h3 className="text-sm font-bold text-slate-950 dark:text-white">{spot.title}</h3>
                      {spot.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                          {spot.description}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Transparent Class-Wise Fee Structure & Seat Matrix */}
          <section className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3
                  className="text-xl font-bold text-slate-950 dark:text-white"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  {isCoaching ? "Transparent Batch-Wise Fee Structure & Seats" : "Transparent Class-Wise Fee Structure & Seats"}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Official session {currentSessionLabel} fee schedule ({sortedClasses.length} {isCoaching ? "unique batches" : "unique classes"}).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: "ALL", label: "All" },
                      { id: "PRE_PRIMARY", label: "Pre-Primary" },
                      { id: "PRIMARY", label: "1–5" },
                      { id: "SENIOR", label: "6–12" },
                    ] as { id: WingFilter; label: string }[]
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setWingFilter(tab.id)}
                      className={`h-8 px-3 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center justify-center transition-colors cursor-pointer ${
                        wingFilter === tab.id
                          ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-2xs"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                {admissionsOpen && onOpenAdmission && (
                  <button
                    type="button"
                    onClick={onOpenAdmission}
                    className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Apply Online
                  </button>
                )}
              </div>
            </div>
            {filteredTableClasses.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">
                Class fee structure will appear once configured by School Admin.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Class</th>
                      <th className="py-3 px-3 font-semibold">Admission Fee</th>
                      <th className="py-3 px-3 font-semibold">Annual Exam Fee</th>
                      <th className="py-3 px-3 font-semibold">Diary, I-Card, Tie &amp; Folder</th>
                      <th className="py-3 px-3 font-semibold">Development Fee</th>
                      <th className="py-3 px-3 font-semibold">Registration Fee</th>
                      <th className="py-3 px-3 font-semibold">Tuition (1 Mo)</th>
                      <th className="py-3 px-4 text-right font-semibold">
                        Grand Total{offerDiscountPct > 0 ? ` (${offerDiscountPct}% OFF)` : ""}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filteredTableClasses.map((c) => {
                      const fs = c.feeStructure;
                      const poster = getPosterFeeRowForClass(c.name);
                      const cfg = seatConfigs.find((s) => s.classId === c.id);
                      const totalSeats = cfg?.totalSeats ?? 40;
                      const occupied = studentsList.filter((st) => isStudentInClass(st, c.id, c.name)).length;
                      const vacant = Math.max(0, totalSeats - occupied - (cfg?.reservedSeats ?? 0));
                      const pkg = computeClassAdmissionOfferBreakdown(c, admissionOfferCfg, {
                        excludeTuition: false,
                      });
                      const admAmt = Number(fs?.admissionFee ?? poster?.admissionFee ?? 0);
                      const examAmt = Number(fs?.examinationFee ?? poster?.examinationFee ?? 600);
                      const examMeta = getExamDiscountMeta(c.name, examAmt, fs);
                      const kitAmt =
                        Number(fs?.diaryCharge ?? poster?.diaryCharge ?? 100) +
                        Number(fs?.idCardCharge ?? poster?.idCardCharge ?? 100) +
                        Number(fs?.tieBeltCharge ?? poster?.tieBeltCharge ?? 150) +
                        Number(fs?.progressFolderCharge ?? poster?.progressFolderCharge ?? 150);
                      const devAmt = Number(fs?.developmentCharge ?? fs?.developmentFee ?? poster?.developmentCharge ?? 500);
                      const devBreakup = getDevelopmentFeeBreakup(c.name, devAmt);
                      const isDevExpanded = expandedTableDevClassId === c.id;
                      const regAmt = pkg.registrationFeeAmount || Number(fs?.registrationFee ?? poster?.registrationFee ?? 300);
                      const tuitionAmt =
                        pkg.firstMonthTuitionAmount ||
                        Number(fs?.tuitionFee ?? c.defaultFee ?? poster?.tuitionFee ?? 0);
                      const displayLabel = poster?.displayName || c.name;
                      return (
                        <React.Fragment key={c.id}>
                          <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors">
                            <td className="py-3.5 px-4 font-bold text-slate-950 dark:text-white whitespace-nowrap">
                              <div>{displayLabel} {c.section && c.section !== "A" ? `(${c.section})` : ""}</div>
                              <div className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400">
                                {vacant}/{totalSeats} Open
                              </div>
                            </td>
                            <td className="py-3.5 px-3 tabular-nums font-mono">
                              {admAmt === 0 ? (
                                <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-sans font-bold text-[11px] whitespace-nowrap">
                                  FREE (₹0)
                                </span>
                              ) : (
                                <span className="font-bold text-slate-900 dark:text-white">
                                  ₹{admAmt.toLocaleString("en-IN")}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-3 tabular-nums font-mono">
                              {examMeta.hasDiscount ? (
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[11px] text-slate-400 line-through">
                                    ₹{examMeta.originalAmount.toLocaleString("en-IN")}
                                  </span>
                                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                    ₹{examMeta.netAmount.toLocaleString("en-IN")}
                                  </span>
                                  <span className="text-[10px] font-sans font-bold text-white bg-rose-600 px-1.5 py-0.5 rounded whitespace-nowrap">
                                    {examMeta.discountPct}% OFF
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-800 dark:text-slate-200">
                                  ₹{examAmt.toLocaleString("en-IN")}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-3 tabular-nums font-mono text-slate-800 dark:text-slate-200">
                              ₹{kitAmt.toLocaleString("en-IN")}
                            </td>
                            <td className="py-3.5 px-3 tabular-nums font-mono">
                              <div className="flex items-center gap-1.5">
                                <span className="text-slate-800 dark:text-slate-200">
                                  ₹{devAmt.toLocaleString("en-IN")}
                                </span>
                                {devBreakup.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedTableDevClassId(isDevExpanded ? null : c.id)
                                    }
                                    className="font-sans text-[10px] font-bold text-indigo-600 dark:text-amber-400 hover:underline cursor-pointer whitespace-nowrap"
                                  >
                                    {isDevExpanded ? "Hide ▴" : "Details ▾"}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-3 tabular-nums font-mono">
                              {(() => {
                                const regMeta = getRegistrationDiscountMeta(c.name, regAmt);
                                if (regMeta.hasDiscount) {
                                  return (
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-[11px] text-slate-400 line-through">
                                        ₹{regMeta.originalAmount.toLocaleString("en-IN")}
                                      </span>
                                      <span className="font-bold text-indigo-700 dark:text-amber-400">
                                        ₹{regMeta.netAmount.toLocaleString("en-IN")}
                                      </span>
                                      <span className="text-[10px] font-sans font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded whitespace-nowrap">
                                        {regMeta.discountPct}% OFF
                                      </span>
                                    </div>
                                  );
                                }
                                return (
                                  <span className="font-bold text-indigo-700 dark:text-amber-400">
                                    ₹{regAmt.toLocaleString("en-IN")}
                                  </span>
                                );
                              })()}
                            </td>
                            <td className="py-3.5 px-3 font-bold text-emerald-600 dark:text-emerald-400 tabular-nums font-mono whitespace-nowrap">
                              ₹{tuitionAmt.toLocaleString("en-IN")}
                            </td>
                            <td className="py-3.5 px-4 text-right tabular-nums font-mono">
                              <div className="flex flex-col items-end">
                                <div className="flex items-center gap-1.5">
                                  {pkg.offerDiscountTotal > 0 && (
                                    <span className="text-[11px] text-slate-400 line-through">
                                      ₹{pkg.originalTotal.toLocaleString("en-IN")}
                                    </span>
                                  )}
                                  <span className="text-sm font-black text-slate-950 dark:text-white bg-amber-100 dark:bg-amber-950/50 px-2 py-0.5 rounded">
                                    ₹{pkg.discountedTotal.toLocaleString("en-IN")}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 mt-1 font-sans">
                                  <span className="text-[10px] text-slate-500">
                                    Excl. Tuition: ₹{pkg.totalExclTuition.toLocaleString("en-IN")}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => jumpToEstimateClass(c.id)}
                                    className="text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer whitespace-nowrap"
                                  >
                                    Estimate →
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                          {isDevExpanded && devBreakup.length > 0 && (
                            <tr className="bg-slate-50/80 dark:bg-slate-950/70">
                              <td colSpan={8} className="px-4 py-2.5 text-[11px]">
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700 dark:text-slate-300">
                                  <span className="font-bold text-slate-900 dark:text-white">
                                    Development Breakup ({displayLabel}):
                                  </span>
                                  {devBreakup.map((d) => (
                                    <span key={d.id} className="font-mono">
                                      {d.label}: <strong>₹{d.amount}</strong>
                                    </span>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Official Annual Activity Plan (April to March Session Planner) */}
          {publicAnnualPlanState.visible && publicAnnualPlanState.items.length > 0 && (() => {
            const filteredActs = publicAnnualPlanState.items.filter((it) => {
              if (publicActivityMonth !== "ALL" && it.monthIndex !== publicActivityMonth) return false;
              if (publicActivityWing !== "ALL_WINGS" && it.wing !== publicActivityWing) return false;
              return true;
            });
            return (
              <section className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      Co-Curricular &amp; Academic Roadmap · {publicAnnualPlanState.sessionLabel || currentSessionLabel}
                    </p>
                    <h3
                      className="text-xl sm:text-2xl font-bold text-slate-950 dark:text-white mt-0.5"
                      style={{ fontFamily: webFonts.display }}
                    >
                      Annual Activity Calendar ({publicCycleSpanLabel})
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Structured Saturday clubs, competitions, science exhibitions, PTMs &amp; annual celebrations ({publicAnnualPlanState.items.length} planned activities).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={publicActivityWing}
                      onChange={(e) => setPublicActivityWing(e.target.value as AnnualActivityWing | "ALL_WINGS")}
                      className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      <option value="ALL_WINGS">All Classes &amp; Wings</option>
                      {(Object.keys(ANNUAL_WING_META) as AnnualActivityWing[]).map((w) => (
                        <option key={w} value={w}>
                          {ANNUAL_WING_META[w].shortLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Month Tabs */}
                <div className="px-4 sm:px-6 py-3 bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setPublicActivityMonth("ALL")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      publicActivityMonth === "ALL"
                        ? "text-white"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800"
                    }`}
                    style={
                      publicActivityMonth === "ALL"
                        ? { backgroundColor: webTheme.primaryColor, color: webPrimaryInk }
                        : undefined
                    }
                  >
                    Full Year ({publicAnnualPlanState.items.length})
                  </button>
                  {orderedPublicMonths.map((m) => {
                    const count = publicAnnualPlanState.items.filter((x) => x.monthIndex === m.monthIndex).length;
                    const active = publicActivityMonth === m.monthIndex;
                    return (
                      <button
                        key={m.monthIndex}
                        type="button"
                        onClick={() => setPublicActivityMonth(m.monthIndex)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
                          active
                            ? "text-white"
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800"
                        }`}
                        style={
                          active
                            ? { backgroundColor: webTheme.primaryColor, color: webPrimaryInk }
                            : undefined
                        }
                      >
                        {m.shortName} ({count})
                      </button>
                    );
                  })}
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
                  {filteredActs.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No activities in this filter. Switch to Full Year or All Wings.
                    </div>
                  ) : (
                    filteredActs.map((act) => {
                      const monthMeta = ACADEMIC_MONTHS.find((m) => m.monthIndex === act.monthIndex);
                      const catMeta = ANNUAL_CATEGORY_META[act.category];
                      const wingMeta = ANNUAL_WING_META[act.wing];
                      return (
                        <div
                          key={act.id}
                          className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 dark:hover:bg-slate-900/50 transition-colors"
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            <span className="w-24 shrink-0 text-xs font-mono font-bold tabular-nums text-slate-700 dark:text-amber-400 pt-0.5">
                              {act.date || act.weekSlot || monthMeta?.shortName}
                            </span>
                            <div className="min-w-0 space-y-0.5">
                              <h4 className="text-sm font-bold text-slate-950 dark:text-white">
                                {act.title}
                              </h4>
                              {act.description && (
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {act.description}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400">
                                <span className="font-semibold text-slate-700 dark:text-slate-300">
                                  {catMeta?.label}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{act.targetClasses || wingMeta?.classesHint}</span>
                                {monthMeta && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{monthMeta.name}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })()}

          {/* Faculty Directory */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                className="text-2xl font-bold text-slate-950 dark:text-white"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Experienced Faculty Directory
              </h3>
              {visibleTeachers.length > 0 && (is3dFacultyShowcaseEnabled || !allowCustomWebsite) && (
                <button
                  type="button"
                  onClick={() => openTeacher3dShowcase(null, true)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    is3dFacultyShowcaseEnabled
                      ? "bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white shadow-sm"
                      : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                  }`}
                >
                  {is3dFacultyShowcaseEnabled ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>Play All in 3D Showcase</span>
                    </>
                  ) : (
                    <>
                      <Crown className="w-3.5 h-3.5 text-amber-500" />
                      <span>3D Showcase (Elite)</span>
                    </>
                  )}
                </button>
              )}
            </div>
            {visibleTeachers.length === 0 ? (
              <div className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-xs text-slate-500">
                Faculty profiles update automatically from the School Staff Directory.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleTeachers.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => openTeacher3dShowcase(t.id, false)}
                    className={`w-full text-left bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-start gap-3.5 transition ${
                      is3dFacultyShowcaseEnabled
                        ? "hover:border-purple-400 dark:hover:border-purple-500 hover:shadow-md cursor-pointer group"
                        : "cursor-pointer"
                    }`}
                  >
                    <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-amber-400 font-bold flex items-center justify-center shrink-0 overflow-hidden">
                      {allowCustomWebsite && t.photoUrl && !failedMediaMap[`teacher_all_${t.id}`] ? (
                        <img
                          src={resolveTelegramUrl(t.photoUrl)}
                          alt={t.name}
                          referrerPolicy="no-referrer"
                          onError={() => markMediaFailed(`teacher_all_${t.id}`)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        t.name.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <h4 className="text-sm font-bold text-slate-950 dark:text-white truncate">{t.name}</h4>
                        {is3dFacultyShowcaseEnabled && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 shrink-0 opacity-85 group-hover:opacity-100">
                            ✨ 3D
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-indigo-600 dark:text-amber-400 font-medium">
                        {t.designation || t.qualification || "Subject Faculty"}
                      </p>
                      {t.experience && <p className="text-[11px] text-slate-500 mt-0.5">{t.experience}</p>}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 3: CAMPUS MEMORIES & PHOTO GALLERY */}
      {activeSection === "gallery" && (
        <div className="max-w-6xl mx-auto px-4 py-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div>
              <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">Campus Archive</p>
              <h2
                className="text-2xl sm:text-3xl font-bold flex items-center gap-2 mt-1"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                <Camera className="w-6 h-6 text-amber-500" />
                <span>School Memories &amp; Photo Gallery</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Highlights from annual functions, sports day, science exhibitions, and campus activities.
              </p>
            </div>
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-x-auto no-scrollbar w-full sm:w-auto max-w-full">
              {[
                { id: "ALL", label: `All (${showcaseGallery.length})` },
                { id: "PHOTOS", label: "Photos" },
                { id: "VIDEOS", label: "Videos" },
                { id: "ANNUAL", label: "Annual Fest" },
                { id: "SPORTS", label: "Sports" },
                { id: "EXPO", label: "Science Expo" },
                { id: "CAMPUS", label: "Campus" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGalleryFilter(tab.id)}
                  className={`h-9 px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center justify-center cursor-pointer transition-colors ${
                    galleryFilter === tab.id
                      ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-2xs border border-slate-200/70 dark:border-slate-700"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredGallery.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveMemoryPreview(item)}
                className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden text-left hover:border-slate-400 dark:hover:border-slate-600 transition-colors cursor-pointer group"
              >
                <div className="aspect-[4/3] bg-slate-950 relative overflow-hidden">
                  <img
                    src={failedMediaMap[`gal_tab_${item.id}`] ? campusHeroImg : resolveTelegramUrl(item.imageUrl || campusHeroImg)}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    onError={() => markMediaFailed(`gal_tab_${item.id}`)}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  {item.mediaType === "VIDEO" && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
                      <PlayCircle className="w-12 h-12" />
                    </span>
                  )}
                </div>
                <div className="p-4 space-y-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {item.category} {item.date ? `· ${item.date}` : ""}
                  </div>
                  <h4 className="text-sm font-bold text-slate-950 dark:text-white">{item.title}</h4>
                  {item.description && (
                    <p className="text-xs text-slate-500 line-clamp-2">{item.description}</p>
                  )}
                </div>
              </button>
            ))}
            {filteredGallery.length === 0 && (
              <div className="col-span-full text-center py-12 text-xs text-slate-500 bg-white dark:bg-[#0B1324] rounded-2xl border border-slate-200 dark:border-slate-800">
                No memories available in this category yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: ADMISSION TRACKER, SCHOLARSHIP CALCULATOR & CAMPUS VISIT */}
      {activeSection === "admissions" && (
        <div className="max-w-6xl mx-auto px-4 py-8 sm:py-10 space-y-6 sm:space-y-8">
          {/* Editorial Institutional Admissions Banner */}
          {admissionsOpen && onOpenAdmission && (
            <section className="relative overflow-hidden bg-[#070D19] text-white rounded-2xl border border-slate-800 shadow-lg">
              <div className="h-1 w-full bg-gradient-to-r from-amber-400 via-amber-300 to-emerald-400" />
              <div className="p-5 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <p className="text-xs font-semibold text-amber-400">
                    {heroBadge}
                  </p>
                  <h2
                    className="text-2xl sm:text-3xl font-bold text-white leading-tight tracking-tight"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif", textWrap: "balance" }}
                  >
                    Online Admission Portal · {school.name}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    सत्र {sessionLabel} के लिए घर बैठे बच्चे का ऑनलाइन रजिस्ट्रेशन व प्रवेश आवेदन भरें।
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-slate-400">
                    <span>Instant Application ID</span>
                    <span aria-hidden="true">·</span>
                    <span>2-Term Flexible Fee Plan</span>
                    <span aria-hidden="true">·</span>
                    <span>Live Status Tracking</span>
                  </div>
                </div>

                {/* Symmetrical Action Grid — zero ragged widths on mobile or desktop */}
                <div
                  className="grid gap-2.5 w-full lg:w-auto shrink-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 lg:min-w-[220px]"
                >
                  <button
                    type="button"
                    onClick={onOpenAdmission}
                    className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>Fill Online Form</span>
                  </button>
                  {showEntranceExamOnSite && (
                    <button
                      type="button"
                      onClick={() => setIsEntranceTestOpen(true)}
                      className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-white/10 hover:bg-white/18 border border-white/20 text-white font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      <ClipboardCheck className="w-4 h-4 shrink-0 text-amber-300" />
                      <span>{isCoaching ? "Take Demo Test" : "Give Entrance Exam"}</span>
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* 2-Column Balanced Admissions Toolkit */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Online Admission Status Tracker */}
            <div className="lg:col-span-5 bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="space-y-1 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-amber-400">
                    Application Lookup
                  </p>
                  <h3
                    className="text-xl font-bold text-slate-950 dark:text-white leading-snug"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    Track Admission Status
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Enter your Application Number (e.g. APP-2027-...) or registered 10-digit parent mobile number.
                  </p>
                </div>

                <form onSubmit={handleTrackStatus} className="space-y-2.5">
                  <input
                    type="text"
                    required
                    value={statusQuery}
                    onChange={(e) => setStatusQuery(e.target.value)}
                    placeholder="Application No. or 10-digit Mobile..."
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#070D19] dark:bg-amber-400 hover:bg-slate-800 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <Search className="w-4 h-4 shrink-0" />
                    <span>Check Application Status</span>
                  </button>
                </form>

                {statusSearched &&
                  (matchedApps.length === 0 ? (
                    <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>No admission application found matching "{statusQuery}".</span>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {matchedApps.map((app) => (
                        <div
                          key={app.id}
                          className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <strong className="font-mono text-indigo-600 dark:text-indigo-400 tabular-nums">
                              {app.applicationNo}
                            </strong>
                            <span
                              className={`font-bold uppercase text-[11px] ${
                                app.status === "rejected"
                                  ? "text-rose-600 dark:text-rose-400"
                                  : app.status === "pending"
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            >
                              {app.status}
                            </span>
                          </div>
                          <p className="font-bold text-slate-900 dark:text-white">
                            {app.studentName} · {app.className}
                          </p>
                          <p className="text-slate-500">
                            Submitted:{" "}
                            {app.appliedAt ? new Date(app.appliedAt).toLocaleDateString("en-IN") : "Recently"}
                          </p>
                          {app.status === "rejected" && (
                            <div className="mt-2 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 space-y-2">
                              <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                                Reason:{" "}
                                {app.rejectionReason || app.remarks || "Verification failed / Incomplete payment proof"}
                              </p>
                              {onOpenAdmission && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    try {
                                      localStorage.setItem(
                                        "nsta_parent_portal_phone",
                                        app.phone || app.applicationNo || ""
                                      );
                                    } catch {}
                                    onOpenAdmission();
                                  }}
                                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Resubmit with Payment Screenshot</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Need help with your form?</span>
                <button
                  type="button"
                  onClick={() => navigateSection("contact")}
                  className="font-semibold text-slate-900 dark:text-amber-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  Contact Desk →
                </button>
              </div>
            </div>

            {/* Sibling & Scholarship Fee Calculator */}
            <div className="lg:col-span-7 bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between">
              <div className="p-5 sm:p-6 space-y-4">
                <div className="space-y-1 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <span className="uppercase tracking-wider">Fee Estimator</span>
                    <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {sortedClasses.length} Classes · Session {sessionLabel}
                    </span>
                  </div>
                  <h3
                    className="text-xl font-bold text-slate-950 dark:text-white leading-snug"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    Sibling &amp; Merit Fee Calculator
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1.5">
                      Select Class
                    </label>
                    <select
                      value={calcClassId}
                      onChange={(e) => setCalcClassId(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                    >
                      {sortedClasses.length === 0 ? (
                        <option value="">Standard Tuition</option>
                      ) : (
                        sortedClasses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} {c.section ? `(${c.section})` : ""}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1.5">
                      Children Studying
                    </label>
                    <select
                      value={calcSiblings}
                      onChange={(e) => setCalcSiblings(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                    >
                      <option value={1}>1 Child</option>
                      <option value={2}>2+ Siblings (10% OFF)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1.5">
                      Previous Exam %
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={calcMeritPct}
                      onChange={(e) => setCalcMeritPct(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                    />
                  </div>
                </div>

                {/* Clean 2-column option toggles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <label className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={calcUseBus}
                      onChange={(e) => setCalcUseBus(e.target.checked)}
                      className="w-4 h-4 accent-amber-500 shrink-0"
                    />
                    <span>Include School Bus</span>
                  </label>
                  <label className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 font-semibold text-slate-800 dark:text-slate-200 cursor-not-allowed">
                    <input
                      type="checkbox"
                      checked={true}
                      disabled
                      readOnly
                      className="w-4 h-4 accent-emerald-600 shrink-0 cursor-not-allowed"
                    />
                    <span>1st Month Tuition (Mandatory)</span>
                  </label>
                </div>
              </div>

              {/* Obsidian Cohesive Estimate Footer */}
              <div className="bg-[#070D19] text-white p-5 sm:px-6 space-y-3 border-t border-slate-800">
                <div className="grid grid-cols-3 gap-2 divide-x divide-white/10 text-center">
                  <div className="px-1">
                    <span className="text-[11px] text-slate-400 block">Standard</span>
                    <span className="text-sm sm:text-base font-bold font-mono tabular-nums text-white">
                      ₹{feeEstimate.baseMonthly}/mo
                    </span>
                  </div>
                  <div className="px-1">
                    <span className="text-[11px] text-slate-400 block">Concession</span>
                    <span className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-400">
                      -₹{feeEstimate.monthlySavings}/mo
                    </span>
                  </div>
                  <div className="px-1">
                    <span className="text-[11px] text-slate-400 block">Net Monthly</span>
                    <span className="text-base sm:text-lg font-black font-mono tabular-nums text-amber-400">
                      ₹{feeEstimate.netMonthly}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 text-[11px] space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-300">
                    <span>
                      Admission Package ({calcIncludeAdvanceTuition ? "Incl. 1st Mo Tuition" : "Excl. 1st Mo Tuition"}
                      {feeEstimate.admOfferSavings > 0 ? ` · ${feeEstimate.admOfferPct}% OFF` : ""})
                    </span>
                    <span className="font-mono tabular-nums flex items-center gap-2">
                      {feeEstimate.admOfferSavings > 0 && (
                        <span className="line-through text-slate-400">
                          ₹{feeEstimate.admOriginalFee.toLocaleString("en-IN")}
                        </span>
                      )}
                      <strong className="text-white text-xs">
                        ₹{feeEstimate.admFee.toLocaleString("en-IN")}
                      </strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-amber-300 font-semibold">
                    <span>2-Term Options (Pay Today)</span>
                    <span className="font-mono tabular-nums">
                      Seat ₹{feeEstimate.regPayNow.toLocaleString("en-IN")} · Half Plan ₹
                      {feeEstimate.halfPayNow.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Book a Guided Campus Tour & Counselling */}
          <div className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  {isCoaching ? "Free Demo Class & Counselling" : "Campus Visit & Counselling"}
                </p>
                <h3
                  className="text-xl sm:text-2xl font-bold text-slate-950 dark:text-white"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  {isCoaching ? "Book a Free Demo Class" : "Book a Guided Campus Tour"}
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isCoaching
                  ? "Meet our Director & attend a live demo batch session before enrolling."
                  : "Meet our Principal & inspect classrooms, labs, and transport routes."}
              </p>
            </div>

            <form
              onSubmit={(e) => handleInquirySubmit(e, true)}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs"
            >
              <input
                required
                type="text"
                placeholder="Parent Name *"
                value={inquiryParent}
                onChange={(e) => setInquiryParent(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
              />
              <input
                type="text"
                placeholder="Child Name"
                value={inquiryStudent}
                onChange={(e) => setInquiryStudent(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
              />
              <input
                required
                type="tel"
                placeholder="Mobile Number *"
                value={inquiryPhone}
                onChange={(e) => setInquiryPhone(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
              />
              <input
                type="date"
                value={inquiryVisitDate}
                onChange={(e) => setInquiryVisitDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
              />
              <select
                value={inquiryClass}
                onChange={(e) => setInquiryClass(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
              >
                {sortedClasses.length === 0 ? (
                  <option value="Class 1">Class 1</option>
                ) : (
                  sortedClasses.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} {c.section ? `(${c.section})` : ""}
                    </option>
                  ))
                )}
              </select>
              <input
                type="text"
                placeholder="Preferred Time (10:30 AM)"
                value={inquiryVisitTime}
                onChange={(e) => setInquiryVisitTime(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
              />
              <input
                type="text"
                placeholder="Notes / Bus Route Query"
                value={inquiryMessage}
                onChange={(e) => setInquiryMessage(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
              />
              <button
                type="submit"
                disabled={inquirySending}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-60"
              >
                <Calendar className="w-4 h-4 shrink-0" />
                <span>{inquirySending ? "Booking..." : isCoaching ? "Book Free Demo Class" : "Schedule Campus Visit"}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SECTION 5: REAL QR CODE DOCUMENT VERIFICATION */}
      {activeSection === "verify" && (
        <div className="max-w-3xl mx-auto px-4 py-8 sm:py-12 space-y-6">
          <div className="bg-white dark:bg-[#0B1324] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            {/* Obsidian Institutional Verification Header */}
            <div className="bg-[#070D19] text-white">
              <div className="h-1 w-full bg-gradient-to-r from-emerald-400 via-teal-400 to-amber-400" />
              <div className="p-5 sm:p-7 space-y-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                      Digital Document Registry · {school.name}
                    </p>
                    <h2
                      className="text-xl sm:text-2xl font-bold text-white leading-tight"
                      style={{ fontFamily: "'Playfair Display', Georgia, serif", textWrap: "balance" }}
                    >
                      Official Document Verification Portal
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      Verify authenticity of any Marksheet, Certificate, or Student ID Card via printed QR code or Roll / Serial Number.
                    </p>
                  </div>
                </div>

                {/* Clean 3-Column Document Type Switcher */}
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-white/10 rounded-xl border border-white/10">
                  {(["marksheet", "certificate", "idcard"] as const).map((t) => {
                    const active = verifyType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setVerifyType(t);
                          setVerifySearched(false);
                          setVerifyError(null);
                          setVerifiedResult(null);
                        }}
                        className={`min-h-[40px] px-2 rounded-lg text-xs font-bold whitespace-nowrap inline-flex items-center justify-center transition-colors cursor-pointer ${
                          active
                            ? "bg-amber-400 text-slate-950 shadow-xs"
                            : "text-slate-200 hover:bg-white/10"
                        }`}
                      >
                        {t === "marksheet" ? "Marksheet" : t === "certificate" ? "Certificate" : "Student ID"}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Single-Surface Verification Body (no nested card clutter) */}
            <div className="p-5 sm:p-7 space-y-6">
              {/* Method 01: QR Code Scan or Upload */}
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <QrCode className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white">
                      01. Instant QR Code Verification
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Scan the printed QR code directly with your camera or upload a photo of the document QR.
                    </p>
                  </div>
                </div>

                {/* Equal-Width Symmetrical 2-Button Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyError(null);
                      setIsQrScannerOpen(true);
                    }}
                    className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <Camera className="w-4 h-4 shrink-0" />
                    <span>Scan Document QR</span>
                  </button>
                  <input
                    type="file"
                    ref={qrFileInputRef}
                    accept="image/*"
                    className="hidden"
                    onChange={handleDocQrFileUpload}
                  />
                  <button
                    type="button"
                    disabled={qrFileScanning}
                    onClick={() => qrFileInputRef.current?.click()}
                    className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-60"
                  >
                    {qrFileScanning ? (
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-600 shrink-0" />
                    ) : (
                      <Upload className="w-4 h-4 text-indigo-600 dark:text-amber-400 shrink-0" />
                    )}
                    <span>{qrFileScanning ? "Scanning Image..." : "Upload QR Image"}</span>
                  </button>
                </div>
                <div id="website-doc-qr-file-helper" className="hidden" />
              </div>

              {/* Hairline Editorial Divider */}
              <div className="flex items-center gap-3 text-[11px] font-medium text-slate-400">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                <span className="whitespace-nowrap">Or verify manually</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>

              {/* Method 02: Manual Roll / Admission / Serial Lookup & Home Result Checker */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  {verifyType === "marksheet" ? "02. Home Exam Result Check (Roll No + DOB)" : "02. Manual Registry Search"}
                </h3>
                <form onSubmit={handleVerifySearch} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    required
                    value={verifySearchQuery}
                    onChange={(e) => setVerifySearchQuery(e.target.value)}
                    placeholder={
                      verifyType === "certificate"
                        ? "Certificate Serial No or Roll No..."
                        : "Roll No or Admission No..."
                    }
                    className={`${
                      verifyType === "marksheet" ? "sm:col-span-5" : "sm:col-span-8"
                    } w-full min-h-[46px] px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50`}
                  />
                  {verifyType === "marksheet" && (
                    <input
                      type="date"
                      value={verifyDob}
                      onChange={(e) => setVerifyDob(e.target.value)}
                      aria-label="Student Date of Birth"
                      title="Date of Birth (Janm Tithi)"
                      className="sm:col-span-4 w-full min-h-[46px] px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                    />
                  )}
                  <button
                    type="submit"
                    className={`${
                      verifyType === "marksheet" ? "sm:col-span-3" : "sm:col-span-4"
                    } w-full min-h-[46px] px-5 py-2.5 bg-[#070D19] dark:bg-amber-400 hover:bg-slate-800 dark:hover:bg-amber-300 text-white dark:text-slate-950 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors`}
                  >
                    <Search className="w-4 h-4 shrink-0" />
                    <span>{verifyType === "marksheet" ? "Check Result" : "Verify Record"}</span>
                  </button>
                </form>
              </div>
            </div>
          </div>

          {verifyError && (
            <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700 p-4 rounded-xl text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{verifyError}</span>
            </div>
          )}

          {verifySearched && !verifyError && !verifiedResult && (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-4 rounded-xl text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                No matching student or certificate record found in {school.name} registry for "{verifySearchQuery}".
              </span>
            </div>
          )}

          {verifiedResult && (
            <div className={`bg-white dark:bg-[#0B1324] rounded-2xl border-2 overflow-hidden ${verifiedResult.feeBlocked ? "border-amber-500" : "border-emerald-500"}`}>
              <div className={`px-5 sm:px-6 py-4 border-b flex flex-wrap items-center justify-between gap-2 ${
                verifiedResult.feeBlocked
                  ? "bg-amber-50/70 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900"
                  : "bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900"
              }`}>
                <div className={`flex items-center gap-2 font-bold text-sm ${
                  verifiedResult.feeBlocked ? "text-amber-800 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-300"
                }`}>
                  {verifiedResult.feeBlocked ? <Lock className="w-5 h-5 shrink-0" /> : <CheckCircle2 className="w-5 h-5 shrink-0" />}
                  <span>
                    {verifiedResult.feeBlocked
                      ? "Fee Dues Pending — Result On Hold"
                      : verifiedResult.qrVerified
                      ? "Verified Authentic via Document QR Code"
                      : "Verified Authentic Record"}
                  </span>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {verifiedResult.date}
                </span>
              </div>
              <dl className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <dt className="text-slate-500 dark:text-slate-400">Student Name</dt>
                  <dd className="font-bold text-sm text-slate-950 dark:text-white mt-0.5">{verifiedResult.student}</dd>
                </div>
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <dt className="text-slate-500 dark:text-slate-400">Roll / Serial No</dt>
                  <dd className="font-bold font-mono text-sm text-indigo-600 dark:text-amber-400 tabular-nums mt-0.5">
                    {verifiedResult.roll}
                  </dd>
                </div>
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <dt className="text-slate-500 dark:text-slate-400">Class</dt>
                  <dd className="font-bold text-slate-900 dark:text-white mt-0.5">{verifiedResult.class}</dd>
                </div>
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <dt className="text-slate-500 dark:text-slate-400">Status</dt>
                  <dd className={`font-bold mt-0.5 ${verifiedResult.feeBlocked ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                    {verifiedResult.status}
                  </dd>
                </div>
                {verifiedResult.regNo && verifiedResult.regNo !== "—" && (
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Admission / Reg No</dt>
                    <dd className="font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {verifiedResult.regNo}
                    </dd>
                  </div>
                )}
                {verifiedResult.total && (
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Summary</dt>
                    <dd className="font-bold text-slate-900 dark:text-white mt-0.5">{verifiedResult.total}</dd>
                  </div>
                )}
              </dl>

              {verifiedResult.feeBlocked && (
                <div className="px-5 sm:px-6 pb-5">
                  <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3">
                    <span>
                      School niyam ke anusar ₹{Number(verifiedResult.pendingDues || 0).toLocaleString("en-IN")} fee jama hone ke baad complete marksheet unlock hogi.
                    </span>
                    {onSwitchToPortal && (
                      <button
                        type="button"
                        onClick={onSwitchToPortal}
                        className="px-3.5 py-2 rounded-lg bg-amber-400 text-slate-950 font-black text-xs cursor-pointer"
                      >
                        Student Portal Kholein
                      </button>
                    )}
                  </div>
                </div>
              )}

              {!verifiedResult.feeBlocked && Array.isArray(verifiedResult.subjectRows) && verifiedResult.subjectRows.length > 0 && (
                <div className="px-5 sm:px-6 pb-5">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Subject-Wise Marks Breakdown
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                        <tr>
                          <th className="p-2.5">Exam</th>
                          <th className="p-2.5">Subject</th>
                          <th className="p-2.5 text-center">Marks</th>
                          <th className="p-2.5 text-center">%</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {verifiedResult.subjectRows.map((row: any, rIdx: number) => {
                          const rowPct = row.maxMarks > 0 ? Math.round((row.obtained / row.maxMarks) * 100) : 0;
                          return (
                            <tr key={`${row.examName}-${row.subjectName}-${rIdx}`}>
                              <td className="p-2.5 font-medium text-slate-600 dark:text-slate-300">{row.examName}</td>
                              <td className="p-2.5 font-bold text-slate-900 dark:text-white">{row.subjectName}</td>
                              <td className="p-2.5 text-center font-mono font-bold tabular-nums">
                                {row.absent ? "AB" : `${row.obtained} / ${row.maxMarks}`}
                              </td>
                              <td className="p-2.5 text-center font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                                {row.absent ? "—" : `${rowPct}%`}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {onOpenVerification && !verifiedResult.feeBlocked && (
                <div className="px-5 sm:px-6 pb-5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onOpenVerification(verifiedResult.type, JSON.stringify(verifiedResult))}
                    className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 bg-[#070D19] dark:bg-amber-400 hover:bg-slate-800 dark:hover:bg-amber-300 text-white dark:text-slate-950 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Full Record</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 6: CONTACT & GENERAL ENQUIRY */}
      {activeSection === "contact" && (
        <div className="max-w-6xl mx-auto px-4 py-8 sm:py-10 space-y-6 sm:space-y-8">
          {/* Obsidian Institutional Contact Masthead */}
          <section className="relative overflow-hidden bg-[#070D19] text-white rounded-2xl border border-slate-800 shadow-lg">
            <div className="h-1 w-full bg-gradient-to-r from-amber-400 via-amber-300 to-emerald-400" />
            <div className="p-5 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-semibold text-amber-400">
                  Admissions &amp; Parent Support · {school.name}
                </p>
                <h2
                  className="text-2xl sm:text-3xl font-bold text-white leading-tight tracking-tight"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif", textWrap: "balance" }}
                >
                  Contact Admissions Office
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Reach out for admissions, fee structure queries, transport route availability, or campus appointments.
                </p>
              </div>

              {/* Symmetrical Direct Support Buttons Grid */}
              <div
                className={`grid gap-2.5 w-full lg:w-auto shrink-0 ${
                  cleanPhoneDigits.length >= 10 && websiteCfg.googleMapsUrl
                    ? "grid-cols-1 sm:grid-cols-3 lg:min-w-[460px]"
                    : cleanPhoneDigits.length >= 10 || websiteCfg.googleMapsUrl
                    ? "grid-cols-2 lg:min-w-[340px]"
                    : "grid-cols-1 lg:min-w-[200px]"
                }`}
              >
                {cleanPhoneDigits.length >= 10 && (
                  <button
                    type="button"
                    onClick={() =>
                      safeOpenExternalUrl(
                        `https://wa.me/91${cleanPhoneDigits.slice(-10)}?text=${encodeURIComponent(
                          `Hello ${school.name}, I would like admission & fee details for session ${sessionLabel}.`
                        )}`
                      )
                    }
                    className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>WhatsApp Desk</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsNstaChatOpen(true)}
                  className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  <span>NSTA Messenger</span>
                </button>
                {websiteCfg.googleMapsUrl && (
                  <button
                    type="button"
                    onClick={() => safeOpenExternalUrl(websiteCfg.googleMapsUrl!)}
                    className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <MapPin className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>Campus Map</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* 12-Column Balanced Contact Directory + Enquiry Form */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Structured Campus Directory + 2x2 Official Social Grid */}
            <div className="lg:col-span-5 space-y-6">
              {/* Campus Details Card */}
              <div className="bg-white dark:bg-[#0B1324] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Campus Directory
                  </p>
                  <h3 className="text-base font-bold text-slate-950 dark:text-white mt-0.5">
                    Office Details &amp; Helpline
                  </h3>
                </div>
                <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {school.address && (
                    <div className="px-5 py-3.5 flex items-start gap-3">
                      <MapPin className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <dt className="text-[11px] text-slate-500 dark:text-slate-400">Campus Address</dt>
                        <dd className="font-semibold text-slate-900 dark:text-white mt-0.5 leading-relaxed">
                          {school.address}
                        </dd>
                      </div>
                    </div>
                  )}
                  {school.phone && (
                    <div className="px-5 py-3.5 flex items-start gap-3">
                      <Phone className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <dt className="text-[11px] text-slate-500 dark:text-slate-400">Admission Helpline</dt>
                        <dd className="font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                          {school.phone}
                        </dd>
                      </div>
                    </div>
                  )}
                  {school.email && (
                    <div className="px-5 py-3.5 flex items-start gap-3">
                      <Mail className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <dt className="text-[11px] text-slate-500 dark:text-slate-400">Official Email</dt>
                        <dd className="font-semibold text-slate-900 dark:text-white mt-0.5 break-all">
                          {school.email}
                        </dd>
                      </div>
                    </div>
                  )}
                  {websiteCfg.officeHours && (
                    <div className="px-5 py-3.5 flex items-start gap-3">
                      <Clock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <dt className="text-[11px] text-slate-500 dark:text-slate-400">Office Hours</dt>
                        <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">
                          {websiteCfg.officeHours}
                        </dd>
                      </div>
                    </div>
                  )}
                </dl>
              </div>

              {/* Official Social Channels — Strict Symmetrical 2x2 Grid */}
              <div className="bg-white dark:bg-[#0B1324] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3.5">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Official Pages &amp; Community
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Follow campus announcements, photos, and parent updates.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {socialChannels.map((ch) => {
                    const isActive = Boolean(ch.url);
                    if (isActive) {
                      return (
                        <a
                          key={ch.key}
                          href={ch.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Open ${ch.label}`}
                          className={`w-full min-h-[48px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl border bg-slate-50/60 dark:bg-slate-950/60 hover:bg-white dark:hover:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white transition hover:shadow-xs ${ch.activeBorder}`}
                        >
                          <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${ch.activeIconBg}`}>
                            {renderSocialPlatformIcon(ch.key, "w-4 h-4")}
                          </span>
                          <span className="truncate">{ch.label}</span>
                        </a>
                      );
                    }
                    return (
                      <span
                        key={ch.key}
                        aria-disabled="true"
                        title={`${ch.label} link not added yet`}
                        className="w-full min-h-[48px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-xs font-semibold text-slate-400 opacity-60 select-none"
                      >
                        <span className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-400 flex items-center justify-center shrink-0">
                          {renderSocialPlatformIcon(ch.key, "w-4 h-4")}
                        </span>
                        <span className="truncate">{ch.label}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Clean Admission Enquiry Form */}
            <div className="lg:col-span-7 bg-white dark:bg-[#0B1324] p-5 sm:p-7 rounded-2xl border border-slate-200 dark:border-slate-800">
              {inquirySent ? (
                <div className="text-center py-10 space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <h4
                    className="font-bold text-xl text-slate-950 dark:text-white"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    Enquiry Received
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    Our admissions desk has logged your enquiry and will connect with you shortly.
                  </p>
                  <button
                    type="button"
                    onClick={() => setInquirySent(false)}
                    className="mt-2 min-h-[42px] px-5 py-2.5 bg-[#070D19] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold rounded-xl cursor-pointer transition-colors"
                  >
                    Send Another Enquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => handleInquirySubmit(e, false)} className="space-y-4 text-xs">
                  <div className="space-y-1 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      Direct Enquiry Form
                    </p>
                    <h3
                      className="text-xl sm:text-2xl font-bold text-slate-950 dark:text-white"
                      style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                    >
                      Send Admission Enquiry
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Share your details and our admissions office will call you back with complete fee &amp; seat details.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1.5">
                        Parent Name *
                      </label>
                      <input
                        required
                        type="text"
                        placeholder="Enter parent full name"
                        value={inquiryParent}
                        onChange={(e) => setInquiryParent(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1.5">
                        Student Name
                      </label>
                      <input
                        type="text"
                        placeholder="Enter child name"
                        value={inquiryStudent}
                        onChange={(e) => setInquiryStudent(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1.5">
                        Phone Number *
                      </label>
                      <input
                        required
                        type="tel"
                        placeholder="10-digit mobile number"
                        value={inquiryPhone}
                        onChange={(e) => setInquiryPhone(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1.5">
                        Class Seeking
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Nursery, Class 1, Class 6"
                        value={inquiryClass}
                        onChange={(e) => setInquiryClass(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1.5">
                      Your Query
                    </label>
                    <textarea
                      rows={4}
                      placeholder="Ask about admissions, fees, scholarship, or bus route..."
                      value={inquiryMessage}
                      onChange={(e) => setInquiryMessage(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={inquirySending}
                    className="w-full min-h-[46px] py-3 bg-[#070D19] dark:bg-amber-400 hover:bg-slate-800 dark:hover:bg-amber-300 text-white dark:text-slate-950 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>{inquirySending ? "Sending Enquiry..." : "Submit Admission Enquiry"}</span>
                  </button>
                </form>
              )}
            </div>
          </div>

          <SchoolOfficialAppSection
            school={school}
            logoUrl={savedLogo}
            hasValidLogo={hasValidLogo}
            bannerColor={bannerColor}
            id="contact-school-app"
          />
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          ABOUT PAGE — INSTITUTIONAL OVERVIEW + PARENT ACCOUNT & LINKED STUDENTS
      ═════════════════════════════════════════════════════════════════════════ */}
      {activeSection === "about" && (
        <div className="max-w-6xl mx-auto px-4 py-8 sm:py-12 space-y-8">
          {/* Institutional About Banner */}
          <section
            className="rounded-3xl p-6 sm:p-8 border border-white/10 text-white shadow-lg"
            style={{
              background: isObsidianWebsite
                ? "linear-gradient(135deg, #111827 0%, #09090B 100%)"
                : `linear-gradient(135deg, ${webTheme.primaryColor} 0%, ${darkenHex(webTheme.primaryColor, 0.45)} 100%)`,
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-start gap-4 min-w-0">
                {hasValidLogo && savedLogo ? (
                  <img
                    src={savedLogo}
                    alt={school.name}
                    className="w-16 h-16 rounded-2xl object-contain bg-white p-1.5 shadow-md shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center text-xl font-black shrink-0">
                    {school.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    About School · Session {currentSessionLabel}
                  </p>
                  <h2
                    className="text-2xl sm:text-3xl font-bold tracking-tight mt-0.5"
                    style={{ fontFamily: webFonts.display }}
                  >
                    {school.name}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/80 mt-1.5 max-w-2xl leading-relaxed">
                    {aboutSchoolText}
                  </p>
                </div>
              </div>

              {isAuthenticated && onSwitchToPortal && (
                <button
                  type="button"
                  onClick={onSwitchToPortal}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition shrink-0 shadow-sm"
                >
                  <LayoutDashboard className="w-4 h-4 shrink-0" />
                  <span>{portalButtonLabel}</span>
                </button>
              )}
            </div>
          </section>

          {/* Parent / Account Management & Linked Students Card */}
          <section className="bg-white dark:bg-[#0B1324] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white leading-tight">
                    Parent Account &amp; Linked Students
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {isAuthenticated
                      ? "अपनी ID से जुड़े छात्रों को मैनेज / हटाएं या अकाउंट से लॉगआउट करें"
                      : "अभिभावक / छात्र अपने अकाउंट से लॉगिन करके बच्चे की जानकारी देख सकते हैं"}
                  </p>
                </div>
              </div>

              {isAuthenticated && onLogout ? (
                confirmWebsiteLogout ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmWebsiteLogout(false);
                        onLogout();
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition shadow-xs"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Confirm Logout</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmWebsiteLogout(false)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmWebsiteLogout(true)}
                    className="min-h-[40px] px-4 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition shrink-0"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Logout</span>
                  </button>
                )
              ) : (
                onOpenAccount && (
                  <button
                    type="button"
                    onClick={onOpenAccount}
                    className="min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-amber-400 hover:bg-slate-800 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition shrink-0"
                  >
                    <UserIcon className="w-4 h-4" />
                    <span>Login / Account</span>
                  </button>
                )
              )}
            </div>

            {isAuthenticated ? (
              <div className="p-5 sm:p-6 space-y-5">
                {/* Logged-In Account Strip */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Logged-In Account
                    </p>
                    <p className="text-sm font-bold text-slate-950 dark:text-white truncate mt-0.5">
                      {currentUser?.name || "Parent / Student Account"}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {currentUser?.email || currentUser?.phone || currentUser?.mobile || `ID: ${resolvedUserUid}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {onSwitchToPortal && (
                      <button
                        type="button"
                        onClick={onSwitchToPortal}
                        className="min-h-[38px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <LayoutDashboard className="w-3.5 h-3.5" />
                        <span>{portalButtonLabel}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Linked Students List with Remove Controls */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      आपकी ID से जुड़े छात्र (Linked Students: {websiteLinkedStudents.length})
                    </h4>
                    {loadingWebsiteLinked && (
                      <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Syncing...
                      </span>
                    )}
                  </div>

                  {websiteLinkedStudents.length === 0 ? (
                    <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        अभी आपकी ID से कोई छात्र जुड़ा नहीं है।
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Student Portal खोलकर QR Code स्कैन करें और अपने बच्चे को आसानी से जोड़ें।
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {websiteLinkedStudents.map((st: any) => {
                        const stKey = getWebsiteStudentLinkKey(st);
                        const isConfirming = confirmWebsiteRemoveKey === stKey;
                        const isRemoving = removingStudentKey === stKey;
                        const clsLabel = st.className
                          ? /^(Nursery|LKG|UKG|Class)/i.test(String(st.className))
                            ? st.className
                            : `Class ${st.className}`
                          : st.classId || "Student";
                        const initials = String(st.name || "S")
                          .split(" ")
                          .map((w: string) => w[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase();

                        return (
                          <div
                            key={stKey}
                            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0">
                                {initials}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white truncate">
                                  {st.name || "Student"}
                                </p>
                                <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                                  {clsLabel}
                                  {st.rollNo ? ` · Roll #${st.rollNo}` : ""}
                                  {st.admissionNo ? ` · ID: ${st.admissionNo}` : ""}
                                </p>
                                {st.schoolName && (
                                  <p className="text-[10px] text-slate-500 truncate mt-0.5">
                                    {st.schoolName}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isConfirming ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isRemoving}
                                    onClick={() => void handleRemoveStudentFromWebsite(stKey)}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer transition"
                                  >
                                    {isRemoving ? "..." : "हाँ, हटाएं"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isRemoving}
                                    onClick={() => setConfirmWebsiteRemoveKey(null)}
                                    className="px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer transition"
                                  >
                                    रद्द
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isRemoving}
                                  onClick={() => setConfirmWebsiteRemoveKey(stKey)}
                                  title="अपनी ID से इस छात्र को हटाएं"
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Remove</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-5 sm:p-6 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                लॉगिन करने के बाद आप इसी About पेज से अपने अकाउंट से जुड़े छात्रों को देख सकते हैं, किसी भी छात्र को अपनी ID से हटा सकते हैं और सुरक्षित लॉगआउट कर सकते हैं।
              </div>
            )}
          </section>

          {/* School Institutional Details Grid */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-[#0B1324] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Institutional Information
              </p>
              <h3 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                Campus &amp; Registration Details
              </h3>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {regNo && (
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Registration No.</dt>
                    <dd className="font-mono font-bold text-slate-900 dark:text-white">{regNo}</dd>
                  </div>
                )}
                {school.affiliation && (
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Affiliation / Board</dt>
                    <dd className="font-bold text-slate-900 dark:text-white text-right">{school.affiliation}</dd>
                  </div>
                )}
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Academic Session</dt>
                  <dd className="font-bold text-emerald-700 dark:text-emerald-400">{currentSessionLabel}</dd>
                </div>
                {school.address && (
                  <div className="py-2.5 flex items-start justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400 shrink-0">Campus Address</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white text-right">{school.address}</dd>
                  </div>
                )}
                {school.phone && (
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Helpline</dt>
                    <dd className="font-mono font-bold text-slate-900 dark:text-white">{school.phone}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="bg-white dark:bg-[#0B1324] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-3 flex flex-col justify-between">
              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Leadership &amp; Vision
                </p>
                <h3 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                  {school.principalName ? `Principal: ${school.principalName}` : "Message from the School"}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {websiteCfg.principalMessage || aboutSchoolText}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigateSection("campus")}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold cursor-pointer transition"
                >
                  Campus &amp; Fees
                </button>
                <button
                  type="button"
                  onClick={() => navigateSection("contact")}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold cursor-pointer transition"
                >
                  Contact Office
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* MEMORY LIGHTBOX PREVIEW MODAL */}
      {activeMemoryPreview && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-3xl w-full overflow-hidden text-white">
            <div className="relative aspect-video bg-black flex items-center justify-center">
              {activeMemoryPreview.videoUrl ? (
                /(youtube\.com|youtu\.be|vimeo\.com|drive\.google\.com)/i.test(String(activeMemoryPreview.videoUrl)) ? (
                  <iframe
                    src={String(activeMemoryPreview.videoUrl).replace("watch?v=", "embed/")}
                    title={activeMemoryPreview.title}
                    className="w-full h-full border-0"
                    allowFullScreen
                  />
                ) : (
                  <video
                    src={resolveTelegramUrl(String(activeMemoryPreview.videoUrl))}
                    controls
                    playsInline
                    className="w-full h-full object-contain"
                  />
                )
              ) : (
                <img
                  src={failedMediaMap[`lightbox_${activeMemoryPreview.id}`] ? campusHeroImg : resolveTelegramUrl(activeMemoryPreview.imageUrl || campusHeroImg)}
                  alt={activeMemoryPreview.title}
                  referrerPolicy="no-referrer"
                  onError={() => markMediaFailed(`lightbox_${activeMemoryPreview.id}`)}
                  className="w-full h-full object-contain"
                />
              )}
              <button
                type="button"
                onClick={() => setActiveMemoryPreview(null)}
                className="absolute top-3 right-3 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-1">
              <div className="text-xs text-amber-400 font-semibold">
                {activeMemoryPreview.category} {activeMemoryPreview.date ? `· ${activeMemoryPreview.date}` : ""}
              </div>
              <h4 className="text-base font-bold">{activeMemoryPreview.title}</h4>
              {activeMemoryPreview.description && (
                <p className="text-xs text-slate-300">{activeMemoryPreview.description}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* LIVE CAMERA QR SCANNER MODAL FOR DOCUMENT VERIFICATION */}
      {isQrScannerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsQrScannerOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 text-white shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 bg-[#070D19] border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white leading-tight">Scan Document QR Code</h4>
                  <p className="text-[11px] text-slate-400">Marksheet · Certificate · Student ID Card</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsQrScannerOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                aria-label="Close QR scanner"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>

            <div className="p-4 flex flex-col items-center space-y-3">
              <div className="relative w-full max-w-[270px] h-[270px] bg-slate-950 rounded-2xl overflow-hidden border-2 border-emerald-500/50 flex items-center justify-center">
                <div id="website-doc-qr-reader" className="w-full h-full" />
                {qrIsScanning && !qrCameraError && (
                  <div className="pointer-events-none absolute inset-x-4 top-1/2 -translate-y-1/2 h-0.5 bg-emerald-400 shadow-[0_0_10px_#34d399]" />
                )}
                {qrCameraError && (
                  <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-4 text-center space-y-3">
                    <AlertCircle className="w-8 h-8 text-amber-400" />
                    <p className="text-xs text-slate-300 leading-relaxed">{qrCameraError}</p>
                    <button
                      type="button"
                      onClick={() => void startDocQrScanner()}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry Camera</span>
                    </button>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-400 text-center">
                Hold the printed QR code steadily inside the frame
              </p>

              <button
                type="button"
                onClick={() => qrFileInputRef.current?.click()}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-emerald-400" />
                <span>Upload QR Photo from Gallery</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NSTA MESSENGER DIRECT TO SCHOOL ADMIN MODAL (CONTACT ADMISSIONS OFFICE) */}
      {isNstaChatOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-[#0B1324] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
            {/* Modal Header */}
            <div className="bg-[#070D19] text-white px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-white truncate">NSTA Messenger · School Admin</h4>
                  <p className="text-[11px] text-slate-400 truncate">
                    Direct Admissions Desk · {school.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsNstaChatOpen(false)}
                className="min-w-[40px] min-h-[40px] rounded-lg hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                title="Close NSTA Messenger"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!nstaVisitorReady ? (
              <form onSubmit={handleStartNstaVisitorSession} className="p-5 space-y-3 text-xs">
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Enter your name and mobile number to send a direct NSTA Messenger chat message to the School Admin.
                </p>
                <div>
                  <label className="block text-slate-500 font-semibold mb-1">Parent / Visitor Name *</label>
                  <input
                    required
                    type="text"
                    placeholder="e.g. Rajesh Kumar"
                    value={nstaVisitorName}
                    onChange={(e) => setNstaVisitorName(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-semibold mb-1">Mobile Number *</label>
                  <input
                    required
                    type="tel"
                    placeholder="10-digit mobile number"
                    value={nstaVisitorPhone}
                    onChange={(e) => setNstaVisitorPhone(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-semibold mb-1">Class Seeking (Optional)</label>
                  <select
                    value={nstaVisitorClass}
                    onChange={(e) => setNstaVisitorClass(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {sortedClasses.length === 0 ? (
                      <option value="Admission Inquiry">Admission Inquiry</option>
                    ) : (
                      sortedClasses.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name} {c.section ? `(${c.section})` : ""}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[44px] py-2.5 rounded-lg bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Start Chat with School Admin</span>
                </button>
              </form>
            ) : (
              <>
                <div className="px-4 py-2 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-600 dark:text-slate-300 truncate">
                    Chatting as <strong className="text-slate-900 dark:text-white">{nstaVisitorName}</strong> · {nstaVisitorPhone}
                  </span>
                  <button
                    type="button"
                    onClick={() => setNstaVisitorReady(false)}
                    className="text-indigo-600 dark:text-amber-400 font-bold hover:underline cursor-pointer shrink-0"
                  >
                    Edit Info
                  </button>
                </div>

                {/* Live Chat Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[240px] max-h-[360px] bg-slate-50 dark:bg-slate-950">
                  {nstaChatMessages.length === 0 ? (
                    <div className="text-center py-8 space-y-1.5">
                      <MessageSquare className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Send your message directly to the School Admin
                      </p>
                      <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                        Messages sent here go straight to the School Admin's NSTA Messenger School Desk &amp; Admissions Inbox.
                      </p>
                    </div>
                  ) : (
                    nstaChatMessages.map((msg) => {
                      const isVisitor = msg.senderId === nstaVisitorId || msg.senderRole !== "ADMIN";
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col max-w-[85%] ${isVisitor ? "ml-auto items-end" : "mr-auto items-start"}`}
                        >
                          <span className="text-[10px] text-slate-500 mb-0.5 px-1">
                            {isVisitor ? "You" : `${msg.senderName || "School Admin"}`}
                          </span>
                          <div
                            className={`px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                              isVisitor
                                ? "bg-slate-900 dark:bg-indigo-600 text-white rounded-tr-xs"
                                : "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-tl-xs"
                            }`}
                          >
                            <p className="whitespace-pre-wrap">{msg.text}</p>
                            <p className={`text-[10px] mt-1 text-right ${isVisitor ? "text-slate-300" : "text-slate-400"}`}>
                              {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Message Composer */}
                <form
                  onSubmit={handleSendNstaVisitorMessage}
                  className="p-3 bg-white dark:bg-[#0B1324] border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
                >
                  <input
                    type="text"
                    required
                    value={nstaChatInput}
                    onChange={(e) => setNstaChatInput(e.target.value)}
                    placeholder="Write your message to School Admin..."
                    className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={nstaChatSending || !nstaChatInput.trim()}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{nstaChatSending ? "Sending..." : "Send"}</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* Quiet Institutional Footer */}
      <footer
        className="py-8 px-4 border-t border-white/10 text-xs"
        style={{
          backgroundColor: isObsidianWebsite ? "#09090B" : darkenHex(webTheme.primaryColor, 0.56),
          color: "#CBD5E1",
        }}
      >
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left">
            <p className="font-bold text-white" style={{ fontFamily: webFonts.display }}>{school.name}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {school.address || "Official Institutional Web Portal"}
              {regNo ? ` · Reg. No: ${regNo}` : ""}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {socialChannels.map((ch) =>
              ch.url ? (
                <a
                  key={ch.key}
                  href={ch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${ch.label} — ${ch.actionLabel}`}
                  aria-label={ch.label}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-transform hover:scale-105 ${ch.activeIconBg}`}
                >
                  {renderSocialPlatformIcon(ch.key, "w-4 h-4")}
                </a>
              ) : (
                <span
                  key={ch.key}
                  aria-disabled="true"
                  title={`${ch.label} (Link not added yet)`}
                  className="w-9 h-9 rounded-xl bg-slate-800/80 border border-slate-700/80 text-slate-500 flex items-center justify-center opacity-50 select-none"
                >
                  {renderSocialPlatformIcon(ch.key, "w-4 h-4")}
                </span>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5">
            <button
              type="button"
              onClick={() => navigateSection("about")}
              className="hover:text-white cursor-pointer transition-colors"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => navigateSection("campus")}
              className="hover:text-white cursor-pointer transition-colors"
            >
              Campus &amp; Fees
            </button>
            <button
              type="button"
              onClick={() => navigateSection("admissions")}
              className="hover:text-white cursor-pointer transition-colors"
            >
              Admissions {sessionLabel}
            </button>
            <button
              type="button"
              onClick={() => navigateSection("verify")}
              className="hover:text-white cursor-pointer transition-colors"
            >
              Verify Documents
            </button>
            {botAppDownloadInfo.available && (
              <a
                href={getSchoolNativeSafeApkHref(
                  school,
                  botAppDownloadInfo.url || getSchoolDirectApkDownloadPath(school),
                  botAppDownloadInfo.isExternal
                )}
                download={
                  botAppDownloadInfo.isExternal || isAndroidNativeWebView()
                    ? undefined
                    : botAppDownloadInfo.fileName || buildSchoolApkFileName(school.name, websiteCfg.customApkFileName)
                }
                onClick={(e) => {
                  const targetUrl = botAppDownloadInfo.url || getSchoolDirectApkDownloadPath(school);
                  if (botAppDownloadInfo.isExternal) {
                    e.preventDefault();
                    safeOpenExternalUrl(targetUrl);
                    return;
                  }
                  const apkName =
                    botAppDownloadInfo.fileName || buildSchoolApkFileName(school.name, websiteCfg.customApkFileName);
                  if (isAndroidNativeWebView()) {
                    e.preventDefault();
                    triggerAndroidApkDownloadHandoff(targetUrl, school);
                    toast.success(
                      `Chrome me ${apkName} download start ho raha hai — Phone ke Downloads / Files folder me save hoga`
                    );
                    return;
                  }
                  toast.success(`Downloading ${apkName} — Phone ke Downloads folder me dikhega`);
                }}
                className="text-emerald-400 hover:text-emerald-300 font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{botAppDownloadInfo.isExternal ? "Download App" : "Download App (.APK)"}</span>
              </a>
            )}
            {isAuthenticated && onSwitchToPortal ? (
              <>
                <button
                  type="button"
                  onClick={onSwitchToPortal}
                  className="text-amber-400 hover:text-amber-300 font-bold cursor-pointer"
                >
                  {portalButtonLabel}
                </button>
                {onLogout && (
                  <button
                    type="button"
                    onClick={() => navigateSection("about")}
                    className="text-rose-400 hover:text-rose-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Logout</span>
                  </button>
                )}
              </>
            ) : (
              onOpenAccount && (
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="text-amber-400 hover:text-amber-300 font-bold cursor-pointer"
                >
                  {websiteOnlyMode ? "Staff / Desktop Login" : "Login / Create Account"}
                </button>
              )
            )}
          </div>
        </div>
      </footer>

      {isEntranceTestOpen && showEntranceExamOnSite && (
        <Suspense fallback={null}>
          <EntranceTestModal
            isOpen={true}
            onClose={() => setIsEntranceTestOpen(false)}
            school={school}
            onProceedToAdmission={() => {
              setIsEntranceTestOpen(false);
              if (onOpenAdmission) {
                onOpenAdmission();
              } else {
                navigateSection("admissions");
              }
            }}
          />
        </Suspense>
      )}

      {isBoardPracticeOpen && (
        <Suspense fallback={null}>
          <BoardPracticeModal
            isOpen={true}
            onClose={() => setIsBoardPracticeOpen(false)}
            school={school}
            initialClassLevel={10}
            onOpenAdmission={() => {
              setIsBoardPracticeOpen(false);
              if (onOpenAdmission) {
                onOpenAdmission();
              } else {
                navigateSection("admissions");
              }
            }}
            onViewFees={() => {
              setIsBoardPracticeOpen(false);
              navigateSection("campus");
            }}
          />
        </Suspense>
      )}

      {teacherShowcaseState.isOpen && (
        <Suspense fallback={null}>
          <TeacherParticleRevealModal
            isOpen={true}
            onClose={() => setTeacherShowcaseState((s) => ({ ...s, isOpen: false }))}
            schoolName={school?.name || "School Faculty"}
            teachers={visibleTeachers.map((t) => ({
              id: t.id,
              name: t.name,
              subtitle: t.designation || t.qualification || "Subject Faculty",
              experience: t.experience,
              photoUrl: t.photoUrl,
            }))}
            initialTeacherId={teacherShowcaseState.teacherId}
            autoPlayAll={teacherShowcaseState.autoPlayAll}
          />
        </Suspense>
      )}
    </div>
  );
};
