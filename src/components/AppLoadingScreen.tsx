// @ts-nocheck
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Volume2, VolumeX } from 'lucide-react';
import { getOptimizedVideoUrl } from '../services/cloudinaryService';
import { DEFAULT_LIFE_MAKER_SCHOOL, getLocalSchools } from '../school-firebase';
import { getSavedSchoolLogo, isAppLogo } from '../utils/schoolLogoUtils';
import { resolveActiveSchoolBrand } from '../utils/activeSchoolBrand';
import { TypewriterSchoolTitle, acquireLoadingOverlayLock } from './school/PremiumLoadingState';

export type SplashTransitionMode = 'boot' | 'to_app' | 'to_website';

interface AppLoadingScreenProps {
  onComplete: () => void;
  onBack?: () => void;
  onApply?: () => void;
  isPreview?: boolean;
  previewStyleVariant?: number;
  transitionMode?: SplashTransitionMode;
  isPremium?: boolean;
  subscriptionLevel?: 'FREE' | 'BASIC' | 'ULTRA';
  userId?: string;
  userRole?: string;
  loadingScreenSlotAssignments?: Record<string, number>;
  loadingScreenSlotUnlocks?: Record<string, boolean>;
  loadingScreenUnlocks?: Record<string, number>;
  loadingScreenVideoUrl?: string;
  schoolId?: string;
  schoolName?: string;
  schoolLogoUrl?: string;
  schoolTagline?: string;
  schoolCode?: string;
  schoolAddress?: string;
}

const BOOT_TOTAL_MS = 3150;
const SWITCH_TOTAL_MS = 1250;
const SCHOOL_LETTERS = ['S', 'C', 'H', 'O', 'O', 'L'];

export const AppLoadingScreen: React.FC<AppLoadingScreenProps> = ({
  onComplete,
  onBack,
  onApply,
  isPreview = false,
  transitionMode = 'boot',
  loadingScreenVideoUrl,
  schoolId,
  schoolName,
  schoolLogoUrl,
  schoolTagline,
}) => {
  const [isVideoMuted, setIsVideoMuted] = useState(true);
  const [videoFailed, setVideoFailed] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const [defaultLogoFailed, setDefaultLogoFailed] = useState(false);
  const [progress, setProgress] = useState(0);
  const [typingCompleted, setTypingCompleted] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [isUnmounted, setIsUnmounted] = useState(false);
  const [useOledBlack, setUseOledBlack] = useState<boolean>(() => {
    try {
      return localStorage.getItem('nst_splash_oled_black') === 'true';
    } catch {
      return false;
    }
  });

  const isBootMode = transitionMode === 'boot';
  const totalDuration = isBootMode ? BOOT_TOTAL_MS : SWITCH_TOTAL_MS;

  const resolvedVideoUrl = (() => {
    if (!isBootMode) return '';
    if (loadingScreenVideoUrl && loadingScreenVideoUrl.trim()) return loadingScreenVideoUrl.trim();
    try {
      const enabled = localStorage.getItem('nst_loading_screen_video_enabled');
      if (enabled === 'false') return '';
      return localStorage.getItem('nst_loading_screen_video_url') || '';
    } catch {
      return '';
    }
  })();
  const hasActiveVideo = Boolean(resolvedVideoUrl && !videoFailed);
  const isCinematicBoot = isBootMode && !hasActiveVideo;

  const resolvedSchool = useMemo(() => {
    try {
      const quickBrand = resolveActiveSchoolBrand({
        schoolId,
        schoolName,
        schoolLogoUrl,
        schoolTagline,
      });
      if (quickBrand.name) {
        return quickBrand;
      }

      const cached = getLocalSchools();
      const selectedId = schoolId || localStorage.getItem('selectedPublicSchoolId') || '';
      const matched =
        (selectedId && cached.find((s) => s.id === selectedId || s.code === selectedId)) ||
        cached.find((s) => s.isDefaultPublicWebsite) ||
        cached[0] ||
        (isPreview ? DEFAULT_LIFE_MAKER_SCHOOL : null);

      if (!matched) {
        return {
          schoolId: '',
          name: '',
          tagline: '',
          logoUrl: '/branding/schoolplus-splash-logo.png?v=7',
          hasCustomLogo: false,
        };
      }

      const finalId = schoolId || matched.id || '';
      const finalName = (schoolName || matched.name || '').trim();
      const finalTagline = (
        schoolTagline ||
        matched.tagline ||
        matched.websiteConfig?.heroSubheadline ||
        ''
      ).trim();
      const rawLogo = schoolLogoUrl || matched.logoUrl || '';
      const savedLogo = getSavedSchoolLogo(rawLogo, finalId) || rawLogo || '';
      const hasCustom = Boolean(savedLogo && !isAppLogo(savedLogo));

      return {
        schoolId: finalId,
        name: finalName,
        tagline: finalTagline,
        logoUrl: hasCustom ? savedLogo : '/branding/schoolplus-splash-logo.png?v=7',
        hasCustomLogo: hasCustom,
      };
    } catch {
      return {
        schoolId: '',
        name: (schoolName || '').trim(),
        tagline: (schoolTagline || '').trim(),
        logoUrl: schoolLogoUrl || '/branding/schoolplus-splash-logo.png?v=7',
        hasCustomLogo: Boolean(schoolLogoUrl && !isAppLogo(schoolLogoUrl)),
      };
    }
  }, [schoolId, schoolName, schoolLogoUrl, schoolTagline, isPreview]);

  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const typingCompletedRef = useRef(false);
  const typingCompletedAtRef = useRef<number | null>(null);

  useEffect(() => {
    typingCompletedRef.current = typingCompleted;
    if (typingCompleted && typingCompletedAtRef.current === null) {
      typingCompletedAtRef.current = performance.now();
    }
  }, [typingCompleted]);

  // For the cinematic Idea A boot sequence, mark sequence ready after logo + credit land
  useEffect(() => {
    if (!isCinematicBoot) return;
    const timer = window.setTimeout(() => {
      setTypingCompleted(true);
    }, 2250);
    return () => window.clearTimeout(timer);
  }, [isCinematicBoot]);

  useEffect(() => {
    setProgress(0);
    setTypingCompleted(false);
    typingCompletedRef.current = false;
    typingCompletedAtRef.current = null;
    setIsExiting(false);
    setIsUnmounted(false);

    const fadeDurationMs = isCinematicBoot ? 300 : 240;
    const minHoldAfterTypeMs = isCinematicBoot ? 600 : isBootMode ? 500 : 320;
    const hardMaxDuration = totalDuration + 260;
    const startTime = performance.now();
    let rafId = 0;
    let exitStartedAt: number | null = null;
    let finished = false;

    if (!isPreview && totalDuration <= 0) {
      setIsUnmounted(true);
      onCompleteRef.current();
      return;
    }

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const pct = Math.min(Math.round((elapsed / totalDuration) * 100), 100);
      setProgress(pct);

      if (!isPreview && !finished) {
        const typeDoneAt = typingCompletedAtRef.current;
        const readyToFadeByTime = elapsed >= totalDuration - fadeDurationMs;
        const readyToFadeByTyping =
          typingCompletedRef.current &&
          typeDoneAt !== null &&
          now - typeDoneAt >= minHoldAfterTypeMs;
        const safetyForceFade = elapsed >= hardMaxDuration - fadeDurationMs;

        if (exitStartedAt === null && ((readyToFadeByTime && readyToFadeByTyping) || safetyForceFade)) {
          exitStartedAt = now;
          setIsExiting(true);
        }

        if (exitStartedAt !== null && now - exitStartedAt >= fadeDurationMs) {
          finished = true;
          setIsUnmounted(true);
          onCompleteRef.current();
          return;
        }
      }

      if (!finished) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPreview, totalDuration, isCinematicBoot, isBootMode]);

  useEffect(() => {
    if (isPreview || isUnmounted) return;
    return acquireLoadingOverlayLock();
  }, [isPreview, isUnmounted]);

  if (isUnmounted && !isPreview) {
    return null;
  }

  const hasCustomSchoolAvatar =
    Boolean(resolvedSchool.name) &&
    Boolean(resolvedSchool.hasCustomLogo) &&
    !logoImgFailed;

  const displayTitle = resolvedSchool.name || 'SCHOOL+';
  const showSecondarySchoolName =
    Boolean(resolvedSchool.name) &&
    resolvedSchool.name.trim().toUpperCase() !== 'SCHOOL+';

  const toggleOledTheme = () => {
    setUseOledBlack((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('nst_splash_oled_black', next ? 'true' : 'false');
      } catch {}
      return next;
    });
  };

  const renderLogoVisual = (sizeClasses: string) => {
    if (hasCustomSchoolAvatar) {
      return (
        <div
          className={`relative ${sizeClasses} rounded-[28px] p-3 bg-white border border-white/25 shadow-[0_28px_68px_rgba(0,0,0,0.58)] flex items-center justify-center overflow-hidden`}
        >
          <img
            src={resolvedSchool.logoUrl}
            alt={resolvedSchool.name}
            referrerPolicy="no-referrer"
            onError={() => setLogoImgFailed(true)}
            className="w-full h-full object-contain rounded-[18px]"
          />
          {isCinematicBoot && <span className="sp-logo-sheen" aria-hidden="true" />}
        </div>
      );
    }

    if (!defaultLogoFailed) {
      return (
        <div className="relative flex items-center justify-center rounded-[22%] overflow-hidden">
          <img
            src="/branding/schoolplus-splash-logo.png?v=7"
            alt="SCHOOL+"
            width={512}
            height={512}
            loading="eager"
            decoding="sync"
            referrerPolicy="no-referrer"
            onError={() => setDefaultLogoFailed(true)}
            className={`relative ${sizeClasses} object-contain rounded-[22%] drop-shadow-[0_30px_64px_rgba(0,0,0,0.65)]`}
          />
          {isCinematicBoot && <span className="sp-logo-sheen" aria-hidden="true" />}
        </div>
      );
    }

    return (
      <div
        className={`relative ${sizeClasses} rounded-[26%] bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 border border-amber-400/35 shadow-[0_28px_64px_rgba(0,0,0,0.65)] flex items-center justify-center overflow-hidden`}
      >
        <span className="text-3xl sm:text-4xl font-black tracking-tight text-white">
          S<span className="text-amber-400">+</span>
        </span>
        {isCinematicBoot && <span className="sp-logo-sheen" aria-hidden="true" />}
      </div>
    );
  };

  const splashNode = (
    <div
      className={`nst-isolated-modal fixed inset-0 z-[9999999] w-full h-full min-h-[100dvh] flex flex-col items-center justify-between px-6 py-8 sm:py-10 select-none overflow-hidden font-sans transition-opacity duration-300 ease-out ${
        isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background: useOledBlack ? '#000000' : '#070B14',
        backgroundColor: useOledBlack ? '#000000' : '#070B14',
      }}
    >
      <style>{`
        @keyframes spLogoReveal {
          0% { opacity: 0.4; transform: translateY(6px) scale(0.94); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes spHeroFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-5px); }
        }
        @keyframes spCreditHairlineFlow {
          0% { opacity: 0; transform: scaleX(0); }
          100% { opacity: 1; transform: scaleX(1); }
        }
        @keyframes spCreditPrefixReveal {
          0% { opacity: 0; transform: translateY(3px); letter-spacing: 0.32em; filter: blur(2px); }
          100% { opacity: 1; transform: translateY(0); letter-spacing: 0.24em; filter: blur(0px); }
        }
        @keyframes spCreditAuthorGlide {
          0% { opacity: 0; transform: translateY(6px) scale(0.97); filter: blur(3px); }
          100% { opacity: 1; transform: translateY(0) scale(1); filter: blur(0px); }
        }
        @keyframes spCreditGoldSweep {
          0% { background-position: 180% 50%; }
          50% { background-position: 0% 50%; }
          100% { background-position: -180% 50%; }
        }

        /* Idea A Cinematic Aurora Convergence Keyframes */
        @keyframes spAuroraIndigo {
          0% { opacity: 0.35; transform: translate3d(-38vw, -26vh, 0) scale(0.65); }
          42% { opacity: 0.92; transform: translate3d(-1.5rem, -0.8rem, 0) scale(1.18); }
          100% { opacity: 0.38; transform: translate3d(-2.5rem, 0.5rem, 0) scale(1.05); }
        }
        @keyframes spAuroraCyan {
          0% { opacity: 0.3; transform: translate3d(38vw, -24vh, 0) scale(0.65); }
          42% { opacity: 0.88; transform: translate3d(1.6rem, -0.6rem, 0) scale(1.14); }
          100% { opacity: 0.34; transform: translate3d(2.4rem, -0.8rem, 0) scale(1.02); }
        }
        @keyframes spAuroraAmber {
          0% { opacity: 0.32; transform: translate3d(-36vw, 24vh, 0) scale(0.65); }
          42% { opacity: 0.9; transform: translate3d(-1.2rem, 1rem, 0) scale(1.16); }
          100% { opacity: 0.42; transform: translate3d(0rem, 1.2rem, 0) scale(1.08); }
        }
        @keyframes spAuroraRose {
          0% { opacity: 0.26; transform: translate3d(36vw, 26vh, 0) scale(0.65); }
          42% { opacity: 0.78; transform: translate3d(1.5rem, 0.9rem, 0) scale(1.1); }
          100% { opacity: 0.26; transform: translate3d(2.2rem, 1.4rem, 0) scale(0.95); }
        }
        @keyframes spAuroraEmerald {
          0% { opacity: 0; transform: translate3d(0, 28vh, 0) scale(0.5); }
          45% { opacity: 0.72; transform: translate3d(0, 0, 0) scale(1.22); }
          100% { opacity: 0.22; transform: translate3d(-1rem, -1rem, 0) scale(1); }
        }
        @keyframes spCoreFlash {
          0% { opacity: 0; transform: scale(0.35); }
          40% { opacity: 0.85; transform: scale(1.15); }
          100% { opacity: 0.28; transform: scale(1.35); }
        }
        @keyframes spWordCharIn {
          0% { opacity: 0; transform: translate3d(0, 16px, 0) scale(0.86); filter: blur(7px); }
          100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0px); }
        }
        @keyframes spWordPlusPop {
          0% { opacity: 0; transform: translate3d(0, 12px, 0) scale(0.45) rotate(-18deg); filter: blur(4px); }
          70% { opacity: 1; transform: translate3d(0, -2px, 0) scale(1.08) rotate(3deg); filter: blur(0px); }
          100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1) rotate(0deg); filter: blur(0px); }
        }
        @keyframes spWordmarkRise {
          0% { transform: translate3d(0, 0, 0) scale(1); }
          100% { transform: translate3d(0, clamp(-126px, -17vh, -92px), 0) scale(0.72); }
        }
        @keyframes spCenterLogoIn {
          0% { opacity: 0; transform: translate3d(0, 22px, 0) scale(0.74); filter: blur(8px); }
          100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0px); }
        }
        @keyframes spCenterMetaIn {
          0% { opacity: 0; transform: translate3d(0, 10px, 0); filter: blur(3px); }
          100% { opacity: 1; transform: translate3d(0, 0, 0); filter: blur(0px); }
        }
        @keyframes spLogoSheenSweep {
          0% { opacity: 0; transform: translateX(-160%) rotate(22deg); }
          25% { opacity: 0.55; }
          100% { opacity: 0; transform: translateX(220%) rotate(22deg); }
        }

        .sp-logo-sheen {
          position: absolute;
          inset: -20%;
          width: 48%;
          background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.36), transparent);
          pointer-events: none;
          opacity: 0;
          animation: spLogoSheenSweep 0.78s cubic-bezier(0.16, 1, 0.3, 1) 1.62s forwards;
        }
        .sp-splash-gold {
          background-image: linear-gradient(110deg, #fbbf24 0%, #fef3c7 35%, #f59e0b 52%, #fde68a 72%, #fbbf24 100%);
          background-size: 220% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          filter: drop-shadow(0 2px 10px rgba(251, 191, 36, 0.3));
        }
        @media (prefers-reduced-motion: reduce) {
          .sp-splash-anim,
          .sp-splash-gold,
          .sp-logo-sheen {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
            filter: none !important;
            background-position: 0% 50% !important;
          }
          .sp-wordmark-rise-wrap {
            animation: none !important;
            transform: translate3d(0, clamp(-126px, -17vh, -92px), 0) scale(0.72) !important;
          }
        }
      `}</style>

      {/* Background Ambient Stage */}
      {isCinematicBoot ? (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden" aria-hidden="true">
          <div
            className="absolute w-48 h-48 sm:w-64 sm:h-64 rounded-full sp-splash-anim"
            style={{
              background: 'radial-gradient(circle, rgba(99, 102, 241, 0.7), transparent 70%)',
              filter: 'blur(64px)',
              animation: 'spAuroraIndigo 1.65s cubic-bezier(0.16, 1, 0.3, 1) forwards',
            }}
          />
          <div
            className="absolute w-48 h-48 sm:w-64 sm:h-64 rounded-full sp-splash-anim"
            style={{
              background: 'radial-gradient(circle, rgba(6, 182, 212, 0.65), transparent 70%)',
              filter: 'blur(64px)',
              animation: 'spAuroraCyan 1.65s cubic-bezier(0.16, 1, 0.3, 1) 40ms forwards',
            }}
          />
          <div
            className="absolute w-48 h-48 sm:w-64 sm:h-64 rounded-full sp-splash-anim"
            style={{
              background: 'radial-gradient(circle, rgba(245, 158, 11, 0.68), transparent 70%)',
              filter: 'blur(64px)',
              animation: 'spAuroraAmber 1.65s cubic-bezier(0.16, 1, 0.3, 1) 70ms forwards',
            }}
          />
          <div
            className="absolute w-44 h-44 sm:w-56 sm:h-56 rounded-full sp-splash-anim"
            style={{
              background: 'radial-gradient(circle, rgba(244, 63, 94, 0.56), transparent 70%)',
              filter: 'blur(64px)',
              animation: 'spAuroraRose 1.65s cubic-bezier(0.16, 1, 0.3, 1) 100ms forwards',
            }}
          />
          <div
            className="absolute w-44 h-44 sm:w-56 sm:h-56 rounded-full sp-splash-anim"
            style={{
              background: 'radial-gradient(circle, rgba(16, 185, 129, 0.52), transparent 70%)',
              filter: 'blur(64px)',
              animation: 'spAuroraEmerald 1.65s cubic-bezier(0.16, 1, 0.3, 1) 120ms forwards',
            }}
          />
          <div
            className="absolute w-56 h-56 sm:w-72 sm:h-72 rounded-full sp-splash-anim"
            style={{
              background: 'radial-gradient(circle, rgba(255, 255, 255, 0.14) 0%, rgba(251, 191, 36, 0.12) 38%, transparent 72%)',
              filter: 'blur(42px)',
              animation: 'spCoreFlash 1.5s cubic-bezier(0.16, 1, 0.3, 1) 180ms forwards',
            }}
          />
        </div>
      ) : (
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full pointer-events-none opacity-55"
          style={{
            background: 'radial-gradient(circle, rgba(251, 191, 36, 0.07) 0%, transparent 68%)',
            filter: 'blur(48px)',
          }}
        />
      )}

      {/* Top Spacer */}
      <div className="h-4" aria-hidden="true" />

      {/* Center Stage */}
      {isCinematicBoot ? (
        <div className="relative z-10 w-full max-w-xl my-auto flex flex-col items-center justify-center text-center min-h-[300px] sm:min-h-[340px]">
          {/* Beat 2: Multi-color fusion reveals "SCHOOL+" in center, then smoothly rises above the logo */}
          <div
            className="sp-wordmark-rise-wrap absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none z-20"
          >
            <div
              className="inline-flex items-center justify-center gap-0.5 sm:gap-1"
              style={{
                animation: 'spWordmarkRise 620ms cubic-bezier(0.22, 1, 0.36, 1) 1060ms forwards',
              }}
            >
              {SCHOOL_LETTERS.map((ch, idx) => (
                <span
                  key={`${ch}-${idx}`}
                  className="sp-splash-anim inline-block text-4xl sm:text-6xl font-black tracking-tight bg-gradient-to-b from-white via-slate-100 to-slate-300 bg-clip-text text-transparent drop-shadow-[0_6px_24px_rgba(255,255,255,0.22)]"
                  style={{
                    opacity: 0,
                    animation: `spWordCharIn 420ms cubic-bezier(0.16, 1, 0.3, 1) ${360 + idx * 55}ms forwards`,
                  }}
                >
                  {ch}
                </span>
              ))}
              <span
                className="sp-splash-anim inline-flex items-center justify-center w-9 h-9 sm:w-12 sm:h-12 ml-1.5 rounded-xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-slate-950 text-3xl sm:text-4xl font-black leading-none shadow-[0_0_28px_rgba(245,158,11,0.5)]"
                style={{
                  opacity: 0,
                  animation: 'spWordPlusPop 480ms cubic-bezier(0.16, 1, 0.3, 1) 700ms forwards',
                }}
              >
                +
              </span>
            </div>
          </div>

          {/* Beat 3: App Logo enters center after SCHOOL+ rises upward */}
          <div className="relative z-10 mt-10 sm:mt-12 flex flex-col items-center">
            <div
              className="sp-splash-anim flex items-center justify-center"
              style={{
                opacity: 0,
                animation: 'spCenterLogoIn 640ms cubic-bezier(0.16, 1, 0.3, 1) 1320ms forwards',
              }}
            >
              <div
                className="sp-splash-anim"
                style={{ animation: 'spHeroFloat 4.2s ease-in-out 2s infinite' }}
              >
                {renderLogoVisual('w-36 h-36 sm:w-48 sm:h-48')}
              </div>
            </div>

            {showSecondarySchoolName && (
              <p
                className="sp-splash-anim mt-4 max-w-sm px-4 text-sm sm:text-lg font-extrabold tracking-[0.04em] text-slate-200/95"
                style={{
                  opacity: 0,
                  textWrap: 'balance',
                  animation: 'spCenterMetaIn 520ms cubic-bezier(0.16, 1, 0.3, 1) 1580ms forwards',
                }}
              >
                {resolvedSchool.name}
              </p>
            )}

            {/* Minimal Hairline Progress Track */}
            <div
              className="sp-splash-anim w-44 sm:w-52 mt-5"
              style={{
                opacity: 0,
                animation: 'spCenterMetaIn 450ms cubic-bezier(0.16, 1, 0.3, 1) 1480ms forwards',
              }}
            >
              <div className="w-full h-[2px] bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-cyan-300 to-amber-400 transition-[width] duration-75"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Existing Loader for Video / to_app / to_website Transitions (Unchanged) */
        <div className="relative z-10 w-full max-w-xl my-auto flex flex-col items-center text-center">
          {hasActiveVideo && (
            <div className="relative w-full max-w-[320px] aspect-video rounded-2xl overflow-hidden border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.65)] bg-black mb-6">
              <video
                src={getOptimizedVideoUrl(resolvedVideoUrl)}
                autoPlay
                muted={isVideoMuted}
                loop
                playsInline
                onError={() => setVideoFailed(true)}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setIsVideoMuted((prev) => !prev)}
                className="absolute bottom-2.5 right-2.5 z-20 p-2 rounded-full bg-black/65 hover:bg-black/80 text-white border border-white/20 backdrop-blur-md transition-all active:scale-95"
                title={isVideoMuted ? 'Unmute Video' : 'Mute Video'}
              >
                {isVideoMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
            </div>
          )}

          {!hasActiveVideo && (
            <div
              className="relative mb-6 sm:mb-7 flex items-center justify-center sp-splash-anim"
              style={{
                animation: 'spLogoReveal 0.4s cubic-bezier(0.22, 1, 0.36, 1) forwards',
              }}
            >
              <div
                className="sp-splash-anim"
                style={{ animation: 'spHeroFloat 4.2s ease-in-out infinite' }}
              >
                {renderLogoVisual(hasCustomSchoolAvatar ? 'w-40 h-40 sm:w-48 sm:h-48' : 'w-44 h-44 sm:w-56 sm:h-56')}
              </div>
            </div>
          )}

          <div className="px-4 max-w-lg min-h-[3.5rem] sm:min-h-[4.25rem] flex flex-col items-center justify-center">
            <h1 className="text-xl sm:text-3xl font-black tracking-[0.04em] leading-tight" style={{ textWrap: 'balance' }}>
              <TypewriterSchoolTitle
                text={displayTitle}
                textClassName="bg-gradient-to-b from-white via-slate-100 to-amber-200 bg-clip-text text-transparent drop-shadow-[0_4px_22px_rgba(251,191,36,0.22)]"
                caretClassName="bg-amber-300"
                onTypingComplete={() => setTypingCompleted(true)}
              />
            </h1>
            <div
              className="w-16 h-[1.5px] mt-2.5 rounded-full bg-gradient-to-r from-transparent via-amber-400/75 to-transparent origin-center sp-splash-anim"
              style={{
                opacity: 0,
                animation: `spCreditHairlineFlow 680ms cubic-bezier(0.16, 1, 0.3, 1) ${isBootMode ? 180 : 100}ms forwards`,
              }}
            />
          </div>

          <div className="w-48 sm:w-56 mt-6">
            <div className="w-full h-[2.5px] bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-amber-400 transition-[width] duration-75"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Footer: Preview Controls OR Beat 4 "DEVELOPED BY NADIM ANWAR" Signature */}
      {isPreview ? (
        <div className="relative z-10 w-full max-w-sm space-y-2 px-3 pb-2">
          <button
            type="button"
            onClick={toggleOledTheme}
            className="w-full rounded-xl border border-amber-400/35 bg-white/5 hover:bg-white/10 py-2 text-[11px] font-bold text-amber-300 cursor-pointer transition-colors"
          >
            Theme: {useOledBlack ? 'Pure OLED Black (#000000)' : 'Deep Navy Slate'} (Tap to Switch)
          </button>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="flex-1 rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-black text-slate-200 active:scale-95 transition-transform cursor-pointer"
            >
              ← Back
            </button>
            <button
              type="button"
              onClick={onApply}
              className="flex-1 rounded-xl bg-gradient-to-r from-amber-500 to-indigo-600 py-2.5 text-xs font-black text-white shadow-lg active:scale-95 transition-transform cursor-pointer"
            >
              ✓ Apply
            </button>
          </div>
        </div>
      ) : (
        <div className="relative z-10 min-h-[2.75rem] flex flex-col items-center justify-center text-center pt-2">
          <div
            className="w-20 h-[1px] mb-1.5 bg-gradient-to-r from-transparent via-amber-400/80 to-transparent origin-center sp-splash-anim"
            style={{
              opacity: 0,
              animation: `spCreditHairlineFlow 680ms cubic-bezier(0.16, 1, 0.3, 1) ${
                isCinematicBoot ? 1860 : isBootMode ? 100 : 40
              }ms forwards`,
            }}
          />
          <div className="inline-flex items-center justify-center gap-[0.45em] whitespace-nowrap">
            <span
              className="text-[7px] sm:text-[8px] font-bold tracking-[0.24em] uppercase text-slate-400 sp-splash-anim"
              style={{
                opacity: 0,
                animation: `spCreditPrefixReveal 700ms cubic-bezier(0.16, 1, 0.3, 1) ${
                  isCinematicBoot ? 1980 : isBootMode ? 180 : 100
                }ms forwards`,
              }}
            >
              DEVELOPED BY
            </span>
            <span className="inline-flex items-center gap-[0.36em] text-[9px] sm:text-[11px] font-black tracking-[0.18em] uppercase">
              <span
                className="inline-block text-slate-100 drop-shadow-[0_2px_8px_rgba(255,255,255,0.2)] sp-splash-anim"
                style={{
                  opacity: 0,
                  animation: `spCreditAuthorGlide 720ms cubic-bezier(0.16, 1, 0.3, 1) ${
                    isCinematicBoot ? 2100 : isBootMode ? 300 : 180
                  }ms forwards`,
                }}
              >
                NADIM
              </span>
              <span
                className="inline-block sp-splash-gold sp-splash-anim"
                style={{
                  opacity: 0,
                  animation: `spCreditAuthorGlide 720ms cubic-bezier(0.16, 1, 0.3, 1) ${
                    isCinematicBoot ? 2220 : isBootMode ? 420 : 280
                  }ms forwards, spCreditGoldSweep 4.8s ease-in-out ${
                    isCinematicBoot ? 2700 : isBootMode ? 1150 : 950
                  }ms infinite`,
                }}
              >
                ANWAR
              </span>
            </span>
          </div>
        </div>
      )}
    </div>
  );

  if (!isPreview && typeof document !== 'undefined' && document.body) {
    return createPortal(splashNode, document.body);
  }

  return splashNode;
};

export default AppLoadingScreen;
