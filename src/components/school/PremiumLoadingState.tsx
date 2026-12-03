import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { resolveActiveSchoolBrand } from "../../utils/activeSchoolBrand";

let activeLoadingOverlayCount = 0;

export const acquireLoadingOverlayLock = (): (() => void) => {
  if (typeof document === "undefined") return () => {};
  activeLoadingOverlayCount += 1;
  document.documentElement.classList.add("nst-loading-active");
  document.body?.classList.add("nst-loading-active");

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLoadingOverlayCount = Math.max(0, activeLoadingOverlayCount - 1);
    if (activeLoadingOverlayCount === 0) {
      document.documentElement.classList.remove("nst-loading-active");
      document.body?.classList.remove("nst-loading-active");
    }
  };
};

const detectIsDarkSurface = (): boolean => {
  if (typeof document === "undefined") return false;
  const targets = [document.documentElement, document.body];
  const hasWhite = targets.some(
    (el) =>
      el &&
      (el.classList.contains("student-theme-white") ||
        el.classList.contains("admin-theme-white") ||
        el.classList.contains("teacher-theme-white") ||
        el.classList.contains("app-theme-white"))
  );
  if (hasWhite) return false;
  const hasDark = targets.some(
    (el) =>
      el &&
      (el.classList.contains("dark") ||
        el.classList.contains("dark-mode") ||
        el.classList.contains("dark-mode-blue") ||
        el.classList.contains("dark-mode-black") ||
        el.classList.contains("student-theme-black") ||
        el.classList.contains("admin-theme-black") ||
        el.classList.contains("teacher-theme-black") ||
        el.classList.contains("app-theme-black") ||
        el.classList.contains("student-theme-blue") ||
        el.classList.contains("admin-theme-blue") ||
        el.classList.contains("teacher-theme-blue") ||
        el.classList.contains("app-theme-blue"))
  );
  if (hasDark) return true;
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  return false;
};

interface TypewriterSchoolTitleProps {
  text: string;
  className?: string;
  textClassName?: string;
  caretClassName?: string;
  loop?: boolean;
  onTypingComplete?: () => void;
}

export const TypewriterSchoolTitle: React.FC<TypewriterSchoolTitleProps> = ({
  text,
  className = "",
  textClassName = "",
  caretClassName = "bg-amber-400",
  loop = false,
  onTypingComplete,
}) => {
  const cleanText = useMemo(() => text.trim(), [text]);
  const [visibleCount, setVisibleCount] = useState(0);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const onCompleteRef = React.useRef(onTypingComplete);
  onCompleteRef.current = onTypingComplete;

  useEffect(() => {
    if (!cleanText) {
      onCompleteRef.current?.();
      return;
    }

    const prefersReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setVisibleCount(cleanText.length);
      setIsFadingOut(false);
      setIsDone(true);
      onCompleteRef.current?.();
      return;
    }

    let cancelled = false;
    let timerId: number | undefined;
    // Target ~550-650ms total typing so full school name finishes well before fade-out
    const charStepMs = Math.max(15, Math.min(28, Math.floor(600 / Math.max(cleanText.length, 8))));

    const runCycle = (index: number) => {
      if (cancelled) return;
      if (index <= cleanText.length) {
        setIsFadingOut(false);
        setVisibleCount(index);
        if (index < cleanText.length) {
          timerId = window.setTimeout(() => runCycle(index + 1), charStepMs);
        } else if (loop) {
          onCompleteRef.current?.();
          timerId = window.setTimeout(() => {
            if (cancelled) return;
            setIsFadingOut(true);
            timerId = window.setTimeout(() => {
              if (cancelled) return;
              setVisibleCount(0);
              setIsFadingOut(false);
              timerId = window.setTimeout(() => runCycle(1), 160);
            }, 320);
          }, 1100);
        } else {
          timerId = window.setTimeout(() => {
            if (!cancelled) {
              setIsDone(true);
              onCompleteRef.current?.();
            }
          }, 220);
        }
      }
    };

    setVisibleCount(0);
    setIsFadingOut(false);
    setIsDone(false);
    timerId = window.setTimeout(() => runCycle(1), 40);

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [cleanText, loop]);

  if (!cleanText) return null;

  const typed = cleanText.slice(0, visibleCount);

  return (
    <span
      className={`inline-flex items-center justify-center flex-wrap transition-all duration-300 ease-out ${
        isFadingOut ? "opacity-0 -translate-y-1" : "opacity-100 translate-y-0"
      } ${className}`}
      style={{ textWrap: "balance" }}
      aria-label={cleanText}
    >
      <span className={textClassName}>{typed || "\u00A0"}</span>
      {!isDone && (
        <span
          aria-hidden="true"
          className={`inline-block w-[2px] h-[0.95em] ml-1 rounded-full animate-pulse align-middle ${caretClassName}`}
        />
      )}
    </span>
  );
};

interface PremiumLoadingStateProps {
  title?: string;
  subtitle?: string;
  tone?: "dark" | "light" | "auto";
  variant?: "fullscreen" | "section" | "card";
  accent?: "amber" | "emerald" | "sky";
  schoolId?: string;
  schoolName?: string;
  schoolLogoUrl?: string;
  developerName?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const PremiumLoadingState: React.FC<PremiumLoadingStateProps> = ({
  title = "Loading...",
  subtitle: _subtitle,
  tone = "auto",
  variant = "section",
  accent = "amber",
  schoolId,
  schoolName,
  schoolLogoUrl,
  developerName,
  icon,
  actions,
  className = "",
}) => {
  const [logoFailed, setLogoFailed] = useState(false);

  const brand = useMemo(
    () => resolveActiveSchoolBrand({ schoolId, schoolName, schoolLogoUrl, developerName }),
    [schoolId, schoolName, schoolLogoUrl, developerName]
  );

  const devNameParts = useMemo(() => {
    const raw = (brand.developerName || developerName || "NADIM ANWAR").trim();
    const parts = raw.split(/\s+/).filter(Boolean);
    return {
      lead: parts.length > 1 ? parts.slice(0, -1).join(" ") : "",
      tail: parts.length > 0 ? parts[parts.length - 1] : "ANWAR",
    };
  }, [brand.developerName, developerName]);

  const isCard = variant === "card";
  const isFullscreen = variant === "fullscreen";

  useEffect(() => {
    if (isCard) return;
    return acquireLoadingOverlayLock();
  }, [isCard]);

  const resolvedTone: "dark" | "light" =
    tone === "dark"
      ? "dark"
      : tone === "light"
      ? "light"
      : detectIsDarkSurface()
      ? "dark"
      : "light";

  const hasCustomBg = /\bbg-/.test(className) && !/\bbg-transparent\b/.test(className);
  const surfaceClass = isCard
    ? tone === "dark"
      ? `nst-isolated-modal ${hasCustomBg ? "" : "bg-[#070B14]"} text-slate-100`
      : tone === "light"
      ? `${hasCustomBg ? "" : "bg-[#eef2f7]"} text-slate-900`
      : "bg-transparent text-slate-900 dark:text-slate-100"
    : resolvedTone === "dark"
    ? `nst-isolated-modal ${hasCustomBg ? "" : "bg-[#070B14]"} text-slate-100`
    : `${hasCustomBg ? "" : "bg-[#eef2f7]"} text-slate-900`;

  const accentGradient =
    accent === "emerald"
      ? "from-emerald-400 via-teal-300 to-emerald-500"
      : accent === "sky"
      ? "from-sky-400 via-cyan-300 to-sky-500"
      : "from-amber-300 via-amber-400 to-amber-500";

  const schoolHeadingClass =
    resolvedTone === "dark"
      ? "bg-gradient-to-b from-white via-slate-100 to-amber-200 bg-clip-text text-transparent drop-shadow-[0_4px_20px_rgba(251,191,36,0.22)]"
      : "bg-gradient-to-b from-slate-950 via-slate-900 to-slate-700 bg-clip-text text-transparent";

  const caretClass =
    accent === "emerald"
      ? "bg-emerald-400"
      : accent === "sky"
      ? "bg-sky-400"
      : resolvedTone === "light"
      ? "bg-amber-600"
      : "bg-amber-400";

  const statusClass =
    resolvedTone === "dark" ? "text-slate-400" : "text-slate-500";

  const auraBg =
    resolvedTone === "light"
      ? "radial-gradient(circle, rgba(245,158,11,0.08) 0%, transparent 68%)"
      : "radial-gradient(circle, rgba(251,191,36,0.08) 0%, transparent 68%)";

  const showCustomCrest = brand.hasCustomLogo && !logoFailed;

  const containerSizeClass = isCard
    ? "relative w-full py-8 px-4 justify-center"
    : isFullscreen
    ? "fixed inset-0 z-[9999999] w-full h-[100dvh] min-h-screen min-h-[100dvh] px-6 py-6 sm:py-10 justify-center"
    : "fixed inset-0 z-[9999999] w-full h-[100dvh] min-h-screen min-h-[100dvh] px-6 py-8 sm:py-10 justify-center";

  const displaySchoolName = brand.name || (isFullscreen ? "SCHOOL+" : "");

  const creditPrefixClass =
    resolvedTone === "dark" ? "text-slate-400" : "text-slate-500";
  const creditFirstClass =
    resolvedTone === "dark"
      ? "text-slate-100 drop-shadow-[0_2px_8px_rgba(255,255,255,0.18)]"
      : "text-slate-900";
  const creditLastClass =
    resolvedTone === "dark"
      ? "sp-prem-gold-dark"
      : "sp-prem-gold-light";

  const content = (
    <div
      className={`flex flex-col items-center text-center overflow-hidden select-none ${containerSizeClass} ${surfaceClass} ${className}`}
      style={
        !isCard && !hasCustomBg
          ? {
              backgroundColor: resolvedTone === "dark" ? "#070B14" : "#eef2f7",
            }
          : undefined
      }
      role="status"
      aria-live="polite"
    >
      <style>{`
        @keyframes spSweepBar {
          0% { transform: translateX(-110%); }
          100% { transform: translateX(260%); }
        }
        @keyframes spCrestBreath {
          0%, 100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-4px) scale(1.015); }
        }
        @keyframes spPremHairlineFlow {
          0% { opacity: 0; transform: scaleX(0); }
          100% { opacity: 1; transform: scaleX(1); }
        }
        @keyframes spPremPrefixReveal {
          0% { opacity: 0; transform: translateY(3px); letter-spacing: 0.32em; filter: blur(2px); }
          100% { opacity: 1; transform: translateY(0); letter-spacing: 0.24em; filter: blur(0px); }
        }
        @keyframes spPremAuthorGlide {
          0% { opacity: 0; transform: translateY(6px) scale(0.97); filter: blur(3px); }
          100% { opacity: 1; transform: translateY(0) scale(1); filter: blur(0px); }
        }
        @keyframes spPremGoldSweep {
          0% { background-position: 180% 50%; }
          50% { background-position: 0% 50%; }
          100% { background-position: -180% 50%; }
        }
        .sp-prem-gold-dark {
          background-image: linear-gradient(110deg, #fbbf24 0%, #fef3c7 35%, #f59e0b 52%, #fde68a 72%, #fbbf24 100%);
          background-size: 220% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          filter: drop-shadow(0 2px 10px rgba(251, 191, 36, 0.28));
        }
        .sp-prem-gold-light {
          background-image: linear-gradient(110deg, #b45309 0%, #f59e0b 35%, #92400e 52%, #d97706 72%, #b45309 100%);
          background-size: 220% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
        }
        @media (prefers-reduced-motion: reduce) {
          .sp-prem-sweep,
          .sp-crest-float,
          .sp-prem-credit-anim,
          .sp-prem-gold-dark,
          .sp-prem-gold-light {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
            filter: none !important;
            background-position: 0% 50% !important;
          }
        }
      `}</style>

      {/* Soft centered logo halo — uniform full-screen background */}
      {!isCard && (
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-60 h-60 rounded-full pointer-events-none opacity-60"
          style={{ background: auraBg, filter: "blur(48px)" }}
        />
      )}

      {!isCard && isFullscreen && <div className="flex-1 min-h-4" aria-hidden="true" />}

      <div className="relative z-10 w-full max-w-md shrink-0 flex flex-col items-center">
        {/* Clean Flagship Crest / Logo — Zero Spinning Circles */}
        <div
          className={`relative flex items-center justify-center sp-crest-float ${
            isCard ? "mb-4" : isFullscreen ? "mb-6" : "mb-5"
          }`}
          style={{ animation: "spCrestBreath 4s ease-in-out infinite" }}
        >
          {icon ? (
            <div
              className={`relative flex items-center justify-center ${
                isCard ? "w-14 h-14 rounded-2xl" : "w-20 h-20 rounded-3xl"
              } bg-slate-900/95 dark:bg-white/[0.06] border border-slate-200/20 dark:border-white/15 shadow-xl`}
            >
              {icon}
            </div>
          ) : showCustomCrest ? (
            <div
              className={`relative flex items-center justify-center bg-white border border-slate-200/80 dark:border-white/15 ${
                isCard
                  ? "w-16 h-16 rounded-2xl p-1.5 shadow-md"
                  : isFullscreen
                  ? "w-36 h-36 sm:w-44 sm:h-44 rounded-[28px] p-3 shadow-[0_24px_56px_rgba(0,0,0,0.35)]"
                  : "w-28 h-28 sm:w-32 sm:h-32 rounded-3xl p-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.22)]"
              }`}
            >
              <img
                src={brand.logoUrl}
                alt={brand.name || "School Crest"}
                onError={() => setLogoFailed(true)}
                className="w-full h-full object-contain rounded-2xl"
              />
            </div>
          ) : (
            <img
              src="/branding/schoolplus-splash-logo.png?v=7"
              alt="SCHOOL+"
              width={512}
              height={512}
              className={`relative object-contain rounded-[22%] ${
                isCard
                  ? "w-16 h-16 drop-shadow-[0_10px_22px_rgba(15,23,42,0.25)]"
                  : isFullscreen
                  ? "w-40 h-40 sm:w-48 sm:h-48 drop-shadow-[0_28px_56px_rgba(0,0,0,0.5)]"
                  : "w-28 h-28 sm:w-36 sm:h-36 drop-shadow-[0_20px_42px_rgba(15,23,42,0.35)]"
              }`}
            />
          )}
        </div>

        {/* Flagship School Name */}
        {displaySchoolName && (
          <div
            className={`px-3 max-w-md flex flex-col items-center justify-center ${
              isCard ? "min-h-[2.25rem] mb-2" : "min-h-[3.25rem] sm:min-h-[3.75rem] mb-3"
            }`}
          >
            <h3
              className={`${
                isCard
                  ? "text-sm sm:text-base"
                  : isFullscreen
                  ? "text-xl sm:text-2xl"
                  : "text-lg sm:text-xl"
              } font-black tracking-[0.04em] leading-snug`}
            >
              <TypewriterSchoolTitle
                text={displaySchoolName}
                textClassName={schoolHeadingClass}
                caretClassName={caretClass}
              />
            </h3>
            <div
              className="w-14 h-[1.5px] mt-2 rounded-full bg-gradient-to-r from-transparent via-amber-400/75 to-transparent origin-center sp-prem-credit-anim"
              style={{
                opacity: 0,
                animation: "spPremHairlineFlow 680ms cubic-bezier(0.16, 1, 0.3, 1) 180ms forwards",
              }}
            />
          </div>
        )}

        {/* Inline Progress Track for card/section modes only; fullscreen shows bottom indicator */}
        {!isFullscreen && (
          <>
            <div
              className={`${
                isCard ? "w-36" : "w-52 sm:w-60"
              } h-[2.5px] rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden`}
            >
              <div
                className={`w-2/5 h-full rounded-full bg-gradient-to-r ${accentGradient} sp-prem-sweep`}
                style={{ animation: "spSweepBar 1.15s cubic-bezier(0.4, 0, 0.2, 1) infinite" }}
              />
            </div>

            {title && (
              <p className={`mt-3 text-xs font-medium tracking-wide ${statusClass}`}>
                {title}
              </p>
            )}
          </>
        )}

        {actions && <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{actions}</div>}
      </div>

      {!isCard && isFullscreen && (
        <div className="relative z-10 flex-1 w-full flex flex-col items-center justify-end text-center gap-4 pt-4 pb-[env(safe-area-inset-bottom,0px)]">
          <div className="flex flex-col items-center gap-2">
            <p className={`inline-flex items-center gap-2 text-[11px] font-medium tracking-wide ${statusClass}`}>
              <span className="inline-flex items-end gap-[2.5px] h-3" aria-hidden="true">
                <span className="w-[2px] h-full rounded-full bg-amber-400/90 animate-pulse" />
                <span className="w-[2px] h-2/3 rounded-full bg-amber-400/75 animate-pulse" />
                <span className="w-[2px] h-full rounded-full bg-amber-400/90 animate-pulse" />
              </span>
              <span>{title || "Opening app..."}</span>
            </p>
            <div className="w-40 sm:w-48 h-[2.5px] rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
              <div
                className={`w-2/5 h-full rounded-full bg-gradient-to-r ${accentGradient} sp-prem-sweep`}
                style={{ animation: "spSweepBar 1.15s cubic-bezier(0.4, 0, 0.2, 1) infinite" }}
              />
            </div>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <div
              className="w-16 h-[1px] bg-gradient-to-r from-transparent via-amber-400/70 to-transparent origin-center sp-prem-credit-anim"
              style={{
                opacity: 0,
                animation: "spPremHairlineFlow 680ms cubic-bezier(0.16, 1, 0.3, 1) 180ms forwards",
              }}
            />
            <div className="inline-flex items-center justify-center gap-[0.42em] whitespace-nowrap">
              <span
                className={`text-[7px] sm:text-[7.5px] font-bold tracking-[0.24em] uppercase sp-prem-credit-anim ${creditPrefixClass}`}
                style={{
                  opacity: 0,
                  animation: "spPremPrefixReveal 720ms cubic-bezier(0.16, 1, 0.3, 1) 220ms forwards",
                }}
              >
                DEVELOPED BY
              </span>
              <span className="inline-flex items-center gap-[0.35em] text-[8px] sm:text-[9px] font-black tracking-[0.18em] uppercase">
                {devNameParts.lead && (
                  <span
                    className={`inline-block sp-prem-credit-anim ${creditFirstClass}`}
                    style={{
                      opacity: 0,
                      animation: "spPremAuthorGlide 760ms cubic-bezier(0.16, 1, 0.3, 1) 280ms forwards",
                    }}
                  >
                    {devNameParts.lead}
                  </span>
                )}
                <span
                  className={`inline-block sp-prem-credit-anim ${creditLastClass}`}
                  style={{
                    opacity: 0,
                    animation:
                      "spPremAuthorGlide 760ms cubic-bezier(0.16, 1, 0.3, 1) 340ms forwards, spPremGoldSweep 4.8s ease-in-out 1.1s infinite",
                  }}
                >
                  {devNameParts.tail}
                </span>
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (!isCard && typeof document !== "undefined" && document.body) {
    return createPortal(content, document.body);
  }

  return content;
};

export default PremiumLoadingState;
