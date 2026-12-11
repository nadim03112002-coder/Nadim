import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Building2,
  ChevronDown,
  ClipboardCheck,
  Globe,
  GraduationCap,
  Loader2,
  LogIn,
  Megaphone,
  Phone,
  Sparkles,
  X,
} from "lucide-react";
import type { School, SchoolSession } from "../../school-types";
import {
  getSavedSchoolLogo,
  getVisibleSchoolRegNo,
  isAppLogo,
} from "../../utils/schoolLogoUtils";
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
  onOpenSchoolWebsite: () => void;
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
}) => {
  const [lang] = useAppLang();
  const [logoFailed, setLogoFailed] = useState(false);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const [nstaLogoFailed, setNstaLogoFailed] = useState(false);
  const [isSchoolPickerOpen, setIsSchoolPickerOpen] = useState(false);
  const [isNstaOpen, setIsNstaOpen] = useState(false);
  const [nstaLoading, setNstaLoading] = useState(true);
  const [nstaClickShield, setNstaClickShield] = useState(false);
  const clickShieldTimerRef = useRef<number | null>(null);

  // Invisible left-side 25% swipe-back gesture state for 100% full-screen NSTA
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

  // Auto-scrolling & touch-swipeable top slim announcement ticker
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

  // Unified global Back handler (Android hardware Back & browser Back)
  useBackHandler(isNstaOpen, closeNstaSafely, 35);
  useBackHandler(isSchoolPickerOpen, () => setIsSchoolPickerOpen(false), 15);

  const handleOpenNsta = () => {
    setNstaLoading(true);
    setIsNstaOpen(true);
  };

  const handleNstaSwipePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture restrictions
    }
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
        // Vertical gesture — abort horizontal back tracking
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
    } catch {
      // Ignore release restrictions
    }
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
  const tickerBgColor = useMemo(
    () => darkenHex(webTheme.primaryColor, 0.25),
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

  const hasMultipleSchools = schools.length > 1 && Boolean(onSelectSchool);
  const rawWebsiteCfg = school?.websiteConfig || {};
  const admissionsOpen = rawWebsiteCfg.admissionsOpen !== false;
  const primaryPhone = String(school?.phone || school?.mobile || "")
    .split(",")[0]
    .trim();
  const regNo = school ? getVisibleSchoolRegNo(school) : "";
  const schoolDisplayName = (school?.name || "SCHOOL+").trim();
  const schoolInitials = schoolDisplayName.slice(0, 2).toUpperCase();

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

  // Exact 5 Flagship Satin Luxury Cards: Website -> Student Portal -> Entrance Exam -> Quiz -> NSTA
  const cards = useMemo(
    () => [
      {
        id: "website",
        num: "01",
        title: pickLang(lang, "वेबसाइट", "Website"),
        subtitle: pickLang(
          lang,
          "स्कूल जानकारी · फीस · नोटिस",
          "School Info · Fees · Notices"
        ),
        cta: pickLang(lang, "वेबसाइट खोलें", "Explore Campus"),
        icon: Globe,
        surface:
          "linear-gradient(145deg, #0D1426 0%, #16203A 55%, #1E2E58 100%)",
        glowColor: "rgba(99, 102, 241, 0.34)",
        accentText: "text-indigo-200",
        iconRing: "bg-indigo-400/15 ring-indigo-300/25 text-indigo-200",
        onClick: onOpenSchoolWebsite,
      },
      {
        id: "student-portal",
        num: "02",
        title: pickLang(lang, "स्टूडेंट पोर्टल", "Student Portal"),
        subtitle: pickLang(
          lang,
          "स्कूल लॉगिन · पैरेंट्स · स्टाफ",
          "School Login · Parents · Staff"
        ),
        cta: pickLang(lang, "पोर्टल लॉगिन", "Sign In to Portal"),
        icon: GraduationCap,
        surface:
          "linear-gradient(145deg, #091826 0%, #0E273F 55%, #0C3F63 100%)",
        glowColor: "rgba(56, 189, 248, 0.32)",
        accentText: "text-sky-200",
        iconRing: "bg-sky-400/15 ring-sky-300/25 text-sky-200",
        onClick: onOpenLogin,
      },
      {
        id: "entrance",
        num: "03",
        title: pickLang(lang, "एंट्रेंस एग्जाम", "Entrance Exam"),
        subtitle: pickLang(
          lang,
          "कक्षा 1 से 8 · टेस्ट के बाद एडमिशन",
          "Class 1 to 8 · Admission After Test"
        ),
        cta: pickLang(lang, "परीक्षा शुरू करें", "Start Entrance Exam"),
        icon: ClipboardCheck,
        surface:
          "linear-gradient(145deg, #1B140C 0%, #2B1F11 55%, #442C12 100%)",
        glowColor: "rgba(245, 158, 11, 0.32)",
        accentText: "text-amber-200",
        iconRing: "bg-amber-400/15 ring-amber-300/25 text-amber-200",
        onClick: onOpenEntranceExam,
      },
      {
        id: "quiz",
        num: "04",
        title: pickLang(lang, "क्विज़", "Quiz"),
        subtitle: pickLang(
          lang,
          "1वीं–12वीं बोर्ड टेस्ट · CBSE & BSEB",
          "1st–12th Board Test · CBSE & BSEB"
        ),
        cta: pickLang(lang, "प्रैक्टिस शुरू करें", "Start Board Practice"),
        icon: BookOpenCheck,
        surface:
          "linear-gradient(145deg, #071D18 0%, #0C2E26 55%, #0B4638 100%)",
        glowColor: "rgba(16, 185, 129, 0.32)",
        accentText: "text-emerald-200",
        iconRing: "bg-emerald-400/15 ring-emerald-300/25 text-emerald-200",
        onClick: onOpenBoardTest,
      },
      {
        id: "nsta",
        num: "05",
        title: "NSTA",
        subtitle: "National Study & Tracking App",
        cta: pickLang(lang, "NSTA खोलें", "Launch NSTA"),
        icon: Sparkles,
        logoSrc: "/branding/nsta-study-app-logo.png",
        surface:
          "linear-gradient(145deg, #140E26 0%, #211640 55%, #37206B 100%)",
        glowColor: "rgba(167, 139, 250, 0.35)",
        accentText: "text-violet-200",
        iconRing: "bg-violet-400/15 ring-violet-300/25 text-violet-200",
        onClick: handleOpenNsta,
      },
    ],
    [lang, onOpenSchoolWebsite, onOpenLogin, onOpenEntranceExam, onOpenBoardTest]
  );

  return (
    <div
      className="min-h-[100dvh] w-full flex flex-col bg-[#EEF1F7] dark:bg-[#060911] text-slate-900 dark:text-slate-100 antialiased"
      style={{ fontFamily: webFonts.body }}
    >
      {/* Sticky Top Chrome: Slim Auto-Scrolling Bar + Executive Header */}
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
                              <span className="inline-flex items-center gap-1.5 text-white/92 font-medium whitespace-nowrap">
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

        <header className="h-14 sm:h-16 bg-white/95 dark:bg-[#0B101D]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 relative">
          <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
            {/* Brand Emblem + School Name */}
            <button
              type="button"
              onClick={
                hasMultipleSchools
                  ? () => setIsSchoolPickerOpen((p) => !p)
                  : onOpenSchoolWebsite
              }
              className="group flex items-center gap-2.5 min-w-0 text-left rounded-xl py-1 pr-1.5 cursor-pointer transition-colors hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
              title={
                hasMultipleSchools
                  ? pickLang(lang, "स्कूल बदलें", "Switch Campus")
                  : pickLang(lang, "स्कूल वेबसाइट", "School Website")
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

              <div className="min-w-0 flex items-center gap-1">
                <span
                  className="text-[13.5px] sm:text-[15px] font-bold tracking-tight text-slate-950 dark:text-white truncate max-w-[160px] sm:max-w-[320px]"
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

            {/* Language Toggle + Clean Login CTA */}
            <div className="flex items-center gap-2 shrink-0">
              <LanguageToggleButton tone="auto" compact />
              <button
                type="button"
                onClick={onOpenLogin}
                className="min-h-[38px] px-3.5 sm:px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>{pickLang(lang, "लॉगिन", "Login")}</span>
              </button>
            </div>
          </div>

          {/* Optional Campus Switcher Dropdown */}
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

      {/* Main Scrollable Deck — 5 Large, Flagship Satin Luxury Showcase Cards */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-8 pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={card.onClick}
                style={{ background: card.surface }}
                className="group relative w-full min-h-[214px] sm:min-h-[234px] text-left rounded-[28px] overflow-hidden p-6 sm:p-7 flex flex-col justify-between text-white ring-1 ring-inset ring-white/12 shadow-[0_16px_38px_-16px_rgba(9,13,26,0.55)] cursor-pointer transition-all duration-250 active:scale-[0.985] lg:hover:-translate-y-1 lg:hover:shadow-[0_24px_48px_-18px_rgba(9,13,26,0.68)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-slate-900 dark:focus-visible:ring-white"
              >
                {/* Soft Studio Ambient Lighting Glow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-16 -right-12 w-56 h-56 rounded-full blur-3xl opacity-85 transition-opacity duration-300 group-hover:opacity-100"
                  style={{ background: card.glowColor }}
                />

                {/* Oversized Subtle Architectural Watermark Emblem */}
                <Icon
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute -right-5 -bottom-6 w-36 h-36 sm:w-40 sm:h-40 text-white opacity-[0.055] stroke-[1.1] transition-transform duration-500 ease-out group-hover:scale-105"
                />

                {/* Top Row: Official Emblem / Frosted Glass Icon + Quiet Swiss Index */}
                <div className="relative z-10 flex items-center justify-between gap-3">
                  {"logoSrc" in card && card.logoSrc && !nstaLogoFailed ? (
                    <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-white/95 ring-1 ring-white/30 shadow-md overflow-hidden flex items-center justify-center shrink-0 transition-transform duration-250 group-hover:scale-[1.05]">
                      <img
                        src={card.logoSrc}
                        alt={card.title}
                        onError={() => setNstaLogoFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div
                      className={`w-13 h-13 sm:w-14 sm:h-14 rounded-2xl ring-1 backdrop-blur-md flex items-center justify-center shrink-0 transition-transform duration-250 group-hover:scale-[1.05] ${card.iconRing}`}
                    >
                      <Icon className="w-6 h-6 sm:w-7 sm:h-7 stroke-[1.8]" />
                    </div>
                  )}

                  <span className="font-mono text-xs font-medium tracking-[0.22em] text-white/35 tabular-nums select-none">
                    {card.num}
                  </span>
                </div>

                {/* Middle Block: Bold Flagship Title + Clean Single Subtitle */}
                <div className="relative z-10 mt-6 mb-4">
                  <h2
                    className="text-[26px] sm:text-[29px] font-bold tracking-tight text-white leading-[1.12] truncate"
                    style={{ fontFamily: webFonts.display }}
                  >
                    {card.title}
                  </h2>
                  <p className="mt-1.5 text-[13.5px] sm:text-sm font-medium text-white/70 truncate">
                    {card.subtitle}
                  </p>
                </div>

                {/* Bottom Quiet Specular Action Row (Single Arrow, Zero Clutter) */}
                <div className="relative z-10 pt-3.5 border-t border-white/10 flex items-center justify-between gap-3">
                  <span
                    className={`text-xs sm:text-[13px] font-semibold tracking-wide ${card.accentText}`}
                  >
                    {card.cta}
                  </span>
                  <ArrowRight className="w-4 h-4 text-white/80 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
                </div>
              </button>
            );
          })}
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

          {/* Invisible Left-25% Edge Swipe-to-Back Sensor (Leaves NSTA Top Header & Bottom Nav 100% Free) */}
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

          {/* Tactile Edge Swipe Visual Feedback Pill (Appears ONLY While Swiping) */}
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

      {/* Brief 350ms Ghost-Click Shield After Closing NSTA so Underlying Cards Are Never Accidentally Clicked */}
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
    </div>
  );
};

export default PublicLaunchHub;
