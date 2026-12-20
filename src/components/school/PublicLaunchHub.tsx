import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Building2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  GraduationCap,
  Loader2,
  LogIn,
  MapPin,
  Megaphone,
  Phone,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import type { School, SchoolNotice, SchoolSession } from "../../school-types";
import {
  getSavedSchoolLogo,
  getVisibleSchoolRegNo,
  isAppLogo,
} from "../../utils/schoolLogoUtils";
import { getNotices } from "../../school-firebase";
import { isCoachingInstitute } from "../../utils/instituteMode";
import { resolveTelegramUrl } from "../../services/telegramStorageService";
import {
  darkenHex,
  getContrastInk,
  resolveFontStacks,
  resolveWebsiteTheme,
} from "../../utils/schoolThemeEngine";
import {
  buildDefaultSchoolTickerItems,
  parseCustomTickerItems,
} from "../../utils/schoolTickerUtils";
import { resolveWebsiteAdmissionSessionLabel } from "../../utils/safeBrowserActions";
import { useBackHandler } from "../../utils/backNavigation";
import { pickLang, useAppLang } from "../../utils/appLang";
import { LanguageToggleButton } from "./LanguageToggleButton";

interface Props {
  school: School;
  schools?: School[];
  sessions?: SchoolSession[];
  onSelectSchool?: (schoolId: string) => void;
  onOpenSchoolWebsite?: () => void;
  onOpenAdmission: () => void;
  onOpenLogin: () => void;
  onOpenEntranceExam: () => void;
  onOpenBoardTest: () => void;
  onOpenVerification?: () => void;
}

const EMPTY_SCHOOLS: School[] = [];
const EMPTY_SESSIONS: SchoolSession[] = [];
const NSTA_EMBED_URL = "https://nsta20-xi.vercel.app";

const isValidPublicImageUrl = (url?: string): boolean => {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith("fbmedia://") ||
    trimmed.startsWith("rtdbmedia://") ||
    isAppLogo(trimmed)
  ) {
    return false;
  }
  return true;
};

export const PublicLaunchHub: React.FC<Props> = ({
  school,
  schools = EMPTY_SCHOOLS,
  sessions = EMPTY_SESSIONS,
  onSelectSchool,
  onOpenSchoolWebsite,
  onOpenAdmission,
  onOpenLogin,
  onOpenEntranceExam,
  onOpenBoardTest,
  onOpenVerification,
}) => {
  const [lang] = useAppLang();
  const [logoFailed, setLogoFailed] = useState(false);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const [nstaLogoFailed, setNstaLogoFailed] = useState(false);
  const [isSchoolPickerOpen, setIsSchoolPickerOpen] = useState(false);
  const [isNstaOpen, setIsNstaOpen] = useState(false);
  const [nstaLoading, setNstaLoading] = useState(true);
  const [nstaClickShield, setNstaClickShield] = useState(false);
  const [notices, setNotices] = useState<SchoolNotice[]>([]);
  const [noticesLoading, setNoticesLoading] = useState<boolean>(false);
  const [showNoticesModal, setShowNoticesModal] = useState<boolean>(false);
  const [selectedNotice, setSelectedNotice] = useState<SchoolNotice | null>(null);
  const clickShieldTimerRef = useRef<number | null>(null);

  const [swipeFeedback, setSwipeFeedback] = useState<{
    active: boolean;
    progress: number;
    y: number;
  }>({ active: false, progress: 0, y: 240 });
  const swipeStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lockedHorizontal: boolean;
    triggered: boolean;
  } | null>(null);

  const tickerScrollRef = useRef<HTMLDivElement | null>(null);
  const tickerPausedRef = useRef<boolean>(false);
  const tickerResumeTimerRef = useRef<number | null>(null);

  const savedLogo = school?.id
    ? getSavedSchoolLogo(school.logoUrl, school.id)
    : school?.logoUrl || "";
  const resolvedLogoUrl = savedLogo ? resolveTelegramUrl(savedLogo) : "";
  const hasValidLogo = Boolean(isValidPublicImageUrl(resolvedLogoUrl) && !logoFailed);

  useEffect(() => {
    setLogoFailed(false);
    setLogoLoaded(false);
  }, [resolvedLogoUrl, school?.id]);

  useEffect(() => {
    const sid = school?.id;
    if (!sid) {
      setNotices([]);
      return;
    }
    let alive = true;
    setNoticesLoading(true);
    getNotices(sid)
      .then((list) => {
        if (!alive) return;
        const publicList = (Array.isArray(list) ? list : [])
          .filter((n) => !n.audience || n.audience === "all" || n.audience === "students")
          .sort((a, b) => {
            if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
            return String(b.date || b.createdAt || "").localeCompare(
              String(a.date || a.createdAt || "")
            );
          });
        setNotices(publicList);
      })
      .catch(() => {
        if (alive) setNotices([]);
      })
      .finally(() => {
        if (alive) setNoticesLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [school?.id]);

  useEffect(() => {
    return () => {
      if (clickShieldTimerRef.current) {
        window.clearTimeout(clickShieldTimerRef.current);
      }
    };
  }, []);

  const closeNstaSafely = () => {
    setSwipeFeedback({ active: false, progress: 0, y: 240 });
    swipeStartRef.current = null;
    setNstaClickShield(true);
    setIsNstaOpen(false);
    if (clickShieldTimerRef.current) {
      window.clearTimeout(clickShieldTimerRef.current);
    }
    clickShieldTimerRef.current = window.setTimeout(() => {
      setNstaClickShield(false);
    }, 350);
  };

  useBackHandler(isNstaOpen, closeNstaSafely, 35);
  useBackHandler(showNoticesModal, () => {
    setShowNoticesModal(false);
    setSelectedNotice(null);
  }, 25);
  useBackHandler(isSchoolPickerOpen, () => setIsSchoolPickerOpen(false), 15);

  const openNoticeViewer = (notice?: SchoolNotice | null) => {
    if (onOpenSchoolWebsite) {
      onOpenSchoolWebsite();
      return;
    }
    setSelectedNotice(notice || null);
    setShowNoticesModal(true);
  };

  const handleOpenNsta = () => {
    setNstaLoading(true);
    setIsNstaOpen(true);
  };

  const handleNstaSwipePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    swipeStartRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lockedHorizontal: false,
      triggered: false,
    };
  };

  const handleNstaSwipePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = swipeStartRef.current;
    if (!st || st.pointerId !== e.pointerId || st.triggered) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (!st.lockedHorizontal) {
      if (absY > 18 && absY > absX) {
        swipeStartRef.current = null;
        setSwipeFeedback({ active: false, progress: 0, y: e.clientY });
        return;
      }
      if (absX > 12 && absX > absY * 1.15) {
        st.lockedHorizontal = true;
      }
    }

    if (st.lockedHorizontal) {
      const progress = Math.min(1, absX / 60);
      setSwipeFeedback({ active: true, progress, y: e.clientY });
    }
  };

  const handleNstaSwipePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = swipeStartRef.current;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    if (!st || st.pointerId !== e.pointerId) {
      setSwipeFeedback({ active: false, progress: 0, y: 240 });
      return;
    }
    const dx = Math.abs(e.clientX - st.startX);
    const dy = Math.abs(e.clientY - st.startY);
    swipeStartRef.current = null;

    if (dx >= 46 && dx > dy * 1.15) {
      e.preventDefault();
      e.stopPropagation();
      closeNstaSafely();
      return;
    }
    setSwipeFeedback({ active: false, progress: 0, y: 240 });
  };

  const webTheme = useMemo(() => resolveWebsiteTheme(school), [school]);
  const webFonts = useMemo(
    () => resolveFontStacks(webTheme.fontMood),
    [webTheme.fontMood]
  );
  const primaryInk = getContrastInk(webTheme.primaryColor);
  const isLightPrimaryHero = primaryInk.toLowerCase() !== "#ffffff";
  const heroDarkEnd = useMemo(
    () => darkenHex(webTheme.primaryColor, 0.34),
    [webTheme.primaryColor]
  );
  const tickerBgColor = useMemo(
    () => darkenHex(webTheme.primaryColor, 0.28),
    [webTheme.primaryColor]
  );

  const activeSessionObj = useMemo(
    () => sessions.find((s: any) => s?.active) || sessions[0] || null,
    [sessions]
  );
  const sessionLabel = useMemo(
    () =>
      resolveWebsiteAdmissionSessionLabel({
        school,
        activeSession: activeSessionObj,
        sessions,
      }),
    [school, activeSessionObj, sessions]
  );

  const isCoaching = isCoachingInstitute(school);
  const hasMultipleSchools = schools.length > 1 && Boolean(onSelectSchool);
  const rawWebsiteCfg = school?.websiteConfig || {};
  const admissionsOpen = rawWebsiteCfg.admissionsOpen !== false;
  const primaryPhone = String(school?.phone || school?.mobile || "")
    .split(",")[0]
    .trim();
  const officeHours = String(rawWebsiteCfg.officeHours || "").trim();
  const schoolAddress = String(school?.address || "").trim();
  const regNo = school ? getVisibleSchoolRegNo(school) : "";
  const schoolDisplayName = (school?.name || "SCHOOL+").trim();
  const schoolInitials = schoolDisplayName.slice(0, 2).toUpperCase();
  const schoolSubtitle = (
    school?.tagline ||
    rawWebsiteCfg?.heroSubheadline ||
    schoolAddress ||
    (isCoaching
      ? pickLang(
          lang,
          "कोचिंग पोर्टल · बैच · फीस · टेस्ट रैंक",
          "Coaching Portal · Batches · Fees · Test Ranks"
        )
      : pickLang(
          lang,
          "स्कूल पोर्टल · फीस · नोटिस · एडमिशन",
          "School Portal · Fees · Notices · Admissions"
        ))
  ).trim();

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
    });
  }, [rawWebsiteCfg.topTickerText, school, sessionLabel, admissionsOpen, regNo]);

  useEffect(() => {
    if (!topTickerEnabled || topTickerItems.length === 0) return;
    const el = tickerScrollRef.current;
    if (!el) return;

    const pxPerSec =
      topTickerSpeed === "fast" ? 72 : topTickerSpeed === "normal" ? 46 : 28;
    let rafId = 0;
    let lastTime = performance.now();
    let accum = el.scrollLeft;

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (!tickerPausedRef.current && el) {
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > el.clientWidth) {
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

  return (
    <div
      className="min-h-[100dvh] w-full flex flex-col bg-[#F1F5F9] dark:bg-[#070B14] text-slate-900 dark:text-slate-100 antialiased"
      style={{ fontFamily: webFonts.body }}
    >
      {/* Sticky Top Chrome: Slim Auto-Scrolling Bar + Clean School Header */}
      <div className="sticky top-0 z-30 shrink-0">
        {topTickerEnabled && topTickerItems.length > 0 && (
          <div
            className="w-full text-white text-[11px] sm:text-xs border-b border-white/10"
            style={{ backgroundColor: tickerBgColor }}
          >
            <div className="max-w-5xl mx-auto flex items-center">
              <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-amber-300 font-semibold whitespace-nowrap shrink-0 border-r border-white/10">
                <Megaphone className="w-3.5 h-3.5" />
                <span>{pickLang(lang, "कैंपस अपडेट्स", "Campus Updates")}</span>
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
                  maskImage:
                    "linear-gradient(to right, transparent 0%, black 16px, black calc(100% - 16px), transparent 100%)",
                  WebkitMaskImage:
                    "linear-gradient(to right, transparent 0%, black 16px, black calc(100% - 16px), transparent 100%)",
                }}
                className="flex-1 min-w-0 overflow-x-auto no-scrollbar touch-pan-x select-none cursor-grab active:cursor-grabbing py-1.5 px-3"
              >
                <div className="inline-flex items-center whitespace-nowrap w-max pl-2">
                  {[0, 1].map((dupIdx) => (
                    <div key={dupIdx} className="inline-flex items-center gap-4 pr-6">
                      {topTickerItems.map((itemText, idx) => {
                        const lower = itemText.toLowerCase();
                        const isPhoneItem = Boolean(
                          primaryPhone && itemText.includes(primaryPhone)
                        );
                        const isAdmissionItem =
                          !isPhoneItem &&
                          admissionsOpen &&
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
                              <span className="inline-flex items-center gap-1.5 text-white/95 font-medium whitespace-nowrap">
                                {itemText}
                              </span>
                            )}
                            <span
                              className="text-amber-400/80 font-bold select-none"
                              aria-hidden="true"
                            >
                              ✦
                            </span>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        <header className="h-14 bg-white/95 dark:bg-[#0B101D]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 relative">
          <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
            {/* School Emblem + Full Readable School Name */}
            <button
              type="button"
              onClick={
                hasMultipleSchools
                  ? () => setIsSchoolPickerOpen((p) => !p)
                  : onOpenSchoolWebsite
              }
              className="group flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-xl py-1 pr-1.5 cursor-pointer transition-colors hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
              title={
                hasMultipleSchools
                  ? pickLang(lang, "स्कूल बदलें", "Switch Campus")
                  : schoolDisplayName
              }
            >
              <div
                className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden ring-1 ring-black/5 dark:ring-white/10"
                style={{
                  backgroundColor: webTheme.primaryColor,
                  color: primaryInk,
                }}
              >
                <span aria-hidden={hasValidLogo && logoLoaded}>{schoolInitials}</span>
                {hasValidLogo && (
                  <img
                    src={resolvedLogoUrl}
                    alt={schoolDisplayName}
                    referrerPolicy="no-referrer"
                    onLoad={(e) => {
                      if (e.currentTarget.naturalWidth > 0) setLogoLoaded(true);
                      else setLogoFailed(true);
                    }}
                    onError={() => setLogoFailed(true)}
                    className={`absolute inset-0 w-full h-full object-contain bg-white p-0.5 transition-opacity duration-200 ${
                      logoLoaded ? "opacity-100" : "opacity-0"
                    }`}
                  />
                )}
              </div>

              <div className="min-w-0 flex items-center gap-1 flex-1">
                <span
                  className="text-sm sm:text-[15px] font-bold tracking-tight text-slate-950 dark:text-white truncate"
                  style={{ fontFamily: webFonts.display }}
                >
                  {schoolDisplayName}
                </span>
                {hasMultipleSchools && (
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 shrink-0 transition-transform duration-200 ${
                      isSchoolPickerOpen ? "rotate-180" : ""
                    }`}
                  />
                )}
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <LanguageToggleButton tone="auto" compact />
              <button
                type="button"
                onClick={onOpenLogin}
                className="min-h-[40px] px-3.5 sm:px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>{pickLang(lang, "लॉगिन", "Login")}</span>
              </button>
            </div>
          </div>

          {isSchoolPickerOpen && hasMultipleSchools && onSelectSchool && (
            <div className="absolute left-0 right-0 top-full bg-white dark:bg-[#0B101D] border-b border-slate-200 dark:border-slate-800 shadow-xl px-4 py-3.5 z-40">
              <div className="max-w-5xl mx-auto">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>{pickLang(lang, "स्कूल चुनें", "Select School")}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsSchoolPickerOpen(false)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Close school selector"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {schools.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        onSelectSchool(s.id);
                        setIsSchoolPickerOpen(false);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        s.id === school?.id
                          ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white"
                          : "bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                      }`}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </header>
      </div>

      {/* Main Bento Launch Layout — Balanced Full-Viewport Mobile Fit + Clean Desktop Presence */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-3.5 sm:py-6 pb-5 flex flex-col justify-between gap-3 sm:gap-4">
        <div className="flex flex-col gap-3 sm:gap-4 flex-1 justify-between">
          {/* 1. Primary Focal Anchor: School / Coaching Branded Hero Card */}
          <section
            style={{
              background: `linear-gradient(135deg, ${webTheme.primaryColor} 0%, ${heroDarkEnd} 100%)`,
              color: primaryInk,
            }}
            className="relative rounded-3xl p-5 sm:p-7 shadow-lg ring-1 ring-black/10 dark:ring-white/15 overflow-hidden"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6">
              <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white text-slate-900 font-extrabold text-lg flex items-center justify-center shrink-0 overflow-hidden shadow-md ring-2 ring-white/40">
                  <span aria-hidden={hasValidLogo && logoLoaded}>{schoolInitials}</span>
                  {hasValidLogo && (
                    <img
                      src={resolvedLogoUrl}
                      alt={schoolDisplayName}
                      referrerPolicy="no-referrer"
                      onLoad={(e) => {
                        if (e.currentTarget.naturalWidth > 0) setLogoLoaded(true);
                        else setLogoFailed(true);
                      }}
                      onError={() => setLogoFailed(true)}
                      className={`absolute inset-0 w-full h-full object-contain bg-white p-1 transition-opacity duration-200 ${
                        logoLoaded ? "opacity-100" : "opacity-0"
                      }`}
                    />
                  )}
                </div>

                <div className="min-w-0">
                  <div
                    className={`text-xs font-medium tracking-wide flex flex-wrap items-center gap-x-2 gap-y-0.5 ${
                      isLightPrimaryHero ? "text-slate-700" : "text-white/80"
                    }`}
                  >
                    <span>
                      {pickLang(lang, `सत्र ${sessionLabel}`, `Session ${sessionLabel}`)}
                    </span>
                    {isCoaching && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{pickLang(lang, "कोचिंग सेंटर", "Coaching Institute")}</span>
                      </>
                    )}
                    {regNo && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{regNo}</span>
                      </>
                    )}
                  </div>

                  <h1
                    className="mt-1 text-xl sm:text-3xl font-extrabold tracking-tight leading-snug text-balance"
                    style={{ fontFamily: webFonts.display }}
                  >
                    {schoolDisplayName}
                  </h1>

                  <p
                    className={`mt-1 text-xs sm:text-sm line-clamp-2 ${
                      isLightPrimaryHero ? "text-slate-800/90" : "text-white/85"
                    }`}
                  >
                    {schoolSubtitle}
                  </p>
                </div>
              </div>
            </div>

            {/* Primary Action Row: Student/Staff Portal Login + Institute Info & Fees */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onOpenLogin}
                className={`min-h-[48px] px-4 py-3 rounded-2xl font-bold text-sm flex items-center justify-between gap-2.5 shadow-sm transition-transform active:scale-[0.985] cursor-pointer ${
                  isLightPrimaryHero
                    ? "bg-slate-950 text-white hover:bg-slate-900"
                    : "bg-white text-slate-950 hover:bg-slate-100"
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <GraduationCap className="w-5 h-5 shrink-0" />
                  <span className="truncate">
                    {isCoaching
                      ? pickLang(lang, "स्टूडेंट / कोचिंग पोर्टल लॉगिन", "Student & Batch Portal Login")
                      : pickLang(lang, "स्टूडेंट / स्कूल पोर्टल लॉगिन", "Student & Staff Portal Login")}
                  </span>
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              {onOpenSchoolWebsite ? (
                <button
                  type="button"
                  onClick={onOpenSchoolWebsite}
                  className={`min-h-[48px] px-4 py-3 rounded-2xl font-semibold text-sm flex items-center justify-between gap-2.5 border transition-colors active:scale-[0.985] cursor-pointer ${
                    isLightPrimaryHero
                      ? "bg-slate-950/10 hover:bg-slate-950/15 border-slate-950/20 text-slate-950"
                      : "bg-white/15 hover:bg-white/22 border-white/25 text-white backdrop-blur-sm"
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <Building2 className="w-4.5 h-4.5 shrink-0" />
                    <span className="truncate">
                      {isCoaching
                        ? pickLang(lang, "कोचिंग बैच, फीस व नोटिस", "Batches, Fees & Notices")
                        : pickLang(lang, "स्कूल जानकारी, फीस व नोटिस", "School Info, Fees & Notices")}
                    </span>
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenVerification || onOpenAdmission}
                  className={`min-h-[48px] px-4 py-3 rounded-2xl font-semibold text-sm flex items-center justify-between gap-2.5 border transition-colors active:scale-[0.985] cursor-pointer ${
                    isLightPrimaryHero
                      ? "bg-slate-950/10 hover:bg-slate-950/15 border-slate-950/20 text-slate-950"
                      : "bg-white/15 hover:bg-white/22 border-white/25 text-white backdrop-blur-sm"
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    {onOpenVerification ? (
                      <ShieldCheck className="w-4.5 h-4.5 shrink-0" />
                    ) : (
                      <UserPlus className="w-4.5 h-4.5 shrink-0" />
                    )}
                    <span className="truncate">
                      {onOpenVerification
                        ? isCoaching
                          ? pickLang(lang, "सर्टिफिकेट व रिजल्ट जांचें", "Verify Certificate & Result")
                          : pickLang(lang, "TC, रिजल्ट व सर्टिफिकेट जांच", "Verify TC & Certificates")
                        : pickLang(lang, `ऑनलाइन एडमिशन ${sessionLabel}`, `Online Admission ${sessionLabel}`)}
                    </span>
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              )}
            </div>

            {admissionsOpen && (
              <button
                type="button"
                onClick={onOpenAdmission}
                className={`mt-3 w-full min-h-[44px] pt-3 border-t flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold cursor-pointer transition-opacity hover:opacity-90 ${
                  isLightPrimaryHero
                    ? "border-slate-950/15 text-slate-900"
                    : "border-white/20 text-white/95"
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {isCoaching
                      ? pickLang(
                          lang,
                          `नया बैच / फ्री डेमो क्लास ${sessionLabel} · अभी जुड़ें`,
                          `New Batch / Free Demo Class ${sessionLabel} · Join Now`
                        )
                      : pickLang(
                          lang,
                          `ऑनलाइन एडमिशन ${sessionLabel} · अभी आवेदन करें`,
                          `Online Admission ${sessionLabel} · Apply Now`
                        )}
                  </span>
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            )}
          </section>

          {/* 2. Middle Row: 2 Distinct Side-by-Side Academic Cards */}
          <section className="grid grid-cols-2 gap-3 sm:gap-4 items-stretch">
            <button
              type="button"
              onClick={onOpenEntranceExam}
              className="group min-h-[148px] sm:min-h-[164px] text-left rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between shadow-xs hover:border-amber-300 dark:hover:border-amber-700/80 transition-all active:scale-[0.985] cursor-pointer"
            >
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/70 dark:border-amber-800/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-5 h-5" />
              </div>

              <div className="mt-3">
                <h2
                  className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-snug"
                  style={{ fontFamily: webFonts.display }}
                >
                  {isCoaching
                    ? pickLang(lang, "डेली टेस्ट / रैंक", "Daily Test & Rank")
                    : pickLang(lang, "एंट्रेंस एग्जाम", "Entrance Exam")}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {isCoaching
                    ? pickLang(lang, "बैच ऑब्जेक्टिव टेस्ट व रैंक", "Batch Objective Test & Merit")
                    : pickLang(lang, "कक्षा 1 से 8 · एडमिशन टेस्ट", "Class 1 to 8 · Admission Test")}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs font-semibold text-amber-700 dark:text-amber-400">
                <span>
                  {isCoaching
                    ? pickLang(lang, "टेस्ट दें", "Take Test")
                    : pickLang(lang, "परीक्षा दें", "Start Test")}
                </span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenBoardTest}
              className="group min-h-[148px] sm:min-h-[164px] text-left rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700/80 transition-all active:scale-[0.985] cursor-pointer"
            >
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <BookOpenCheck className="w-5 h-5" />
              </div>

              <div className="mt-3">
                <h2
                  className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-snug"
                  style={{ fontFamily: webFonts.display }}
                >
                  {pickLang(lang, "बोर्ड क्विज़", "Board Quiz")}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {pickLang(lang, "1वीं–12वीं · CBSE & BSEB", "1st–12th · CBSE & BSEB")}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <span>{pickLang(lang, "अभ्यास करें", "Practice Now")}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>
          </section>

          {/* 3. NSTA Self-Study Strip */}
          <section>
            <button
              type="button"
              onClick={handleOpenNsta}
              className="group w-full min-h-[68px] text-left rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800 px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-3.5 shadow-xs hover:border-violet-300 dark:hover:border-violet-700/80 transition-all active:scale-[0.99] cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                {!nstaLogoFailed ? (
                  <div className="w-11 h-11 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                    <img
                      src="/branding/nsta-study-app-logo.png"
                      alt="NSTA"
                      onError={() => setNstaLogoFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-violet-50 dark:bg-violet-950/60 border border-violet-200/70 dark:border-violet-800/60 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                )}

                <div className="min-w-0">
                  <h2
                    className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug truncate"
                    style={{ fontFamily: webFonts.display }}
                  >
                    NSTA
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    National Study &amp; Tracking App
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-violet-700 dark:text-violet-400 whitespace-nowrap shrink-0">
                <span>{pickLang(lang, "खोलें", "Launch")}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          </section>

          {/* 4. Latest Notice / Today's Updates Card */}
          <section className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200/70 dark:border-sky-800/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Megaphone className="w-4 h-4" />
                </div>
                <h2
                  className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
                  style={{ fontFamily: webFonts.display }}
                >
                  {isCoaching
                    ? pickLang(lang, "ताज़ा बैच व टेस्ट अपडेट्स", "Latest Batch & Test Updates")
                    : pickLang(lang, "ताज़ा सूचनाएं व अपडेट्स", "Latest Notices & Updates")}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => openNoticeViewer(null)}
                className="min-h-[44px] px-2.5 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{pickLang(lang, "सभी देखें", "View All")}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {noticesLoading && notices.length === 0 ? (
              <div className="py-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>{pickLang(lang, "नवीनतम सूचनाएं लोड हो रही हैं...", "Loading latest notices...")}</span>
              </div>
            ) : notices.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {notices.slice(0, 2).map((notice) => (
                  <button
                    key={notice.id}
                    type="button"
                    onClick={() => openNoticeViewer(notice)}
                    className="w-full py-2 first:pt-0.5 last:pb-0 text-left flex items-center justify-between gap-3 group cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate group-hover:text-sky-700 dark:group-hover:text-sky-300 transition-colors">
                        {notice.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {notice.date ? <span className="tabular-nums">{notice.date}</span> : null}
                        {notice.date && notice.content ? <span aria-hidden="true"> · </span> : null}
                        {notice.content || notice.type}
                      </p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-600 shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(topTickerItems.length > 0
                  ? topTickerItems.slice(0, 2)
                  : [
                      isCoaching
                        ? pickLang(
                            lang,
                            `सत्र ${sessionLabel} · नए बैच व डेली टेस्ट शेड्यूल के लिए लॉगिन करें`,
                            `Session ${sessionLabel} · Login for batch schedule & daily test ranks`
                          )
                        : pickLang(
                            lang,
                            `सत्र ${sessionLabel} · प्रवेश, फीस व नोटिस की जानकारी के लिए देखें`,
                            `Session ${sessionLabel} · Check admission dates, fees & campus circulars`
                          ),
                    ]
                ).map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => openNoticeViewer(null)}
                    className="w-full py-2 first:pt-0.5 last:pb-0 text-left flex items-center justify-between gap-3 group cursor-pointer"
                  >
                    <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 line-clamp-1 group-hover:text-sky-700 dark:group-hover:text-sky-300">
                      {item}
                    </p>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-600 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 5. Quick Contact, Timing & Verification Footer Card */}
          <footer className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800 p-4 shadow-xs flex flex-col gap-3">
            {(schoolAddress || officeHours) && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                {schoolAddress && (
                  <div className="flex items-start gap-2 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span className="line-clamp-1">{schoolAddress}</span>
                  </div>
                )}
                {officeHours && (
                  <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{officeHours}</span>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              {primaryPhone ? (
                <a
                  href={`tel:${primaryPhone}`}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap tabular-nums"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">{pickLang(lang, "कॉल करें", "Call Campus")}</span>
                </a>
              ) : onOpenSchoolWebsite ? (
                <button
                  type="button"
                  onClick={onOpenSchoolWebsite}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span className="truncate">{pickLang(lang, "संपर्क व पता", "Campus Info")}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAdmission}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span className="truncate">{pickLang(lang, "ऑनलाइन एडमिशन", "Admission")}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => (onOpenVerification || onOpenSchoolWebsite || onOpenLogin)()}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="truncate">
                  {isCoaching
                    ? pickLang(lang, "सर्टिफिकेट सत्यापन", "Verify Certificate")
                    : pickLang(lang, "TC / प्रमाणपत्र जांच", "Verify TC / Cert")}
                </span>
              </button>
            </div>
          </footer>
        </div>
      </main>

      {/* 100% Edge-to-Edge Full-Screen NSTA Overlay (Zero Buttons + Left-25% Swipe Back) */}
      {isNstaOpen && (
        <div className="fixed inset-0 z-[120] h-[100dvh] w-full bg-[#0F172A]">
          {nstaLoading && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-white dark:bg-[#080C15]">
              <Loader2 className="w-7 h-7 text-violet-600 dark:text-violet-400 animate-spin" />
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {pickLang(lang, "NSTA लोड हो रहा है...", "Loading NSTA...")}
              </span>
            </div>
          )}

          <iframe
            src={NSTA_EMBED_URL}
            title="NSTA — National Study & Tracking App"
            onLoad={() => setNstaLoading(false)}
            allow="camera; microphone; autoplay; clipboard-read; clipboard-write; fullscreen; geolocation"
            allowFullScreen
            className="w-full h-full border-0 block"
          />

          <div
            role="region"
            aria-label={pickLang(lang, "बाएँ स्वाइप करके होम पर वापस जाएं", "Swipe left side to go back home")}
            onPointerDown={handleNstaSwipePointerDown}
            onPointerMove={handleNstaSwipePointerMove}
            onPointerUp={handleNstaSwipePointerUp}
            onPointerCancel={() => {
              swipeStartRef.current = null;
              setSwipeFeedback({ active: false, progress: 0, y: 240 });
            }}
            className="fixed left-0 top-[84px] bottom-[76px] w-[25%] z-[130] touch-pan-y select-none"
          />

          {swipeFeedback.active && (
            <div
              aria-hidden="true"
              style={{
                top: `${Math.min(Math.max(swipeFeedback.y, 110), (typeof window !== "undefined" ? window.innerHeight : 700) - 110)}px`,
                transform: `translate3d(${Math.round(swipeFeedback.progress * 24)}px, -50%, 0) scale(${0.85 + swipeFeedback.progress * 0.2})`,
                opacity: Math.min(1, 0.35 + swipeFeedback.progress * 0.65),
              }}
              className="pointer-events-none fixed left-2 z-[135] w-11 h-11 rounded-full bg-slate-950/85 backdrop-blur-md text-white ring-1 ring-white/25 shadow-xl flex items-center justify-center"
            >
              <ArrowLeft className="w-5 h-5" />
            </div>
          )}
        </div>
      )}

      {nstaClickShield && (
        <div
          aria-hidden="true"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="fixed inset-0 z-[140] bg-transparent"
        />
      )}

      {/* In-App Notice & Circulars Viewer (Used inside Android APK without embedded website) */}
      {showNoticesModal && (
        <div
          className="fixed inset-0 z-[110] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => {
            setShowNoticesModal(false);
            setSelectedNotice(null);
          }}
        >
          <div
            className="w-full sm:max-w-lg max-h-[85dvh] bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200/70 dark:border-sky-800/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Megaphone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {selectedNotice
                      ? selectedNotice.title
                      : pickLang(lang, "ताज़ा सूचनाएं व परिपत्र", "Latest Notices & Circulars")}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {schoolDisplayName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowNoticesModal(false);
                  setSelectedNotice(null);
                }}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                aria-label="Close notices"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
              {selectedNotice ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    {selectedNotice.date && (
                      <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold tabular-nums">
                        {selectedNotice.date}
                      </span>
                    )}
                    {selectedNotice.type && (
                      <span className="px-2.5 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 font-semibold uppercase text-[10px]">
                        {selectedNotice.type}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {selectedNotice.content || selectedNotice.title}
                  </p>
                  {notices.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSelectedNotice(null)}
                      className="text-xs font-bold text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer pt-2"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{pickLang(lang, "सभी सूचनाएं देखें", "View all notices")}</span>
                    </button>
                  )}
                </div>
              ) : notices.length > 0 ? (
                notices.map((notice) => (
                  <button
                    key={notice.id}
                    type="button"
                    onClick={() => setSelectedNotice(notice)}
                    className="w-full text-left p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-700 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {notice.title}
                      </p>
                      {notice.date && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                          {notice.date}
                        </span>
                      )}
                    </div>
                    {notice.content && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        {notice.content}
                      </p>
                    )}
                  </button>
                ))
              ) : (
                <div className="space-y-2.5">
                  {(topTickerItems.length > 0
                    ? topTickerItems
                    : [
                        pickLang(
                          lang,
                          `सत्र ${sessionLabel} · नवीनतम अपडेट्स और स्कूल सूचनाओं के लिए अपने पोर्टल में लॉगिन करें।`,
                          `Session ${sessionLabel} · Login to your portal for full updates and campus circulars.`
                        ),
                      ]
                  ).map((txt, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-xs sm:text-sm text-slate-700 dark:text-slate-200"
                    >
                      {txt}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-slate-50/70 dark:bg-slate-900/40">
              {admissionsOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setShowNoticesModal(false);
                    setSelectedNotice(null);
                    onOpenAdmission();
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold cursor-pointer"
                >
                  {pickLang(lang, "ऑनलाइन एडमिशन", "Online Admission")}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowNoticesModal(false);
                  setSelectedNotice(null);
                  onOpenLogin();
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
              >
                {pickLang(lang, "पोर्टल लॉगिन", "Portal Login")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PublicLaunchHub;
