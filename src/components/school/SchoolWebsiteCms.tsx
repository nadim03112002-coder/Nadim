import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  ChevronLeft,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Video,
  Copy,
  Check,
  Crown,
  Lock,
  Code2,
  Calculator,
  X,
  Megaphone,
  Wand2,
  ExternalLink,
  Percent,
  Tag,
  ArrowLeft,
  ArrowRight,
  Images,
  Smartphone,
  Download,
  RefreshCw,
  Palette,
  Building2,
  RotateCcw,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import { authFetch } from "../../utils/authFetch";
import { LoadingVideoPreview } from "./LoadingVideoPreview";
import { SchoolThemeStudioModal } from "./SchoolThemeStudioModal";
import { TeacherParticleRevealModal } from "./ParticleRevealStage";
import { resolveWebsiteTheme } from "../../utils/schoolThemeEngine";
const campusHeroImg = "/images/school_campus_hero_1794756374517.jpg";
const smartLabImg = "/images/smart_classroom_lab_1794756374079.jpg";
const sportsArenaImg = "/images/school_sports_arena_1794756373791.jpg";
import {
  hasCustomWebsiteCmsAccess,
  isSchoolUltraPlan,
  sortSchoolClasses,
  type AdmissionOfferConfig,
  type AdmissionOfferImage,
  type School,
  type SchoolClass,
  type SchoolGalleryItem,
  type SchoolSession,
  type SchoolTeacher,
  type SchoolWebsiteConfig,
  type SchoolWebsiteFacilityItem,
  type SchoolWebsiteHighlight,
} from "../../school-types";
import {
  deleteSchoolGalleryItem,
  getClasses,
  getLocalClasses,
  getSchoolGallery,
  getSessions,
  saveSchoolGalleryItem,
  updateSchool,
  updateTeacher,
} from "../../school-firebase";
import { compressImageFileToDataUrl } from "../../utils/imageCompression";
import { computeClassAdmissionOfferBreakdown } from "../../utils/admissionOfferUtils";
import {
  DEFAULT_GLOBAL_DEVELOPER,
  saveGlobalDeveloperConfig,
  subscribeToGlobalDeveloperConfig,
  type GlobalWebsiteDeveloperConfig,
} from "../../utils/globalDeveloperConfig";
import {
  buildDefaultSchoolTickerItems,
  parseCustomTickerItems,
  stripEmailFromTickerText,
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
  TELEGRAM_MAX_FILE_SIZE_BYTES,
  resolveTelegramUrl,
  uploadToTelegramStorage,
  uploadVideoToTelegram,
} from "../../services/telegramStorageService";
import {
  appendOpenInChromeParam,
  buildSchoolApkFileName,
  getSchoolApkAbsoluteUrl,
  isAndroidNativeWebView,
  isLegacyTwaApkUrl,
  normalizeGuidePdfUrls,
  prepareSchoolLogoPayloadForApk,
  processSchoolApkLogoUpload,
  sanitizeAndroidPackageSlug,
} from "../../utils/schoolApkUtils";
import { cleanLogoUrl, getSavedSchoolLogo, isAppLogo } from "../../utils/schoolLogoUtils";
import { setSchoolLogoSync } from "../../utils/schoolIndexedDb";
import { persistActiveSchoolBrand } from "../../utils/activeSchoolBrand";
import {
  cacheLoadingVideo,
  clearCachedLoadingVideo,
  probeVideoPlayability,
  syncNativeBootBrandingPayload,
} from "../../utils/loadingVideoCache";
import { loadSchoolSubcollection } from "../../utils/schoolCloudSync";

interface Props {
  school: School;
  teachers: SchoolTeacher[];
  isSuperAdmin?: boolean;
  onSchoolUpdated?: (updated: School) => void;
  onTeacherUpdated?: (teacherId: string, patch: Partial<SchoolTeacher>) => void;
  onPreviewWebsite: () => void;
  onUpgradePlan?: () => void;
  onBack: () => void;
}

const DEFAULT_HIGHLIGHTS: SchoolWebsiteHighlight[] = [
  {
    title: "AI Face Attendance",
    description:
      "Instant morning gate attendance verification with automatic real-time arrival updates for parents.",
    badge: "Smart Campus",
  },
  {
    title: "QR Verified Marksheets & ID Cards",
    description:
      "Every report card, transfer certificate, and student ID carries a scannable QR verification code.",
    badge: "Authentic",
  },
  {
    title: "Transparent Fee Passbook",
    description:
      "Itemized digital fee receipts, clear monthly ledger history, and instant due notifications.",
    badge: "100% Clear",
  },
];

const DEFAULT_CAMPUS_FACILITIES: SchoolWebsiteFacilityItem[] = [
  {
    id: "fac_academic",
    title: "Safe Academic Block",
    description:
      "CCTV-monitored campus gates, spacious ventilated classrooms, and clean drinking water stations.",
    imageUrl: "",
    defaultSlot: "academic",
  },
  {
    id: "fac_stem",
    title: "Smart Classrooms & STEM Labs",
    description:
      "Interactive digital boards, computer workspace, and hands-on science experiment kits.",
    imageUrl: "",
    defaultSlot: "stem",
  },
  {
    id: "fac_sports",
    title: "Sports & Athletics Arena",
    description:
      "Dedicated running track, outdoor games ground, and trained physical education mentors.",
    imageUrl: "",
    defaultSlot: "sports",
  },
];

const resolveDefaultFacilityImage = (slot?: SchoolWebsiteFacilityItem["defaultSlot"]): string => {
  if (slot === "stem") return smartLabImg;
  if (slot === "sports") return sportsArenaImg;
  return campusHeroImg;
};

export const SchoolWebsiteCms: React.FC<Props> = ({
  school,
  teachers,
  isSuperAdmin = false,
  onSchoolUpdated,
  onTeacherUpdated,
  onPreviewWebsite,
  onUpgradePlan,
  onBack,
}) => {
  const hasCustomWebsite = hasCustomWebsiteCmsAccess(school);
  const existingCfg: SchoolWebsiteConfig = school?.websiteConfig || {};
  const [cmsSessions, setCmsSessions] = useState<SchoolSession[]>([]);
  const activeAppSession = cmsSessions.find((s) => s.active) || cmsSessions[0] || null;
  const defaultSession = resolveWebsiteAdmissionSessionLabel({
    school,
    activeSession: activeAppSession,
    sessions: cmsSessions,
  });

  const [activeTab, setActiveTab] = useState<"hero" | "campus" | "offer" | "leadership" | "teachers" | "memories" | "contact">("hero");
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showThemeStudio, setShowThemeStudio] = useState(false);
  const activeWebTheme = resolveWebsiteTheme(school);

  // Admission Offer (% OFF + Multi-Photo Carousel) State
  const existingOffer: AdmissionOfferConfig = existingCfg.admissionOffer || {};
  const [offerEnabled, setOfferEnabled] = useState<boolean>(Boolean(existingOffer.enabled));
  const [offerBadgeText, setOfferBadgeText] = useState<string>(
    existingOffer.badgeText || "Special Admission Offer"
  );
  const [offerTitle, setOfferTitle] = useState<string>(
    existingOffer.title || `Early Bird Admission Offer · Session ${defaultSession}`
  );
  const [offerSubtitle, setOfferSubtitle] = useState<string>(
    existingOffer.subtitle ||
      "Complete class-wise admission fee package breakdown with instant percentage discount applied at admission."
  );
  const [offerDiscountPercent, setOfferDiscountPercent] = useState<number>(
    Math.max(0, Math.min(90, Number(existingOffer.discountPercent ?? 0)))
  );
  const [offerValidTill, setOfferValidTill] = useState<string>(existingOffer.validTill || "");
  const [offerApplyScope, setOfferApplyScope] = useState<"all" | "admission_only">(
    existingOffer.applyScope === "admission_only" ? "admission_only" : "all"
  );
  const [offerTermsNote, setOfferTermsNote] = useState<string>(
    existingOffer.termsNote || "Valid on new & online portal admissions for the active session."
  );
  const [offerImages, setOfferImages] = useState<AdmissionOfferImage[]>(
    Array.isArray(existingOffer.images) ? existingOffer.images : []
  );
  const [offerUrlDraft, setOfferUrlDraft] = useState<string>("");
  const [offerCaptionDraft, setOfferCaptionDraft] = useState<string>("");
  const [cmsClasses, setCmsClasses] = useState<SchoolClass[]>(() =>
    sortSchoolClasses(getLocalClasses(school.id))
  );
  const [offerPreviewClassId, setOfferPreviewClassId] = useState<string>("");

  // Core Website Form State
  const [schoolName, setSchoolName] = useState<string>(school.name || "");
  const [admissionsOpen, setAdmissionsOpen] = useState<boolean>(existingCfg.admissionsOpen ?? true);
  const [entranceExamEnabled, setEntranceExamEnabled] = useState<boolean>(
    existingCfg.entranceExamEnabled !== false
  );
  const [admissionSessionLabel, setAdmissionSessionLabel] = useState<string>(
    existingCfg.admissionSessionLabel ? formatCleanSessionName(existingCfg.admissionSessionLabel) : defaultSession
  );
  const [websiteSessionId, setWebsiteSessionId] = useState<string>(existingCfg.websiteSessionId || "");
  const [heroBadgeText, setHeroBadgeText] = useState<string>(
    existingCfg.heroBadgeText || `Admissions Open · Session ${defaultSession}`
  );
  const [heroHeadline, setHeroHeadline] = useState<string>(
    existingCfg.heroHeadline || `Welcome to ${school.name}`
  );
  const [heroSubheadline, setHeroSubheadline] = useState<string>(
    existingCfg.heroSubheadline ||
      school.tagline ||
      "Discipline, modern smart classrooms, caring mentors, and a transparent digital parent portal."
  );
  const [heroBannerUrl, setHeroBannerUrl] = useState<string>(existingCfg.heroBannerUrl || "");
  const [bannerImgError, setBannerImgError] = useState<boolean>(false);
  useEffect(() => {
    setBannerImgError(false);
  }, [heroBannerUrl]);
  const [tagline, setTagline] = useState<string>(school.tagline || "");
  const [bannerColor, setBannerColor] = useState<string>(school.bannerColor || "#1e3a8a");
  const [isDefaultPublic, setIsDefaultPublic] = useState<boolean>(Boolean(school.isDefaultPublicWebsite));

  // Top Publicity Scrolling Ticker (Email ID excluded)
  const [topTickerEnabled, setTopTickerEnabled] = useState<boolean>(existingCfg.topTickerEnabled ?? true);
  const [topTickerSpeed, setTopTickerSpeed] = useState<"slow" | "normal" | "fast">(
    existingCfg.topTickerSpeed || "slow"
  );
  const [topTickerText, setTopTickerText] = useState<string>(existingCfg.topTickerText || "");

  // Leadership & Website Roles (Each Role Separated with Individual Name & Photo)
  const [principalName, setPrincipalName] = useState<string>(school.principalName || "");
  const [principalPhotoUrl, setPrincipalPhotoUrl] = useState<string>(school.principalPhotoUrl || "");
  const [subPrincipalName, setSubPrincipalName] = useState<string>(
    school.subPrincipalName || existingCfg.subPrincipalName || ""
  );
  const [subPrincipalPhotoUrl, setSubPrincipalPhotoUrl] = useState<string>(
    school.subPrincipalPhotoUrl || existingCfg.subPrincipalPhotoUrl || ""
  );
  const [directorName, setDirectorName] = useState<string>(school.directorName || "");
  const [directorPhotoUrl, setDirectorPhotoUrl] = useState<string>(
    school.directorPhotoUrl || existingCfg.directorPhotoUrl || ""
  );
  const [managerName, setManagerName] = useState<string>(school.managerName || "");
  const [managerPhotoUrl, setManagerPhotoUrl] = useState<string>(
    school.managerPhotoUrl || existingCfg.managerPhotoUrl || ""
  );
  // Website Accountant is explicitly kept separate from school.accountantName (ERP / Fee Receipts)
  const [websiteAccountantName, setWebsiteAccountantName] = useState<string>(
    existingCfg.websiteAccountantName || ""
  );
  const [websiteAccountantPhotoUrl, setWebsiteAccountantPhotoUrl] = useState<string>(
    existingCfg.websiteAccountantPhotoUrl || ""
  );
  const [digitalCreatorName, setDigitalCreatorName] = useState<string>(
    school.digitalCreatorName || existingCfg.digitalCreatorName || ""
  );
  const [digitalCreatorPhotoUrl, setDigitalCreatorPhotoUrl] = useState<string>(
    school.digitalCreatorPhotoUrl || existingCfg.digitalCreatorPhotoUrl || ""
  );

  // Global Developer Config (Default across all schools; Life Maker Super Admin only)
  const [globalDeveloper, setGlobalDeveloper] = useState<GlobalWebsiteDeveloperConfig>(
    DEFAULT_GLOBAL_DEVELOPER
  );
  const [devDraftName, setDevDraftName] = useState<string>(DEFAULT_GLOBAL_DEVELOPER.name);
  const [devDraftRole, setDevDraftRole] = useState<string>(DEFAULT_GLOBAL_DEVELOPER.roleTitle);
  const [devDraftOrg, setDevDraftOrg] = useState<string>(DEFAULT_GLOBAL_DEVELOPER.organization);
  const [devDraftPhotoUrl, setDevDraftPhotoUrl] = useState<string>(DEFAULT_GLOBAL_DEVELOPER.photoUrl);
  const [savingGlobalDev, setSavingGlobalDev] = useState(false);

  const [principalMessage, setPrincipalMessage] = useState<string>(
    existingCfg.principalMessage ||
      `At ${school.name}, our commitment is to blend strong academic foundations with digital transparency, safety, and character building for every student.`
  );
  const [aboutSchool, setAboutSchool] = useState<string>(
    existingCfg.aboutSchool ||
      `${school.name}${school.address ? `, located at ${school.address},` : ""} provides structured K-12 education supported by our real-time School Management System.`
  );

  // Highlights (USPs)
  const [highlights, setHighlights] = useState<SchoolWebsiteHighlight[]>(() =>
    Array.isArray(existingCfg.highlights) && existingCfg.highlights.length > 0
      ? existingCfg.highlights
      : DEFAULT_HIGHLIGHTS
  );

  // Campus Facilities & School Photos (Fees -> Campus Facilities & Infrastructure)
  const [campusFacilities, setCampusFacilities] = useState<SchoolWebsiteFacilityItem[]>(() => {
    if (Array.isArray(existingCfg.campusFacilities) && existingCfg.campusFacilities.length > 0) {
      return existingCfg.campusFacilities.map((f, idx) => ({
        id: f.id || `fac_${idx}`,
        title: f.title || `Campus Photo ${idx + 1}`,
        description: f.description || "",
        imageUrl: f.imageUrl || "",
        defaultSlot: f.defaultSlot,
      }));
    }
    return DEFAULT_CAMPUS_FACILITIES.map((f) => ({ ...f }));
  });
  const [campusNewTitleDraft, setCampusNewTitleDraft] = useState("");
  const [campusNewDescDraft, setCampusNewDescDraft] = useState("");
  const [campusNewUrlDraft, setCampusNewUrlDraft] = useState("");
  const [campusImgErrorMap, setCampusImgErrorMap] = useState<Record<string, boolean>>({});

  // Hidden Teacher IDs & Elite 3D Particle Reveal Toggle
  const [hiddenTeacherIds, setHiddenTeacherIds] = useState<string[]>(
    Array.isArray(existingCfg.hiddenTeacherIds) ? existingCfg.hiddenTeacherIds : []
  );
  const [enable3dTeacherReveal, setEnable3dTeacherReveal] = useState<boolean>(
    existingCfg.enable3dTeacherReveal !== false
  );
  const [preview3dTeachersOpen, setPreview3dTeachersOpen] = useState<boolean>(false);

  // Contact, Maps & Social Links
  const [phone, setPhone] = useState<string>(school.phone || "");
  const [whatsappNumber, setWhatsappNumber] = useState<string>(
    existingCfg.whatsappNumber || school.phone || ""
  );
  const [email, setEmail] = useState<string>(school.email || "");
  const [address, setAddress] = useState<string>(school.address || "");
  const [officeHours, setOfficeHours] = useState<string>(
    existingCfg.officeHours || "Mon – Sat · 8:00 AM – 2:30 PM"
  );
  const [googleMapsUrl, setGoogleMapsUrl] = useState<string>(existingCfg.googleMapsUrl || "");
  const [instagramUrl, setInstagramUrl] = useState<string>(existingCfg.instagramUrl || "");
  const [youtubeUrl, setYoutubeUrl] = useState<string>(existingCfg.youtubeUrl || "");
  const [facebookUrl, setFacebookUrl] = useState<string>(existingCfg.facebookUrl || "");
  const [whatsappGroupUrl, setWhatsappGroupUrl] = useState<string>(existingCfg.whatsappGroupUrl || "");
  const [customApkUrl, setCustomApkUrl] = useState<string>(
    existingCfg.customApkUrl || school.erpAppUrl || ""
  );
  const [botSyncedAppUrl, setBotSyncedAppUrl] = useState<string>("");
  const [customApkFileName, setCustomApkFileName] = useState<string>(
    existingCfg.customApkFileName || buildSchoolApkFileName(school.name)
  );
  const [nstaGuidePdfUrl, setNstaGuidePdfUrl] = useState<string>(
    existingCfg.nstaGuidePdfUrl || ""
  );
  const [apkVersionName, setApkVersionName] = useState<string>(
    school.latestApkVersionName || "1.1.0"
  );
  const [apkVersionCode, setApkVersionCode] = useState<number>(
    Number(school.latestApkVersionCode || 2)
  );
  const [apkUpdateNotes, setApkUpdateNotes] = useState<string>(school.apkUpdateNotes || "");
  const [apkUploadProgress, setApkUploadProgress] = useState<number>(0);
  const [loadingScreenVideoUrl, setLoadingScreenVideoUrl] = useState<string>(
    existingCfg.loadingScreenVideoUrl || ""
  );
  const [loadingScreenRepeatVideoUrl, setLoadingScreenRepeatVideoUrl] = useState<string>(
    existingCfg.loadingScreenRepeatVideoUrl || ""
  );
  const [loadingScreenVideoEnabled, setLoadingScreenVideoEnabled] = useState<boolean>(
    existingCfg.loadingScreenVideoEnabled !== false
  );
  const [videoUploadProgress, setVideoUploadProgress] = useState<number>(0);
  const [copiedApkLink, setCopiedApkLink] = useState<boolean>(false);
  const [apkBuildStatus, setApkBuildStatus] = useState<string>(school.apkBuildStatus || "idle");
  const [apkBuildRunUrl, setApkBuildRunUrl] = useState<string>(school.apkBuildRunUrl || "");
  const [apkBuildError, setApkBuildError] = useState<string>(school.apkBuildError || "");
  const [autoBuildingApk, setAutoBuildingApk] = useState<boolean>(false);
  const [syncingApkBuild, setSyncingApkBuild] = useState<boolean>(false);
  const [apkLogoUrl, setApkLogoUrl] = useState<string>(
    () => getSavedSchoolLogo(school.logoUrl, school.id) || ""
  );
  const [apkLogoDataUrl, setApkLogoDataUrl] = useState<string>("");
  const canCustomizeApkDeveloper = Boolean(isSuperAdmin || isSchoolUltraPlan(school));
  const [apkDeveloperName, setApkDeveloperName] = useState<string>(school.apkDeveloperName || "");
  const [savingApkDevName, setSavingApkDevName] = useState<boolean>(false);

  const handleUploadApkLogo = async (file: File | undefined) => {
    if (!file) return;
    setUploadingKey("apk_logo");
    try {
      const { logoUrl: nextUrl, logoDataUrl } = await processSchoolApkLogoUpload(
        file,
        schoolName || school.name,
        school.id
      );
      setApkLogoUrl(nextUrl);
      setApkLogoDataUrl(logoDataUrl);
      setSchoolLogoSync(school.id, nextUrl);
      await updateSchool(school.id, { logoUrl: nextUrl });
      onSchoolUpdated?.({ ...school, logoUrl: nextUrl });
      syncNativeBootBrandingPayload({
        schoolId: school.id,
        schoolName: schoolName || school.name,
        schoolLogoUrl: nextUrl,
        developerName: apkDeveloperName || school.apkDeveloperName,
        loadingVideoEnabled: Boolean(loadingScreenVideoUrl.trim() || loadingScreenRepeatVideoUrl.trim()) && loadingScreenVideoEnabled,
        firstVideoUrl: loadingScreenVideoUrl.trim(),
        repeatVideoUrl: loadingScreenRepeatVideoUrl.trim(),
      });
      try {
        window.dispatchEvent(new CustomEvent("nst_school_identity_updated"));
      } catch {}
      toast.success("स्कूल App Logo सेट हो गया! अब Auto-Build Native APK दबाएं — यही लोगो ऐप का आइकन बनेगा।");
    } catch (err: any) {
      toast.error(err?.message || "App logo upload nahi ho paya.");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleClearApkLogo = async () => {
    setApkLogoUrl("");
    setApkLogoDataUrl("");
    setSchoolLogoSync(school.id, "");
    try {
      await updateSchool(school.id, { logoUrl: "" });
      onSchoolUpdated?.({ ...school, logoUrl: "" });
      try {
        window.dispatchEvent(new CustomEvent("nst_school_identity_updated"));
      } catch {}
      toast.success("Custom App Logo हटा दिया गया।");
    } catch {
      toast.error("App Logo हटाने में समस्या आई।");
    }
  };

  const handleSaveApkDeveloperName = async () => {
    if (!canCustomizeApkDeveloper) {
      toast.error("APK Developer ka naam sirf ULTRA Plan users ya Super Admin hi badal sakte hain.");
      return;
    }
    setSavingApkDevName(true);
    try {
      const res = await authFetch("/api/school-apk/developer-name", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId: school.id,
          developerName: apkDeveloperName.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        toast.error(data?.error || data?.message || "Developer name save nahi ho paya.");
      } else {
        const cleanDev = data.apkDeveloperName ?? data.developerName ?? "";
        setApkDeveloperName(cleanDev);
        onSchoolUpdated?.({ ...school, apkDeveloperName: cleanDev });
        persistActiveSchoolBrand({ id: school.id, developerName: cleanDev });
        toast.success(
          cleanDev
            ? `Developer Credit "${cleanDev}" save ho gaya! Naya APK build karne par app mein dikhega.`
            : "Developer Credit default (NADIM ANWAR) par reset ho gaya."
        );
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to update APK developer name.");
    } finally {
      setSavingApkDevName(false);
    }
  };

  const handleAutoBuildSchoolApk = async () => {
    setAutoBuildingApk(true);
    setApkBuildError("");
    try {
      const trimmedLogo = apkLogoUrl.trim();
      const effectiveLogoOverride = isAppLogo(trimmedLogo) ? "" : trimmedLogo;
      if (effectiveLogoOverride !== String(school.logoUrl || "").trim()) {
        setSchoolLogoSync(school.id, effectiveLogoOverride);
        await updateSchool(school.id, { logoUrl: effectiveLogoOverride }).catch(() => {});
        onSchoolUpdated?.({ ...school, logoUrl: effectiveLogoOverride });
      }
      const { logoUrl: resolvedLogo, logoDataUrl: preparedLogoDataUrl } =
        await prepareSchoolLogoPayloadForApk(school, effectiveLogoOverride);
      const finalLogoDataUrl = apkLogoDataUrl || preparedLogoDataUrl;
      const firstVideo = loadingScreenVideoUrl.trim();
      const repeatVideo = loadingScreenRepeatVideoUrl.trim();
      const res = await authFetch("/api/school-apk/trigger-build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId: school.id,
          schoolName: schoolName || school.name,
          schoolCode: school.code,
          customDomain: school.customDomain || "",
          applicationId:
            school.apkFcmConfigured === true && school.androidPackageId
              ? school.androidPackageId
              : school.androidPackageId === "app.lifemaker.school"
              ? "app.lifemaker.school"
              : "app.lifemaker.school",
          logoUrl: resolvedLogo,
          schoolLogoUrl: resolvedLogo,
          ...(finalLogoDataUrl ? { logoDataUrl: finalLogoDataUrl } : {}),
          loadingScreenVideoEnabled: Boolean(firstVideo || repeatVideo) && loadingScreenVideoEnabled,
          loadingScreenVideoUrl: firstVideo,
          loadingScreenRepeatVideoUrl: repeatVideo,
          ...(canCustomizeApkDeveloper ? { developerName: apkDeveloperName.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        const msg = data?.error || data?.message || "Auto-build start nahi ho paya.";
        setApkBuildError(msg);
        toast.error(msg);
      } else {
        setApkBuildStatus("building");
        if (data.runUrl) setApkBuildRunUrl(data.runUrl);
        if (data.bootVideoWarning) {
          toast.warning(`APK build start hua, par video warning: ${data.bootVideoWarning}`);
        } else {
          toast.success(data.message || "Native Android APK build start ho gaya!");
        }
      }
    } catch (e: any) {
      const msg = e?.message || "Network error starting APK build.";
      setApkBuildError(msg);
      toast.error(msg);
    } finally {
      setAutoBuildingApk(false);
    }
  };

  const handleSyncSchoolApkBuild = async () => {
    setSyncingApkBuild(true);
    try {
      const res = await authFetch("/api/school-apk/sync-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schoolId: school.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        toast.error(data?.error || data?.message || "Build status check failed.");
      } else {
        const nextStatus = data.status || data.buildStatus;
        if (nextStatus) setApkBuildStatus(nextStatus);
        if (data.runUrl) setApkBuildRunUrl(data.runUrl);
        setApkBuildError(data.error || "");
        if (data.apkUrl) {
          const fileName = customApkFileName || buildSchoolApkFileName(schoolName || school.name);
          setCustomApkUrl(data.apkUrl);
          setCustomApkFileName(fileName);
          onSchoolUpdated?.({
            ...school,
            erpAppUrl: data.apkUrl,
            apkBuildStatus: "ready",
            apkBuildRunUrl: data.runUrl || apkBuildRunUrl,
            websiteConfig: {
              ...(school.websiteConfig || {}),
              customApkUrl: data.apkUrl,
              customApkFileName: fileName,
            },
          });
          toast.success("Native APK ready hai aur website download link par set ho gaya!");
        } else {
          toast.info(`Build status: ${nextStatus || "idle"}`);
        }
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to sync APK build status.");
    } finally {
      setSyncingApkBuild(false);
    }
  };

  useEffect(() => {
    if (apkBuildStatus !== "building" && apkBuildStatus !== "queued") return;
    let active = true;
    const poll = async () => {
      try {
        const res = await authFetch("/api/school-apk/sync-status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ schoolId: school.id }),
        });
        const data = await res.json().catch(() => null);
        if (!active || !res.ok || !data?.ok) return;
        const nextStatus = data.status || data.buildStatus;
        if (nextStatus && nextStatus !== apkBuildStatus) {
          setApkBuildStatus(nextStatus);
        }
        if (data.runUrl) setApkBuildRunUrl(data.runUrl);
        if (data.error) setApkBuildError(data.error);
        if (nextStatus === "ready" && data.apkUrl) {
          const fileName = customApkFileName || buildSchoolApkFileName(schoolName || school.name);
          setCustomApkUrl(data.apkUrl);
          setCustomApkFileName(fileName);
          onSchoolUpdated?.({
            ...school,
            erpAppUrl: data.apkUrl,
            apkBuildStatus: "ready",
            apkBuildRunUrl: data.runUrl || apkBuildRunUrl,
            websiteConfig: {
              ...(school.websiteConfig || {}),
              customApkUrl: data.apkUrl,
              customApkFileName: fileName,
            },
          });
          toast.success("Naya Native APK ready hai aur website link update ho gaya!");
        }
      } catch {}
    };
    const timer = setInterval(() => {
      void poll();
    }, 12000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [apkBuildStatus, school.id]);

  // Gallery & Memories
  const [galleryItems, setGalleryItems] = useState<SchoolGalleryItem[]>([]);
  const [newMemTitle, setNewMemTitle] = useState("");
  const [newMemCategory, setNewMemCategory] = useState<SchoolGalleryItem["category"]>("ANNUAL");
  const [newMemDate, setNewMemDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [newMemMediaType, setNewMemMediaType] = useState<"IMAGE" | "VIDEO">("IMAGE");
  const [newMemUrl, setNewMemUrl] = useState("");
  const [newMemVideoUrl, setNewMemVideoUrl] = useState("");
  const [newMemDesc, setNewMemDesc] = useState("");
  const [addingMem, setAddingMem] = useState(false);

  useEffect(() => {
    let active = true;
    getSchoolGallery(school.id)
      .then((remote) => {
        if (!active) return;
        let merged = [...remote];
        try {
          const localRaw = localStorage.getItem(`school_memories_${school.id}`);
          if (localRaw) {
            const parsed = JSON.parse(localRaw);
            if (Array.isArray(parsed)) {
              parsed.forEach((m: any) => {
                if (m?.id && !merged.some((x) => x.id === m.id)) {
                  merged.push({
                    id: m.id,
                    schoolId: school.id,
                    title: m.title || "Campus Memory",
                    category: m.category || "CAMPUS",
                    imageUrl: m.url || m.imageUrl || "",
                    videoUrl: m.videoUrl || "",
                    mediaType: m.type === "VIDEO" ? "VIDEO" : "IMAGE",
                    description: m.description || "",
                    date: m.date || "",
                    createdAt: m.date || new Date().toISOString(),
                  } as any);
                }
              });
            }
          }
        } catch {}
        setGalleryItems(merged);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [school.id]);

  useEffect(() => {
    const unsub = subscribeToGlobalDeveloperConfig((cfg) => {
      setGlobalDeveloper(cfg);
      setDevDraftName(cfg.name);
      setDevDraftRole(cfg.roleTitle);
      setDevDraftOrg(cfg.organization);
      setDevDraftPhotoUrl(cfg.photoUrl);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    let active = true;
    const localCls = sortSchoolClasses(getLocalClasses(school.id));
    if (localCls.length > 0) {
      setCmsClasses(localCls);
      setOfferPreviewClassId((prev) => prev || localCls[0].id);
    }
    getClasses(school.id)
      .then((cls) => {
        if (!active || !Array.isArray(cls) || cls.length === 0) return;
        const sorted = sortSchoolClasses(cls);
        setCmsClasses(sorted);
        setOfferPreviewClassId((prev) => prev || sorted[0].id);
      })
      .catch(() => {});
    getSessions(school.id)
      .then((sess) => {
        if (!active || !Array.isArray(sess)) return;
        setCmsSessions(sess);
        if (!existingCfg.admissionSessionLabel) {
          const act = sess.find((s) => s.active) || sess[0];
          if (act?.name) {
            const clean = formatCleanSessionName(act.name);
            setAdmissionSessionLabel(clean);
            setWebsiteSessionId(act.id);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [school.id]);

  useEffect(() => {
    let active = true;
    loadSchoolSubcollection<any>(
      school.id,
      "whatsapp_bot_config",
      `school_whatsapp_bot_cfg_${school.id}`,
      true
    )
      .then((docs) => {
        if (!active) return;
        const mainDoc = docs.find((d: any) => d?.id === "main") || docs[0];
        const raw = String(mainDoc?.appDownloadUrl || "").trim();
        setBotSyncedAppUrl(raw && !isLegacyTwaApkUrl(raw) ? raw : "");
      })
      .catch(() => {
        if (active) setBotSyncedAppUrl("");
      });
    return () => {
      active = false;
    };
  }, [school.id]);

  const lastExternalSyncRef = useRef<string>(`${school.id}:${existingCfg.updatedAt || ""}:${school.name || ""}:${school.logoUrl || ""}`);
  useEffect(() => {
    const syncKey = `${school.id}:${existingCfg.updatedAt || ""}:${school.name || ""}:${school.logoUrl || ""}`;
    if (lastExternalSyncRef.current === syncKey) return;
    lastExternalSyncRef.current = syncKey;
    if (school.name) setSchoolName(school.name);
    setApkLogoUrl(getSavedSchoolLogo(school.logoUrl, school.id) || "");
    setApkLogoDataUrl("");
    if (existingCfg.admissionSessionLabel) {
      const clean = formatCleanSessionName(existingCfg.admissionSessionLabel);
      setAdmissionSessionLabel(clean);
      setWebsiteSessionId(existingCfg.websiteSessionId || "");
      if (existingCfg.heroBadgeText) {
        setHeroBadgeText(existingCfg.heroBadgeText);
      }
    }
  }, [school.id, school.name, school.logoUrl, existingCfg.updatedAt, existingCfg.admissionSessionLabel, existingCfg.websiteSessionId, existingCfg.heroBadgeText]);

  const handleCompressAndSet = async (
    file: File | undefined,
    key: string,
    onResult: (dataUrl: string) => void | Promise<void>
  ) => {
    if (!file) return;
    setUploadingKey(key);
    try {
      const isHero = key === "hero";
      const res = await compressImageFileToDataUrl(file, {
        maxWidth: isHero ? 1400 : 600,
        maxHeight: isHero ? 900 : 600,
        maxSizeBytes: isHero ? 240 * 1024 : 120 * 1024,
      });
      await onResult(res.dataUrl);
      toast.success(`फोटो सफलतापूर्वक ऑप्टिमाइज़ होकर सेट हुई (${res.sizeKB} KB ${res.format.toUpperCase()})`);
    } catch (err) {
      console.warn("Image compression failed:", err);
      toast.error("फोटो प्रोसेस नहीं हो पाई। कृपया दूसरी इमेज चुनें।");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleUploadMultipleOfferImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingKey("offer_multi");
    const added: AdmissionOfferImage[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith("image/")) continue;
        const res = await compressImageFileToDataUrl(file, {
          maxWidth: 1200,
          maxHeight: 800,
          maxSizeBytes: 220 * 1024,
        });
        added.push({
          id: `offer_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          url: res.dataUrl,
          caption: offerCaptionDraft.trim() || "",
        });
      }
      if (added.length > 0) {
        setOfferImages((prev) => [...prev, ...added]);
        setOfferCaptionDraft("");
        toast.success(`${added.length} ऑफर फोटो जोड़ी गईं! अब "Save Website Changes" दबाएं।`);
      }
    } catch (err) {
      console.warn("Offer image upload failed:", err);
      toast.error("फोटो अपलोड करने में समस्या आई।");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleAddOfferImageUrl = () => {
    const clean = offerUrlDraft.trim();
    if (!clean) {
      toast.error("कृपया Image URL दर्ज करें।");
      return;
    }
    setOfferImages((prev) => [
      ...prev,
      {
        id: `offer_url_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        url: clean,
        caption: offerCaptionDraft.trim() || "",
      },
    ]);
    setOfferUrlDraft("");
    setOfferCaptionDraft("");
    toast.success("Offer Image URL जोड़ा गया!");
  };

  const moveOfferImage = (idx: number, dir: -1 | 1) => {
    setOfferImages((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const handleReplaceFacilityPhoto = async (idx: number, file: File | undefined) => {
    if (!file) return;
    const fac = campusFacilities[idx];
    const uploadKey = `campus_${fac?.id || idx}`;
    setUploadingKey(uploadKey);
    try {
      const res = await compressImageFileToDataUrl(file, {
        maxWidth: 1200,
        maxHeight: 900,
        maxSizeBytes: 220 * 1024,
      });
      setCampusFacilities((prev) =>
        prev.map((item, i) => (i === idx ? { ...item, imageUrl: res.dataUrl } : item))
      );
      if (fac?.id) {
        setCampusImgErrorMap((prev) => {
          if (!prev[fac.id]) return prev;
          const next = { ...prev };
          delete next[fac.id];
          return next;
        });
      }
      toast.success(`फोटो बदल दी गई (${res.sizeKB} KB)! अब "Save Website Changes" दबाएं।`);
    } catch (err) {
      console.warn("Campus facility image upload failed:", err);
      toast.error("फोटो प्रोसेस नहीं हो पाई। कृपया दूसरी इमेज चुनें।");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleUploadMultipleFacilityPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingKey("campus_multi");
    const added: SchoolWebsiteFacilityItem[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith("image/")) continue;
        const res = await compressImageFileToDataUrl(file, {
          maxWidth: 1200,
          maxHeight: 900,
          maxSizeBytes: 220 * 1024,
        });
        const cleanFileTitle = file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[_-]+/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        const fallbackTitle =
          campusNewTitleDraft.trim() ||
          (cleanFileTitle && !/^(img|dsc|screenshot|pxl|photo)/i.test(cleanFileTitle)
            ? cleanFileTitle.slice(0, 50)
            : `School Campus View #${campusFacilities.length + added.length + 1}`);
        added.push({
          id: `fac_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          title:
            files.length > 1 && campusNewTitleDraft.trim()
              ? `${campusNewTitleDraft.trim()} (${i + 1})`
              : fallbackTitle,
          description:
            campusNewDescDraft.trim() ||
            "Dedicated school campus space designed for safe, focused student learning and activities.",
          imageUrl: res.dataUrl,
        });
      }
      if (added.length > 0) {
        setCampusFacilities((prev) => [...prev, ...added]);
        setCampusNewTitleDraft("");
        setCampusNewDescDraft("");
        toast.success(`${added.length} नई स्कूल फोटो जोड़ी गईं! अब "Save Website Changes" दबाएं।`);
      }
    } catch (err) {
      console.warn("Multi campus photo upload failed:", err);
      toast.error("फोटो अपलोड करने में समस्या आई।");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleAddFacilityCardByUrl = () => {
    const cleanUrl = campusNewUrlDraft.trim();
    const cleanTitle = campusNewTitleDraft.trim();
    if (!cleanUrl && !cleanTitle) {
      toast.error("कृपया Image URL या कार्ड का Title लिखें।");
      return;
    }
    setCampusFacilities((prev) => [
      ...prev,
      {
        id: `fac_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle || `School Campus View #${prev.length + 1}`,
        description:
          campusNewDescDraft.trim() ||
          "Dedicated school campus space designed for safe, focused student learning and activities.",
        imageUrl: cleanUrl,
      },
    ]);
    setCampusNewUrlDraft("");
    setCampusNewTitleDraft("");
    setCampusNewDescDraft("");
    toast.success("नया Campus Photo कार्ड जोड़ा गया! अब Save दबाएं।");
  };

  const moveFacilityCard = (idx: number, dir: -1 | 1) => {
    setCampusFacilities((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const handleRestoreDefaultFacilities = () => {
    setCampusFacilities((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const missingDefaults = DEFAULT_CAMPUS_FACILITIES.filter((d) => !existingIds.has(d.id)).map((d) => ({
        ...d,
      }));
      if (missingDefaults.length === 0) {
        return DEFAULT_CAMPUS_FACILITIES.map((d) => ({ ...d }));
      }
      return [...missingDefaults, ...prev];
    });
    setCampusImgErrorMap({});
    toast.success("डिफ़ॉल्ट 3 Campus कार्ड वापस जोड़ दिए गए!");
  };

  const handleTeacherPhotoUpload = async (teacher: SchoolTeacher, file: File | undefined) => {
    await handleCompressAndSet(file, `teacher_${teacher.id}`, async (dataUrl) => {
      await updateTeacher(school.id, teacher.id, { photoUrl: dataUrl });
      onTeacherUpdated?.(teacher.id, { photoUrl: dataUrl });
    });
  };

  const handleUploadCustomApk = async (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".apk")) {
      toast.error("कृपया केवल .apk Android App फ़ाइल ही अपलोड करें।");
      return;
    }
    if (file.size > TELEGRAM_MAX_FILE_SIZE_BYTES) {
      toast.error("APK साइज 19.5 MB से कम होना चाहिए (या MediaFire/HTTPS लिंक पेस्ट करें)।");
      return;
    }
    setUploadingKey("school_apk");
    setApkUploadProgress(0);
    try {
      const targetName = buildSchoolApkFileName(schoolName || school.name, file.name);
      const uploaded = await uploadToTelegramStorage(file, {
        fileName: targetName,
        type: "document",
        onProgress: (pct) => setApkUploadProgress(pct),
      });
      if (!uploaded?.url) throw new Error("Upload URL missing");
      setCustomApkUrl(uploaded.url);
      setCustomApkFileName(targetName);
      toast.success(`स्कूल का पर्सनल APK अपलोड हो गया (${targetName})! अब Save Website Changes दबाएँ।`);
    } catch (err: any) {
      toast.error(err?.message || "APK अपलोड नहीं हो सका। कृपया Direct URL डालें।");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleUploadLoadingVideo = async (
    file: File | undefined,
    slot: "first" | "repeat" = "first"
  ) => {
    if (!file) return;
    if (!file.type.startsWith("video/") && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) {
      toast.error("Kripya valid video file (.MP4 / .WebM / .MOV) chunein.");
      return;
    }
    if (file.size > TELEGRAM_MAX_FILE_SIZE_BYTES) {
      toast.error("Video size 19.5 MB se kam hona chahiye.");
      return;
    }
    const playCheck = await probeVideoPlayability(file);
    if (!playCheck.ok) {
      toast.error(
        playCheck.error ||
          "Yeh video format sabhi phones par nahi chalega. Kripya MP4 (H.264) upload karein."
      );
      return;
    }
    const uploadKey = slot === "repeat" ? "loading_repeat_video" : "loading_video";
    setUploadingKey(uploadKey);
    setVideoUploadProgress(8);
    try {
      const uploadedUrl = await uploadVideoToTelegram(
        file,
        file.name,
        `SCHOOL+ ${slot === "repeat" ? "Repeat (2nd+)" : "1st Install"} Video — ${school.name}`,
        (pct) => setVideoUploadProgress(pct),
        school.id
      );
      if (!uploadedUrl) throw new Error("Upload URL missing");
      if (slot === "repeat") {
        setLoadingScreenRepeatVideoUrl(uploadedUrl);
      } else {
        setLoadingScreenVideoUrl(uploadedUrl);
      }
      setLoadingScreenVideoEnabled(true);
      await cacheLoadingVideo(uploadedUrl, school.id, file, slot);

      const nextFirstUrl = slot === "first" ? uploadedUrl : loadingScreenVideoUrl.trim();
      const nextRepeatUrl = slot === "repeat" ? uploadedUrl : loadingScreenRepeatVideoUrl.trim();
      const nextCfg: SchoolWebsiteConfig = {
        ...existingCfg,
        loadingScreenVideoUrl: nextFirstUrl,
        loadingScreenRepeatVideoUrl: nextRepeatUrl,
        loadingScreenVideoEnabled: true,
        updatedAt: new Date().toISOString(),
      };
      await updateSchool(school.id, { websiteConfig: nextCfg });
      onSchoolUpdated?.({ ...school, websiteConfig: nextCfg });
      persistActiveSchoolBrand({
        id: school.id,
        loadingVideoUrl: nextFirstUrl,
        loadingRepeatVideoUrl: nextRepeatUrl,
      });
      syncNativeBootBrandingPayload({
        schoolId: school.id,
        schoolName: school.name,
        schoolLogoUrl: school.logoUrl,
        developerName: school.apkDeveloperName,
        loadingVideoEnabled: true,
        firstVideoUrl: nextFirstUrl,
        repeatVideoUrl: nextRepeatUrl,
      });
      toast.success(
        slot === "repeat"
          ? "2nd / Repeat Video upload aur offline cache mein save ho gaya!"
          : "1st Install Video upload aur offline cache mein save ho gaya!"
      );
    } catch (err: any) {
      toast.error(err?.message || "Video upload nahi ho saka.");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleRemoveLoadingVideo = async (slot: "first" | "repeat" = "first") => {
    const removedUrl = slot === "repeat" ? loadingScreenRepeatVideoUrl : loadingScreenVideoUrl;
    const nextFirstUrl = slot === "first" ? "" : loadingScreenVideoUrl.trim();
    const nextRepeatUrl = slot === "repeat" ? "" : loadingScreenRepeatVideoUrl.trim();
    if (slot === "repeat") {
      setLoadingScreenRepeatVideoUrl("");
    } else {
      setLoadingScreenVideoUrl("");
    }
    const stillHasAnyVideo = Boolean(nextFirstUrl || nextRepeatUrl);
    if (!stillHasAnyVideo) {
      setLoadingScreenVideoEnabled(false);
    }
    await clearCachedLoadingVideo(school.id, removedUrl || undefined);
    try {
      const nextEnabled = stillHasAnyVideo ? loadingScreenVideoEnabled : false;
      const nextCfg: SchoolWebsiteConfig = {
        ...existingCfg,
        loadingScreenVideoUrl: nextFirstUrl,
        loadingScreenRepeatVideoUrl: nextRepeatUrl,
        loadingScreenVideoEnabled: nextEnabled,
        updatedAt: new Date().toISOString(),
      };
      await updateSchool(school.id, { websiteConfig: nextCfg });
      onSchoolUpdated?.({ ...school, websiteConfig: nextCfg });
      persistActiveSchoolBrand({
        id: school.id,
        loadingVideoUrl: stillHasAnyVideo && loadingScreenVideoEnabled ? nextFirstUrl : "",
        loadingRepeatVideoUrl: stillHasAnyVideo && loadingScreenVideoEnabled ? nextRepeatUrl : "",
      });
      syncNativeBootBrandingPayload({
        schoolId: school.id,
        schoolName: school.name,
        schoolLogoUrl: school.logoUrl,
        developerName: school.apkDeveloperName,
        loadingVideoEnabled: nextEnabled,
        firstVideoUrl: nextEnabled ? nextFirstUrl : "",
        repeatVideoUrl: nextEnabled ? nextRepeatUrl : "",
      });
      toast.success(
        slot === "repeat" ? "2nd / Repeat Video hata diya gaya." : "1st Install Video hata diya gaya."
      );
    } catch {
      toast.error("Video hatane mein error aaya.");
    }
  };

  const handleSaveGlobalDeveloper = async () => {
    if (!isSuperAdmin) return;
    setSavingGlobalDev(true);
    try {
      const updated = await saveGlobalDeveloperConfig({
        name: devDraftName.trim() || DEFAULT_GLOBAL_DEVELOPER.name,
        roleTitle: devDraftRole.trim() || DEFAULT_GLOBAL_DEVELOPER.roleTitle,
        organization: devDraftOrg.trim() || DEFAULT_GLOBAL_DEVELOPER.organization,
        photoUrl: devDraftPhotoUrl.trim(),
      });
      setGlobalDeveloper(updated);
      toast.success("Global Developer Profile updated across ALL schools!");
    } catch (err) {
      console.warn("Failed to save global developer config:", err);
      toast.error("Global Developer अपडेट सेव नहीं हो सका।");
    } finally {
      setSavingGlobalDev(false);
    }
  };

  const handleSaveWebsiteConfig = async () => {
    setSaving(true);
    try {
      const cleanSessLabel = formatCleanSessionName(admissionSessionLabel.trim() || defaultSession);
      const matchedSess = cmsSessions.find(
        (s) =>
          s.id === websiteSessionId ||
          formatCleanSessionName(s.name).toLowerCase() === cleanSessLabel.toLowerCase()
      );
      const nextCfg: SchoolWebsiteConfig = {
        ...existingCfg,
        admissionsOpen,
        entranceExamEnabled,
        admissionSessionLabel: cleanSessLabel,
        websiteSessionId: matchedSess?.id || websiteSessionId || undefined,
        heroBadgeText: heroBadgeText.trim(),
        heroHeadline: heroHeadline.trim(),
        heroSubheadline: heroSubheadline.trim(),
        heroBannerUrl: heroBannerUrl.trim(),
        principalMessage: principalMessage.trim(),
        aboutSchool: aboutSchool.trim(),
        subPrincipalName: subPrincipalName.trim(),
        subPrincipalPhotoUrl: subPrincipalPhotoUrl.trim(),
        directorPhotoUrl: directorPhotoUrl.trim(),
        managerPhotoUrl: managerPhotoUrl.trim(),
        websiteAccountantName: websiteAccountantName.trim(),
        websiteAccountantPhotoUrl: websiteAccountantPhotoUrl.trim(),
        digitalCreatorName: digitalCreatorName.trim(),
        digitalCreatorPhotoUrl: digitalCreatorPhotoUrl.trim(),
        whatsappNumber: whatsappNumber.trim(),
        googleMapsUrl: googleMapsUrl.trim(),
        officeHours: officeHours.trim(),
        highlights,
        campusFacilities: campusFacilities.map((f, idx) => ({
          id: f.id || `fac_${Date.now()}_${idx}`,
          title: (f.title || "").trim() || `Campus Photo ${idx + 1}`,
          description: (f.description || "").trim(),
          imageUrl: (f.imageUrl || "").trim(),
          ...(f.defaultSlot ? { defaultSlot: f.defaultSlot } : {}),
        })),
        hiddenTeacherIds,
        enable3dTeacherReveal,
        topTickerEnabled,
        topTickerSpeed,
        topTickerText: stripEmailFromTickerText(topTickerText),
        instagramUrl: normalizeSocialUrl(instagramUrl, "instagram"),
        youtubeUrl: normalizeSocialUrl(youtubeUrl, "youtube"),
        facebookUrl: normalizeSocialUrl(facebookUrl, "facebook"),
        whatsappGroupUrl: normalizeSocialUrl(whatsappGroupUrl, "whatsapp_group"),
        admissionOffer: {
          enabled: offerEnabled,
          badgeText: offerBadgeText.trim() || "Special Admission Offer",
          title: offerTitle.trim() || `Admission Offer · Session ${cleanSessLabel}`,
          subtitle: offerSubtitle.trim(),
          discountPercent: Math.max(0, Math.min(90, Math.round(Number(offerDiscountPercent || 0)))),
          validTill: offerValidTill.trim(),
          applyScope: offerApplyScope,
          termsNote: offerTermsNote.trim(),
          images: offerImages.filter((im) => Boolean(im?.url?.trim())).map((im) => ({
            id: im.id,
            url: im.url.trim(),
            caption: (im.caption || "").trim(),
          })),
        },
        customApkUrl: customApkUrl.trim(),
        customApkFileName: buildSchoolApkFileName(schoolName.trim() || school.name, customApkFileName),
        nstaGuidePdfUrl: nstaGuidePdfUrl.trim(),
        loadingScreenVideoUrl: loadingScreenVideoUrl.trim(),
        loadingScreenRepeatVideoUrl: loadingScreenRepeatVideoUrl.trim(),
        loadingScreenVideoEnabled:
          Boolean(loadingScreenVideoUrl.trim() || loadingScreenRepeatVideoUrl.trim()) &&
          loadingScreenVideoEnabled,
        updatedAt: new Date().toISOString(),
      };

      const cleanLogoSave = isAppLogo(apkLogoUrl.trim()) ? "" : apkLogoUrl.trim();
      const patch: Partial<School> = {
        name: schoolName.trim() || school.name,
        logoUrl: cleanLogoSave,
        tagline: tagline.trim(),
        bannerColor,
        principalName: principalName.trim(),
        principalPhotoUrl: principalPhotoUrl.trim(),
        subPrincipalName: subPrincipalName.trim(),
        subPrincipalPhotoUrl: subPrincipalPhotoUrl.trim(),
        directorName: directorName.trim(),
        directorPhotoUrl: directorPhotoUrl.trim(),
        managerName: managerName.trim(),
        managerPhotoUrl: managerPhotoUrl.trim(),
        digitalCreatorName: digitalCreatorName.trim(),
        digitalCreatorPhotoUrl: digitalCreatorPhotoUrl.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        isDefaultPublicWebsite: isDefaultPublic,
        erpAppUrl: customApkUrl.trim() || (!isLegacyTwaApkUrl(school.erpAppUrl) ? school.erpAppUrl : "") || "",
        latestApkVersionCode: Number(apkVersionCode) || school.latestApkVersionCode || 2,
        latestApkVersionName: apkVersionName.trim() || school.latestApkVersionName || "1.1.0",
        apkUpdateNotes: apkUpdateNotes.trim(),
        websiteConfig: nextCfg,
      };

      setSchoolLogoSync(school.id, cleanLogoSave);
      await updateSchool(school.id, patch);
      const updatedSchool: School = { ...school, ...patch };
      onSchoolUpdated?.(updatedSchool);
      persistActiveSchoolBrand({
        id: school.id,
        loadingVideoUrl:
          nextCfg.loadingScreenVideoEnabled && nextCfg.loadingScreenVideoUrl
            ? nextCfg.loadingScreenVideoUrl
            : "",
        loadingRepeatVideoUrl:
          nextCfg.loadingScreenVideoEnabled && nextCfg.loadingScreenRepeatVideoUrl
            ? nextCfg.loadingScreenRepeatVideoUrl
            : "",
      });
      syncNativeBootBrandingPayload({
        schoolId: school.id,
        schoolName: school.name,
        schoolLogoUrl: cleanLogoSave,
        developerName: school.apkDeveloperName,
        loadingVideoEnabled: nextCfg.loadingScreenVideoEnabled !== false,
        firstVideoUrl:
          nextCfg.loadingScreenVideoEnabled && nextCfg.loadingScreenVideoUrl
            ? nextCfg.loadingScreenVideoUrl
            : "",
        repeatVideoUrl:
          nextCfg.loadingScreenVideoEnabled && nextCfg.loadingScreenRepeatVideoUrl
            ? nextCfg.loadingScreenRepeatVideoUrl
            : "",
      });

      try {
        if (isDefaultPublic) {
          localStorage.setItem("nst_default_public_school_id", school.id);
        }
        window.dispatchEvent(new CustomEvent("nst_school_identity_updated"));
      } catch {}

      toast.success("स्कूल वेबसाइट सेटिंग्स सफलतापूर्वक सेव हो गईं!");
    } catch (err) {
      console.warn("Failed to save website CMS settings:", err);
      toast.error("वेबसाइट सेटिंग्स सेव नहीं हो सकीं।");
    } finally {
      setSaving(false);
    }
  };

  const handleAddMemoryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemTitle.trim()) {
      toast.error("कृपया Memory / Photo का शीर्षक लिखें।");
      return;
    }
    const finalImageUrl = newMemMediaType === "IMAGE" ? newMemUrl.trim() : "";
    const finalVideoUrl = newMemMediaType === "VIDEO" ? newMemVideoUrl.trim() : "";
    if (newMemMediaType === "IMAGE" && !finalImageUrl) {
      toast.error("कृपया फोटो अपलोड करें या Image URL डालें।");
      return;
    }
    if (newMemMediaType === "VIDEO" && !finalVideoUrl) {
      toast.error("कृपया YouTube वीडियो लिंक डालें।");
      return;
    }

    setAddingMem(true);
    try {
      const newItem: SchoolGalleryItem & {
        videoUrl?: string;
        mediaType?: string;
        description?: string;
        date?: string;
      } = {
        id: `mem_${Date.now()}`,
        schoolId: school.id,
        title: newMemTitle.trim(),
        category: newMemCategory,
        imageUrl: finalImageUrl || "https://images.unsplash.com/photo-1577495508048-b635879837f1?auto=format&fit=crop&w=1000&q=80",
        videoUrl: finalVideoUrl,
        mediaType: newMemMediaType,
        description: newMemDesc.trim(),
        date: newMemDate,
        createdAt: new Date().toISOString(),
      };

      await saveSchoolGalleryItem(school.id, newItem);

      // Sync to school_memories_${schoolId} as well for backwards compatibility
      try {
        const curRaw = localStorage.getItem(`school_memories_${school.id}`);
        const cur = curRaw ? JSON.parse(curRaw) : [];
        const legacyItem = {
          id: newItem.id,
          title: newItem.title,
          category: newItem.category,
          date: newMemDate,
          type: newMemMediaType,
          url: newItem.imageUrl,
          videoUrl: finalVideoUrl,
          description: newMemDesc.trim() || "School event memory",
          tags: [newMemCategory],
          likes: 0,
        };
        localStorage.setItem(
          `school_memories_${school.id}`,
          JSON.stringify([legacyItem, ...(Array.isArray(cur) ? cur.filter((x: any) => x.id !== newItem.id) : [])])
        );
      } catch {}

      setGalleryItems((prev) => [newItem, ...prev]);
      setNewMemTitle("");
      setNewMemUrl("");
      setNewMemVideoUrl("");
      setNewMemDesc("");
      toast.success("स्कूल मेमोरी वेबसाइट गैलरी में जुड़ गई!");
    } catch {
      toast.error("मेमोरी सेव करने में समस्या आई।");
    } finally {
      setAddingMem(false);
    }
  };

  const handleDeleteMemoryItem = async (itemId: string) => {
    try {
      await deleteSchoolGalleryItem(school.id, itemId);
      setGalleryItems((prev) => prev.filter((x) => x.id !== itemId));
      try {
        const curRaw = localStorage.getItem(`school_memories_${school.id}`);
        if (curRaw) {
          const cur = JSON.parse(curRaw);
          if (Array.isArray(cur)) {
            localStorage.setItem(
              `school_memories_${school.id}`,
              JSON.stringify(cur.filter((x: any) => x.id !== itemId))
            );
          }
        }
      } catch {}
      toast.success("गैलरी से फोटो हटाई गई।");
    } catch {
      toast.error("हटाने में समस्या आई।");
    }
  };

  const toggleTeacherVisibility = (teacherId: string) => {
    setHiddenTeacherIds((prev) =>
      prev.includes(teacherId) ? prev.filter((id) => id !== teacherId) : [...prev, teacherId]
    );
  };

  const isNativeApk = isAndroidNativeWebView();
  const directSchoolUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?school=${encodeURIComponent(school.id)}`
      : `/?school=${encodeURIComponent(school.id)}`;

  const handleOpenWebsitePreview = () => {
    if (isNativeApk) {
      const opened = safeOpenExternalUrl(appendOpenInChromeParam(directSchoolUrl));
      if (opened) {
        toast.success("Live School Website Chrome browser me khul rahi hai...");
      } else {
        toast.info(directSchoolUrl);
      }
      return;
    }
    onPreviewWebsite();
  };

  if (!hasCustomWebsite) {
    return (
      <div className="w-full max-w-3xl mx-auto min-w-0 p-3 sm:p-6 space-y-5 overflow-x-hidden">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <button
            type="button"
            onClick={handleOpenWebsitePreview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition cursor-pointer"
          >
            {isNativeApk ? <ExternalLink className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
            <span>{isNativeApk ? "Open Live Website" : "Default Website देखें"}</span>
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border-2 border-amber-300 dark:border-amber-700/70 rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
              Custom Website CMS — 👑 Elite Plan Required
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              आपका स्कूल अभी <strong>⚡ Lite Plan</strong> पर है। Lite प्लान में आपकी वेबसाइट पर{" "}
              <strong>Default School Website</strong> (स्कूल का नाम, पता, क्लास फ़ीस व ऑनलाइन एडमिशन फॉर्म) लाइव रहता है —
              कस्टम फोटो, बैनर, प्रिंसिपल/टीचर फोटो या गैलरी बदलाव नहीं किए जा सकते।
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left max-w-xl mx-auto text-xs pt-2">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
              <p className="font-black text-blue-700 dark:text-blue-400">⚡ Lite Plan (Current)</p>
              <p className="text-slate-600 dark:text-slate-400">
                डिफ़ॉल्ट स्कूल डेटा, फ़ीस टेबल व ऑनलाइन एडमिशन 2027–28 (No Custom Photos/CMS)
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-1">
              <p className="font-black text-amber-800 dark:text-amber-300 flex items-center gap-1">
                <Crown className="w-3.5 h-3.5" />
                <span>Elite / White-Label Plan</span>
              </p>
              <p className="text-amber-900/80 dark:text-amber-200/80">
                कस्टम हीरो बैनर, प्रिंसिपल व टीचर फोटो, मेमोरीज़ गैलरी व कस्टम वेबसाइट एडिटिंग अनलॉक
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {onUpgradePlan && (
              <button
                type="button"
                onClick={onUpgradePlan}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>Upgrade to Elite Plan</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenWebsitePreview}
              className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              {isNativeApk ? <ExternalLink className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
              <span>{isNativeApk ? "Open Live Website" : "View Default School Website"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(directSchoolUrl);
      setCopiedLink(true);
      toast.success("डायरेक्ट वेबसाइट लिंक कॉपी हो गया!");
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      toast.info(directSchoolUrl);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto min-w-0 space-y-5 pb-12 overflow-x-hidden">
      {/* Top Action Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 min-w-0">
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="p-2 min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm sm:text-lg font-black text-slate-900 dark:text-white flex items-start sm:items-center gap-2 flex-wrap break-words">
              <Globe className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5 sm:mt-0" />
              <span className="min-w-0 break-words">Website Manager &amp; CMS (स्कूल वेबसाइट कंट्रोल)</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words leading-relaxed">
              {school.name} की पब्लिक वेबसाइट के बैनर, प्रिंसिपल संदेश, शिक्षक फोटो व मेमोरी गैलरी यहाँ से बदलें।
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={handleCopyShareUrl}
            className="px-3 py-2 min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
            <span>{copiedLink ? "लिंक कॉपी हुआ" : "Share Link"}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowThemeStudio(true)}
            className="px-3 py-2 min-h-[40px] rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5 shrink-0" />
            <span>Theme Studio</span>
            <span className="inline-flex items-center gap-0.5">
              <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: activeWebTheme.primaryColor }} />
              <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: activeWebTheme.accentColor }} />
            </span>
          </button>
          <button
            type="button"
            onClick={handleOpenWebsitePreview}
            className="px-3 py-2 min-h-[40px] rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {isNativeApk ? <ExternalLink className="w-3.5 h-3.5 shrink-0" /> : <Eye className="w-3.5 h-3.5 shrink-0" />}
            <span>{isNativeApk ? "Open Live Website" : "Preview Website"}</span>
          </button>
          <button
            type="button"
            onClick={handleSaveWebsiteConfig}
            disabled={saving}
            className="px-3.5 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : <Save className="w-3.5 h-3.5 shrink-0" />}
            <span>{saving ? "Saving..." : "Save Website Changes"}</span>
          </button>
        </div>
      </div>

      {/* CMS Section Tabs */}
      <div className="w-full max-w-full min-w-0 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {[
          { id: "hero", label: "Hero Banner & Admission", icon: Sparkles },
          { id: "campus", label: `Campus Photos (${campusFacilities.length})`, icon: Building2 },
          {
            id: "offer",
            label:
              offerEnabled && offerDiscountPercent > 0
                ? `Admission Offer (${offerDiscountPercent}% OFF)`
                : "Admission Offer (% OFF)",
            icon: Percent,
          },
          { id: "leadership", label: "Leadership, Roles & USPs", icon: ShieldCheck },
          { id: "teachers", label: `Teachers & Photos (${teachers.length})`, icon: Users },
          { id: "memories", label: `Memories & Gallery (${galleryItems.length})`, icon: Camera },
          { id: "contact", label: "Contact, Social & Map", icon: MapPin },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3.5 py-2.5 min-h-[40px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-2 border transition cursor-pointer ${
                active
                  ? "bg-slate-900 text-white border-slate-900 dark:bg-indigo-600 dark:border-indigo-500"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: HERO BANNER & ADMISSIONS */}
      {activeTab === "hero" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-5 min-w-0 max-w-full">
          {/* Dual Session Visibility Box: Website Session vs App Session */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="min-w-0 flex-1">
                <h3 className="text-xs font-black text-indigo-950 dark:text-indigo-200 break-words">
                  Website &amp; Online Admission Session Control (वेबसाइट सत्र नियंत्रण)
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 break-words">
                  School App का सक्रिय सत्र:{" "}
                  <strong className="text-emerald-700 dark:text-emerald-300">
                    {activeAppSession?.name ? formatCleanSessionName(activeAppSession.name) : getDynamicAcademicSessionLabel()}
                  </strong>{" "}
                  · वेबसाइट पर कौन-सा सत्र दिखाना है, यहाँ से अपनी मर्जी से चुनें या लिखें।
                </p>
              </div>
              {activeAppSession?.name && (
                <button
                  type="button"
                  onClick={() => {
                    const clean = formatCleanSessionName(activeAppSession.name);
                    setAdmissionSessionLabel(clean);
                    setWebsiteSessionId(activeAppSession.id);
                    if (!heroBadgeText.trim() || /^Admissions Open\s*·\s*Session/i.test(heroBadgeText.trim())) {
                      setHeroBadgeText(`Admissions Open · Session ${clean}`);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer shrink-0"
                >
                  App वाला सत्र ({formatCleanSessionName(activeAppSession.name)}) चुनें
                </button>
              )}
            </div>

            {cmsSessions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {cmsSessions.map((s) => {
                  const clean = formatCleanSessionName(s.name);
                  const isSelected =
                    formatCleanSessionName(admissionSessionLabel).toLowerCase() === clean.toLowerCase();
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setAdmissionSessionLabel(clean);
                        setWebsiteSessionId(s.id);
                        if (!heroBadgeText.trim() || /^Admissions Open\s*·\s*Session/i.test(heroBadgeText.trim())) {
                          setHeroBadgeText(`Admissions Open · Session ${clean}`);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                        isSelected
                          ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                          : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                      }`}
                    >
                      {clean} {s.active ? "(App Active)" : ""}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                Admission Session Label (वेबसाइट सत्र नाम)
              </label>
              <input
                type="text"
                value={admissionSessionLabel}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setAdmissionSessionLabel(nextVal);
                  setWebsiteSessionId("");
                  const cleanNext = formatCleanSessionName(nextVal);
                  if (nextVal.trim() && (!heroBadgeText.trim() || /^Admissions Open\s*·\s*Session/i.test(heroBadgeText.trim()))) {
                    setHeroBadgeText(`Admissions Open · Session ${cleanNext}`);
                  }
                }}
                placeholder="e.g. 2027-28"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 font-bold"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                Top Admission Kicker / Badge Text
              </label>
              <input
                type="text"
                value={heroBadgeText}
                onChange={(e) => setHeroBadgeText(e.target.value)}
                placeholder="Admissions Open · Session 2027-28"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 font-semibold"
              />
            </div>

            <div className="md:col-span-2">
              <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                School Name (स्कूल का नाम)
              </label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="e.g. Life Maker Public School"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 font-bold"
              />
            </div>

            <div className="md:col-span-2">
              <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                Main Website Headline (मुख्य शीर्षक)
              </label>
              <input
                type="text"
                value={heroHeadline}
                onChange={(e) => setHeroHeadline(e.target.value)}
                placeholder="Future-Ready Campus, Smart Attendance & Transparent Parent Connect"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 font-bold"
              />
            </div>

            <div className="md:col-span-2">
              <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                Hero Subheadline / Description (विवरण)
              </label>
              <textarea
                rows={2}
                value={heroSubheadline}
                onChange={(e) => setHeroSubheadline(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                School Tagline
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Excellence in Education & Discipline"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                Brand Accent Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={bannerColor}
                  onChange={(e) => setBannerColor(e.target.value)}
                  className="w-11 h-10 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                />
                <input
                  type="text"
                  value={bannerColor}
                  onChange={(e) => setBannerColor(e.target.value)}
                  className="flex-1 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* Hero Banner Image Upload + Preview */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-4 items-center min-w-0">
            <div className="md:col-span-7 min-w-0 space-y-2.5 text-xs">
              <label className="font-bold text-slate-700 dark:text-slate-200 block break-words">
                School Hero Banner Image (WebP/JPEG ऑटो-कम्प्रेशन ≤ 250 KB)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold inline-flex items-center gap-2 cursor-pointer">
                  {uploadingKey === "hero" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>{uploadingKey === "hero" ? "Compressing..." : "Upload Campus Banner Photo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      handleCompressAndSet(e.target.files?.[0], "hero", (url) => setHeroBannerUrl(url))
                    }
                  />
                </label>
                {heroBannerUrl && (
                  <button
                    type="button"
                    onClick={() => setHeroBannerUrl("")}
                    className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 font-bold cursor-pointer"
                  >
                    Reset to Default
                  </button>
                )}
              </div>
              <input
                type="text"
                value={heroBannerUrl}
                onChange={(e) => setHeroBannerUrl(e.target.value)}
                placeholder="Or paste Image URL..."
                className="w-full min-w-0 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-xs"
              />
            </div>
            <div className="md:col-span-5 min-w-0 w-full aspect-video max-h-56 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 flex items-center justify-center">
              {heroBannerUrl && !bannerImgError ? (
                <img
                  src={heroBannerUrl}
                  alt="Hero Banner Preview"
                  onError={() => setBannerImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-4 text-xs text-slate-400 space-y-1">
                  <ImageIcon className="w-6 h-6 mx-auto mb-1 opacity-60" />
                  <p className="font-semibold text-slate-300">
                    {bannerImgError ? "Banner Image Could Not Load" : "Default School Campus Image Active"}
                  </p>
                  {bannerImgError && (
                    <p className="text-[11px] text-amber-300/90">
                      Link invalid ya expired hai — upar se photo upload karein ya Reset dabayein.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Quick Jump to Campus Facilities & Extra School Photos */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="min-w-0">
              <p className="font-bold text-slate-900 dark:text-white">
                Campus Facilities &amp; School Photos ({campusFacilities.length} Cards)
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Fees पेज के नीचे दिखने वाली स्कूल की तस्वीरें (Safe Academic Block, STEM Lab, Sports Arena) बदलें या स्कूल की नई तस्वीरें जोड़ें।
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("campus")}
              className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Manage Campus Photos</span>
            </button>
          </div>

          {/* Top Publicity Ticker / Scrolling Marquee Editor */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5 text-sm">
                  <Megaphone className="w-4 h-4 text-amber-500" />
                  <span>Top Scrolling Publicity Ticker (ऊपर वाली चलती हुई प्रचार पट्टी)</span>
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  वेबसाइट के सबसे ऊपर धीरे-धीरे (और स्वाइप होने वाली) पट्टी में स्कूल के प्रचार की पूरी जानकारी दिखेगी — <strong>Email ID को छोड़कर</strong>। हर नई लाइन या <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">|</code> से अलग पॉइंट जुड़ते हैं।
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const generated = buildDefaultSchoolTickerItems({
                      school: {
                        ...school,
                        tagline,
                        phone,
                        address,
                        principalName,
                        websiteConfig: {
                          ...existingCfg,
                          whatsappNumber,
                          officeHours,
                        },
                      },
                      sessionLabel: admissionSessionLabel || defaultSession,
                      admissionsOpen,
                      highlights,
                    });
                    setTopTickerText(generated.join("\n"));
                    toast.success("स्कूल प्रचार के मुख्य पॉइंट्स (Email के बिना) भर दिए गए!");
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-400/40 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Auto-Fill Promo Details (No Email)</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={topTickerEnabled}
                  onChange={(e) => setTopTickerEnabled(e.target.checked)}
                  className="w-4 h-4 accent-amber-500"
                />
                <span>Enable Top Scrolling &amp; Swipeable Publicity Bar</span>
              </label>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <span className="font-bold text-slate-600 dark:text-slate-300">Scroll Speed (रफ़्तार):</span>
                <select
                  value={topTickerSpeed}
                  onChange={(e) => setTopTickerSpeed(e.target.value as "slow" | "normal" | "fast")}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold"
                >
                  <option value="slow">Slow (आस्ते-आस्ते · Default)</option>
                  <option value="normal">Normal</option>
                  <option value="fast">Fast</option>
                </select>
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Custom Publicity Ticker Lines (प्रचार संदेश — हर लाइन अलग आइटम बनेगी, खाली छोड़ने पर ऑटो-जनरेट होगा)
              </label>
              <textarea
                rows={4}
                value={topTickerText}
                onChange={(e) => setTopTickerText(e.target.value)}
                placeholder={`उदाहरण (हर लाइन में एक प्रचार जानकारी लिखें, Email ID न लिखें):\n${school.name} — Quality Education & Smart Campus\nAdmissions Open Session ${admissionSessionLabel || defaultSession}\nAdmission Helpline: ${phone || "9525400122"}\nCampus Address: ${address || "Main Road"}\nSmart Classrooms · AI Face Attendance · Safe Transport`}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 leading-relaxed"
              />
              {(() => {
                const previewItems =
                  parseCustomTickerItems(topTickerText).length > 0
                    ? parseCustomTickerItems(topTickerText)
                    : buildDefaultSchoolTickerItems({
                        school: {
                          ...school,
                          tagline,
                          phone,
                          address,
                          principalName,
                          websiteConfig: {
                            ...existingCfg,
                            whatsappNumber,
                            officeHours,
                          },
                        },
                        sessionLabel: admissionSessionLabel || defaultSession,
                        admissionsOpen,
                        highlights,
                      });
                return (
                  <div className="mt-2 p-2.5 w-full max-w-full min-w-0 rounded-xl bg-[#070D19] text-slate-200 border border-slate-800 overflow-x-auto no-scrollbar">
                    <div className="flex items-center gap-3 whitespace-nowrap text-[11px] w-max">
                      <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider shrink-0">
                        Live Strip Preview:
                      </span>
                      {previewItems.map((it, i) => (
                        <React.Fragment key={i}>
                          <span className="text-slate-100">{it}</span>
                          {i < previewItems.length - 1 && <span className="text-amber-400">•</span>}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Toggles */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-6 text-xs">
            <label className="flex items-center gap-2.5 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={admissionsOpen}
                onChange={(e) => setAdmissionsOpen(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
              <span>Show "Admissions Open" Banner &amp; Apply Online CTA</span>
            </label>
            <label className="flex items-center gap-2.5 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={entranceExamEnabled}
                onChange={(e) => setEntranceExamEnabled(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
              <span>Enable Online Entrance Exam on Public Website (Class 1–8)</span>
            </label>
            <label className="flex items-center gap-2.5 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={isDefaultPublic}
                onChange={(e) => setIsDefaultPublic(e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
              <span>Set as Default Landing School on Public Website (/)</span>
            </label>
          </div>
        </div>
      )}

      {/* TAB 1.2: CAMPUS FACILITIES & SCHOOL PHOTOS (FEES TAB INFRASTRUCTURE SECTION) */}
      {activeTab === "campus" && (
        <div className="space-y-5 text-xs min-w-0 max-w-full">
          {/* Top Summary + Add More School Photos Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>Campus Facilities &amp; School Photos (कैंपस की तस्वीरें बदलें और नई जोड़ें)</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  यहाँ से आप वेबसाइट के <strong>Fees → Campus Facilities &amp; Infrastructure</strong> सेक्शन की पुरानी तस्वीरों को अपनी स्कूल की असली फोटो से{" "}
                  <strong>Replace</strong> कर सकते हैं और स्कूल की <strong>जितनी चाहें उतनी नई फोटो</strong> जोड़ सकते हैं।
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleRestoreDefaultFacilities}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Defaults</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveWebsiteConfig}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{saving ? "Saving..." : "Save Photos"}</span>
                </button>
              </div>
            </div>

            {/* Add Extra School Pictures Panel */}
            <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/70 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <h4 className="font-black text-indigo-950 dark:text-indigo-100 flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Add More School Pictures (स्कूल की और फोटो जोड़ें)</span>
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    एक साथ 1 या कई स्कूल फोटो (बिल्डिंग, क्लासरूम, लाइब्रेरी, बस, कंप्यूटर लैब, प्लेग्राउंड) गैलरी से चुनें।
                  </p>
                </div>
                <label className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-xs">
                  {uploadingKey === "campus_multi" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Images className="w-4 h-4" />
                  )}
                  <span>
                    {uploadingKey === "campus_multi" ? "Uploading Photos..." : "+ Add School Photos (Multi-Select)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadMultipleFacilityPhotos(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1 border-t border-indigo-200/70 dark:border-indigo-800/50">
                <input
                  type="text"
                  value={campusNewTitleDraft}
                  onChange={(e) => setCampusNewTitleDraft(e.target.value)}
                  placeholder="Optional Title (e.g. Library, Computer Lab, School Bus)"
                  className="sm:col-span-4 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 font-semibold"
                />
                <input
                  type="text"
                  value={campusNewDescDraft}
                  onChange={(e) => setCampusNewDescDraft(e.target.value)}
                  placeholder="Short description (optional)"
                  className="sm:col-span-4 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400"
                />
                <div className="sm:col-span-4 flex gap-2">
                  <input
                    type="text"
                    value={campusNewUrlDraft}
                    onChange={(e) => setCampusNewUrlDraft(e.target.value)}
                    placeholder="Or paste Image URL..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={handleAddFacilityCardByUrl}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Facility / Campus Cards Editor Grid */}
            {campusFacilities.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-700 space-y-3">
                <Building2 className="w-8 h-8 mx-auto text-slate-400" />
                <p className="text-slate-600 dark:text-slate-300 font-semibold">
                  अभी कोई Campus Photo कार्ड नहीं है। ऊपर "+ Add School Photos" से फोटो जोड़ें या डिफ़ॉल्ट 3 कार्ड वापस लाएं।
                </p>
                <button
                  type="button"
                  onClick={handleRestoreDefaultFacilities}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Default 3 Facility Cards</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {campusFacilities.map((fac, idx) => {
                  const rawCustomUrl = (fac.imageUrl || "").trim();
                  const hasCustomUrl = Boolean(
                    rawCustomUrl &&
                      !rawCustomUrl.startsWith("fbmedia://") &&
                      !rawCustomUrl.startsWith("rtdbmedia://")
                  );
                  const fallbackSrc = resolveDefaultFacilityImage(fac.defaultSlot);
                  const imgFailed = Boolean(campusImgErrorMap[fac.id]);
                  const previewSrc = hasCustomUrl && !imgFailed ? resolveTelegramUrl(rawCustomUrl) : fallbackSrc;
                  const isBusy = uploadingKey === `campus_${fac.id || idx}`;

                  return (
                    <div
                      key={fac.id || idx}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <div className="aspect-[4/3] bg-slate-950 relative overflow-hidden">
                          <img
                            src={previewSrc}
                            alt={fac.title || `Campus Photo ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            onLoad={(e) => {
                              if (e.currentTarget.naturalWidth === 0 && hasCustomUrl && !imgFailed) {
                                setCampusImgErrorMap((prev) => ({ ...prev, [fac.id]: true }));
                              }
                            }}
                            onError={() => {
                              if (hasCustomUrl && !imgFailed) {
                                setCampusImgErrorMap((prev) => ({ ...prev, [fac.id]: true }));
                              }
                            }}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                hasCustomUrl && !imgFailed
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-900/85 text-slate-200 border border-white/15"
                              }`}
                            >
                              {hasCustomUrl && !imgFailed
                                ? "Custom Photo"
                                : fac.defaultSlot
                                ? "Default Photo"
                                : "Fallback Photo"}
                            </span>
                            {imgFailed && hasCustomUrl && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-600 text-white">
                                Old Link Broken
                              </span>
                            )}
                          </div>
                          <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveFacilityCard(idx, -1)}
                              disabled={idx === 0}
                              className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white disabled:opacity-35 cursor-pointer"
                              title="Move Left"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveFacilityCard(idx, 1)}
                              disabled={idx === campusFacilities.length - 1}
                              className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white disabled:opacity-35 cursor-pointer"
                              title="Move Right"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-center inline-flex items-center justify-center gap-1.5 cursor-pointer">
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Camera className="w-3.5 h-3.5" />
                              )}
                              <span>{isBusy ? "Uploading..." : "Replace Photo"}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  void handleReplaceFacilityPhoto(idx, e.target.files?.[0]);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                            {rawCustomUrl && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCampusFacilities((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, imageUrl: "" } : item))
                                  );
                                  setCampusImgErrorMap((prev) => {
                                    const next = { ...prev };
                                    delete next[fac.id];
                                    return next;
                                  });
                                }}
                                className="py-2 px-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                                title={fac.defaultSlot ? "Reset to Default Picture" : "Clear Image URL"}
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>{fac.defaultSlot ? "Default" : "Clear"}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setCampusFacilities((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="py-2 px-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 font-bold inline-flex items-center justify-center cursor-pointer"
                              title="Remove Card"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div>
                            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                              Card Title
                            </label>
                            <input
                              type="text"
                              value={fac.title}
                              onChange={(e) =>
                                setCampusFacilities((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, title: e.target.value } : item
                                  )
                                )
                              }
                              placeholder="e.g. Safe Academic Block"
                              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-bold"
                            />
                          </div>

                          <div>
                            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                              Description
                            </label>
                            <textarea
                              rows={2}
                              value={fac.description || ""}
                              onChange={(e) =>
                                setCampusFacilities((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, description: e.target.value } : item
                                  )
                                )
                              }
                              placeholder="Short description shown below the photo..."
                              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                            />
                          </div>

                          <div>
                            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                              Image URL (Optional)
                            </label>
                            <input
                              type="text"
                              value={fac.imageUrl || ""}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCampusFacilities((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, imageUrl: val } : item))
                                );
                                setCampusImgErrorMap((prev) => {
                                  if (!prev[fac.id]) return prev;
                                  const next = { ...prev };
                                  delete next[fac.id];
                                  return next;
                                });
                              }}
                              placeholder="Upload photo above or paste URL..."
                              className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-[11px]"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1.5: ADMISSION OFFER (% OFF + MULTIPLE OFFER PHOTOS CAROUSEL + LIVE PACKAGE PREVIEW) */}
      {activeTab === "offer" && (
        <div className="space-y-5 text-xs min-w-0 max-w-full">
          {/* Card 1: Offer Activation & % Discount Controls */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-5 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800 min-w-0">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                  <Tag className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Admission Offer &amp; Package Discount Control (एडमिशन ऑफर व % छूट)</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 break-words">
                  यहाँ जितना <strong>% OFF</strong> सेट करेंगे, पब्लिक वेबसाइट और ऑनलाइन एडमिशन पोर्टल पर अभिभावकों को पूरा कक्षा-वार एडमिशन पैकेज (किस मद का कितना पैसा) और उतने % की छूट अपने-आप दिख जाएगी।
                </p>
              </div>
              <label className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-slate-950 text-white border border-amber-400/40 font-bold cursor-pointer shrink-0 self-start sm:self-auto">
                <input
                  type="checkbox"
                  checked={offerEnabled}
                  onChange={(e) => setOfferEnabled(e.target.checked)}
                  className="w-4 h-4 accent-amber-400"
                />
                <span>{offerEnabled ? "Offer Active on Website ✓" : "Enable Offer Showcase"}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-w-0">
              {/* % OFF Input + Quick Presets */}
              <div className="md:col-span-5 min-w-0 p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-300/80 dark:border-amber-800/70 space-y-3">
                <label className="font-black text-slate-900 dark:text-amber-200 flex items-center justify-between gap-2 flex-wrap">
                  <span>Admission Offer Discount (% OFF)</span>
                  <span className="font-mono text-base text-amber-700 dark:text-amber-400 tabular-nums">
                    {offerDiscountPercent}% OFF
                  </span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={offerDiscountPercent}
                    onChange={(e) =>
                      setOfferDiscountPercent(Math.max(0, Math.min(90, Number(e.target.value || 0))))
                    }
                    className="w-28 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-amber-300 dark:border-amber-700 font-mono text-base font-black text-slate-900 dark:text-white tabular-nums"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {[0, 10, 15, 20, 25, 50].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          setOfferDiscountPercent(pct);
                          if (pct > 0 && !offerEnabled) setOfferEnabled(true);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg font-bold tabular-nums border cursor-pointer transition ${
                          offerDiscountPercent === pct
                            ? "bg-slate-950 text-amber-400 border-slate-950 dark:bg-amber-400 dark:text-slate-950"
                            : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400"
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Discount Scope (छूट किस पर लागू होगी?)
                  </label>
                  <select
                    value={offerApplyScope}
                    onChange={(e) =>
                      setOfferApplyScope(e.target.value === "admission_only" ? "admission_only" : "all")
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-semibold"
                  >
                    <option value="all">Full Admission Package (पूरे एडमिशन पैकेज पर % OFF)</option>
                    <option value="admission_only">Admission &amp; Registration Heads Only (प्रवेश/पंजीकरण पर)</option>
                  </select>
                </div>
              </div>

              {/* Offer Texts */}
              <div className="md:col-span-7 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Offer Kicker / Label
                  </label>
                  <input
                    type="text"
                    value={offerBadgeText}
                    onChange={(e) => setOfferBadgeText(e.target.value)}
                    placeholder="Special Admission Offer"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Valid Till / Deadline (अंतिम तिथि)
                  </label>
                  <input
                    type="text"
                    value={offerValidTill}
                    onChange={(e) => setOfferValidTill(e.target.value)}
                    placeholder="e.g. 31 March 2027"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Offer Headline (ऑफर मुख्य शीर्षक)
                  </label>
                  <input
                    type="text"
                    value={offerTitle}
                    onChange={(e) => setOfferTitle(e.target.value)}
                    placeholder="Early Bird Admission Package Offer"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 font-bold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Offer Subtitle / Highlight Note
                  </label>
                  <input
                    type="text"
                    value={offerSubtitle}
                    onChange={(e) => setOfferSubtitle(e.target.value)}
                    placeholder="Transparent class-wise package breakdown with instant admission savings."
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Footnote / Terms (शर्तें व नियम)
                  </label>
                  <input
                    type="text"
                    value={offerTermsNote}
                    onChange={(e) => setOfferTermsNote(e.target.value)}
                    placeholder="Applicable on new admissions & online applications."
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Multi-Image Offer Carousel Manager */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                  <Images className="w-4 h-4 text-indigo-600 dark:text-amber-400 shrink-0" />
                  <span>Multiple Offer Pictures &amp; Swipe Carousel ({offerImages.length} Photos)</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 break-words">
                  आप एक से अधिक ऑफर पोस्टर या कैंपस फोटो जोड़ सकते हैं — वेबसाइट पर एक स्लाइड दिखेगी और स्वाइप करने पर अगली फोटो आएगी।
                </p>
              </div>
              <label className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold inline-flex items-center gap-2 cursor-pointer shadow-xs">
                {uploadingKey === "offer_multi" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>{uploadingKey === "offer_multi" ? "Uploading..." : "Upload Offer Photos (Multiple)"}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadMultipleOfferImages(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <input
                type="text"
                value={offerUrlDraft}
                onChange={(e) => setOfferUrlDraft(e.target.value)}
                placeholder="Or paste Image URL (https://...)"
                className="sm:col-span-5 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
              />
              <input
                type="text"
                value={offerCaptionDraft}
                onChange={(e) => setOfferCaptionDraft(e.target.value)}
                placeholder="Optional slide caption (e.g. 20% Off Early Bird Poster)"
                className="sm:col-span-5 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
              />
              <button
                type="button"
                onClick={handleAddOfferImageUrl}
                className="sm:col-span-2 px-3 py-2 rounded-lg bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add URL</span>
              </button>
            </div>

            {offerImages.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">
                <Images className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="font-semibold">अभी कोई अलग Offer फोटो अपलोड नहीं हुई है।</p>
                <p className="text-[11px] mt-1">
                  ऊपर &ldquo;Upload Offer Photos (Multiple)&rdquo; से एक साथ कई फोटो चुनें — जब तक कोई फोटो न जुड़े, डिफ़ॉल्ट कैंपस फोटो स्लाइडर में दिखेगी।
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {offerImages.map((img, idx) => (
                  <div
                    key={img.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden flex flex-col justify-between"
                  >
                    <div className="relative aspect-[16/10] bg-slate-900">
                      <img src={img.url} alt={img.caption || `Offer Slide ${idx + 1}`} className="w-full h-full object-cover" />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-amber-300 text-[10px] font-mono font-bold">
                        Slide {idx + 1} / {offerImages.length}
                      </span>
                    </div>
                    <div className="p-3 space-y-2.5">
                      <input
                        type="text"
                        value={img.caption || ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          setOfferImages((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, caption: val } : x))
                          );
                        }}
                        placeholder="Slide caption (optional)..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveOfferImage(idx, -1)}
                            className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 disabled:opacity-40 cursor-pointer"
                            title="Move Left"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === offerImages.length - 1}
                            onClick={() => moveOfferImage(idx, 1)}
                            className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 disabled:opacity-40 cursor-pointer"
                            title="Move Right"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setOfferImages((prev) => prev.filter((_, i) => i !== idx))}
                          className="px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Card 3: Live Admission Package Breakdown Preview */}
          {cmsClasses.length > 0 && (() => {
            const previewCls =
              cmsClasses.find((c) => c.id === offerPreviewClassId) || cmsClasses[0];
            const previewPkg = computeClassAdmissionOfferBreakdown(previewCls, {
              enabled: true,
              discountPercent: offerDiscountPercent,
              applyScope: offerApplyScope,
            });
            return (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                      <Calculator className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Live Admission Package Breakdown Preview (कक्षा-वार पैकेज प्रीव्यू)</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5 break-words">
                      Online Admission → Fee Setup में सेट किए गए प्रत्येक मद पर {offerDiscountPercent}% OFF का लाइव कैलकुलेशन:
                    </p>
                  </div>
                  <select
                    value={previewCls.id}
                    onChange={(e) => setOfferPreviewClassId(e.target.value)}
                    className="w-full sm:w-auto max-w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-bold"
                  >
                    {cmsClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.section ? `(${c.section})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {previewPkg.items.map((it) => (
                    <div key={it.key} className="flex items-center justify-between gap-3 px-4 py-2.5 bg-slate-50/50 dark:bg-slate-950/50">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{it.label}</span>
                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        {it.discountAmount > 0 && (
                          <span className="text-slate-400 line-through">₹{it.originalAmount.toLocaleString("en-IN")}</span>
                        )}
                        <span className="font-black text-slate-950 dark:text-white">
                          ₹{it.finalAmount.toLocaleString("en-IN")}
                        </span>
                      </div>
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#070D19] text-white">
                    <div>
                      <span className="font-bold block">Total Admission Package ({previewCls.name})</span>
                      {previewPkg.offerDiscountTotal > 0 && (
                        <span className="text-[11px] text-emerald-400 font-semibold">
                          Offer Savings: -₹{previewPkg.offerDiscountTotal.toLocaleString("en-IN")} ({previewPkg.discountPercent}% OFF)
                        </span>
                      )}
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      {previewPkg.offerDiscountTotal > 0 && (
                        <span className="text-slate-400 line-through mr-2 text-xs">
                          ₹{previewPkg.originalTotal.toLocaleString("en-IN")}
                        </span>
                      )}
                      <span className="text-lg font-black text-amber-400">
                        ₹{previewPkg.discountedTotal.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 2: LEADERSHIP ROLES, PRINCIPAL DESK & DIGITAL USPs */}
      {activeTab === "leadership" && (
        <div className="space-y-5 min-w-0 max-w-full">
          {/* Card 1: Principal Desk (Separated from Director) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 text-xs min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-black text-slate-900 dark:text-white break-words">
                  Principal Desk (प्रिंसिपल — अलग प्रोफाइल व संदेश)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 break-words">
                  Principal का नाम, फोटो और संदेश वेबसाइट के &ldquo;From the Principal&apos;s Desk&rdquo; कार्ड पर दिखता है।
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold text-[11px] shrink-0">
                Role: Principal
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 min-w-0">
              <div className="md:col-span-4 min-w-0 flex flex-col items-center justify-center p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="w-28 h-28 rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
                  {principalPhotoUrl ? (
                    <img src={principalPhotoUrl} alt="Principal" className="w-full h-full object-cover" />
                  ) : (
                    <UserCheck className="w-10 h-10 text-slate-400" />
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <label className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
                    {uploadingKey === "principal" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                    <span>{principalPhotoUrl ? "Change Photo" : "Upload Photo"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleCompressAndSet(e.target.files?.[0], "principal", (url) => setPrincipalPhotoUrl(url))
                      }
                    />
                  </label>
                  {principalPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => setPrincipalPhotoUrl("")}
                      className="px-2.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={principalPhotoUrl}
                  onChange={(e) => setPrincipalPhotoUrl(e.target.value)}
                  placeholder="Or paste Principal photo URL..."
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-[11px]"
                />
              </div>
              <div className="md:col-span-8 min-w-0 space-y-3">
                <div>
                  <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Principal Name (प्रिंसिपल का नाम)
                  </label>
                  <input
                    type="text"
                    value={principalName}
                    onChange={(e) => setPrincipalName(e.target.value)}
                    placeholder="e.g. Dr. Shahid Khan"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    Principal&apos;s Message (अभिभावकों के लिए संदेश)
                  </label>
                  <textarea
                    rows={3}
                    value={principalMessage}
                    onChange={(e) => setPrincipalMessage(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">About School</label>
                  <textarea
                    rows={2}
                    value={aboutSchool}
                    onChange={(e) => setAboutSchool(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Separated Leadership & Website Team Roles */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 text-xs">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Separated Institutional &amp; Website Roles (सभी पद अलग-अलग नाम व फोटो)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Sub Principal, Director, Manager, Website Accountant और Tech &amp; Digital Media Incharge सभी के लिए अलग नाम व फोटो जोड़ें। ये पब्लिक वेबसाइट पर अलग-अलग कार्ड में दिखेंगे।
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                {
                  key: "sub_principal",
                  title: "Sub Principal (उप-प्रिंसिपल)",
                  name: subPrincipalName,
                  setName: setSubPrincipalName,
                  photo: subPrincipalPhotoUrl,
                  setPhoto: setSubPrincipalPhotoUrl,
                  placeholder: "e.g. Mohd. Tariq",
                },
                {
                  key: "director",
                  title: "Director (डायरेक्टर)",
                  name: directorName,
                  setName: setDirectorName,
                  photo: directorPhotoUrl,
                  setPhoto: setDirectorPhotoUrl,
                  placeholder: "e.g. Ehsan Hussain",
                },
                {
                  key: "manager",
                  title: "Manager (मैनेजर)",
                  name: managerName,
                  setName: setManagerName,
                  photo: managerPhotoUrl,
                  setPhoto: setManagerPhotoUrl,
                  placeholder: "e.g. Imran Ahmad",
                },
                {
                  key: "website_accountant",
                  title: "Accountant (Website Only)",
                  name: websiteAccountantName,
                  setName: setWebsiteAccountantName,
                  photo: websiteAccountantPhotoUrl,
                  setPhoto: setWebsiteAccountantPhotoUrl,
                  placeholder: "Website Accountant Name",
                  isWebsiteAccountant: true,
                },
                {
                  key: "digital_creator",
                  title: "Tech & Digital Media Incharge",
                  name: digitalCreatorName,
                  setName: setDigitalCreatorName,
                  photo: digitalCreatorPhotoUrl,
                  setPhoto: setDigitalCreatorPhotoUrl,
                  placeholder: "e.g. Tech & Media Incharge Name",
                },
              ].map((role) => {
                const busy = uploadingKey === role.key;
                const initials = (role.name || role.title).slice(0, 2).toUpperCase();
                return (
                  <div
                    key={role.key}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-slate-900 dark:text-white text-xs">{role.title}</span>
                        {role.isWebsiteAccountant && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                            <Calculator className="w-3 h-3" />
                            <span>Website</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-amber-400 font-black flex items-center justify-center shrink-0 border border-slate-300 dark:border-slate-700">
                          {role.photo ? (
                            <img src={role.photo} alt={role.title} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-sm">{initials}</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <label className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer text-[11px]">
                              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Camera className="w-3 h-3" />}
                              <span>{role.photo ? "Change Photo" : "Upload Photo"}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  handleCompressAndSet(e.target.files?.[0], role.key, (url) => role.setPhoto(url))
                                }
                              />
                            </label>
                            {role.photo && (
                              <button
                                type="button"
                                onClick={() => role.setPhoto("")}
                                className="px-2 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 font-bold text-[11px] cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            value={role.photo}
                            onChange={(e) => role.setPhoto(e.target.value)}
                            placeholder="Or paste photo URL..."
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-[11px]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1 text-[11px]">
                          Full Name
                        </label>
                        <input
                          type="text"
                          value={role.name}
                          onChange={(e) => role.setName(e.target.value)}
                          placeholder={role.placeholder}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 font-semibold"
                        />
                      </div>
                    </div>

                    {role.isWebsiteAccountant && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 flex items-center justify-between gap-2">
                        <span className="truncate">
                          School ERP Receipt Accountant:{" "}
                          <strong className="text-slate-700 dark:text-slate-300">
                            {school.accountantName || "Not Set"}
                          </strong>
                        </span>
                        {school.accountantName && (
                          <button
                            type="button"
                            onClick={() => setWebsiteAccountantName(school.accountantName || "")}
                            className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline shrink-0 cursor-pointer"
                          >
                            Copy ERP Name
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Card 3: Global Developer Profile (Default Across All Schools — Life Maker Only) */}
          <div className="bg-slate-900 text-white border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-400">
                  <Code2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <span>Developer Profile (Global — Life Maker)</span>
                    {!isSuperAdmin && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-amber-300 text-[10px] font-bold">
                        <Lock className="w-3 h-3" />
                        <span>Locked</span>
                      </span>
                    )}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {isSuperAdmin
                      ? "Super Admin (Life Maker) Control: Updating here changes the Developer name & photo across ALL schools."
                      : "यह डिफ़ॉल्ट Developer प्रोफाइल सभी स्कूलों की वेबसाइट पर एक जैसी रहती है। इसे केवल Life Maker (Super Admin) ही बदल सकते हैं।"}
                  </p>
                </div>
              </div>
            </div>

            {!isSuperAdmin ? (
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-800 border border-amber-400/30 flex items-center justify-center shrink-0">
                    {globalDeveloper.photoUrl ? (
                      <img
                        src={globalDeveloper.photoUrl}
                        alt={globalDeveloper.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-lg font-black text-amber-400">
                        {globalDeveloper.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-black text-white">{globalDeveloper.name}</div>
                    <div className="text-xs text-amber-400 font-semibold mt-0.5">
                      Developer · {globalDeveloper.roleTitle}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Powered by {globalDeveloper.organization}
                    </div>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-[11px] font-bold shrink-0">
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Life Maker Global Managed</span>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-4 flex flex-col items-center gap-2.5 p-3 rounded-xl bg-slate-900 border border-slate-800">
                    <div className="w-20 h-20 rounded-2xl overflow-hidden bg-slate-800 border border-amber-400/40 flex items-center justify-center">
                      {devDraftPhotoUrl ? (
                        <img src={devDraftPhotoUrl} alt={devDraftName} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-xl font-black text-amber-400">
                          {(devDraftName || "LM").slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <label className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black inline-flex items-center gap-1 cursor-pointer text-[11px]">
                        {uploadingKey === "global_dev" ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Camera className="w-3 h-3" />
                        )}
                        <span>Upload Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            handleCompressAndSet(e.target.files?.[0], "global_dev", (url) => setDevDraftPhotoUrl(url))
                          }
                        />
                      </label>
                      {devDraftPhotoUrl && (
                        <button
                          type="button"
                          onClick={() => setDevDraftPhotoUrl("")}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 text-rose-300 font-bold text-[11px] cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-300 block mb-1">Developer Name</label>
                      <input
                        type="text"
                        value={devDraftName}
                        onChange={(e) => setDevDraftName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-300 block mb-1">Organization / Brand</label>
                      <input
                        type="text"
                        value={devDraftOrg}
                        onChange={(e) => setDevDraftOrg(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="font-bold text-slate-300 block mb-1">Role / Designation</label>
                      <input
                        type="text"
                        value={devDraftRole}
                        onChange={(e) => setDevDraftRole(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="font-bold text-slate-300 block mb-1">Developer Photo URL (Optional)</label>
                      <input
                        type="text"
                        value={devDraftPhotoUrl}
                        onChange={(e) => setDevDraftPhotoUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white"
                      />
                    </div>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveGlobalDeveloper}
                    disabled={savingGlobalDev}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {savingGlobalDev ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{savingGlobalDev ? "Updating All Schools..." : "Save Global Developer (All Schools)"}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 text-xs">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              School Digital Strengths / USP Highlights (3 मुख्य विशेषताएं)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {highlights.map((hl, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  <label className="font-bold text-slate-500 block">Highlight {idx + 1} Title</label>
                  <input
                    type="text"
                    value={hl.title}
                    onChange={(e) =>
                      setHighlights((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-bold"
                  />
                  <label className="font-bold text-slate-500 block">Description</label>
                  <textarea
                    rows={3}
                    value={hl.description}
                    onChange={(e) =>
                      setHighlights((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x))
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TEACHERS PHOTOS & VISIBILITY */}
      {activeTab === "teachers" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 dark:text-white break-words">
                Teachers Website Showcase &amp; Photos (शिक्षक फोटो अपलोड)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 break-words">
                किसी भी शिक्षक की फोटो अपलोड करें (ऑटो कम्प्रेशन WebP/JPEG) या वेबसाइट पर दिखाना/छुपाना चुनें।
              </p>
            </div>
            {hasCustomWebsite && teachers.some((t) => !hiddenTeacherIds.includes(t.id)) && (
              <button
                type="button"
                onClick={() => setPreview3dTeachersOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white text-xs font-black inline-flex items-center gap-1.5 shadow cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Preview 3D Particle Showcase</span>
              </button>
            )}
          </div>

          {/* Elite 3D Particle Teacher Reveal Card */}
          {hasCustomWebsite ? (
            <div className="p-3.5 rounded-xl bg-gradient-to-r from-purple-50 via-indigo-50 to-amber-50 dark:from-purple-950/40 dark:via-indigo-950/35 dark:to-amber-950/20 border border-purple-200 dark:border-purple-800/60 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Wand2 className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span className="text-xs font-black text-slate-900 dark:text-white">
                    3D Particle Teacher Reveal (Website Showcase)
                  </span>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-400/40">
                    👑 ELITE
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  पब्लिक वेबसाइट के Faculty सेक्शन में सभी Visible शिक्षकों की फोटो + नाम 3D Sphere → Swirl → Morph एनीमेशन में दिखेंगी।
                </p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={enable3dTeacherReveal}
                  onChange={(e) => setEnable3dTeacherReveal(e.target.checked)}
                  className="w-4 h-4 accent-purple-600 rounded cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {enable3dTeacherReveal ? "ON (Save karein)" : "OFF"}
                </span>
              </label>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Teacher Photos &amp; 3D Particle Showcase (Elite Exclusive)</span>
                </p>
                <p className="text-[11px] text-amber-700 dark:text-amber-300/90 mt-0.5">
                  पब्लिक वेबसाइट पर शिक्षकों की फोटो व 3D Particle Reveal अनलॉक करने के लिए Elite / Ultra प्लान अपग्रेड करें।
                </p>
              </div>
              {onUpgradePlan && (
                <button
                  type="button"
                  onClick={onUpgradePlan}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer"
                >
                  Upgrade to Elite
                </button>
              )}
            </div>
          )}

          <TeacherParticleRevealModal
            isOpen={preview3dTeachersOpen}
            onClose={() => setPreview3dTeachersOpen(false)}
            schoolName={schoolName || school.name}
            teachers={teachers
              .filter((t) => !hiddenTeacherIds.includes(t.id))
              .map((t) => ({
                id: t.id,
                name: t.name,
                subtitle: t.designation || t.qualification || "Faculty",
                experience: t.experience,
                photoUrl: t.photoUrl,
              }))}
            autoPlayAll={true}
          />

          {teachers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
              पहले Staff / Teachers डायरेक्टरी में शिक्षक जोड़ें, वे यहाँ अपने-आप दिखेंगे।
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs min-w-0">
              {teachers.map((t) => {
                const isHidden = hiddenTeacherIds.includes(t.id);
                const busy = uploadingKey === `teacher_${t.id}`;
                return (
                  <div
                    key={t.id}
                    className={`p-4 rounded-xl border transition space-y-3 min-w-0 ${
                      isHidden
                        ? "bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 opacity-75"
                        : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-black flex items-center justify-center shrink-0">
                        {t.photoUrl ? (
                          <img src={t.photoUrl} alt={t.name} className="w-full h-full object-cover" />
                        ) : (
                          t.name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-black text-slate-900 dark:text-white truncate">{t.name}</h4>
                        <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold truncate">
                          {t.designation || t.qualification || "Faculty"}
                        </p>
                        {t.experience && <p className="text-[11px] text-slate-500">{t.experience}</p>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <label className="flex-1 py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-center inline-flex items-center justify-center gap-1.5 cursor-pointer">
                        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                        <span>{t.photoUrl ? "Change Photo" : "Upload Photo"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleTeacherPhotoUpload(t, e.target.files?.[0])}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => toggleTeacherVisibility(t.id)}
                        className={`py-2 px-3 rounded-lg border font-bold inline-flex items-center gap-1 cursor-pointer ${
                          isHidden
                            ? "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                            : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700"
                        }`}
                      >
                        {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{isHidden ? "Hidden" : "Visible"}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: MEMORIES & PHOTO GALLERY */}
      {activeTab === "memories" && (
        <div className="space-y-5 min-w-0 max-w-full">
          <form
            onSubmit={handleAddMemoryItem}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 text-xs min-w-0"
          >
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-emerald-600" />
              <span>Add School Memory / Photo to Website Gallery (वेबसाइट मेमोरी जोड़ें)</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={newMemTitle}
                  onChange={(e) => setNewMemTitle(e.target.value)}
                  placeholder="Annual Day Celebration"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">Category</label>
                <select
                  value={newMemCategory}
                  onChange={(e) => setNewMemCategory(e.target.value as SchoolGalleryItem["category"])}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="ANNUAL">Annual Fest</option>
                  <option value="SPORTS">Sports Meet</option>
                  <option value="EXPO">Science &amp; AI Expo</option>
                  <option value="CAMPUS">Campus Life</option>
                  <option value="TOUR">Picnic &amp; Tour</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">Date</label>
                <input
                  type="date"
                  value={newMemDate}
                  onChange={(e) => setNewMemDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">Media Type</label>
                <select
                  value={newMemMediaType}
                  onChange={(e) => setNewMemMediaType(e.target.value as "IMAGE" | "VIDEO")}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="IMAGE">Photo (WebP/JPEG)</option>
                  <option value="VIDEO">YouTube Video</option>
                </select>
              </div>
            </div>

            {newMemMediaType === "IMAGE" ? (
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                <label className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0">
                  {uploadingKey === "memory_new" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>{uploadingKey === "memory_new" ? "Compressing..." : "Upload Compressed Photo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      handleCompressAndSet(e.target.files?.[0], "memory_new", (url) => setNewMemUrl(url))
                    }
                  />
                </label>
                <input
                  type="text"
                  value={newMemUrl}
                  onChange={(e) => setNewMemUrl(e.target.value)}
                  placeholder="Or paste photo URL..."
                  className="flex-1 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
                />
              </div>
            ) : (
              <input
                type="text"
                value={newMemVideoUrl}
                onChange={(e) => setNewMemVideoUrl(e.target.value)}
                placeholder="Paste YouTube video link (https://youtube.com/watch?v=...)"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={newMemDesc}
                onChange={(e) => setNewMemDesc(e.target.value)}
                placeholder="Short caption or description..."
                className="flex-1 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={addingMem}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black cursor-pointer shrink-0"
              >
                {addingMem ? "Publishing..." : "Publish to Website Gallery"}
              </button>
            </div>
          </form>

          {/* Existing Gallery Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {galleryItems.map((item: any) => (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-video bg-slate-950 relative">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                    {item.mediaType === "VIDEO" && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold flex items-center gap-1">
                        <Video className="w-3 h-3" /> Video
                      </span>
                    )}
                  </div>
                  <div className="p-4 space-y-1">
                    <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                      {item.category} {item.date ? `· ${item.date}` : ""}
                    </div>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">{item.title}</h4>
                    {item.description && (
                      <p className="text-xs text-slate-500 line-clamp-2">{item.description}</p>
                    )}
                  </div>
                </div>
                <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleDeleteMemoryItem(item.id)}
                    className="px-3 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: CONTACT, SOCIAL LINKS, WHATSAPP GROUP & GOOGLE MAPS */}
      {activeTab === "contact" && (
        <div className="space-y-5 min-w-0 max-w-full">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs min-w-0">
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">Office Phone Number</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">WhatsApp Admission Desk Number</label>
              <input
                type="text"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">Official Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">Office Hours</label>
              <input
                type="text"
                value={officeHours}
                onChange={(e) => setOfficeHours(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">School Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">Google Maps Link (Optional)</label>
              <input
                type="text"
                value={googleMapsUrl}
                onChange={(e) => setGoogleMapsUrl(e.target.value)}
                placeholder="https://maps.google.com/?q=..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Official Social Media & WhatsApp Group Links */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 text-xs">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Official Social Pages &amp; WhatsApp Group (स्कूल के ऑफिशियल पेज और ग्रुप लिंक)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                जिस प्लेटफॉर्म का लिंक डालेंगे, वेबसाइट पर उसका आइकन तुरंत <strong>Active</strong> हो जाएगा और टैप करने पर यूज़र सीधे स्कूल के ऑफिशियल पेज/ग्रुप पर जाएँगे।
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(
                [
                  {
                    key: "instagram" as SocialPlatformKey,
                    label: "Instagram Official Page",
                    value: instagramUrl,
                    setValue: setInstagramUrl,
                    placeholder: "https://instagram.com/your_school or @your_school",
                    activeIconClass: "bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 text-white shadow-sm",
                    activeBorderClass: "border-pink-300 dark:border-pink-800 bg-pink-50/40 dark:bg-pink-950/20",
                  },
                  {
                    key: "youtube" as SocialPlatformKey,
                    label: "YouTube Official Channel",
                    value: youtubeUrl,
                    setValue: setYoutubeUrl,
                    placeholder: "https://youtube.com/@your_school",
                    activeIconClass: "bg-[#FF0000] text-white shadow-sm",
                    activeBorderClass: "border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20",
                  },
                  {
                    key: "facebook" as SocialPlatformKey,
                    label: "Facebook Official Page",
                    value: facebookUrl,
                    setValue: setFacebookUrl,
                    placeholder: "https://facebook.com/your_school_page",
                    activeIconClass: "bg-[#1877F2] text-white shadow-sm",
                    activeBorderClass: "border-blue-300 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20",
                  },
                  {
                    key: "whatsapp_group" as SocialPlatformKey,
                    label: "WhatsApp Official Group Invite Link",
                    value: whatsappGroupUrl,
                    setValue: setWhatsappGroupUrl,
                    placeholder: "https://chat.whatsapp.com/...",
                    activeIconClass: "bg-[#25D366] text-white shadow-sm",
                    activeBorderClass: "border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20",
                  },
                ]
              ).map((item) => {
                const normalized = normalizeSocialUrl(item.value, item.key);
                const isActive = Boolean(normalized);
                return (
                  <div
                    key={item.key}
                    className={`p-4 rounded-xl border transition space-y-2.5 ${
                      isActive
                        ? item.activeBorderClass
                        : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition ${
                            isActive
                              ? item.activeIconClass
                              : "bg-slate-200 dark:bg-slate-800 text-slate-400"
                          }`}
                        >
                          {renderSocialPlatformIcon(item.key, "w-4 h-4")}
                        </div>
                        <div className="min-w-0">
                          <div className="font-black text-slate-900 dark:text-white truncate">{item.label}</div>
                          <div className="text-[10px] font-bold">
                            {isActive ? (
                              <span className="text-emerald-600 dark:text-emerald-400">● Active on Website</span>
                            ) : (
                              <span className="text-slate-400">○ Inactive (Add link to activate)</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {isActive && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => safeOpenExternalUrl(normalized)}
                            className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                            title="Test Link"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => item.setValue("")}
                            className="p-1 rounded-lg text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-950/60 cursor-pointer"
                            title="Clear link"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <input
                      type="text"
                      value={item.value}
                      onChange={(e) => item.setValue(e.target.value)}
                      placeholder={item.placeholder}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-xs"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* PERSONAL SCHOOL ANDROID APP (.APK) UPLOAD & DOWNLOAD LINK */}
          {(() => {
            const resolvedApkFile = buildSchoolApkFileName(schoolName || school.name, customApkFileName);
            const liveApkLink = getSchoolApkAbsoluteUrl({
              id: school.id,
              code: school.code,
              name: schoolName || school.name,
            });
            const isUploadingApk = uploadingKey === "school_apk";
            return (
              <div className="bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/60 dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl p-5 sm:p-6 space-y-4 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Personal School Android App (.APK) on Website</span>
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                      यहाँ से अपने स्कूल की पर्सनल <strong>.apk</strong> फ़ाइल अपलोड या लिंक करें — वेबसाइट से डाउनलोड करने पर मोबाइल के Downloads फ़ोल्डर में सीधे <strong>{resolvedApkFile}</strong> फ़ाइल दिखेगी।
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleAutoBuildSchoolApk()}
                      disabled={autoBuildingApk || syncingApkBuild || isUploadingApk}
                      className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-60"
                    >
                      {autoBuildingApk ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>{autoBuildingApk ? "Starting Build..." : "Auto-Build Native APK"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSyncSchoolApkBuild()}
                      disabled={syncingApkBuild || autoBuildingApk}
                      className="px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                      title="Refresh GitHub Actions APK Build Status"
                    >
                      <RefreshCw className={`w-4 h-4 ${syncingApkBuild ? "animate-spin" : ""}`} />
                      <span>Refresh Status</span>
                    </button>
                    <label
                      className={`px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs ${
                        isUploadingApk ? "opacity-75 pointer-events-none" : ""
                      }`}
                    >
                      {isUploadingApk ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>{isUploadingApk ? `Uploading ${apkUploadProgress}%` : "Upload School .APK"}</span>
                      <input
                        type="file"
                        accept=".apk,application/vnd.android.package-archive"
                        className="hidden"
                        disabled={isUploadingApk}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          void handleUploadCustomApk(f);
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* SCHOOL APP LOGO / LAUNCHER ICON PICKER */}
                {(() => {
                  const previewLogoRaw = cleanLogoUrl(apkLogoUrl);
                  const previewLogoSrc =
                    previewLogoRaw && !isAppLogo(previewLogoRaw)
                      ? resolveTelegramUrl(previewLogoRaw)
                      : "";
                  const isUploadingLogo = uploadingKey === "apk_logo";
                  return (
                    <div className="p-3.5 rounded-xl bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-800/80 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                        {previewLogoSrc ? (
                          <img
                            src={previewLogoSrc}
                            alt="School APK Logo Preview"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-slate-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-black text-slate-900 dark:text-white text-xs">
                              School App Logo (.APK Launcher Icon)
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              Yahi logo phone home screen par aapke app ka icon aur splash logo banega.
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <label
                              className={`min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                                isUploadingLogo ? "opacity-75 pointer-events-none" : ""
                              }`}
                            >
                              {isUploadingLogo ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Camera className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {isUploadingLogo
                                  ? "Processing..."
                                  : previewLogoSrc
                                  ? "Change Logo"
                                  : "Add School Logo"}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                disabled={isUploadingLogo}
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = "";
                                  void handleUploadApkLogo(f);
                                }}
                              />
                            </label>
                            {previewLogoSrc && (
                              <button
                                type="button"
                                onClick={() => void handleClearApkLogo()}
                                className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-300 font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                                title="Remove Custom Logo"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          type="url"
                          value={apkLogoUrl}
                          onChange={(e) => {
                            setApkLogoUrl(e.target.value);
                            setApkLogoDataUrl("");
                          }}
                          placeholder="Ya direct School Logo Image URL paste karein (https://...)"
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-[11px]"
                        />
                      </div>
                    </div>
                  );
                })()}

                {(school.customDomain || apkBuildStatus !== "idle" || apkBuildRunUrl || apkBuildError) && (
                  <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-950/90 border border-emerald-200 dark:border-emerald-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                    <div className="space-y-0.5">
                      {school.customDomain && (
                        <div className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-indigo-500" />
                          <span>Assigned Domain:</span>
                          <code className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{school.customDomain}</code>
                        </div>
                      )}
                      {apkBuildError && (
                        <div className="text-red-600 dark:text-red-400 font-semibold">{apkBuildError}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full font-black uppercase text-[10px] ${
                        apkBuildStatus === "ready"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300"
                          : apkBuildStatus === "building" || apkBuildStatus === "queued"
                          ? "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300"
                          : apkBuildStatus === "failed"
                          ? "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}>
                        Build: {apkBuildStatus}
                      </span>
                      {apkBuildRunUrl && (
                        <a
                          href={apkBuildRunUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-600 dark:text-indigo-400 font-bold inline-flex items-center gap-1 hover:underline"
                        >
                          <span>Build Logs</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* CUSTOM APK DEVELOPER CREDIT NAME (ULTRA + SUPER ADMIN ONLY) */}
                <div
                  className={`p-3.5 rounded-xl border space-y-2 ${
                    canCustomizeApkDeveloper
                      ? "bg-white dark:bg-slate-950 border-indigo-200 dark:border-indigo-800/80"
                      : "bg-slate-100/90 dark:bg-slate-900/80 border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-black text-slate-800 dark:text-slate-100">
                      <Code2 className="w-4 h-4 text-indigo-500" />
                      <span>Custom APK Developer Credit (&ldquo;DEVELOPED BY ...&rdquo;)</span>
                    </div>
                    {canCustomizeApkDeveloper ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300">
                        <Crown className="w-3 h-3" />
                        <span>{isSuperAdmin && !isSchoolUltraPlan(school) ? "Super Admin Override" : "ULTRA Unlocked"}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        <Lock className="w-3 h-3" />
                        <span>Locked · ULTRA Only</span>
                      </span>
                    )}
                  </div>

                  {canCustomizeApkDeveloper ? (
                    <>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          maxLength={40}
                          value={apkDeveloperName}
                          onChange={(e) => setApkDeveloperName(e.target.value)}
                          placeholder="Default: NADIM ANWAR (apna naam ya brand likhein)"
                          className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-slate-900 dark:text-white font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveApkDeveloperName()}
                          disabled={savingApkDevName}
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
                        >
                          {savingApkDevName ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                          <span>{savingApkDevName ? "Saving..." : "Save Dev Name"}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Live Preview:{" "}
                        <strong className="font-mono text-indigo-600 dark:text-indigo-300">
                          DEVELOPED BY {(apkDeveloperName.trim() || "NADIM ANWAR").toUpperCase()}
                        </strong>{" "}
                        · Yeh naam aapke Android APK splash screen, web loading screen aur website developer card par dikhega.
                      </p>
                    </>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex-1 space-y-1">
                        <input
                          type="text"
                          readOnly
                          disabled
                          value={school.apkDeveloperName || "NADIM ANWAR (Default Platform Credit)"}
                          className="w-full px-3.5 py-2 rounded-xl bg-white/70 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-semibold cursor-not-allowed"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          🔒 APK Developer ka naam badalna Lite aur Elite plans mein locked hai — sirf <strong>ULTRA Plan</strong> users ya Super Admin hi isse change kar sakte hain.
                        </p>
                      </div>
                      {onUpgradePlan && (
                        <button
                          type="button"
                          onClick={onUpgradePlan}
                          className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <Crown className="w-3.5 h-3.5" />
                          <span>Upgrade to ULTRA</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2 space-y-2">
                    <div className="p-3 rounded-xl bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-300/70 dark:border-cyan-700/70 text-[11px] text-cyan-950 dark:text-cyan-100 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-black text-cyan-800 dark:text-cyan-200">
                          📲 Website App Link ab WhatsApp Bot se Auto-Sync Hota Hai
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                          Live from WhatsApp Bot
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        Website par App Download section ab yahan ke purane link se nahi balki <strong>WhatsApp Bot</strong> ke link se chalta hai. Jab bhi aap WhatsApp message me <code className="font-mono font-bold">#applink https://...</code> bhejenge ya WhatsApp Bot Control Panel me App Link update karenge, website apne aap update ho jayegi.
                      </p>
                      <div className="font-mono text-[11px] bg-white/80 dark:bg-slate-950/80 px-2.5 py-1.5 rounded-lg border border-cyan-200 dark:border-cyan-800/70 break-all">
                        Active WhatsApp Bot Link:{" "}
                        <strong className="text-emerald-700 dark:text-emerald-300">
                          {botSyncedAppUrl || "Abhi set nahi hai (WhatsApp Bot me #applink bhejein)"}
                        </strong>
                      </div>
                    </div>

                    <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                      Legacy CMS Build / Hosted APK URL (Reference Only)
                    </label>
                    <input
                      type="url"
                      value={customApkUrl}
                      onChange={(e) => setCustomApkUrl(e.target.value)}
                      placeholder="https://... (Built Native Android .apk URL)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-800 text-slate-900 dark:text-white font-semibold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                      APK Filename (Shown in Mobile Downloads)
                    </label>
                    <input
                      type="text"
                      value={customApkFileName}
                      onChange={(e) => setCustomApkFileName(e.target.value)}
                      placeholder={`${buildSchoolApkFileName(school.name)}`}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-800 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                        Version Name
                      </label>
                      <input
                        type="text"
                        value={apkVersionName}
                        onChange={(e) => setApkVersionName(e.target.value)}
                        placeholder="1.1.0"
                        className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-800 text-slate-900 dark:text-white font-bold"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                        Version Code
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={apkVersionCode}
                        onChange={(e) => setApkVersionCode(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-800 text-slate-900 dark:text-white font-bold tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                      Release / Install Note
                    </label>
                    <input
                      type="text"
                      value={apkUpdateNotes}
                      onChange={(e) => setApkUpdateNotes(e.target.value)}
                      placeholder="Official Android App for Parents, Teachers & School Bus Tracking"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-800 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Direct Website APK Download Endpoint ({resolvedApkFile})
                    </div>
                    <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
                      {liveApkLink}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          navigator.clipboard?.writeText(liveApkLink);
                          setCopiedApkLink(true);
                          setTimeout(() => setCopiedApkLink(false), 1800);
                        } catch {}
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedApkLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedApkLink ? "Copied" : "Copy Link"}</span>
                    </button>
                    <a
                      href={liveApkLink}
                      download={resolvedApkFile}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download .APK</span>
                    </a>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* NSTA AI × WhatsApp × SCHOOL+ GUIDE PDF LINK (ZERO-LAG ON DEMAND VIEW/DOWNLOAD) */}
          {(() => {
            const parsedGuide = normalizeGuidePdfUrls(nstaGuidePdfUrl);
            return (
              <div className="bg-gradient-to-br from-sky-50/90 via-white to-indigo-50/60 dark:from-sky-950/30 dark:via-slate-900 dark:to-slate-900 border border-sky-200 dark:border-sky-800/70 rounded-2xl p-5 sm:p-6 space-y-3 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <FileText className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      <span>NSTA AI × WhatsApp × School+ App Guide (PDF Link)</span>
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                      Apne 20 MB guide PDF ko <strong>Google Drive</strong> par upload karke <em>"Anyone with the link → Viewer"</em> link yahan paste karein. Website aur School+ App dono par lightweight <strong>View / Download PDF</strong> button dikhega — bina click kiye page bilkul slow nahi hoga.
                    </p>
                  </div>
                  {parsedGuide && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] shrink-0">
                      <span>● Active on Website &amp; App</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={nstaGuidePdfUrl}
                    onChange={(e) => setNstaGuidePdfUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-sky-200 dark:border-sky-800 text-slate-900 dark:text-white font-semibold"
                  />
                  {parsedGuide && (
                    <button
                      type="button"
                      onClick={() => safeOpenExternalUrl(parsedGuide.viewUrl)}
                      className="px-3.5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Test PDF</span>
                    </button>
                  )}
                </div>

                <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  💡 <strong>Tip:</strong> Telegram bots par ~19.5 MB upload limit hoti hai, isliye 20 MB PDF ke liye <strong>Google Drive</strong> best hai — Drive par PDF page-by-page stream hoti hai aur turant khulti hai. Save dabayein taaki Website aur Student App par live ho jaye.
                </p>
              </div>
            );
          })()}

          {/* LOADING SCREEN INTRO VIDEOS (1st INSTALL + 2nd REPEAT) */}
          {(() => {
            const isUploadingFirst = uploadingKey === "loading_video";
            const isUploadingRepeat = uploadingKey === "loading_repeat_video";
            const anyUploading = isUploadingFirst || isUploadingRepeat;
            const hasAnyVideo = Boolean(loadingScreenVideoUrl || loadingScreenRepeatVideoUrl);
            return (
              <div className="bg-gradient-to-br from-indigo-50/90 via-white to-amber-50/50 dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900 border border-indigo-200 dark:border-indigo-800/70 rounded-2xl p-5 sm:p-6 space-y-4 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <Video className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <span>App Open Videos (1st Install + 2nd Repeat)</span>
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                      <strong>1st Video:</strong> App install hone ke baad pehli baar (ya app data clear hone ke baad wapis pehli baar) full screen par chalega.{" "}
                      <strong>2nd Video:</strong> 2nd open se hamesha aur app se back jaakar wapis aane par chalega (jab tak data clear na ho).
                    </p>
                  </div>
                  {hasAnyVideo && (
                    <label className="inline-flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100 cursor-pointer shrink-0 bg-white dark:bg-slate-950 px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800/60">
                      <input
                        type="checkbox"
                        checked={loadingScreenVideoEnabled}
                        onChange={(e) => setLoadingScreenVideoEnabled(e.target.checked)}
                        className="w-4 h-4 accent-indigo-600"
                      />
                      <span>Startup Videos Active</span>
                    </label>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* SLOT 1: 1st Install / Data Clear Video */}
                  <div className="space-y-3 p-4 rounded-xl bg-white dark:bg-slate-950 border border-indigo-200 dark:border-indigo-800/70">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200 text-[10px] font-black uppercase tracking-wide">
                          1st Open / Install
                        </span>
                        <h4 className="font-black text-slate-900 dark:text-white mt-1">
                          1st Time Video (App Install / Data Clear)
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Sirf 1st baar ya app data clear karne ke baad chalega.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        className={`px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
                          anyUploading ? "opacity-65 pointer-events-none" : ""
                        }`}
                      >
                        {isUploadingFirst ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isUploadingFirst
                            ? `Uploading ${videoUploadProgress}%`
                            : loadingScreenVideoUrl
                            ? "Change 1st Video"
                            : "Upload 1st Video"}
                        </span>
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                          className="hidden"
                          disabled={anyUploading}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            void handleUploadLoadingVideo(f, "first");
                          }}
                        />
                      </label>
                      {loadingScreenVideoUrl && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveLoadingVideo("first")}
                          className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 font-bold inline-flex items-center gap-1 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                    {loadingScreenVideoUrl && (
                      <LoadingVideoPreview
                        videoUrl={loadingScreenVideoUrl}
                        schoolId={school.id}
                        className="w-full max-h-44 rounded-xl bg-black border border-slate-200 dark:border-slate-800 object-contain"
                      />
                    )}
                  </div>

                  {/* SLOT 2: 2nd Open & Repeat Return Video */}
                  <div className="space-y-3 p-4 rounded-xl bg-white dark:bg-slate-950 border border-amber-200 dark:border-amber-800/70">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[10px] font-black uppercase tracking-wide">
                          2nd+ Open &amp; Back Return
                        </span>
                        <h4 className="font-black text-slate-900 dark:text-white mt-1">
                          2nd Time / Repeat Open Video
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          2nd open se hamesha &amp; app se back jaakar wapis aane par chalega.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        className={`px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
                          anyUploading ? "opacity-65 pointer-events-none" : ""
                        }`}
                      >
                        {isUploadingRepeat ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isUploadingRepeat
                            ? `Uploading ${videoUploadProgress}%`
                            : loadingScreenRepeatVideoUrl
                            ? "Change 2nd Video"
                            : "Upload 2nd Video"}
                        </span>
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                          className="hidden"
                          disabled={anyUploading}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            void handleUploadLoadingVideo(f, "repeat");
                          }}
                        />
                      </label>
                      {loadingScreenRepeatVideoUrl && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveLoadingVideo("repeat")}
                          className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 font-bold inline-flex items-center gap-1 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                    {loadingScreenRepeatVideoUrl && (
                      <LoadingVideoPreview
                        videoUrl={loadingScreenRepeatVideoUrl}
                        schoolId={school.id}
                        className="w-full max-h-44 rounded-xl bg-black border border-slate-200 dark:border-slate-800 object-contain"
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {showThemeStudio && (
        <SchoolThemeStudioModal
          school={school}
          isOpen={showThemeStudio}
          initialTab="website"
          onClose={() => setShowThemeStudio(false)}
          onSaved={(updated) => onSchoolUpdated?.(updated)}
        />
      )}
    </div>
  );
};
