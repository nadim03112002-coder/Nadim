import React, { useMemo, useState } from "react";
import { resolveActiveSchoolBrand } from "../../utils/activeSchoolBrand";

interface DevelopedByCreditProps {
  tone?: "dark" | "light" | "auto";
  className?: string;
  schoolId?: string;
  schoolName?: string;
  schoolLogoUrl?: string;
  developerName?: string;
  hideSchool?: boolean;
  compact?: boolean;
}

export const DevelopedByCredit: React.FC<DevelopedByCreditProps> = ({
  tone = "auto",
  className = "",
  schoolId,
  schoolName,
  schoolLogoUrl,
  developerName,
  hideSchool = false,
  compact = false,
}) => {
  const [logoFailed, setLogoFailed] = useState(false);

  const brand = useMemo(
    () => resolveActiveSchoolBrand({ schoolId, schoolName, schoolLogoUrl, developerName }),
    [schoolId, schoolName, schoolLogoUrl, developerName]
  );

  const devNameParts = useMemo(() => {
    const raw = (brand?.developerName || developerName || "NADIM ANWAR").trim();
    const parts = raw.split(/\s+/).filter(Boolean);
    return {
      lead: parts.length > 1 ? parts.slice(0, -1).join(" ") : "",
      tail: parts.length > 0 ? parts[parts.length - 1] : "ANWAR",
    };
  }, [brand?.developerName, developerName]);

  const schoolWords = useMemo(() => {
    if (!brand?.name) return [];
    return brand.name.split(/\s+/).filter(Boolean).slice(0, 8);
  }, [brand?.name]);

  const dividerClass =
    tone === "dark"
      ? "via-amber-400/75"
      : tone === "light"
      ? "via-amber-500/75"
      : "via-amber-500/75 dark:via-amber-400/75";

  const schoolNameClass =
    tone === "dark"
      ? "bg-gradient-to-b from-white via-slate-100 to-amber-200 bg-clip-text text-transparent drop-shadow-[0_2px_14px_rgba(251,191,36,0.22)]"
      : tone === "light"
      ? "bg-gradient-to-b from-slate-950 via-slate-900 to-slate-700 bg-clip-text text-transparent"
      : "bg-gradient-to-b from-slate-950 via-slate-900 to-slate-700 dark:from-white dark:via-slate-100 dark:to-amber-200 bg-clip-text text-transparent dark:drop-shadow-[0_2px_14px_rgba(251,191,36,0.22)]";

  const schoolKickerClass =
    tone === "dark"
      ? "text-amber-300/85"
      : tone === "light"
      ? "text-amber-700"
      : "text-amber-700 dark:text-amber-300/85";

  const labelClass =
    tone === "dark"
      ? "text-slate-400"
      : tone === "light"
      ? "text-slate-500"
      : "text-slate-500 dark:text-slate-400";

  const firstAuthorClass =
    tone === "dark"
      ? "text-slate-100 drop-shadow-[0_2px_8px_rgba(255,255,255,0.18)]"
      : tone === "light"
      ? "text-slate-900"
      : "text-slate-900 dark:text-slate-100 dark:drop-shadow-[0_2px_8px_rgba(255,255,255,0.18)]";

  const secondAuthorToneClass =
    tone === "dark"
      ? "sp-credit-gold-dark"
      : tone === "light"
      ? "sp-credit-gold-light"
      : "sp-credit-gold-auto";

  const schoolWrapClass =
    tone === "dark"
      ? "border-amber-400/20 bg-white/[0.04] shadow-[0_8px_28px_rgba(251,191,36,0.08)]"
      : tone === "light"
      ? "border-amber-600/20 bg-white/85 shadow-[0_8px_24px_rgba(15,23,42,0.06)]"
      : "border-amber-600/20 dark:border-amber-400/20 bg-white/85 dark:bg-white/[0.04] shadow-[0_8px_24px_rgba(15,23,42,0.06)] dark:shadow-[0_8px_28px_rgba(251,191,36,0.08)]";

  return (
    <div
      className={`${compact ? "mt-3" : "mt-5"} flex flex-col items-center text-center select-none ${className}`}
    >
      <style>{`
        @keyframes spSchoolWordIn {
          0% {
            opacity: 0;
            transform: translateY(8px) scale(0.96);
            filter: blur(2.5px);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
            filter: blur(0px);
          }
        }
        @keyframes spCreditHairlineFlow {
          0% { opacity: 0; transform: scaleX(0); }
          100% { opacity: 1; transform: scaleX(1); }
        }
        @keyframes spCreditPrefixReveal {
          0% {
            opacity: 0;
            transform: translateY(3px);
            letter-spacing: 0.3em;
            filter: blur(2px);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
            letter-spacing: 0.22em;
            filter: blur(0px);
          }
        }
        @keyframes spCreditAuthorGlide {
          0% {
            opacity: 0;
            transform: translateY(6px) scale(0.97);
            filter: blur(3px);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
            filter: blur(0px);
          }
        }
        @keyframes spCreditGoldSweep {
          0% { background-position: 180% 50%; }
          50% { background-position: 0% 50%; }
          100% { background-position: -180% 50%; }
        }
        .sp-credit-gold-dark {
          background-image: linear-gradient(110deg, #fbbf24 0%, #fef3c7 35%, #f59e0b 52%, #fde68a 72%, #fbbf24 100%);
          background-size: 220% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          filter: drop-shadow(0 2px 10px rgba(251, 191, 36, 0.28));
        }
        .sp-credit-gold-light {
          background-image: linear-gradient(110deg, #b45309 0%, #f59e0b 35%, #92400e 52%, #d97706 72%, #b45309 100%);
          background-size: 220% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
        }
        .sp-credit-gold-auto {
          background-image: linear-gradient(110deg, #b45309 0%, #f59e0b 35%, #92400e 52%, #d97706 72%, #b45309 100%);
          background-size: 220% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
        }
        .dark .sp-credit-gold-auto {
          background-image: linear-gradient(110deg, #fbbf24 0%, #fef3c7 35%, #f59e0b 52%, #fde68a 72%, #fbbf24 100%);
          filter: drop-shadow(0 2px 10px rgba(251, 191, 36, 0.28));
        }
        @media (prefers-reduced-motion: reduce) {
          .sp-credit-anim,
          .sp-credit-gold-dark,
          .sp-credit-gold-light,
          .sp-credit-gold-auto {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
            filter: none !important;
            background-position: 0% 50% !important;
          }
        }
      `}</style>

      {!hideSchool && brand?.name && (
        <div
          className={`mb-2.5 px-4 py-2.5 rounded-2xl border backdrop-blur-md max-w-[min(92vw,23rem)] flex items-center justify-center gap-3 sp-credit-anim ${schoolWrapClass}`}
          style={{
            opacity: 0,
            animation: "spSchoolWordIn 420ms cubic-bezier(0.16, 1, 0.3, 1) 40ms forwards",
          }}
        >
          {brand.hasCustomLogo && !logoFailed && (
            <img
              src={brand.logoUrl}
              alt={brand.name}
              onError={() => setLogoFailed(true)}
              className="w-7 h-7 rounded-xl object-contain bg-white p-0.5 border border-amber-400/50 shadow-xs shrink-0"
            />
          )}
          <div className="min-w-0 text-center">
            <div className={`text-[7.5px] font-extrabold tracking-[0.28em] uppercase ${schoolKickerClass}`}>
              School Campus
            </div>
            <div
              className="mt-0.5 text-[13px] sm:text-[15px] font-black tracking-[0.04em] leading-snug"
              style={{ textWrap: "balance" }}
            >
              {schoolWords.map((word, idx) => (
                <span
                  key={`sw-${idx}`}
                  className={`inline-block mr-1.5 last:mr-0 sp-credit-anim ${schoolNameClass}`}
                  style={{
                    opacity: 0,
                    animation: `spSchoolWordIn 360ms cubic-bezier(0.16, 1, 0.3, 1) ${90 + idx * 55}ms forwards`,
                  }}
                >
                  {word}
                </span>
              ))}
            </div>
            <div
              className={`w-12 h-[1px] mx-auto mt-1 bg-gradient-to-r from-transparent ${dividerClass} to-transparent origin-center sp-credit-anim`}
              style={{
                opacity: 0,
                animation: "spCreditHairlineFlow 620ms cubic-bezier(0.16, 1, 0.3, 1) 240ms forwards",
              }}
            />
          </div>
        </div>
      )}

      <div
        className={`w-16 h-[1px] mb-1.5 bg-gradient-to-r from-transparent ${dividerClass} to-transparent origin-center sp-credit-anim`}
        style={{
          opacity: 0,
          animation: "spCreditHairlineFlow 680ms cubic-bezier(0.16, 1, 0.3, 1) 40ms forwards",
        }}
      />
      <div className="inline-flex items-center justify-center gap-[0.42em] whitespace-nowrap">
        <span
          className={`text-[6.5px] sm:text-[7px] font-bold tracking-[0.22em] uppercase sp-credit-anim ${labelClass}`}
          style={{
            opacity: 0,
            animation: "spCreditPrefixReveal 720ms cubic-bezier(0.16, 1, 0.3, 1) 120ms forwards",
          }}
        >
          DEVELOPED BY
        </span>
        <span className="inline-flex items-center gap-[0.35em] text-[7.5px] sm:text-[8.5px] font-black tracking-[0.18em] uppercase">
          {devNameParts.lead && (
            <span
              className={`inline-block sp-credit-anim ${firstAuthorClass}`}
              style={{
                opacity: 0,
                animation: "spCreditAuthorGlide 760ms cubic-bezier(0.16, 1, 0.3, 1) 220ms forwards",
              }}
            >
              {devNameParts.lead}
            </span>
          )}
          <span
            className={`inline-block sp-credit-anim ${secondAuthorToneClass}`}
            style={{
              opacity: 0,
              animation:
                "spCreditAuthorGlide 760ms cubic-bezier(0.16, 1, 0.3, 1) 340ms forwards, spCreditGoldSweep 4.8s ease-in-out 1.1s infinite",
            }}
          >
            {devNameParts.tail}
          </span>
        </span>
      </div>
    </div>
  );
};

export default DevelopedByCredit;
