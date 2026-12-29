// @ts-nocheck
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { getOptimizedVideoUrl } from '../services/cloudinaryService';
import { resolveTelegramUrl } from '../services/telegramStorageService';
import { DEFAULT_LIFE_MAKER_SCHOOL, getLocalSchools } from '../school-firebase';
import { getSavedSchoolLogo, isAppLogo } from '../utils/schoolLogoUtils';
import { resolveActiveSchoolBrand } from '../utils/activeSchoolBrand';
import {
  cacheLoadingVideo,
  getCachedLoadingVideoBlobUrl,
  getCachedLoadingVideoBlobUrlSync,
  isFirebaseVaultMediaUrl,
} from '../utils/loadingVideoCache';
import { TypewriterSchoolTitle, acquireLoadingOverlayLock } from './school/PremiumLoadingState';
import { isAndroidNativeWebView } from '../utils/schoolApkUtils';

export type SplashTransitionMode = 'boot' | 'to_app' | 'to_website';

interface AppLoadingScreenProps {
  onComplete: () => void;
  onVideoStarted?: () => void;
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
  fallbackVideoUrl?: string;
  schoolId?: string;
  schoolName?: string;
  schoolLogoUrl?: string;
  schoolTagline?: string;
  developerName?: string;
  schoolCode?: string;
  schoolAddress?: string;
}

const BOOT_TOTAL_MS = 950;
const SWITCH_TOTAL_MS = 280;
const BLACK_POSTER_DATA_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

export const AppLoadingScreen: React.FC<AppLoadingScreenProps> = ({
  onComplete,
  onVideoStarted,
  onBack,
  onApply,
  isPreview = false,
  transitionMode = 'boot',
  loadingScreenVideoUrl,
  fallbackVideoUrl,
  schoolId,
  schoolName,
  schoolLogoUrl,
  schoolTagline,
  developerName,
}) => {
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

  const resolvedSchool = useMemo(() => {
    try {
      const quickBrand = resolveActiveSchoolBrand({
        schoolId,
        schoolName,
        schoolLogoUrl,
        schoolTagline,
        developerName,
        loadingVideoUrl: loadingScreenVideoUrl,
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
          logoUrl: '/branding/schoolplus-splash-logo.png?v=9',
          hasCustomLogo: false,
          developerName: (developerName || '').trim(),
          loadingVideoUrl: '',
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
      const matchedVideo =
        matched.websiteConfig?.loadingScreenVideoEnabled !== false
          ? (matched.websiteConfig?.loadingScreenVideoUrl || '').trim()
          : '';

      return {
        schoolId: finalId,
        name: finalName,
        tagline: finalTagline,
        logoUrl: hasCustom ? savedLogo : '/branding/schoolplus-splash-logo.png?v=9',
        hasCustomLogo: hasCustom,
        developerName: (developerName || matched.apkDeveloperName || '').trim(),
        loadingVideoUrl: matchedVideo,
      };
    } catch {
      return {
        schoolId: '',
        name: (schoolName || '').trim(),
        tagline: (schoolTagline || '').trim(),
        logoUrl: schoolLogoUrl || '/branding/schoolplus-splash-logo.png?v=9',
        hasCustomLogo: Boolean(schoolLogoUrl && !isAppLogo(schoolLogoUrl)),
        developerName: (developerName || '').trim(),
        loadingVideoUrl: '',
      };
    }
  }, [schoolId, schoolName, schoolLogoUrl, schoolTagline, developerName, loadingScreenVideoUrl, isPreview]);

  const resolvedVideoUrl = (() => {
    if (!isPreview && !isAndroidNativeWebView()) {
      return '';
    }
    if (loadingScreenVideoUrl !== undefined) {
      return loadingScreenVideoUrl.trim();
    }
    if (!isBootMode) return '';
    if (resolvedSchool.loadingVideoUrl && resolvedSchool.loadingVideoUrl.trim()) {
      return resolvedSchool.loadingVideoUrl.trim();
    }
    try {
      const enabled = localStorage.getItem('nst_loading_screen_video_enabled');
      if (enabled === 'false') return '';
      return localStorage.getItem('nst_loading_screen_video_url') || '';
    } catch {
      return '';
    }
  })();

  const hasConfiguredBootVideo = Boolean(resolvedVideoUrl);
  const hasActiveVideo = Boolean(resolvedVideoUrl && !videoFailed);
  const cachedObjectUrlRef = useRef<string>('');
  const [playableVideoSrc, setPlayableVideoSrc] = useState<string>(() => {
    if (!resolvedVideoUrl) return '';
    const syncHit = getCachedLoadingVideoBlobUrlSync(
      resolvedVideoUrl,
      resolvedSchool.schoolId || schoolId || 'default'
    );
    if (syncHit?.objectUrl) {
      cachedObjectUrlRef.current = syncHit.objectUrl;
      return syncHit.objectUrl;
    }
    if (!isFirebaseVaultMediaUrl(resolvedVideoUrl)) {
      return resolvedVideoUrl.startsWith('/api/telegram/file')
        ? resolveTelegramUrl(resolvedVideoUrl)
        : getOptimizedVideoUrl(resolvedVideoUrl);
    }
    return '';
  });
  const [videoReadyToPlay, setVideoReadyToPlay] = useState<boolean>(false);
  const [videoProgress, setVideoProgress] = useState<number>(0);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const playAttemptedSrcRef = useRef<string>('');

  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const onVideoStartedRef = useRef(onVideoStarted);
  useEffect(() => {
    onVideoStartedRef.current = onVideoStarted;
  }, [onVideoStarted]);
  const videoStartedNotifiedRef = useRef(false);

  const typingCompletedRef = useRef(false);
  const typingCompletedAtRef = useRef<number | null>(null);
  const completedOnceRef = useRef(false);

  const finishBootOverlay = () => {
    if (isPreview || completedOnceRef.current) return;
    completedOnceRef.current = true;
    setVideoProgress(100);
    setProgress(100);
    setIsExiting(true);
    window.setTimeout(() => {
      setIsUnmounted(true);
      onCompleteRef.current();
    }, hasActiveVideo ? 360 : 160);
  };

  useEffect(() => {
    typingCompletedRef.current = typingCompleted;
    if (typingCompleted && typingCompletedAtRef.current === null) {
      typingCompletedAtRef.current = performance.now();
    }
  }, [typingCompleted]);

  useEffect(() => {
    setVideoFailed(false);
    videoStartedNotifiedRef.current = false;
    playAttemptedSrcRef.current = '';
  }, [resolvedVideoUrl]);

  // Resolve 0ms memory/IndexedDB/HTTP stream and fast fallback on Firebase vault quota/network error
  useEffect(() => {
    if (!hasActiveVideo || !resolvedVideoUrl) {
      setPlayableVideoSrc('');
      return;
    }

    const cacheSchoolKey = resolvedSchool.schoolId || schoolId || 'default';
    const isVaultScheme = isFirebaseVaultMediaUrl(resolvedVideoUrl);
    const fallbackStreamUrl = resolvedVideoUrl.startsWith('/api/telegram/file')
      ? resolveTelegramUrl(resolvedVideoUrl)
      : getOptimizedVideoUrl(resolvedVideoUrl);

    let cancelled = false;

    const syncHit = getCachedLoadingVideoBlobUrlSync(resolvedVideoUrl, cacheSchoolKey);
    if (syncHit?.objectUrl) {
      if (cachedObjectUrlRef.current && cachedObjectUrlRef.current !== syncHit.objectUrl) {
        try { URL.revokeObjectURL(cachedObjectUrlRef.current); } catch {}
      }
      cachedObjectUrlRef.current = syncHit.objectUrl;
      setPlayableVideoSrc(syncHit.objectUrl);
      return;
    }

    if (!isVaultScheme) {
      setPlayableVideoSrc(fallbackStreamUrl);
    } else {
      setPlayableVideoSrc('');
    }
    setVideoReadyToPlay(false);
    setVideoProgress(0);

    (async () => {
      const cached = await getCachedLoadingVideoBlobUrl(resolvedVideoUrl, cacheSchoolKey);
      if (cancelled) {
        if (cached?.objectUrl) {
          try { URL.revokeObjectURL(cached.objectUrl); } catch {}
        }
        return;
      }
      if (cached?.objectUrl) {
        const curVid = videoElRef.current;
        if (!isVaultScheme && curVid && curVid.readyState >= 1) {
          try { URL.revokeObjectURL(cached.objectUrl); } catch {}
          return;
        }
        if (cachedObjectUrlRef.current && cachedObjectUrlRef.current !== cached.objectUrl) {
          try { URL.revokeObjectURL(cachedObjectUrlRef.current); } catch {}
        }
        cachedObjectUrlRef.current = cached.objectUrl;
        setPlayableVideoSrc(cached.objectUrl);
      } else if (isVaultScheme) {
        const altUrl = String(fallbackVideoUrl || '').trim();
        const tryAltCached = async () => {
          if (!altUrl || altUrl === resolvedVideoUrl) return false;
          const altCached = await getCachedLoadingVideoBlobUrl(altUrl, cacheSchoolKey);
          if (!cancelled && altCached?.objectUrl) {
            if (cachedObjectUrlRef.current && cachedObjectUrlRef.current !== altCached.objectUrl) {
              try { URL.revokeObjectURL(cachedObjectUrlRef.current); } catch {}
            }
            cachedObjectUrlRef.current = altCached.objectUrl;
            setPlayableVideoSrc(altCached.objectUrl);
            return true;
          }
          if (!isFirebaseVaultMediaUrl(altUrl) && !cancelled) {
            setPlayableVideoSrc(
              altUrl.startsWith('/api/telegram/file')
                ? resolveTelegramUrl(altUrl)
                : getOptimizedVideoUrl(altUrl)
            );
            return true;
          }
          return false;
        };

        const fetched = await cacheLoadingVideo(resolvedVideoUrl, cacheSchoolKey);
        if (cancelled) return;
        const assembled = fetched ? await getCachedLoadingVideoBlobUrl(resolvedVideoUrl, cacheSchoolKey) : null;
        if (cancelled) {
          if (assembled?.objectUrl) {
            try { URL.revokeObjectURL(assembled.objectUrl); } catch {}
          }
          return;
        }
        if (assembled?.objectUrl) {
          if (cachedObjectUrlRef.current && cachedObjectUrlRef.current !== assembled.objectUrl) {
            try { URL.revokeObjectURL(cachedObjectUrlRef.current); } catch {}
          }
          cachedObjectUrlRef.current = assembled.objectUrl;
          setPlayableVideoSrc(assembled.objectUrl);
          return;
        }

        if (await tryAltCached()) return;

        setVideoFailed(true);
        if (!isPreview) finishBootOverlay();
      } else {
        void cacheLoadingVideo(resolvedVideoUrl, cacheSchoolKey);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [hasActiveVideo, resolvedVideoUrl, fallbackVideoUrl, resolvedSchool.schoolId, schoolId, isPreview]);

  useEffect(() => {
    return () => {
      if (cachedObjectUrlRef.current) {
        try { URL.revokeObjectURL(cachedObjectUrlRef.current); } catch {}
        cachedObjectUrlRef.current = '';
      }
    };
  }, []);

  // Fast safety timeout: never trap the user on an unbuffered black screen if network/Firestore fails
  useEffect(() => {
    if (isPreview || !hasActiveVideo) return;
    if (!videoReadyToPlay) {
      const waitMs = isFirebaseVaultMediaUrl(resolvedVideoUrl) ? 4500 : 7500;
      const bufferSafety = window.setTimeout(() => {
        setVideoFailed(true);
        finishBootOverlay();
      }, waitMs);
      return () => window.clearTimeout(bufferSafety);
    }
    const maxPlaySafety = window.setTimeout(() => {
      finishBootOverlay();
    }, 120000);
    return () => window.clearTimeout(maxPlaySafety);
  }, [isPreview, hasActiveVideo, videoReadyToPlay, resolvedVideoUrl]);

  // Smooth 60fps progress tracking while video plays
  useEffect(() => {
    if (!hasActiveVideo || !videoReadyToPlay) return;
    let rafId = 0;
    const updateVideoProgress = () => {
      const vid = videoElRef.current;
      if (vid && Number.isFinite(vid.duration) && vid.duration > 0) {
        const pct = Math.min(Math.max((vid.currentTime / vid.duration) * 100, 0), 100);
        setVideoProgress(pct);
      }
      rafId = requestAnimationFrame(updateVideoProgress);
    };
    rafId = requestAnimationFrame(updateVideoProgress);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [hasActiveVideo, videoReadyToPlay]);

  useEffect(() => {
    setProgress(0);
    setTypingCompleted(false);
    typingCompletedRef.current = false;
    typingCompletedAtRef.current = null;
    setIsExiting(false);
    setIsUnmounted(false);
    completedOnceRef.current = false;

    // When a boot video is active, completion is driven by video onEnded (never cut off mid-video)
    if (hasActiveVideo && !isPreview) {
      return;
    }

    const fadeDurationMs = 180;
    const minHoldAfterTypeMs = isBootMode ? 140 : 60;
    const hardMaxDuration = totalDuration + 120;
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
  }, [isPreview, totalDuration, isBootMode, hasActiveVideo]);

  useEffect(() => {
    if (isPreview || isUnmounted) return;
    return acquireLoadingOverlayLock();
  }, [isPreview, isUnmounted]);

  // Enforce pure #000000 OLED black on html, body, and browser theme-color while boot video plays, releasing as it dissolves
  useEffect(() => {
    if (!hasActiveVideo || isExiting || isUnmounted || typeof document === 'undefined') return;
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    htmlEl.classList.add('nst-video-oled-active');
    bodyEl?.classList.add('nst-video-oled-active');

    const prevHtmlBg = htmlEl.style.backgroundColor;
    const prevBodyBg = bodyEl?.style.backgroundColor || '';
    htmlEl.style.backgroundColor = '#000000';
    if (bodyEl) bodyEl.style.backgroundColor = '#000000';

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    const bgMeta = document.querySelector('meta[name="background-color"]');
    const prevThemeColor = themeMeta?.getAttribute('content') || '';
    const prevMetaBg = bgMeta?.getAttribute('content') || '';
    if (themeMeta) themeMeta.setAttribute('content', '#000000');
    if (bgMeta) bgMeta.setAttribute('content', '#000000');

    return () => {
      htmlEl.classList.remove('nst-video-oled-active');
      bodyEl?.classList.remove('nst-video-oled-active');
      htmlEl.style.backgroundColor = prevHtmlBg;
      if (bodyEl) bodyEl.style.backgroundColor = prevBodyBg;
      if (themeMeta && prevThemeColor) themeMeta.setAttribute('content', prevThemeColor);
      if (bgMeta && prevMetaBg) bgMeta.setAttribute('content', prevMetaBg);
    };
  }, [hasActiveVideo, isExiting, isUnmounted]);

  const ensureAutoPlayWithAudioFallback = (vid: HTMLVideoElement | null) => {
    if (!vid || vid.ended) return;
    if (!vid.paused) return;
    const srcKey = vid.currentSrc || vid.src || 'default';
    if (playAttemptedSrcRef.current === srcKey) return;
    playAttemptedSrcRef.current = srcKey;
    try {
      vid.muted = false;
      vid.volume = 1;
      const playPromise = vid.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          try {
            if (!vid.ended && vid.paused) {
              vid.muted = true;
              vid.play().catch(() => {});
            }
          } catch {}
        });
      }
    } catch {
      try {
        vid.muted = true;
        vid.play().catch(() => {});
      } catch {}
    }
  };

  const devNameParts = useMemo(() => {
    const raw = (resolvedSchool.developerName || developerName || 'NADIM ANWAR').trim();
    const parts = raw.split(/\s+/).filter(Boolean);
    return {
      lead: parts.length > 1 ? parts.slice(0, -1).join(' ') : '',
      tail: parts.length > 0 ? parts[parts.length - 1] : 'ANWAR',
    };
  }, [resolvedSchool.developerName, developerName]);

  if (isUnmounted && !isPreview) {
    return null;
  }

  // Full-screen natural aspect-ratio video mode: NO splash card, pure OLED #000000 surrounding background, subtle bottom progress indicator
  if (hasActiveVideo) {
    const videoOnlyNode = (
      <div
        className={`nst-isolated-modal fixed inset-0 z-[10000050] w-full h-full min-h-[100dvh] min-h-[100vh] flex items-center justify-center overflow-hidden p-0 m-0 select-none transition-[opacity,transform] duration-[440ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isExiting ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
        }`}
        style={{
          background: '#000000',
          backgroundColor: '#000000',
        }}
      >
        <style>{`
          @keyframes spVideoSweepBar {
            0% { transform: translateX(-110%); }
            100% { transform: translateX(280%); }
          }
          @keyframes spBottomBars {
            0%, 100% { transform: scaleY(0.45); opacity: 0.45; }
            50% { transform: scaleY(1); opacity: 1; }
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
          .sp-splash-gold {
            background-image: linear-gradient(110deg, #fbbf24 0%, #fef3c7 35%, #f59e0b 52%, #fde68a 72%, #fbbf24 100%);
            background-size: 220% 100%;
            -webkit-background-clip: text;
            background-clip: text;
            color: transparent;
            filter: drop-shadow(0 2px 10px rgba(251, 191, 36, 0.3));
          }
          video.sp-intro-video::-webkit-media-controls,
          video.sp-intro-video::-webkit-media-controls-enclosure,
          video.sp-intro-video::-webkit-media-controls-panel,
          video.sp-intro-video::-webkit-media-controls-start-playback-button {
            display: none !important;
            -webkit-appearance: none !important;
            opacity: 0 !important;
            pointer-events: none !important;
          }
          @media (prefers-reduced-motion: reduce) {
            .sp-video-bottom-anim,
            .sp-splash-anim,
            .sp-splash-gold {
              animation: none !important;
              opacity: 1 !important;
              transform: none !important;
              filter: none !important;
              background-position: 0% 50% !important;
            }
          }
        `}</style>

        {playableVideoSrc && (
          <video
            ref={videoElRef}
            src={playableVideoSrc}
            poster={BLACK_POSTER_DATA_URI}
            autoPlay
            loop={isPreview}
            playsInline
            preload="auto"
            disablePictureInPicture
            controlsList="nodownload noplaybackrate nofullscreen"
            onLoadedData={(e) => {
              setVideoReadyToPlay(true);
              ensureAutoPlayWithAudioFallback(e.currentTarget);
            }}
            onCanPlay={(e) => {
              setVideoReadyToPlay(true);
              ensureAutoPlayWithAudioFallback(e.currentTarget);
            }}
            onPlaying={() => {
              setVideoReadyToPlay(true);
              if (!videoStartedNotifiedRef.current) {
                videoStartedNotifiedRef.current = true;
                onVideoStartedRef.current?.();
              }
            }}
            onTimeUpdate={(e) => {
              const vid = e.currentTarget;
              if (vid && Number.isFinite(vid.duration) && vid.duration > 0) {
                if (!videoReadyToPlay) setVideoReadyToPlay(true);
                setVideoProgress(Math.min(Math.max((vid.currentTime / vid.duration) * 100, 0), 100));
              }
            }}
            onEnded={() => {
              if (!isPreview) {
                finishBootOverlay();
              }
            }}
            onError={() => {
              setVideoFailed(true);
              if (!isPreview) {
                finishBootOverlay();
              }
            }}
            className="sp-intro-video w-full h-full max-w-full max-h-full object-contain block bg-black"
            style={{ background: '#000000', backgroundColor: '#000000' }}
          />
        )}

        {/* Bottom loading indicator + staggered 4s developer credit underneath */}
        <div
          className={`fixed inset-x-0 z-20 flex flex-col items-center gap-3.5 pointer-events-none px-6 ${
            isPreview ? 'bottom-20' : 'bottom-[max(1.5rem,calc(env(safe-area-inset-bottom,18px)+0.5rem))]'
          }`}
          role="status"
          aria-live="polite"
        >
          <div className="flex flex-col items-center gap-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-medium tracking-wide text-white/75">
              <span className="inline-flex items-end gap-[2.5px] h-3" aria-hidden="true">
                <span
                  className="w-[2px] h-full rounded-full bg-amber-300/90 origin-bottom sp-video-bottom-anim"
                  style={{ animation: 'spBottomBars 900ms ease-in-out 0ms infinite' }}
                />
                <span
                  className="w-[2px] h-full rounded-full bg-amber-300/90 origin-bottom sp-video-bottom-anim"
                  style={{ animation: 'spBottomBars 900ms ease-in-out 180ms infinite' }}
                />
                <span
                  className="w-[2px] h-full rounded-full bg-amber-300/90 origin-bottom sp-video-bottom-anim"
                  style={{ animation: 'spBottomBars 900ms ease-in-out 360ms infinite' }}
                />
              </span>
              <span>Opening app...</span>
            </div>
            <div className="w-36 sm:w-44 h-[2.5px] rounded-full bg-white/15 overflow-hidden">
              {!playableVideoSrc || !videoReadyToPlay || videoProgress <= 0 ? (
                <div
                  className="w-2/5 h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-200 sp-video-bottom-anim"
                  style={{ animation: 'spVideoSweepBar 1.15s cubic-bezier(0.4, 0, 0.2, 1) infinite' }}
                />
              ) : (
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-200 transition-[width] duration-100 ease-linear"
                  style={{ width: `${Math.max(4, Math.round(videoProgress))}%` }}
                />
              )}
            </div>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <div
              className="w-16 h-[1px] bg-gradient-to-r from-transparent via-amber-400/70 to-transparent origin-center sp-splash-anim"
              style={{
                opacity: 0,
                animation: 'spCreditHairlineFlow 900ms cubic-bezier(0.16, 1, 0.3, 1) 1200ms forwards',
              }}
            />
            <div className="inline-flex items-center justify-center gap-[0.42em] whitespace-nowrap">
              <span
                className="text-[7px] sm:text-[7.5px] font-bold tracking-[0.24em] uppercase text-slate-300/85 sp-splash-anim"
                style={{
                  opacity: 0,
                  animation: 'spCreditPrefixReveal 1100ms cubic-bezier(0.16, 1, 0.3, 1) 1600ms forwards',
                }}
              >
                DEVELOPED BY
              </span>
              <span className="inline-flex items-center gap-[0.35em] text-[8px] sm:text-[9px] font-black tracking-[0.18em] uppercase">
                {devNameParts.lead && (
                  <span
                    className="inline-block text-slate-100 drop-shadow-[0_2px_8px_rgba(255,255,255,0.18)] sp-splash-anim"
                    style={{
                      opacity: 0,
                      animation: 'spCreditAuthorGlide 1100ms cubic-bezier(0.16, 1, 0.3, 1) 2300ms forwards',
                    }}
                  >
                    {devNameParts.lead}
                  </span>
                )}
                <span
                  className="inline-block sp-splash-gold sp-splash-anim"
                  style={{
                    opacity: 0,
                    animation:
                      'spCreditAuthorGlide 1100ms cubic-bezier(0.16, 1, 0.3, 1) 2900ms forwards, spCreditGoldSweep 4.8s ease-in-out 4000ms infinite',
                  }}
                >
                  {devNameParts.tail}
                </span>
              </span>
            </div>
          </div>
        </div>

        {isPreview && (
          <div className="fixed bottom-4 left-5 right-5 z-20 flex items-center gap-2.5 max-w-xs mx-auto">
            <button
              type="button"
              onClick={onBack}
              className="flex-1 rounded-xl border border-white/20 bg-black/65 backdrop-blur-md py-2.5 text-xs font-black text-slate-200 active:scale-95 transition-transform cursor-pointer"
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
        )}
      </div>
    );

    if (!isPreview && typeof document !== 'undefined' && document.body) {
      return createPortal(videoOnlyNode, document.body);
    }

    return videoOnlyNode;
  }

  // Never show the old SCHOOL+ / DEVELOPED BY fallback splash when a boot video was configured
  if (hasConfiguredBootVideo && !isPreview) {
    return null;
  }

  const hasCustomSchoolAvatar =
    Boolean(resolvedSchool.name) &&
    Boolean(resolvedSchool.hasCustomLogo) &&
    !logoImgFailed;

  const displayTitle = resolvedSchool.name || 'SCHOOL+';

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
            src={resolveTelegramUrl(resolvedSchool.logoUrl)}
            alt={resolvedSchool.name}
            referrerPolicy="no-referrer"
            onError={() => setLogoImgFailed(true)}
            className="w-full h-full object-contain rounded-[18px]"
          />
        </div>
      );
    }

    if (!defaultLogoFailed) {
      return (
        <div className="relative flex items-center justify-center rounded-[22%] overflow-hidden">
          <img
            src="/branding/schoolplus-splash-logo.png?v=9"
            alt="SCHOOL+"
            width={512}
            height={512}
            loading="eager"
            decoding="sync"
            referrerPolicy="no-referrer"
            onError={() => setDefaultLogoFailed(true)}
            className={`relative ${sizeClasses} object-contain rounded-[22%] drop-shadow-[0_30px_64px_rgba(0,0,0,0.65)]`}
          />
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
      </div>
    );
  };

  // Logo reveal + bottom progress screen (shown when NO loading video is configured)
  const loadingScreenNode = (
    <div
      className={`nst-isolated-modal fixed inset-0 z-[10000050] w-full h-full min-h-[100dvh] flex flex-col items-center justify-center px-6 py-6 sm:py-10 select-none overflow-hidden font-sans transition-[opacity,transform] duration-[420ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isExiting ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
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
          .sp-splash-gold {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
            filter: none !important;
            background-position: 0% 50% !important;
          }
        }
      `}</style>

      {/* Soft ambient glow */}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full pointer-events-none opacity-55"
        style={{
          background: 'radial-gradient(circle, rgba(251, 191, 36, 0.07) 0%, transparent 68%)',
          filter: 'blur(48px)',
        }}
      />

      {/* Top Spacer (mirrors bottom flex-1 so logo sits dead-center) */}
      <div className="flex-1 min-h-4" aria-hidden="true" />

      {/* Center Stage */}
      <div className="relative z-10 w-full max-w-xl shrink-0 flex flex-col items-center text-center">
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
      </div>

      {/* Bottom Progress Indicator + Footer */}
      <div className="relative z-10 flex-1 w-full flex flex-col items-center justify-end gap-4 pt-4 pb-[env(safe-area-inset-bottom,0px)]">
        <div className="flex flex-col items-center gap-2" role="status" aria-live="polite">
          <div className="inline-flex items-center gap-2 text-[11px] font-medium tracking-wide text-slate-300/75">
            <span className="inline-flex items-end gap-[2.5px] h-3" aria-hidden="true">
              <span className="w-[2px] h-full rounded-full bg-amber-300/90 animate-pulse" />
              <span className="w-[2px] h-2/3 rounded-full bg-amber-300/75 animate-pulse" />
              <span className="w-[2px] h-full rounded-full bg-amber-300/90 animate-pulse" />
            </span>
            <span>Opening app...</span>
          </div>
          <div className="w-40 sm:w-48 h-[2.5px] bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-amber-400 transition-[width] duration-75"
              style={{ width: `${Math.max(4, progress)}%` }}
            />
          </div>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <div
            className="w-16 h-[1px] bg-gradient-to-r from-transparent via-amber-400/70 to-transparent origin-center sp-splash-anim"
            style={{
              opacity: 0,
              animation: `spCreditHairlineFlow 680ms cubic-bezier(0.16, 1, 0.3, 1) ${isBootMode ? 220 : 120}ms forwards`,
            }}
          />
          <div className="inline-flex items-center justify-center gap-[0.42em] whitespace-nowrap">
            <span
              className="text-[7px] sm:text-[7.5px] font-bold tracking-[0.24em] uppercase text-slate-400 sp-splash-anim"
              style={{
                opacity: 0,
                animation: `spCreditPrefixReveal 720ms cubic-bezier(0.16, 1, 0.3, 1) ${isBootMode ? 260 : 140}ms forwards`,
              }}
            >
              DEVELOPED BY
            </span>
            <span className="inline-flex items-center gap-[0.35em] text-[8px] sm:text-[9px] font-black tracking-[0.18em] uppercase">
              {devNameParts.lead && (
                <span
                  className="inline-block text-slate-100 drop-shadow-[0_2px_8px_rgba(255,255,255,0.18)] sp-splash-anim"
                  style={{
                    opacity: 0,
                    animation: `spCreditAuthorGlide 760ms cubic-bezier(0.16, 1, 0.3, 1) ${isBootMode ? 340 : 190}ms forwards`,
                  }}
                >
                  {devNameParts.lead}
                </span>
              )}
              <span
                className="inline-block sp-splash-gold sp-splash-anim"
                style={{
                  opacity: 0,
                  animation: `spCreditAuthorGlide 760ms cubic-bezier(0.16, 1, 0.3, 1) ${isBootMode ? 420 : 240}ms forwards, spCreditGoldSweep 4.8s ease-in-out 1.1s infinite`,
                }}
              >
                {devNameParts.tail}
              </span>
            </span>
          </div>
        </div>

        {isPreview && (
          <div className="w-full max-w-sm space-y-2 px-3 pb-1">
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
        )}
      </div>
    </div>
  );

  if (!isPreview && typeof document !== 'undefined' && document.body) {
    return createPortal(loadingScreenNode, document.body);
  }

  return loadingScreenNode;
};

export default AppLoadingScreen;
