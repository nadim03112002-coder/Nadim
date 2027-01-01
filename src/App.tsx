// @ts-nocheck
import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import {
  GraduationCap,
  School,
  Shield,
  Loader2,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  LogOut,
  User as UserIcon,
  Globe
} from 'lucide-react';
import { auth, logoutUser, getFreshUserData, getUserData, getUserByEmail, getUserByLinkedGoogleUid, saveUserToLive, ensureFirebaseAuthSession } from './firebase';
import { onAuthStateChanged, onIdTokenChanged, signInWithCustomToken } from 'firebase/auth';
import {
  clearNativeTamperAttempts,
  getNativePersistentDeviceId,
  getNativeTamperAttempts,
  syncSchoolAdminPinHashToNative,
  syncUninstallPinRequiredToNative,
} from './utils/androidDeviceAdmin';
import { authFetch, clearAuthSessionTokens, hasValidAppSessionToken, setAppSessionToken } from './utils/authFetch';
import { PremiumLoadingState } from './components/school/PremiumLoadingState';
import { AppLoadingScreen } from './components/AppLoadingScreen';
import {
  markFirstBootVideoSeen,
  persistActiveSchoolBrand,
  resolveActiveSchoolBrand,
  selectLaunchBootVideo,
} from './utils/activeSchoolBrand';
import { cacheLoadingVideo, syncNativeBootBrandingPayload } from './utils/loadingVideoCache';
import {
  applySchoolBrandThemeToDocument,
  getInitialErpTheme,
  loadCachedSchoolTheme,
  persistSchoolThemeCache,
  USER_EXPLICIT_THEME_FLAG,
} from './utils/schoolThemeEngine';
import {
  clearStaleModuleCaches,
  recoverFromStaleChunkOrHooks,
  scheduleIdlePreload,
} from './utils/lazyWithRetry';
import { ErrorBoundary } from './components/ErrorBoundary';
import { setErrorLoggerUser, setErrorLoggerContext, setErrorLoggerModule, logErrorToFirebase, extractFunctionName } from './utils/errorLogger';
import {
  DEFAULT_LIFE_MAKER_SCHOOL,
  DEFAULT_SCHOOL_ID,
  getAllSchools,
  getLocalSchools,
  getClasses,
  getLocalClasses,
  getSessions,
  getSchoolUserProfile,
  isDemoDataEnabled,
  isDemoRecord,
  shouldUseDemoForSchool,
} from './school-firebase';
import { buildDefaultClassesFrom2027Chart, resolveEffectiveClassForAdmission } from './utils/schoolFeeChart2027';
import type { School as SchoolEntity, SchoolClass, SchoolSession } from './school-types';
import { resolveWebsiteAdmissionSessionLabel, safeOpenExternalUrl } from './utils/safeBrowserActions';
import { appendOpenInChromeParam, isAndroidNativeWebView } from './utils/schoolApkUtils';
import { findSchoolByDomain } from './utils/schoolDomainUtils';
import {
  initGlobalBackNavigation,
  syncCurrentUrlForBackNavigation,
  useBackHandler,
} from './utils/backNavigation';
import {
  isDriverUser,
  isCorruptedDriverStudentRecord,
  promoteCorruptedUserToDriverIfApplicable,
  purgeCorruptedDriverEntriesFromLocalCache,
} from './utils/driverIdentity';

// Resilient dynamic import helper that retries transient network blips, clears stale caches, & supports in-place Retry
function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  moduleName: string = 'Module'
) {
  let retryListeners: Array<() => void> = [];

  const createLazyAttempt = () =>
    lazy(async () => {
      const offlineAtStart = typeof navigator !== 'undefined' && navigator.onLine === false;
      const maxAttempts = offlineAtStart ? 1 : 5;
      let lastError: unknown;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          return await importer();
        } catch (err) {
          lastError = err;
          console.warn(`[lazyWithRetry] Attempt ${attempt + 1}/${maxAttempts} for ${moduleName} failed:`, err);
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
        }
      }
      const isOnlineNow = typeof navigator === 'undefined' || navigator.onLine !== false;
      if (isOnlineNow && recoverFromStaleChunkOrHooks()) {
        return new Promise<never>(() => {});
      }
      console.error(`[lazyWithRetry] All attempts failed for ${moduleName}:`, lastError);
      if (isOnlineNow) {
        void logErrorToFirebase(
          lastError instanceof Error ? lastError : new Error(`Failed to dynamically load ${moduleName}`),
          { type: 'network', severity: 'high', moduleName, functionName: 'lazyWithRetry' }
        );
      }
      const FailureFallback: React.FC<any> = (props) => {
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        return (
          <div className="flex-1 min-h-screen min-h-[100dvh] w-full bg-slate-950 flex flex-col items-center justify-center p-6 text-center text-slate-100">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-2xl mb-4 text-amber-400">
              {offline ? '📡' : '⚠️'}
            </div>
            <h3 className="text-lg font-bold mb-2">
              {offline ? `${moduleName} — ऑफ़लाइन मोड` : `Notice: ${moduleName} Load Delay`}
            </h3>
            <p className="text-sm text-slate-400 max-w-sm mb-6">
              {offline
                ? 'आप अभी ऑफ़लाइन हैं। इस सेक्शन को पहली बार खोलने के लिए इंटरनेट ज़रूरी है, एक बार खुलने के बाद यह भी ऑफ़लाइन काम करेगा।'
                : 'The connection was momentarily interrupted while fetching this section. Please retry or refresh.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  currentLazy = createLazyAttempt();
                  retryListeners.forEach((fn) => fn());
                }}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl text-sm transition-colors shadow-lg shadow-indigo-600/25 cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => void clearStaleModuleCaches().finally(() => window.location.reload())}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium rounded-xl text-sm transition-colors border border-slate-700 cursor-pointer"
              >
                Reload Page
              </button>
              {props?.onBack && (
                <button
                  type="button"
                  onClick={props.onBack}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-xl text-sm transition-colors border border-slate-700 cursor-pointer"
                >
                  Back to Home
                </button>
              )}
            </div>
          </div>
        );
      };
      return { default: FailureFallback as unknown as T };
    });

  let currentLazy = createLazyAttempt();

  const ResilientAppLazy = React.forwardRef<any, any>((props, ref) => {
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
  ResilientAppLazy.displayName = `AppLazy(${moduleName})`;
  return ResilientAppLazy as unknown as React.LazyExoticComponent<T>;
}

// Resilient lazy loader for optional background overlays (prompts/banners) so transient fetch errors never crash RootErrorBoundary
function lazyOptionalOverlay<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  widgetName: string
) {
  return lazy(async () => {
    const offlineAtStart = typeof navigator !== 'undefined' && navigator.onLine === false;
    const maxAttempts = offlineAtStart ? 1 : 4;
    let lastError: unknown;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        return await importer();
      } catch (err) {
        lastError = err;
        console.warn(`[lazyOptionalOverlay] Attempt ${attempt + 1}/${maxAttempts} for ${widgetName} failed:`, err);
        if (typeof navigator !== 'undefined' && navigator.onLine === false) break;
        await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
      }
    }
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      void logErrorToFirebase(
        lastError instanceof Error ? lastError : new Error(`Failed to fetch optional widget: ${widgetName}`),
        { type: 'network', severity: 'low', moduleName: `Overlay → ${widgetName}`, functionName: 'lazyOptionalOverlay' }
      );
    }
    const EmptyWidget: React.FC<any> = () => null;
    return { default: EmptyWidget as unknown as T };
  });
}

// Dynamic lazy imports for smooth chunk loading & performance
const SchoolEcosystem = lazyWithRetry(
  () => import('./components/school/SchoolEcosystem').then(m => ({ default: m.SchoolEcosystem || (m as any).default })),
  'School ERP'
);

const Auth = lazyWithRetry(
  () => import('./components/Auth').then(m => ({ default: m.Auth || (m as any).default })),
  'Auth Portal'
);

const DocumentVerificationView = lazyWithRetry(
  () => import('./components/school/DocumentVerificationView').then(m => ({ default: m.DocumentVerificationView || (m as any).default })),
  'Document Verification Portal'
);

const DriverTripConsole = lazyWithRetry(
  () => import('./components/school/DriverTripConsole').then(m => ({ default: m.DriverTripConsole || (m as any).default })),
  'Driver GPS Dashboard'
);

const GatePassVisitorScanView = lazyWithRetry(
  () => import('./components/school/GatePassVisitorScanView').then(m => ({ default: m.GatePassVisitorScanView || (m as any).default })),
  'NSTA Gate Pass Portal'
);

const PublicLaunchHub = lazyWithRetry(
  () => import('./components/school/PublicLaunchHub').then(m => ({ default: m.PublicLaunchHub || (m as any).default })),
  'App Launch Hub'
);

const PublicSchoolWebsite = lazyWithRetry(
  () => import('./components/school/PublicSchoolWebsite').then(m => ({ default: m.PublicSchoolWebsite || (m as any).default })),
  'School Website'
);

const EntranceTestModal = lazyWithRetry(
  () => import('./components/school/EntranceTestModal').then(m => ({ default: m.EntranceTestModal || (m as any).default })),
  'Entrance Exam'
);

const BoardPracticeModal = lazyWithRetry(
  () => import('./components/school/BoardPracticeModal').then(m => ({ default: m.BoardPracticeModal || (m as any).default })),
  '1st-12th Board Test'
);

const OnlineAdmissionManager = lazyWithRetry(
  () => import('./components/school/OnlineAdmissionManager').then(m => ({ default: m.OnlineAdmissionManager || (m as any).default })),
  'Online Admission 2027-28'
);

const PwaInstallPrompt = lazyOptionalOverlay(
  () => import('./components/PwaInstallPrompt').then(m => ({ default: m.PwaInstallPrompt || (m as any).default })),
  'PwaInstallPrompt'
);
const NotificationPrompt = lazyOptionalOverlay(
  () => import('./components/NotificationPrompt').then(m => ({ default: m.NotificationPrompt || (m as any).default })),
  'NotificationPrompt'
);
const NotificationPermissionGate = lazyOptionalOverlay(
  () => import('./components/NotificationPermissionGate').then(m => ({ default: m.NotificationPermissionGate || (m as any).default })),
  'NotificationPermissionGate'
);
const InAppNotificationBanner = lazyOptionalOverlay(
  () => import('./components/school/InAppNotificationBanner').then(m => ({ default: m.InAppNotificationBanner || (m as any).default })),
  'InAppNotificationBanner'
);
const FullScreenNotificationOverlay = lazyOptionalOverlay(
  () => import('./components/FullScreenNotificationOverlay').then(m => ({ default: m.FullScreenNotificationOverlay || (m as any).default })),
  'FullScreenNotificationOverlay'
);
const NstaAiModalDrawer = lazyOptionalOverlay(
  () => import('./components/school/NstaAiWorkspace').then(m => ({ default: m.NstaAiModalDrawer || (m as any).default })),
  'NstaAiModalDrawer'
);

const COLD_BOOT_VIDEO_SESSION_KEY = 'nst_cold_boot_video_played_v1';

import { PublicWebsiteTopBar, type WebsiteTopNavSection } from './components/school/PublicWebsiteTopBar';
import type { WebsiteSection } from './components/school/PublicSchoolWebsite';

export type AppViewMode = 'SCHOOL_ERP' | 'DRIVER';
export type PublicRoutePath =
  | '/'
  | '/admission'
  | '/admissions'
  | '/fees'
  | '/campus'
  | '/gallery'
  | '/about'
  | '/contact'
  | '/login'
  | '/verify'
  | '/quiz';

const normalizeRoutePath = (pathname?: string): PublicRoutePath => {
  const clean = (pathname || '/').trim().toLowerCase().replace(/\/+$/, '') || '/';
  if (clean === '/admissions' || clean.startsWith('/admissions/')) return '/admissions';
  if (clean.startsWith('/admission')) return '/admission';
  if (clean === '/fees' || clean.startsWith('/fees/') || clean === '/fee' || clean.startsWith('/fee/')) return '/fees';
  if (
    clean.startsWith('/campus') ||
    clean.startsWith('/facilities') ||
    clean.startsWith('/faculty') ||
    clean.startsWith('/teachers')
  ) {
    return '/campus';
  }
  if (clean.startsWith('/gallery') || clean.startsWith('/memories') || clean.startsWith('/photos')) return '/gallery';
  if (clean.startsWith('/about')) return '/about';
  if (clean.startsWith('/contact') || clean.startsWith('/address')) return '/contact';
  if (clean.startsWith('/login')) return '/login';
  if (clean.startsWith('/verify')) return '/verify';
  if (clean.startsWith('/quiz')) return '/quiz';
  return '/';
};

const isWebsiteSectionRoute = (path: PublicRoutePath): boolean =>
  path === '/' ||
  path === '/admissions' ||
  path === '/fees' ||
  path === '/campus' ||
  path === '/gallery' ||
  path === '/about' ||
  path === '/contact';

const mapRouteToWebsiteSection = (path: PublicRoutePath): WebsiteSection => {
  if (path === '/admissions') return 'admissions';
  if (path === '/fees' || path === '/campus') return 'campus';
  if (path === '/gallery') return 'gallery';
  if (path === '/about') return 'about';
  if (path === '/contact') return 'contact';
  return 'home';
};

const mapWebsiteSectionToRoute = (
  section: WebsiteSection,
  currentPath?: PublicRoutePath
): PublicRoutePath => {
  if (section === 'admissions') return '/admissions';
  if (section === 'campus') return currentPath === '/fees' ? '/fees' : '/campus';
  if (section === 'gallery') return '/gallery';
  if (section === 'about') return '/about';
  if (section === 'contact') return '/contact';
  return '/';
};

const getStandaloneQuizParams = (): {
  active: boolean;
  classLevel: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
  lang?: 'hi' | 'en';
} => {
  try {
    if (typeof window === 'undefined') return { active: false, classLevel: 10 };
    const cleanPath = window.location.pathname.trim().toLowerCase();
    const sp = new URLSearchParams(window.location.search);
    const mode = (sp.get('mode') || sp.get('view') || '').trim().toLowerCase();
    const active =
      cleanPath.startsWith('/quiz') ||
      sp.get('quiz') === '1' ||
      sp.get('quiz') === 'true' ||
      mode === 'quiz';
    if (!active) return { active: false, classLevel: 10 };

    const rawClass = parseInt((sp.get('class') || sp.get('c') || '10').trim(), 10);
    const clamped = Number.isFinite(rawClass)
      ? Math.max(1, Math.min(12, rawClass))
      : 10;
    const rawBoard = (sp.get('board') || sp.get('lang') || '').trim().toLowerCase();
    const lang: 'hi' | 'en' | undefined =
      rawBoard === 'bseb' || rawBoard === 'hi' || rawBoard === 'hindi'
        ? 'hi'
        : rawBoard === 'cbse' || rawBoard === 'en' || rawBoard === 'english'
        ? 'en'
        : undefined;
    return {
      active: true,
      classLevel: clamped as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12,
      lang,
    };
  } catch {
    return { active: false, classLevel: 10 };
  }
};

const getSchoolParamFromUrl = (): string => {
  try {
    const p = new URLSearchParams(window.location.search);
    return (p.get('school') || p.get('schoolId') || p.get('s') || '').trim();
  } catch {
    return '';
  }
};

const isAppLaunchHubEnabled = (): boolean => {
  try {
    if (typeof window === 'undefined') return false;
    if (isAndroidNativeWebView()) return true;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('website') === '1') return false;
    if (sp.get('hub') === '1' || sp.get('app') === '1') return true;
    if (window.matchMedia?.('(display-mode: standalone)')?.matches) return true;
    if ((window.navigator as any)?.standalone === true) return true;
  } catch {}
  return false;
};

export const isSuperAdminEmail = (emailStr?: string | null): boolean => {
  if (!emailStr) return false;
  return emailStr.trim().toLowerCase() === 'nadimanwar794@gmail.com';
};

export const isSchoolAdminEmail = (_emailStr?: string | null): boolean => {
  return false;
};

export const isSchoolAdminRole = (u?: any): boolean => {
  if (!u) return false;
  if (isSuperAdminEmail(u.email)) return false;
  const r = (u.role || '').toString().trim().toUpperCase();
  const sr = (u.schoolRole || '').toString().trim().toUpperCase();
  const ut = (u.userType || '').toString().trim().toUpperCase();
  return (
    r === 'SCHOOL_ADMIN' ||
    r === 'SCHOOLADMIN' ||
    r === 'PRINCIPAL' ||
    r === 'SCHOOL_SUB_ADMIN' ||
    sr === 'ADMIN' ||
    sr === 'SCHOOL_ADMIN' ||
    ut === 'SCHOOL_ADMIN'
  );
};

export const isAdminUser = (u?: any): boolean => {
  if (!u) return false;
  if (isSchoolAdminRole(u)) return false;
  const r = (u.role || '').toString().trim().toUpperCase();
  if (r === 'SCHOOL_ADMIN' || r === 'SCHOOLADMIN' || r === 'PRINCIPAL' || r === 'TEACHER' || r === 'ACCOUNTANT') {
    return false;
  }
  if (u.email && u.email.toLowerCase().endsWith('.edu.in')) return false;

  if (isSuperAdminEmail(u.email)) return true;
  if (r === 'SUPERADMIN' || r === 'SUPER_ADMIN' || r === 'ADMIN') return true;
  if (u.isAdmin === true || u.isSuperAdmin === true || u.userType === 'ADMIN') return true;
  return false;
};

export const isSchoolPortalUser = (u?: any): boolean => {
  if (!u) return false;
  if (isSuperAdminEmail(u.email)) return false;
  if (isSchoolAdminRole(u)) return true;
  const r = (u.role || '').toString().trim().toUpperCase();
  const sr = (u.schoolRole || '').toString().trim().toUpperCase();
  const ut = (u.userType || '').toString().trim().toUpperCase();
  const prov = (u.provider || '').toString().trim().toLowerCase();
  const emailLower = (u.email || '').toString().trim().toLowerCase();
  if (r === 'DRIVER' || isDriverUser(u) || isAdminUser(u)) return false;
  return Boolean(
    ut === 'SCHOOL_STUDENT' ||
    r === 'SCHOOL_STUDENT' ||
    r === 'TEACHER' ||
    r === 'ACCOUNTANT' ||
    sr === 'TEACHER' ||
    sr === 'ACCOUNTANT' ||
    sr === 'STUDENT' ||
    Boolean(u.schoolRole) ||
    Boolean(u.admissionNo) ||
    Boolean(u.studentId) ||
    Boolean(u.teacherId) ||
    emailLower.endsWith('.edu.in') ||
    emailLower.includes('@student.') ||
    emailLower.includes('@teacher.') ||
    prov === 'qr_student_id' ||
    prov === 'qr_teacher_id' ||
    prov === 'face_recognition_login' ||
    prov === 'student_record' ||
    prov === 'teacher_record' ||
    prov === 'accountant_record' ||
    (Boolean(u.schoolId) && String(u.schoolId).trim() !== '')
  );
};

const isLegacyBypassSession = (u?: any): boolean => {
  if (!u) return false;
  const id = String(u.id || u.uid || '');
  const prov = String(u.provider || '').toLowerCase();
  return (
    id === 'admin_uid' ||
    id === 'super_admin_nadim' ||
    prov === 'superadmin_master_login' ||
    prov === 'school_admin_direct_login' ||
    prov === 'school_admin_quick_login' ||
    prov === 'quick_demo'
  );
};

const getInitialUser = () => {
  try {
    if (localStorage.getItem('nst_logged_out') === 'true') {
      return null;
    }
    const raw = localStorage.getItem('nst_current_user');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && (parsed.id || parsed.uid)) {
        if (isLegacyBypassSession(parsed)) {
          localStorage.removeItem('nst_current_user');
          return null;
        }
        if (isSuperAdminEmail(parsed.email)) {
          parsed.role = 'SUPERADMIN';
          parsed.isAdmin = true;
          parsed.isSuperAdmin = true;
          parsed.schoolId = '';
          parsed.schoolName = null;
          parsed.schoolRole = null;
          parsed.schoolCode = null;
        } else if (isSchoolAdminRole(parsed)) {
          parsed.role = 'SCHOOL_ADMIN';
          parsed.schoolRole = 'SCHOOL_ADMIN';
          if (!parsed.schoolId || parsed.schoolId === 'dps_gurgaon_sector45') {
            const storedActive = localStorage.getItem('nst_active_school_id');
            parsed.schoolId =
              storedActive && storedActive !== 'dps_gurgaon_sector45'
                ? storedActive
                : DEFAULT_SCHOOL_ID;
          }
        } else if (isAdminUser(parsed)) {
          if (parsed.role === 'SUPERADMIN' && !isSuperAdminEmail(parsed.email)) {
            parsed.role = 'STUDENT';
            parsed.isAdmin = false;
            parsed.isSuperAdmin = false;
          } else {
            parsed.role = 'ADMIN';
          }
        } else {
          const promotedDriver = promoteCorruptedUserToDriverIfApplicable(parsed);
          if (promotedDriver) {
            try {
              purgeCorruptedDriverEntriesFromLocalCache(parsed.id || parsed.uid);
              localStorage.setItem('nst_current_user', JSON.stringify(promotedDriver));
              localStorage.setItem('nst_app_view_mode', 'DRIVER');
            } catch {}
            return promotedDriver;
          }
          if (isCorruptedDriverStudentRecord(parsed)) {
            purgeCorruptedDriverEntriesFromLocalCache(parsed.id || parsed.uid);
            delete parsed.studentId;
            delete parsed.admissionNo;
            delete parsed.classId;
            delete parsed.className;
            delete parsed.rollNo;
            delete parsed.userType;
            try {
              localStorage.setItem('nst_current_user', JSON.stringify(parsed));
            } catch {}
          }
        }
        return parsed;
      }
    }
  } catch (e) {}

  return null;
};

const getInitialSettings = () => {
  try {
    const raw = localStorage.getItem('nst_system_settings');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed) {
        const legacyNames = ['School ERP', 'LIFE MAKER', 'Life Maker', 'LIFE MAKER PUBLIC SCHOOL', 'Life Maker Public School'];
        if (!parsed.appName || legacyNames.includes(String(parsed.appName).trim())) {
          parsed.appName = 'SCHOOL+';
        }
        if (!parsed.appShortName || ['ERP', 'LMPS'].includes(String(parsed.appShortName).trim())) {
          parsed.appShortName = 'SCHOOL+';
        }
        return parsed;
      }
    }
  } catch (e) {}

  return {
    appName: 'SCHOOL+',
    appShortName: 'SCHOOL+',
    appVersion: '2.0',
    contactNumber: '9876543210',
    contactEmail: 'support@nsta.app',
    websiteUrl: 'https://nsta.app',
    maintenanceMode: false,
    hiddenFeatures: [],
    splashFontId: 'default',
  };
};

export function App() {
  const [user, setUser] = useState<any>(getInitialUser);
  const [view, setView] = useState<AppViewMode>(() => {
    try {
      const u = getInitialUser();
      if (isDriverUser(u)) return 'DRIVER';
    } catch {}
    return 'SCHOOL_ERP';
  });

  const handleSetView = (newView: AppViewMode) => {
    setView(newView);
    try {
      localStorage.setItem('nst_app_view_mode', newView);
    } catch {}
  };
  const [settings, setSettings] = useState<any>(getInitialSettings);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      if (localStorage.getItem(USER_EXPLICIT_THEME_FLAG) === '1') {
        return localStorage.getItem('nst_dark_mode') === 'true';
      }
    } catch {}
    return false;
  });
  const [erpTheme, setErpTheme] = useState<'white' | 'black' | 'current'>(() => getInitialErpTheme());
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(false);
  const [routePath, setRoutePath] = useState<PublicRoutePath>(() => {
    try {
      return normalizeRoutePath(window.location.pathname);
    } catch {
      return '/';
    }
  });
  const [urlSchoolParam, setUrlSchoolParam] = useState<string>(() => getSchoolParamFromUrl());
  const isNativeApk = isAndroidNativeWebView();
  const [showPublicWebsite, setShowPublicWebsite] = useState<boolean>(() => {
    try {
      const path = normalizeRoutePath(window.location.pathname);
      if (isAndroidNativeWebView()) return false;
      if (path === '/login') return false;
      if (path === '/admission' || (isWebsiteSectionRoute(path) && path !== '/')) return true;
      // Already logged-in users (Admin, Teacher, Accountant, Driver, Parents/Students)
      // go directly into their dashboard instead of stopping on the 3-card screen.
      if (getInitialUser()) return false;
      return true;
    } catch {
      return !isAndroidNativeWebView() && !getInitialUser();
    }
  });
  const [publicView, setPublicView] = useState<'hub' | 'website'>(() => {
    try {
      if (isAndroidNativeWebView()) return 'hub';
      const path = normalizeRoutePath(window.location.pathname);
      if (isWebsiteSectionRoute(path) && path !== '/') return 'website';
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('website') === '1') return 'website';
      if (sessionStorage.getItem('nst_website_target_section')) return 'website';
      if (isAppLaunchHubEnabled()) return 'hub';
    } catch {}
    return 'website';
  });
  const [showGlobalEntranceTest, setShowGlobalEntranceTest] = useState<boolean>(false);
  const [showGlobalBoardTest, setShowGlobalBoardTest] = useState<boolean>(false);
  const [publicSchools, setPublicSchools] = useState<SchoolEntity[]>(() => {
    try {
      const local = getLocalSchools();
      return Array.isArray(local) ? local : [];
    } catch {
      return [];
    }
  });
  const [selectedPublicSchoolId, setSelectedPublicSchoolId] = useState<string>(() => {
    try {
      const fromUrl = getSchoolParamFromUrl();
      if (fromUrl) return fromUrl;
      const stored = localStorage.getItem('selectedPublicSchoolId') || '';
      return stored === 'dps_gurgaon_sector45' ? '' : stored;
    } catch {
      return '';
    }
  });
  const [publicAdmClasses, setPublicAdmClasses] = useState<SchoolClass[]>([]);
  const [publicAdmSessions, setPublicAdmSessions] = useState<SchoolSession[]>([]);
  const [bootVideoUrl, setBootVideoUrl] = useState<string>(() => {
    if (!isAndroidNativeWebView()) return '';
    const b = resolveActiveSchoolBrand();
    return selectLaunchBootVideo({
      schoolId: b.schoolId,
      firstVideoUrl: b.loadingVideoUrl,
      repeatVideoUrl: b.loadingRepeatVideoUrl,
    }).url;
  });
  const [showBootSplash, setShowBootSplash] = useState<boolean>(() => {
    try {
      if (getStandaloneQuizParams().active) {
        return false;
      }
      if ((window as any)?.LifeMakerAndroid?.wasNativeBootSplashPlayed?.()) {
        sessionStorage.setItem(COLD_BOOT_VIDEO_SESSION_KEY, '1');
        return false;
      }
      if (sessionStorage.getItem(COLD_BOOT_VIDEO_SESSION_KEY) === '1') {
        return false;
      }
    } catch {}
    if (!isAndroidNativeWebView()) {
      // On web browsers: skip video and show the animated Loading Screen once per cold tab session
      try { sessionStorage.setItem(COLD_BOOT_VIDEO_SESSION_KEY, '1'); } catch {}
      return true;
    }
    const b = resolveActiveSchoolBrand();
    const chosenUrl = selectLaunchBootVideo({
      schoolId: b.schoolId,
      firstVideoUrl: b.loadingVideoUrl,
      repeatVideoUrl: b.loadingRepeatVideoUrl,
    }).url;
    // When launching offline without a preloaded local video blob, open straight into the app
    const isOfflineBoot = typeof navigator !== 'undefined' && navigator.onLine === false;
    const hasPreloadedBlob = Boolean(chosenUrl && (window as any)?.__spPreloadedVideoCache?.[chosenUrl]);
    if (isOfflineBoot && !hasPreloadedBlob) {
      return false;
    }
    const hasInitialBoot = Boolean(chosenUrl);
    if (hasInitialBoot) {
      try { sessionStorage.setItem(COLD_BOOT_VIDEO_SESSION_KEY, '1'); } catch {}
    }
    return hasInitialBoot;
  });
  const bootVideoSlotRef = useRef<'first' | 'repeat' | 'none'>(
    (() => {
      const b = resolveActiveSchoolBrand();
      return selectLaunchBootVideo({
        schoolId: b.schoolId,
        firstVideoUrl: b.loadingVideoUrl,
        repeatVideoUrl: b.loadingRepeatVideoUrl,
      }).slot;
    })()
  );
  const bootVideoCompletedRef = useRef<boolean>(
    (() => {
      try {
        return Boolean((window as any)?.LifeMakerAndroid?.wasNativeBootSplashPlayed?.());
      } catch {
        return false;
      }
    })()
  );
  const bootSplashTriggeredRef = useRef<boolean>(showBootSplash);
  const [bootSplashSchoolOverride, setBootSplashSchoolOverride] = useState<SchoolEntity | null>(null);
  const [homeRevealActive, setHomeRevealActive] = useState<boolean>(false);
  const [showTopBarNstaAi, setShowTopBarNstaAi] = useState<boolean>(false);

  useEffect(() => {
    if (!homeRevealActive) return;
    const t = window.setTimeout(() => setHomeRevealActive(false), 600);
    return () => window.clearTimeout(t);
  }, [homeRevealActive]);

  // Safety cleanup in case index.html pre-paint OLED class/video remained active when no video overlay is shown
  useEffect(() => {
    if (showBootSplash && bootVideoUrl) return;
    if (typeof document === 'undefined') return;
    try {
      const preboot = (window as any)?.__spPreboot;
      if (preboot && typeof preboot.dismiss === 'function') {
        preboot.dismiss();
      }
    } catch {}
    document.documentElement.classList.remove('nst-video-oled-active');
    document.body?.classList.remove('nst-video-oled-active');
    if (document.documentElement.style.backgroundColor === 'rgb(0, 0, 0)' || document.documentElement.style.backgroundColor === '#000000') {
      document.documentElement.style.backgroundColor = '';
    }
    if (document.body && (document.body.style.backgroundColor === 'rgb(0, 0, 0)' || document.body.style.backgroundColor === '#000000')) {
      document.body.style.backgroundColor = '';
    }
  }, [showBootSplash, bootVideoUrl]);

  const navigateToPath = (
    targetPath: PublicRoutePath,
    options?: { searchParams?: Record<string, string>; clearSearch?: boolean }
  ) => {
    try {
      const url = new URL(window.location.href);
      url.pathname = targetPath;
      if (options?.clearSearch) {
        url.search = '';
        url.hash = '';
      }
      if (options?.searchParams) {
        Object.entries(options.searchParams).forEach(([k, v]) => {
          if (v) url.searchParams.set(k, v);
          else url.searchParams.delete(k);
        });
      }
      const nextRelative = `${url.pathname}${url.search}${url.hash}`;
      if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== nextRelative) {
        window.history.pushState({ routePath: targetPath }, '', nextRelative);
        syncCurrentUrlForBackNavigation();
      }
      setUrlSchoolParam(url.searchParams.get('school') || url.searchParams.get('schoolId') || url.searchParams.get('s') || '');
    } catch {}
    setRoutePath(targetPath);
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  useBackHandler(
    showGlobalEntranceTest,
    () => {
      setShowGlobalEntranceTest(false);
    },
    26
  );

  useBackHandler(
    showGlobalBoardTest,
    () => {
      setShowGlobalBoardTest(false);
    },
    25
  );

  useBackHandler(
    Boolean(!user && routePath === '/' && publicView === 'website' && isAppLaunchHubEnabled()),
    () => {
      setPublicView('hub');
    },
    1
  );

  useBackHandler(
    Boolean(!user && routePath === '/login'),
    () => {
      setShowBootSplash(false);
      setShowPublicWebsite(!isNativeApk);
      setPublicView(isAppLaunchHubEnabled() ? 'hub' : 'website');
      navigateToPath('/', { clearSearch: true });
    },
    2
  );

  useBackHandler(
    Boolean(routePath === '/admission' || routePath === '/verify' || (isWebsiteSectionRoute(routePath) && routePath !== '/')),
    () => {
      setShowBootSplash(false);
      if (!user) {
        setShowPublicWebsite(!isNativeApk);
      }
      navigateToPath('/', { clearSearch: true });
    },
    2
  );

  useBackHandler(
    Boolean(user && showPublicWebsite && routePath === '/'),
    () => {
      setShowPublicWebsite(false);
    },
    0
  );

  useEffect(() => {
    return initGlobalBackNavigation(() => {
      const nextRoute = normalizeRoutePath(window.location.pathname);
      setRoutePath(nextRoute);
      setUrlSchoolParam(getSchoolParamFromUrl());
      if (nextRoute === '/login') {
        setShowPublicWebsite(false);
        setShowBootSplash(false);
      } else if (nextRoute === '/admission') {
        setShowBootSplash(false);
        setShowPublicWebsite(!isAndroidNativeWebView());
      } else if (isWebsiteSectionRoute(nextRoute) && nextRoute !== '/') {
        setShowBootSplash(false);
        setPublicView('website');
        setShowPublicWebsite(!isAndroidNativeWebView());
      } else if (nextRoute === '/') {
        setShowBootSplash(false);
        if (!getInitialUser()) {
          setShowPublicWebsite(!isAndroidNativeWebView());
        }
      }
    });
  }, []);

  // Global uncaught runtime & async promise crash reporting for Admin Crash Notice Board
  useEffect(() => {
    const onWindowError = (event: ErrorEvent) => {
      const errObj = event.error instanceof Error
        ? event.error
        : new Error(event.message || 'Uncaught Runtime Error');
      void logErrorToFirebase(errObj, {
        type: 'runtime',
        severity: 'high',
        functionName: extractFunctionName(errObj?.stack),
      });
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const errObj = reason instanceof Error
        ? reason
        : new Error(typeof reason === 'string' ? reason : (reason?.message || 'Unhandled Promise Rejection'));
      void logErrorToFirebase(errObj, {
        type: 'promise',
        severity: 'high',
        functionName: extractFunctionName(errObj?.stack),
      });
    };
    window.addEventListener('error', onWindowError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => {
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadSchools = async () => {
      try {
        const list = await getAllSchools();
        if (active && Array.isArray(list) && list.length > 0) {
          setPublicSchools(list);
        }
      } catch {}
    };
    loadSchools();
    const onSchoolListRefresh = () => {
      loadSchools();
    };
    const onSchoolProfileUpdated = (e: any) => {
      const sid = e?.detail?.schoolId;
      const patch = e?.detail?.data;
      if (sid && patch && typeof patch === 'object') {
        setPublicSchools((prev) =>
          prev.map((s) => (s.id === sid ? ({ ...s, ...patch } as SchoolEntity) : s))
        );
      } else {
        loadSchools();
      }
    };
    window.addEventListener('nst_school_identity_updated', onSchoolListRefresh);
    window.addEventListener('school-profile-updated', onSchoolProfileUpdated);
    return () => {
      active = false;
      window.removeEventListener('nst_school_identity_updated', onSchoolListRefresh);
      window.removeEventListener('school-profile-updated', onSchoolProfileUpdated);
    };
  }, []);

  // Warm key offline route chunks & school branding assets during idle time while online
  useEffect(() => {
    if (typeof window === 'undefined' || navigator.onLine === false) return;
    const cancelPreload = scheduleIdlePreload(
      [
        () => import('./components/school/PublicLaunchHub'),
        () => import('./components/school/PublicSchoolWebsite'),
        () => import('./components/school/EntranceTestModal'),
        () => import('./components/school/BoardPracticeModal'),
        () => import('./components/Auth'),
        () => import('./components/school/OnlineAdmissionManager'),
        ...(user
          ? [
              () => import('./components/school/SchoolEcosystem'),
              () => import('./components/school/SchoolAdminPanel'),
              () => import('./components/school/StudentSchoolPanel'),
              () => import('./components/school/AccountantPanel'),
              () => import('./components/school/FeeManager'),
              () => import('./components/school/AttendanceManager'),
            ]
          : []),
      ],
      900
    );
    return cancelPreload;
  }, [Boolean(user)]);

  const visiblePublicSchools = useMemo(() => {
    const activeList = (publicSchools || []).filter(
      (s: any) =>
        s &&
        s.status !== 'ARCHIVED' &&
        s.status !== 'DELETED' &&
        s.id !== 'dps_gurgaon_sector45' &&
        s.id !== 'demo_school'
    );
    const nonDemo = activeList.filter((s: any) => !isDemoRecord(s));
    if (nonDemo.length > 0) return nonDemo;
    if (activeList.length > 0) return activeList;
    return [DEFAULT_LIFE_MAKER_SCHOOL as SchoolEntity];
  }, [publicSchools]);

  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const domainMatchedSchool = useMemo(
    () => findSchoolByDomain(visiblePublicSchools, currentHostname),
    [visiblePublicSchools, currentHostname]
  );
  const isDomainLocked = Boolean(domainMatchedSchool);

  const activePublicSchool: SchoolEntity = useMemo(() => {
    if (domainMatchedSchool) {
      return domainMatchedSchool;
    }

    const matchSchool = (query?: string) => {
      const q = (query || '').trim().toLowerCase();
      if (!q || q === 'dps_gurgaon_sector45') return undefined;
      return visiblePublicSchools.find(
        (s) =>
          (s.id || '').toLowerCase() === q ||
          (s.code || '').toLowerCase() === q ||
          (s.websiteConfig?.customSlug || '').toLowerCase() === q
      );
    };

    // Priority: Domain Match > URL ?school= > localStorage/selectedPublicSchoolId > isDefaultPublicWebsite > Life Maker Public School > first active school
    if (urlSchoolParam) {
      const fromUrl = matchSchool(urlSchoolParam);
      if (fromUrl) return fromUrl;
    }
    const fromSelected = matchSchool(selectedPublicSchoolId);
    if (fromSelected) return fromSelected;

    try {
      const storedId = localStorage.getItem('selectedPublicSchoolId');
      if (storedId && storedId.toLowerCase() !== 'nstz' && storedId !== 'dps_gurgaon_sector45') {
        const fromStorage = matchSchool(storedId);
        if (fromStorage) return fromStorage;
      }
    } catch {}

    const explicitDefault = visiblePublicSchools.find((s) => s.isDefaultPublicWebsite === true);
    if (explicitDefault) return explicitDefault;

    const lifeMakerDefault = visiblePublicSchools.find(
      (s) =>
        s.id === DEFAULT_SCHOOL_ID ||
        (s.name || '').toLowerCase().includes('life maker') ||
        (s.code || '').toUpperCase() === 'LMPS'
    );
    if (lifeMakerDefault) return lifeMakerDefault;

    return visiblePublicSchools[0];
  }, [domainMatchedSchool, visiblePublicSchools, urlSchoolParam, selectedPublicSchoolId]);

  const publicWebsiteSchools = useMemo(
    () => (isDomainLocked ? [activePublicSchool] : visiblePublicSchools),
    [isDomainLocked, activePublicSchool, visiblePublicSchools]
  );

  const driverConsoleSchoolProp = useMemo(
    () =>
      ({
        id: user?.schoolId || '',
        code: user?.schoolCode || '',
        name: user?.schoolName || 'School Bus Fleet',
      }) as any,
    [user?.schoolId, user?.schoolCode, user?.schoolName]
  );

  // Warm active school logo & hero image into Service Worker cache so offline home looks crisp
  useEffect(() => {
    if (typeof window === 'undefined' || navigator.onLine === false) return;
    const swCtrl = navigator.serviceWorker?.controller;
    if (!swCtrl || !activePublicSchool) return;
    const urlsToWarm = [
      activePublicSchool.logoUrl,
      activePublicSchool.websiteConfig?.heroBannerUrl,
      activePublicSchool.websiteConfig?.principalPhotoUrl,
    ].filter((u): u is string => Boolean(u && (u.startsWith('/') || u.startsWith(window.location.origin))));
    if (urlsToWarm.length > 0) {
      try {
        swCtrl.postMessage({ type: 'WARM_OFFLINE_URLS', urls: urlsToWarm });
      } catch {}
    }
  }, [activePublicSchool?.id, activePublicSchool?.logoUrl, activePublicSchool?.websiteConfig?.heroBannerUrl]);

  useEffect(() => {
    const resolvedUid = user?.uid || user?.id || null;
    const resolvedName = user?.name || user?.displayName || null;
    const resolvedRole = user?.role || user?.schoolRole || null;
    const resolvedPhone = user?.mobile || user?.phone || user?.fatherPhone || null;
    const resolvedSchoolId = user?.schoolId || activePublicSchool?.id || null;
    const resolvedSchoolName = user?.schoolName || activePublicSchool?.name || null;

    setErrorLoggerUser(resolvedUid, resolvedName, resolvedRole, resolvedPhone);
    setErrorLoggerContext({
      schoolId: resolvedSchoolId,
      schoolName: resolvedSchoolName,
      studentName: user?.role === 'STUDENT' || user?.schoolRole === 'STUDENT' ? resolvedName : null,
      className: user?.className || user?.class || null,
    });

    if (isPublicDocVerify) {
      setErrorLoggerModule('Public → Document Verification (/verify)');
    } else if (driverConsoleParams) {
      setErrorLoggerModule('Driver GPS Console (Standalone)');
    } else if (!user && routePath === '/login') {
      setErrorLoggerModule('Login Portal (/login)');
    } else if (routePath === '/admission') {
      setErrorLoggerModule('Online Admission Form (/admission)');
    } else if (isWebsiteSectionRoute(routePath) && routePath !== '/') {
      setErrorLoggerModule(`Public School Website (${routePath})`);
    } else if (!user || showPublicWebsite) {
      setErrorLoggerModule('Public School Website');
    } else if (view === 'DRIVER') {
      setErrorLoggerModule('Driver GPS Console');
    } else {
      setErrorLoggerModule(`School ERP (${resolvedRole || 'Portal'})`);
    }
  }, [user, activePublicSchool?.id, activePublicSchool?.name, routePath, showPublicWebsite, view]);

  const handleSelectPublicSchool = (schoolId: string, options?: { skipSplash?: boolean }) => {
    if (isDomainLocked) return;
    const prevSchoolId = activePublicSchool?.id || '';
    const q = (schoolId || '').trim().toLowerCase();
    const targetSchool = visiblePublicSchools.find(
      (s) =>
        (s.id || '').toLowerCase() === q ||
        (s.code || '').toLowerCase() === q ||
        (s.websiteConfig?.customSlug || '').toLowerCase() === q
    );
    const resolvedTargetId = targetSchool?.id || schoolId;

    setSelectedPublicSchoolId(resolvedTargetId);
    try {
      localStorage.setItem('selectedPublicSchoolId', resolvedTargetId);
      const url = new URL(window.location.href);
      if (url.searchParams.has('school') || url.searchParams.has('schoolId') || url.searchParams.has('s')) {
        url.searchParams.set('school', resolvedTargetId);
        url.searchParams.delete('schoolId');
        url.searchParams.delete('s');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
        setUrlSchoolParam(resolvedTargetId);
      }
    } catch {}

    if (targetSchool && resolvedTargetId !== prevSchoolId) {
      const targetCfg = targetSchool.websiteConfig;
      const targetVideoEnabled = targetCfg?.loadingScreenVideoEnabled !== false;
      const targetFirstVideo = targetVideoEnabled ? String(targetCfg?.loadingScreenVideoUrl || '').trim() : '';
      const targetRepeatVideo = targetVideoEnabled ? String(targetCfg?.loadingScreenRepeatVideoUrl || '').trim() : '';

      persistActiveSchoolBrand({
        id: targetSchool.id,
        name: targetSchool.name,
        tagline: targetSchool.tagline || targetCfg?.heroSubheadline || '',
        developerName: targetSchool.apkDeveloperName || '',
        loadingVideoUrl: targetFirstVideo,
        loadingRepeatVideoUrl: targetRepeatVideo,
      });

      const chosenForTarget = selectLaunchBootVideo({
        schoolId: targetSchool.id,
        firstVideoUrl: targetFirstVideo,
        repeatVideoUrl: targetRepeatVideo,
      });

      try {
        if (!chosenForTarget.url) {
          localStorage.removeItem('nst_loading_screen_video_url');
        } else {
          localStorage.setItem('nst_loading_screen_video_url', targetFirstVideo || targetRepeatVideo);
        }
      } catch {}

      if (isAndroidNativeWebView()) {
        if (targetFirstVideo) void cacheLoadingVideo(targetFirstVideo, targetSchool.id, null, 'first');
        if (targetRepeatVideo) void cacheLoadingVideo(targetRepeatVideo, targetSchool.id, null, 'repeat');
      }

      if (!options?.skipSplash) {
        bootVideoCompletedRef.current = false;
        bootVideoSlotRef.current = isAndroidNativeWebView() ? chosenForTarget.slot : 'none';
        setBootVideoUrl(isAndroidNativeWebView() ? (chosenForTarget.url || '') : '');
        setBootSplashSchoolOverride(targetSchool);
        setShowBootSplash(true);
      }
    }
  };

  useEffect(() => {
    const authTimer = setTimeout(() => {
      ensureFirebaseAuthSession().catch(() => {});
    }, 150);
    try {
      if (!isDemoDataEnabled()) {
        const cleanedFlag = 'nst_real_school_demo_cleanup_v1';
        if (!localStorage.getItem(cleanedFlag)) {
          const keysToPurge: string[] = [];
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k) continue;
            if (
              k.includes('dps_gurgaon_sector45') ||
              k.startsWith('nst_demo_school_all_sessions_dataset') ||
              k.startsWith('nst_crm_demo_seeded_')
            ) {
              keysToPurge.push(k);
            }
          }
          keysToPurge.forEach((k) => {
            try { localStorage.removeItem(k); } catch {}
          });
          localStorage.setItem(cleanedFlag, '1');
        }
      }
    } catch {}
    return () => clearTimeout(authTimer);
  }, []);

  useEffect(() => {
    if (!activePublicSchool?.id) return;
    if (routePath === '/login') return;
    if (user && !showPublicWebsite && routePath !== '/admission') return;
    let active = true;
    const sid = activePublicSchool.id;
    const isLifeMaker =
      sid === DEFAULT_SCHOOL_ID ||
      (activePublicSchool.name || '').toLowerCase().includes('life maker');
    const allowDemo = shouldUseDemoForSchool(sid);
    const localCls = getLocalClasses(sid).filter((c: any) => allowDemo || !isDemoRecord(c));
    setPublicAdmClasses(
      localCls.length > 0
        ? localCls
        : isLifeMaker
        ? buildDefaultClassesFrom2027Chart(sid)
        : []
    );
    getClasses(sid)
      .then((cls) => {
        if (!active) return;
        const real = (cls || []).filter((c: any) => allowDemo || !isDemoRecord(c));
        if (real.length > 0) {
          setPublicAdmClasses(real);
        } else if (allowDemo) {
          import('./components/school/demoDataStore')
            .then(({ getDemoSchoolDataset }) => {
              if (active) setPublicAdmClasses(getDemoSchoolDataset()?.classes || []);
            })
            .catch(() => {});
        } else if (isLifeMaker) {
          setPublicAdmClasses(buildDefaultClassesFrom2027Chart(sid));
        } else {
          setPublicAdmClasses([]);
        }
      })
      .catch(() => {});
    getSessions(sid)
      .then((sess) => {
        if (!active) return;
        const cleanSess = (Array.isArray(sess) ? sess : []).filter(
          (s: any) => allowDemo || (!isDemoRecord(s) && !String(s?.id || '').toLowerCase().startsWith('demo_'))
        );
        if (cleanSess.length > 0) {
          setPublicAdmSessions(cleanSess);
        } else if (allowDemo) {
          import('./components/school/demoDataStore')
            .then(({ getDemoSchoolDataset }) => {
              if (active) setPublicAdmSessions(getDemoSchoolDataset()?.sessions || []);
            })
            .catch(() => {});
        } else {
          setPublicAdmSessions([
            {
              id: 'sess_default_2027_28',
              schoolId: sid,
              name: 'Academic Session 2027-28',
              startDate: '2027-04-01',
              endDate: '2028-03-31',
              active: true,
              createdAt: new Date().toISOString(),
            } as SchoolSession,
          ]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activePublicSchool?.id, activePublicSchool?.name, routePath, showPublicWebsite, Boolean(user)]);

  // Keep browser document title, manifest link, cached brand, and PWA meta synced with SCHOOL+ / active school
  useEffect(() => {
    if (!activePublicSchool?.name || typeof document === 'undefined') return;
    const activeCfg = activePublicSchool.websiteConfig;
    const videoEnabled = activeCfg?.loadingScreenVideoEnabled !== false;
    const activeFirstVideoUrl = videoEnabled ? String(activeCfg?.loadingScreenVideoUrl || '').trim() : '';
    const activeRepeatVideoUrl = videoEnabled ? String(activeCfg?.loadingScreenRepeatVideoUrl || '').trim() : '';
    const isViewingPublicWebsite = !user || showPublicWebsite || routePath === '/admission';
    const targetSchoolId = isViewingPublicWebsite
      ? activePublicSchool.id
      : user?.schoolId || activePublicSchool.id;
    const resolvedSchoolNameForBrand = isViewingPublicWebsite
      ? activePublicSchool.name
      : user?.schoolName || activePublicSchool.name;
    persistActiveSchoolBrand({
      id: targetSchoolId,
      name: resolvedSchoolNameForBrand,
      tagline: activePublicSchool.tagline || activeCfg?.heroSubheadline || '',
      developerName: activePublicSchool.apkDeveloperName || '',
      loadingVideoUrl: activeFirstVideoUrl,
      loadingRepeatVideoUrl: activeRepeatVideoUrl,
    });
    if (activePublicSchool.brandTheme) {
      persistSchoolThemeCache(targetSchoolId, activePublicSchool.brandTheme);
      applySchoolBrandThemeToDocument(activePublicSchool.brandTheme);
    } else {
      const cachedBrand = loadCachedSchoolTheme(targetSchoolId);
      if (cachedBrand) {
        applySchoolBrandThemeToDocument(cachedBrand);
      }
    }
    if (activePublicSchool.brandTheme) {
      persistSchoolThemeCache(targetSchoolId, activePublicSchool.brandTheme);
      applySchoolBrandThemeToDocument(activePublicSchool.brandTheme);
    } else {
      const cachedBrand = loadCachedSchoolTheme(targetSchoolId);
      if (cachedBrand) {
        applySchoolBrandThemeToDocument(cachedBrand);
      }
    }
    syncNativeBootBrandingPayload({
      schoolId: targetSchoolId,
      schoolName: resolvedSchoolNameForBrand,
      schoolLogoUrl: activePublicSchool.logoUrl || '',
      developerName: activePublicSchool.apkDeveloperName || '',
      loadingVideoEnabled: videoEnabled,
      firstVideoUrl: activeFirstVideoUrl,
      repeatVideoUrl: activeRepeatVideoUrl,
    });
    try {
      if (!activeFirstVideoUrl && !activeRepeatVideoUrl) {
        localStorage.removeItem('nst_loading_screen_video_url');
      }
    } catch {}
    if (activeFirstVideoUrl) {
      void cacheLoadingVideo(activeFirstVideoUrl, targetSchoolId, null, 'first');
    }
    if (activeRepeatVideoUrl) {
      void cacheLoadingVideo(activeRepeatVideoUrl, targetSchoolId, null, 'repeat');
    }
    const chosenBoot = selectLaunchBootVideo({
      schoolId: targetSchoolId,
      firstVideoUrl: activeFirstVideoUrl,
      repeatVideoUrl: activeRepeatVideoUrl,
    });
    let alreadyPlayedSession = false;
    try {
      alreadyPlayedSession =
        sessionStorage.getItem(COLD_BOOT_VIDEO_SESSION_KEY) === '1' ||
        Boolean((window as any)?.LifeMakerAndroid?.wasNativeBootSplashPlayed?.());
    } catch {}
    if (
      isAndroidNativeWebView() &&
      chosenBoot.url &&
      !bootVideoCompletedRef.current &&
      !bootSplashTriggeredRef.current &&
      !alreadyPlayedSession &&
      !showBootSplash
    ) {
      bootSplashTriggeredRef.current = true;
      try { sessionStorage.setItem(COLD_BOOT_VIDEO_SESSION_KEY, '1'); } catch {}
      bootVideoSlotRef.current = chosenBoot.slot;
      setBootVideoUrl(chosenBoot.url);
      setShowBootSplash(true);
    }
    const schoolName = activePublicSchool.name.trim();
    const isDefaultAppHome =
      activePublicSchool.id === DEFAULT_SCHOOL_ID && !urlSchoolParam && !isDomainLocked;
    const brandTitleName = isDefaultAppHome ? 'SCHOOL+' : schoolName;
    const shortName = isDefaultAppHome
      ? 'SCHOOL+'
      : (activePublicSchool.code || '').trim().slice(0, 12) || schoolName.slice(0, 12);
    const schoolDesc = isDefaultAppHome
      ? 'SCHOOL+ Official Digital Campus — Online Admission, Fee Passbook, Live Attendance, Exam Results & Smart Learning.'
      : activePublicSchool.websiteConfig?.heroSubheadline ||
        activePublicSchool.websiteConfig?.aboutSchool ||
        activePublicSchool.tagline ||
        `Official Digital Campus of ${schoolName} — Online Admission, Fee Passbook, Attendance & Results.`;

    const pageTitle =
      routePath === '/admission'
        ? `Online Admission | ${brandTitleName}`
        : routePath === '/admissions'
        ? `Admissions & Fee Calculator | ${brandTitleName}`
        : routePath === '/fees'
        ? `Fee Structure & Calculator | ${brandTitleName}`
        : routePath === '/campus'
        ? `Campus, Facilities & Faculty | ${brandTitleName}`
        : routePath === '/gallery'
        ? `School Memories & Gallery | ${brandTitleName}`
        : routePath === '/about'
        ? `About School | ${brandTitleName}`
        : routePath === '/contact'
        ? `Address & Contact | ${brandTitleName}`
        : routePath === '/verify'
        ? `Document Verification | ${brandTitleName}`
        : isDefaultAppHome
        ? `SCHOOL+ – Official School Portal & ERP`
        : `${schoolName} · SCHOOL+`;

    document.title = pageTitle;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };
    setMeta('meta[name="description"]', schoolDesc);
    setMeta('meta[property="og:title"]', pageTitle);
    setMeta('meta[property="og:description"]', schoolDesc);
    setMeta('meta[property="og:site_name"]', brandTitleName);
    setMeta('meta[name="twitter:title"]', pageTitle);
    setMeta('meta[name="twitter:description"]', schoolDesc);
    setMeta('meta[name="apple-mobile-web-app-title"]', shortName);

    const manifestLink = document.querySelector('link[rel="manifest"]');
    if (manifestLink) {
      const schoolParam = urlSchoolParam || activePublicSchool.code || activePublicSchool.id;
      const isDefaultFallback =
        activePublicSchool.id === DEFAULT_SCHOOL_ID && !urlSchoolParam && !isDomainLocked;
      manifestLink.setAttribute(
        'href',
        !isDefaultFallback && schoolParam
          ? `/api/manifest?school=${encodeURIComponent(schoolParam)}`
          : '/api/manifest'
      );
    }
  }, [activePublicSchool, routePath, urlSchoolParam, isDomainLocked]);

  const triggerSplash = (_mode?: 'boot' | 'to_app' | 'to_website') => {};

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Real-time synchronization when school notes or settings are updated
  useEffect(() => {
    const handleSettingsUpdated = () => {
      try {
        const raw = localStorage.getItem('nst_system_settings');
        if (raw) setSettings(JSON.parse(raw));
      } catch {}
    };
    window.addEventListener('nst_system_settings_updated', handleSettingsUpdated);
    window.addEventListener('nst-school-curriculum-notes-updated', handleSettingsUpdated);
    window.addEventListener('storage', handleSettingsUpdated);
    return () => {
      window.removeEventListener('nst_system_settings_updated', handleSettingsUpdated);
      window.removeEventListener('nst-school-curriculum-notes-updated', handleSettingsUpdated);
      window.removeEventListener('storage', handleSettingsUpdated);
    };
  }, []);

  const [schoolIdentityRev, setSchoolIdentityRev] = useState(0);
  const [firebaseAuthUid, setFirebaseAuthUid] = useState<string>(() => auth?.currentUser?.uid || '');

  useEffect(() => {
    const bumpIdentity = () => setSchoolIdentityRev((r) => r + 1);
    window.addEventListener('nst_school_identity_updated', bumpIdentity);
    window.addEventListener('storage', bumpIdentity);
    return () => {
      window.removeEventListener('nst_school_identity_updated', bumpIdentity);
      window.removeEventListener('storage', bumpIdentity);
    };
  }, []);

  // Automatic Web Push Registration & Re-sync (Chrome Browser + Installed PWA):
  // Whenever Notification.permission === 'granted', silently ensure the device's
  // Web Push subscription & school/class metadata stay registered on the server.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

    const rebindTimer = setTimeout(() => {
      import('./utils/schoolPushClient').then(({ autoSyncSchoolPushIfPermitted }) => {
        const studentList: any[] = [];
        let resolvedSchoolId = '';
        try {
          resolvedSchoolId = localStorage.getItem('nst_active_school_id') || '';
          const activeStdRaw =
            localStorage.getItem('nst_active_student') || localStorage.getItem('nst_cached_student');
          if (activeStdRaw) {
            const parsed = JSON.parse(activeStdRaw);
            if (parsed?.id) {
              studentList.push(parsed);
              if (!resolvedSchoolId && parsed.schoolId) resolvedSchoolId = String(parsed.schoolId);
            }
          }
          const linkedRaw = localStorage.getItem('nst_linked_students');
          if (linkedRaw) {
            const parsedLinked = JSON.parse(linkedRaw);
            if (Array.isArray(parsedLinked)) {
              parsedLinked.forEach((st: any) => {
                if (st?.id && !studentList.some((s) => s.id === st.id)) {
                  studentList.push(st);
                  if (!resolvedSchoolId && st.schoolId) resolvedSchoolId = String(st.schoolId);
                }
              });
            }
          }
          const curUserRaw = localStorage.getItem('nst_current_user');
          if (curUserRaw) {
            const cu = JSON.parse(curUserRaw);
            if (!resolvedSchoolId && cu?.schoolId) resolvedSchoolId = String(cu.schoolId);
          }
        } catch (_) {}

        autoSyncSchoolPushIfPermitted({
          userId: user?.uid || user?.id || studentList[0]?.id || 'guest',
          schoolId: resolvedSchoolId || undefined,
          students: studentList,
        }).catch(() => {});
      });
    }, 1200);
    return () => clearTimeout(rebindTimer);
  }, [user?.id, user?.uid, schoolIdentityRev]);

  // Sync settings updates to storage
  const handleUpdateSettings = (updatedSettings: any) => {
    setSettings(updatedSettings);
    try {
      localStorage.setItem('nst_system_settings', JSON.stringify(updatedSettings));
    } catch (e) {}
  };

  const syncNativeDeviceSession = async (targetUser: any) => {
    try {
      const deviceId = getNativePersistentDeviceId();
      if (!/^and_[a-f0-9]{32}$/.test(deviceId) || !targetUser || !(targetUser.id || targetUser.uid)) {
        return;
      }
      await authFetch(
        '/api/device-session/bind',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceId, user: targetUser }),
        },
        { allowAnonymous: true }
      ).catch(() => null);

      const tamperList = getNativeTamperAttempts();
      if (tamperList.length > 0 && targetUser.schoolId) {
        const repRes = await authFetch(
          '/api/device-alerts/report',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              schoolId: targetUser.schoolId,
              deviceId,
              userId: targetUser.id || targetUser.uid,
              userName: targetUser.name || targetUser.displayName || '',
              userRole: targetUser.role || targetUser.schoolRole || '',
              studentId: targetUser.studentId || '',
              attempts: tamperList,
            }),
          },
          { allowAnonymous: true }
        ).catch(() => null);
        if (repRes?.ok) {
          clearNativeTamperAttempts();
        }
      }
    } catch {}
  };

  const clearCrossAccountLocalCaches = (nextSchoolId?: string) => {
    try {
      const keysToClear = [
        'nsta_cached_user',
        'nst_user_profile',
        'nst_school_user_profile',
        'nst_linked_school_info',
        'nst_linked_students',
        'nst_active_student',
        'nst_cached_student',
        'nst_active_teacher_id',
        'nst_school_admin_active_tab',
      ];
      keysToClear.forEach((k) => localStorage.removeItem(k));
      if (!nextSchoolId) {
        localStorage.removeItem('nst_active_school_id');
      }
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith('nst_school_user_')) {
          localStorage.removeItem(k);
        }
      }
    } catch {}
  };

  const handleLogin = (newUser: any, options?: { keepWebsiteOpen?: boolean }) => {
    try {
      const prevRaw = localStorage.getItem('nst_current_user');
      if (prevRaw) {
        const prev = JSON.parse(prevRaw);
        const prevEmail = String(prev?.email || '').trim().toLowerCase();
        const nextEmail = String(newUser?.email || '').trim().toLowerCase();
        const prevUid = String(prev?.uid || prev?.id || '').trim();
        const nextUid = String(newUser?.uid || newUser?.id || '').trim();
        if ((prevEmail && nextEmail && prevEmail !== nextEmail) || (prevUid && nextUid && prevUid !== nextUid)) {
          clearCrossAccountLocalCaches(newUser?.schoolId);
        }
      }
    } catch {}

    if (!options?.keepWebsiteOpen) {
      setShowPublicWebsite(false);
      setShowBootSplash(false);
      try {
        const curPath = normalizeRoutePath(window.location.pathname);
        if (curPath === '/login' || curPath === '/admission') {
          navigateToPath('/', { clearSearch: true });
        }
      } catch {}
    }
    // 0. Bus Driver (or corrupted Driver-as-Student record): DIRECT TO DEDICATED DRIVER GPS DASHBOARD!
    const promotedDriver = promoteCorruptedUserToDriverIfApplicable(newUser);
    if (promotedDriver || (newUser && isDriverUser(newUser))) {
      const finalDriverUser = promotedDriver || { ...newUser, role: 'DRIVER', schoolRole: 'DRIVER' };
      try {
        purgeCorruptedDriverEntriesFromLocalCache(finalDriverUser.id || finalDriverUser.uid);
        localStorage.removeItem('nst_logged_out');
        localStorage.setItem('nst_current_user', JSON.stringify(finalDriverUser));
        localStorage.setItem('nsta_cached_user', JSON.stringify(finalDriverUser));
        localStorage.setItem('nst_app_view_mode', 'DRIVER');
        if (finalDriverUser.schoolId) {
          localStorage.setItem('nst_active_school_id', finalDriverUser.schoolId);
        }
      } catch (e) {}
      setUser(finalDriverUser);
      setView('DRIVER');
      void syncNativeDeviceSession(finalDriverUser);
      return;
    }

    // 1. Super Admin: DIRECT TO SCHOOL ERP SUPERADMIN HUB!
    if (newUser && (isSuperAdminEmail(newUser.email) || newUser.role === 'SUPERADMIN')) {
      newUser.role = 'SUPERADMIN';
      newUser.isAdmin = true;
      newUser.isSuperAdmin = true;
      newUser.schoolId = '';
      try {
        localStorage.removeItem('nst_logged_out');
        localStorage.setItem('nst_current_user', JSON.stringify(newUser));
        localStorage.setItem('nst_app_view_mode', 'SCHOOL_ERP');
      } catch (e) {}
      setUser(newUser);
      setView('SCHOOL_ERP');
      void syncNativeDeviceSession(newUser);
      return;
    }

    // 2. School Admin (Principal / School Incharge): DIRECT TO SCHOOL ADMIN DASHBOARD!
    if (isSchoolAdminRole(newUser)) {
      newUser.role = 'SCHOOL_ADMIN';
      newUser.schoolRole = 'SCHOOL_ADMIN';
      const rawTargetSchool = newUser.schoolId || localStorage.getItem('nst_active_school_id') || '';
      const targetSchool = !rawTargetSchool || rawTargetSchool === 'dps_gurgaon_sector45' ? DEFAULT_SCHOOL_ID : rawTargetSchool;
      newUser.schoolId = targetSchool;
      try {
        localStorage.removeItem('nst_logged_out');
        localStorage.setItem('nst_current_user', JSON.stringify(newUser));
        localStorage.setItem('nst_active_school_id', targetSchool);
        localStorage.setItem('nst_app_view_mode', 'SCHOOL_ERP');
        localStorage.setItem('nst_school_admin_active_tab', 'home');
      } catch (e) {}
      setUser(newUser);
      setView('SCHOOL_ERP');
      void syncNativeDeviceSession(newUser);
      return;
    }

    // 3. All other School Roles (Teacher, Accountant, School Student, Parent): DIRECT TO SCHOOL ERP PORTAL!
    try {
      localStorage.removeItem('nst_logged_out');
      localStorage.setItem('nst_current_user', JSON.stringify(newUser));
      localStorage.setItem('nst_app_view_mode', 'SCHOOL_ERP');
      if (newUser?.schoolId) {
        localStorage.setItem('nst_active_school_id', newUser.schoolId);
      }
    } catch (e) {}
    setUser(newUser);
    setView('SCHOOL_ERP');
    void syncNativeDeviceSession(newUser);
  };

  const handleLogout = async () => {
    try {
      const deviceId = getNativePersistentDeviceId();
      if (/^and_[a-f0-9]{32}$/.test(deviceId)) {
        await Promise.race([
          authFetch(
            '/api/device-session/revoke',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ deviceId }),
            },
            { allowAnonymous: true }
          ).catch(() => null),
          new Promise((resolve) => setTimeout(resolve, 1200)),
        ]);
      }
    } catch {}
    try {
      clearAuthSessionTokens();
      await logoutUser();
    } catch (e) {
      console.warn('[App] logoutUser error:', e);
    }
    try {
      localStorage.removeItem('nst_current_user');
      localStorage.removeItem('nst_is_guest');
      localStorage.removeItem('nst_app_view_mode');
      clearCrossAccountLocalCaches();
      localStorage.setItem('nst_logged_out', 'true');
      document.documentElement.classList.remove(
        'student-theme-white', 'student-theme-black', 'student-theme-current',
        'admin-theme-white', 'admin-theme-black', 'admin-theme-current',
        'teacher-theme-white', 'teacher-theme-black', 'teacher-theme-current',
        'app-theme-white', 'app-theme-black', 'app-theme-current',
        'dark-mode-black', 'dark-mode-blue'
      );
      delete document.documentElement.dataset.nstErpTheme;
    } catch (e) {}
    try {
      const bridge = (window as any).LifeMakerAndroid;
      if (bridge && typeof bridge.syncIdentity === 'function') {
        bridge.syncIdentity(JSON.stringify({ userId: '', schoolId: '', studentIds: [] }));
      }
    } catch {}
    setUser(null);
    setShowBootSplash(false);
    setShowGlobalEntranceTest(false);
    setShowGlobalBoardTest(false);
    setPublicView(isAppLaunchHubEnabled() ? 'hub' : 'website');
    setShowPublicWebsite(true);
    navigateToPath('/', { clearSearch: true });
  };

  const logActivity = (action: string, details: string) => {
    console.log(`[Activity Log] ${action}:`, details);
  };

  useEffect(() => {
    const syncThemeFromStorage = () => {
      try {
        setErpTheme(getInitialErpTheme());
        if (localStorage.getItem(USER_EXPLICIT_THEME_FLAG) === '1') {
          const dm = localStorage.getItem('nst_dark_mode');
          if (dm === 'true' || dm === 'false') {
            setIsDarkMode(dm === 'true');
          }
        }
      } catch {}
    };
    window.addEventListener('nst-dark-theme-change', syncThemeFromStorage);
    window.addEventListener('storage', syncThemeFromStorage);
    return () => {
      window.removeEventListener('nst-dark-theme-change', syncThemeFromStorage);
      window.removeEventListener('storage', syncThemeFromStorage);
    };
  }, []);

  const isSchoolErpActive = Boolean(user);

  // Dynamic theme classes synced with active view (ERP 3-theme vs Main App Light/Dark)
  const appBgClass = isSchoolErpActive
    ? erpTheme === 'white'
      ? 'bg-[#eef2f7] text-slate-900'
      : erpTheme === 'black'
      ? 'bg-black text-white dark dark-mode'
      : 'bg-[#08142c] text-slate-100 dark dark-mode'
    : isDarkMode
    ? 'bg-slate-950 text-slate-100 dark dark-mode'
    : 'bg-slate-50 text-slate-900';

  useEffect(() => {
    if (isSchoolErpActive) {
      return;
    }
    document.documentElement.classList.remove(
      'student-theme-white', 'student-theme-black', 'student-theme-current',
      'admin-theme-white', 'admin-theme-black', 'admin-theme-current',
      'teacher-theme-white', 'teacher-theme-black', 'teacher-theme-current',
      'app-theme-white', 'app-theme-black', 'app-theme-current',
      'dark-mode-black', 'dark-mode-blue'
    );
    try { delete document.documentElement.dataset.nstErpTheme; } catch {}
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      document.body.classList.add('dark-mode');
      document.body.style.backgroundColor = '#020617';
    } else {
      document.documentElement.classList.remove('dark');
      document.body.classList.remove('dark-mode');
      document.body.style.backgroundColor = '#f8fafc';
    }
    try {
      localStorage.setItem('nst_dark_mode', String(isDarkMode));
    } catch {}
  }, [isDarkMode, isSchoolErpActive]);

  // Sync with Firebase Auth state so Google / Redirect sign-ins immediately transition to Dashboard
  useEffect(() => {
    if (user && !user.isGuest) return;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser && !firebaseUser.isAnonymous) {
        try {
          if (sessionStorage.getItem('nst_auth_in_progress') === '1') {
            return;
          }
        } catch {}
        // If explicitly logged out recently, don't auto re-login unless actively on /login
        const curRoute = normalizeRoutePath(window.location.pathname);
        const isLoginRoute = curRoute === '/login';
        const isAdmissionRoute = curRoute === '/admission';
        const shouldOpenPortal = !isAdmissionRoute;
        if (localStorage.getItem('nst_logged_out') === 'true' && !isLoginRoute) {
          return;
        }

        const cachedRaw = localStorage.getItem('nst_current_user');
        let parsedCached: any = null;
        if (cachedRaw) {
          try { parsedCached = JSON.parse(cachedRaw); } catch {}
        }

        const verifiedFbEmail = (firebaseUser.email || '').toLowerCase().trim();
        const matchesFirebaseEmail = (rec: any): boolean => {
          if (!rec || typeof rec !== 'object') return false;
          if (!verifiedFbEmail) return true;
          const recEmail = String(rec.email || '').trim().toLowerCase();
          return !recEmail || recEmail === verifiedFbEmail;
        };

        const cachedMatchesFirebase = Boolean(
          parsedCached &&
          !isLegacyBypassSession(parsedCached) &&
          matchesFirebaseEmail(parsedCached) &&
          (parsedCached.uid === firebaseUser.uid ||
            parsedCached.id === firebaseUser.uid ||
            parsedCached.linkedGoogleUid === firebaseUser.uid)
        );
        if (cachedMatchesFirebase) {
          handleLogin(parsedCached, { keepWebsiteOpen: !shouldOpenPortal });
          return;
        }

        if (isSuperAdminEmail(verifiedFbEmail) && !firebaseUser.emailVerified) {
          // Do not auto-downgrade SuperAdmin email to STUDENT before Gmail OTP verification
          return;
        }

        // Query Supabase / Firestore / School Users for fresh user data & school membership
        let fresh: any = null;
        let schoolProf: any = null;
        try {
          const [freshPrimary, schoolProfPrimary] = await Promise.all([
            getFreshUserData(firebaseUser.uid).catch(() => null),
            getSchoolUserProfile(firebaseUser.uid, verifiedFbEmail).catch(() => null),
          ]);
          fresh = freshPrimary && matchesFirebaseEmail(freshPrimary) ? freshPrimary : null;
          schoolProf = schoolProfPrimary;
          if (!fresh) {
            const [u1, u2, u3] = await Promise.race([
              Promise.all([
                getUserData(firebaseUser.uid).catch(() => null),
                getUserByLinkedGoogleUid(firebaseUser.uid).catch(() => null),
                firebaseUser.email ? getUserByEmail(firebaseUser.email).catch(() => null) : Promise.resolve(null),
              ]),
              new Promise<[null, null, null]>((resolve) => setTimeout(() => resolve([null, null, null]), 3500)),
            ]);
            const candidates = [u1, u2, u3].filter((u) => u && matchesFirebaseEmail(u));
            fresh = candidates[0] || null;
          }
        } catch (e) {
          console.warn('[App] Error getting fresh user data on auth change:', e);
        }

        const cleanEmail = (verifiedFbEmail || fresh?.email || parsedCached?.email || '').toLowerCase().trim();
        const isSuperAdm = Boolean(firebaseUser.emailVerified && isSuperAdminEmail(verifiedFbEmail));
        const isFbAdmin =
          !isSuperAdm &&
          !schoolProf?.role &&
          (fresh?.role === 'ADMIN' ||
            fresh?.isAdmin === true ||
            fresh?.userType === 'ADMIN');

        if (isSuperAdm || isFbAdmin) {
          const resolvedAdminId = fresh?.id || fresh?.uid || firebaseUser.uid;
          const adminUser = {
            ...(fresh || {}),
            id: resolvedAdminId,
            uid: resolvedAdminId,
            linkedGoogleUid: fresh?.linkedGoogleUid || firebaseUser.uid,
            displayId: isSuperAdm ? 'SUPERADMIN' : 'ADMIN',
            name: fresh?.name || firebaseUser.displayName || (isSuperAdm ? 'Nadim Anwar (Super Admin)' : 'Admin User'),
            email: firebaseUser.email || fresh?.email || cleanEmail,
            photoURL: fresh?.photoURL || firebaseUser.photoURL || '',
            role: isSuperAdm ? 'SUPERADMIN' : 'ADMIN',
            schoolId: '',
            isGuest: false,
            credits: 99999,
            diamonds: 99999,
            streak: fresh?.streak || 1,
            totalScore: fresh?.totalScore || 0,
            profileCompleted: true,
            subscriptionTier: 'PRO',
            provider: isSuperAdm ? 'superadmin_login' : 'firebase_admin_login'
          };
          if (!fresh) {
            saveUserToLive(adminUser, { immediate: true }).catch(() => {});
          }
          handleLogin(adminUser, { keepWebsiteOpen: !shouldOpenPortal });
          return;
        }

        if (
          parsedCached &&
          !isLegacyBypassSession(parsedCached) &&
          matchesFirebaseEmail(parsedCached) &&
          (parsedCached.uid === firebaseUser.uid || parsedCached.id === firebaseUser.uid || parsedCached.linkedGoogleUid === firebaseUser.uid)
        ) {
          handleLogin(parsedCached, { keepWebsiteOpen: !shouldOpenPortal });
        } else {
          const resolvedId = fresh?.id || fresh?.uid || firebaseUser.uid;
          const resolvedRole = schoolProf?.role || fresh?.role || 'STUDENT';
          const resolvedSchoolId = fresh?.schoolId === 'dps_gurgaon_sector45'
            ? DEFAULT_SCHOOL_ID
            : (schoolProf?.schoolId || fresh?.schoolId || '');
          const isSchoolAdm = resolvedRole === 'SCHOOL_ADMIN' || resolvedRole === 'PRINCIPAL' || resolvedRole === 'SCHOOL_SUB_ADMIN';
          const resolvedUser = {
            ...(fresh || {}),
            id: resolvedId,
            uid: resolvedId,
            linkedGoogleUid: fresh?.linkedGoogleUid || firebaseUser.uid,
            displayId: isSuperAdm ? 'SUPERADMIN' : isSchoolAdm ? (fresh?.displayId || 'SCHOOL-ADMIN') : (fresh?.displayId || `NSTA-${resolvedId.slice(-6).toUpperCase()}`),
            name: fresh?.name || schoolProf?.name || firebaseUser.displayName || (isSuperAdm ? 'Super Admin' : 'Student'),
            email: firebaseUser.email || fresh?.email || '',
            photoURL: fresh?.photoURL || firebaseUser.photoURL || '',
            role: resolvedRole,
            ...(isSchoolAdm ? { schoolRole: 'SCHOOL_ADMIN' } : {}),
            schoolId: isSuperAdm ? '' : resolvedSchoolId,
            isGuest: false,
            provider: isSuperAdm ? 'superadmin_login' : (fresh?.provider || 'google'),
            credits: isSuperAdm ? 99999 : isSchoolAdm ? 10000 : (fresh?.credits || 50),
            diamonds: isSuperAdm ? 99999 : (fresh?.diamonds || 0),
            streak: fresh?.streak || 1,
            totalScore: fresh?.totalScore || 0,
            profileCompleted: true,
            board: fresh?.board || 'CBSE',
            classLevel: fresh?.classLevel || '10',
            subscriptionTier: isSuperAdm ? 'PRO' : isSchoolAdm ? 'PRO' : (fresh?.subscriptionTier || 'FREE'),
            studyMode: fresh?.studyMode || 'CREDIT'
          };
          if (matchesFirebaseEmail(resolvedUser) && (!fresh || !fresh.linkedGoogleUid)) {
            saveUserToLive(resolvedUser, { immediate: true }).catch(() => {});
          }
          handleLogin(resolvedUser, { keepWebsiteOpen: !shouldOpenPortal });
        }
      }
    });

    return () => unsubscribe();
  }, [user]);

  // Keep native Android APK Firebase Auth ID token fresh so VoiceGuardService & FCM sync pass RTDB auth rules
  useEffect(() => {
    const pushFreshTokenToNative = async (forceRefresh = false) => {
      try {
        const fbUser = auth?.currentUser;
        if (!fbUser) return;
        const idToken = await fbUser.getIdToken(forceRefresh);
        const bridge = (window as any).LifeMakerAndroid;
        if (bridge && idToken && typeof bridge.setFirebaseAuthToken === 'function') {
          bridge.setFirebaseAuthToken(idToken);
        }
      } catch {}
    };

    (window as any).__lmRefreshFirebaseIdToken = (forceRefresh = true) => {
      void pushFreshTokenToNative(Boolean(forceRefresh));
    };

    const unsubToken = onIdTokenChanged(auth, async (fbUser) => {
      setFirebaseAuthUid(fbUser?.uid || '');
      if (!fbUser) return;
      try {
        const idToken = await fbUser.getIdToken();
        const bridge = (window as any).LifeMakerAndroid;
        if (bridge && idToken && typeof bridge.setFirebaseAuthToken === 'function') {
          bridge.setFirebaseAuthToken(idToken);
        }
      } catch {}
    });

    const intervalId = window.setInterval(() => {
      if ((window as any).LifeMakerAndroid) {
        void pushFreshTokenToNative(true);
      }
    }, 45 * 60 * 1000);

    return () => {
      unsubToken();
      window.clearInterval(intervalId);
      try {
        if ((window as any).__lmRefreshFirebaseIdToken) {
          delete (window as any).__lmRefreshFirebaseIdToken;
        }
      } catch {}
    };
  }, []);

  // Refresh in-memory appSessionToken + verified student/staff claims on Web/PWA/APK reload
  useEffect(() => {
    if (!user?.id && !user?.uid) return;
    let cancelled = false;
    const refreshPortalClaims = async () => {
      try {
        const fbUser = auth?.currentUser;
        if (!fbUser || fbUser.isAnonymous) return;
        if (hasValidAppSessionToken()) return;

        let studentIds: string[] = [];
        try {
          const linkedRaw = localStorage.getItem('nst_linked_students');
          if (linkedRaw) {
            const parsed = JSON.parse(linkedRaw);
            if (Array.isArray(parsed)) {
              studentIds = parsed.map((s: any) => String(s?.id || '').trim()).filter(Boolean);
            }
          }
          if ((user as any)?.studentId && !studentIds.includes(String((user as any).studentId))) {
            studentIds.unshift(String((user as any).studentId));
          }
        } catch {}

        const res = await authFetch(
          '/api/auth/portal-session',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'claim_refresh',
              schoolId: user.schoolId || urlSchoolParam || '',
              studentIds,
            }),
          },
          { allowAnonymous: false }
        );
        if (!res.ok || cancelled) return;
        const data = await res.json().catch(() => null);
        if (data?.ok && data?.appSessionToken && !cancelled) {
          setAppSessionToken(String(data.appSessionToken));
          setSchoolIdentityRev((r) => r + 1);
        }
      } catch {}
    };
    void refreshPortalClaims();
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.uid, user?.schoolId, firebaseAuthUid]);

  // Clear-Data Auto-Reconnect + Native Tamper Alert Sync inside SCHOOL+ Android APK
  useEffect(() => {
    const deviceId = getNativePersistentDeviceId();
    if (!/^and_[a-f0-9]{32}$/.test(deviceId)) return;

    if (user && (user.id || user.uid)) {
      let cancelledRefresh = false;
      const refreshAndBind = async () => {
        const isSuper = String(user.role || '').toUpperCase() === 'SUPERADMIN';
        if (!isSuper && (!auth?.currentUser || auth.currentUser.isAnonymous)) {
          try {
            const res = await fetch('/api/device-session/restore', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                deviceId,
                schoolIdHint: user.schoolId || urlSchoolParam || '',
                silentRefresh: true,
              }),
            });
            if (res.ok && !cancelledRefresh) {
              const data = await res.json().catch(() => null);
              if (data?.ok) {
                if (data.customToken) {
                  await signInWithCustomToken(auth, String(data.customToken)).catch(() => {});
                }
                if (data.appSessionToken) {
                  setAppSessionToken(String(data.appSessionToken));
                }
              }
            }
          } catch {}
        }
        if (!cancelledRefresh) {
          void syncNativeDeviceSession(user);
        }
      };
      void refreshAndBind();
      return () => {
        cancelledRefresh = true;
      };
    }

    let cancelled = false;
    try {
      if (localStorage.getItem('nst_logged_out') === 'true') return;
      if (localStorage.getItem('nst_current_user')) return;
    } catch {
      return;
    }

    const restoreSessionAfterClearData = async () => {
      try {
        const res = await fetch('/api/device-session/restore', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceId,
            schoolIdHint: urlSchoolParam || '',
          }),
        });
        if (!res.ok || cancelled) return;
        const data = await res.json().catch(() => null);
        if (!data?.ok || !data?.user || cancelled) return;

        if (data.appSessionToken) {
          setAppSessionToken(String(data.appSessionToken));
        }
        if (data.customToken) {
          await signInWithCustomToken(auth, String(data.customToken)).catch(() => {});
        }
        if (data.uninstallGuardPinHash) {
          syncSchoolAdminPinHashToNative(String(data.uninstallGuardPinHash), data.user.schoolId);
        }
        if (typeof data.uninstallPinRequired === 'boolean') {
          syncUninstallPinRequiredToNative(data.uninstallPinRequired, data.user.schoolId, {
            syncGuardLock: true,
          });
        }
        if (!cancelled) {
          handleLogin(data.user);
        }
      } catch {}
    };

    void restoreSessionAfterClearData();
    return () => {
      cancelled = true;
    };
  }, [Boolean(user?.id || user?.uid)]);

  // Real-time Push & In-App Notification Listeners (Heads-Up Pop-Up Banner)
  useEffect(() => {
    let cancelled = false;
    let unsubForeground: any = null;
    let unsubUserNotifs: any = null;

    let activeStudentId = '';
    let activeTeacherId = '';
    let activeSchoolId = '';
    try {
      activeSchoolId = localStorage.getItem('nst_active_school_id') || '';
      activeTeacherId = localStorage.getItem('nst_active_teacher_id') || '';
      const stRaw = localStorage.getItem('nst_active_student') || localStorage.getItem('nst_cached_student');
      if (stRaw) {
        const parsed = JSON.parse(stRaw);
        if (parsed?.id) activeStudentId = String(parsed.id);
        if (!activeSchoolId && parsed?.schoolId) activeSchoolId = String(parsed.schoolId);
      }
    } catch {}

    const uid = user?.uid || user?.id || activeStudentId || activeTeacherId;

    import('./components/NotificationManager')
      .then(({
        subscribeToUserNotifications,
        listenToForegroundMessages,
        syncNativeAndroidIdentity,
        registerNativeAndroidBridgeToken,
      }) => {
        if (cancelled) return;
        listenToForegroundMessages((payload) => {
          console.log('[App] Received FCM foreground message:', payload);
        }).then((unsub) => {
          if (cancelled && typeof unsub === 'function') {
            unsub();
          } else {
            unsubForeground = unsub;
          }
        }).catch(() => {});

        if (uid) {
          unsubUserNotifs = subscribeToUserNotifications(
            uid,
            (notif) => {
              console.log('[App] Received RTDB notification:', notif);
            },
            {
              studentId: activeStudentId || undefined,
              teacherId: activeTeacherId || undefined,
              schoolId: activeSchoolId || undefined,
            }
          );
          void syncNativeAndroidIdentity({
            userId: uid,
            schoolId: activeSchoolId || undefined,
            extraIds: activeTeacherId ? [activeTeacherId] : undefined,
          });
        }

        (window as any).__onLifeMakerNativeFcmToken = (token: string) => {
          void registerNativeAndroidBridgeToken(token, uid || undefined);
        };
      })
      .catch(() => {});

    // Handle tap-to-speak when parent taps a lock-screen notification (both cold start & warm window)
    try {
      const sp = new URLSearchParams(window.location.search);
      const speakTitle = (sp.get('speakTitle') || '').trim();
      const speakBody = (sp.get('speakBody') || '').trim();
      const speakId = (sp.get('speakId') || '').trim();
      if (speakTitle || speakBody) {
        if (user && (sp.get('schoolPortal') === '1' || sp.get('schoolTab'))) {
          setShowPublicWebsite(false);
        }
        sp.delete('speakTitle');
        sp.delete('speakBody');
        sp.delete('speakId');
        const launchNotifType = (sp.get('notifType') || '').trim();
        sp.delete('notifType');
        const cleanedSearch = sp.toString();
        const cleanedUrl = `${window.location.pathname}${cleanedSearch ? `?${cleanedSearch}` : ''}${window.location.hash}`;
        window.history.replaceState(window.history.state, '', cleanedUrl);

        Promise.all([
          import('./utils/voiceNotifyEngine'),
          import('./utils/schoolCallerId'),
        ]).then(([{ speakNotification }, { formatPrivacySafeFeeNotification }]) => {
          const safeFee = formatPrivacySafeFeeNotification({
            type: launchNotifType,
            title: speakTitle,
            body: speakBody,
          });
          const dedupeKey = speakId || `launch_${safeFee.title}_${safeFee.body}`;
          const spoke = speakNotification(safeFee.title || 'स्कूल सूचना', safeFee.body, { dedupeKey, force: true });
          if (!spoke) {
            const onFirstGesture = () => {
              speakNotification(safeFee.title || 'स्कूल सूचना', safeFee.body, { dedupeKey: `${dedupeKey}_tap`, force: true });
            };
            window.addEventListener('pointerdown', onFirstGesture, { once: true, passive: true });
            window.addEventListener('click', onFirstGesture, { once: true, passive: true });
            window.addEventListener('touchstart', onFirstGesture, { once: true, passive: true });
          }
        }).catch(() => {});
      }
    } catch {}

    const handleInPlacePushNavigation = (data: any, options?: { skipVoice?: boolean }) => {
      if (!data) return;
      setShowBootSplash(false);
      bootVideoCompletedRef.current = true;
      bootSplashTriggeredRef.current = true;
      if (user) {
        setShowPublicWebsite(false);
      }
      if (typeof data.url === 'string' && data.url.trim()) {
        try {
          const parsedUrl = new URL(data.url, window.location.origin);
          if (parsedUrl.origin === window.location.origin) {
            const cleanNext = `${parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}`;
            if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== cleanNext) {
              window.history.replaceState(window.history.state, '', cleanNext);
            }
          }
        } catch {}
      }
      if (options?.skipVoice) return;
      const suppressVoice =
        data.voiceSpeak === false ||
        data.voiceSpeak === '0' ||
        String(data.voiceSpeak || '').toLowerCase() === 'false' ||
        String(data.threadType || '').toUpperCase() === 'TEACHER_CHAT' ||
        String(data.threadType || '').toUpperCase() === 'STUDENT_CHAT' ||
        String(data.notifType || '').toUpperCase() === 'TEACHER_CHAT' ||
        String(data.notifType || '').toUpperCase() === 'STUDENT_CHAT' ||
        String(data.url || '').includes('subTab=teacher') ||
        String(data.url || '').includes('subTab=friend');
      if (!suppressVoice && (data.title || data.body)) {
        Promise.all([
          import('./utils/voiceNotifyEngine'),
          import('./utils/schoolCallerId'),
        ]).then(([{ speakNotification }, { formatPrivacySafeFeeNotification }]) => {
          const safeFee = formatPrivacySafeFeeNotification({
            type: data.notifType,
            title: data.title,
            body: data.body,
          });
          speakNotification(safeFee.title || 'स्कूल सूचना', safeFee.body || '', {
            dedupeKey: data.id || `tap_${safeFee.title || ''}_${safeFee.body || ''}`,
          });
        }).catch(() => {});
      }
    };

    const onSwNavigate = (event: MessageEvent) => {
      const data = event?.data;
      if (data?.type === 'SCHOOL_PUSH_NAVIGATE') {
        handleInPlacePushNavigation(data);
      }
    };
    const onAndroidPushNavigate = (event: Event) => {
      const detail = (event as CustomEvent)?.detail;
      if (!detail) return;
      handleInPlacePushNavigation(detail);
    };
    const onBannerPushNavigate = (event: Event) => {
      const detail = (event as CustomEvent)?.detail;
      if (!detail) return;
      handleInPlacePushNavigation(detail, { skipVoice: true });
    };

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwNavigate);
    }
    window.addEventListener('android-push-navigate', onAndroidPushNavigate);
    window.addEventListener('school-push-navigate', onBannerPushNavigate);

    return () => {
      cancelled = true;
      if (typeof unsubForeground === 'function') unsubForeground();
      if (typeof unsubUserNotifs === 'function') unsubUserNotifs();
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwNavigate);
      }
      window.removeEventListener('android-push-navigate', onAndroidPushNavigate);
      window.removeEventListener('school-push-navigate', onBannerPushNavigate);
    };
  }, [user?.uid, user?.id, firebaseAuthUid, schoolIdentityRev]);

  // Public Gate Pass QR Scan Kiosk (?schoolPortal=1&schoolId=...&gatePassScan=1)
  const gatePassScanSchoolId = (() => {
    try {
      const p = new URLSearchParams(window.location.search);
      if (p.get('gatePassScan') === '1') {
        return (p.get('schoolId') || p.get('school') || activePublicSchool?.id || DEFAULT_SCHOOL_ID).trim();
      }
      return '';
    } catch {
      return '';
    }
  })();

  if (gatePassScanSchoolId) {
    return (
      <>
        <ErrorBoundary fallbackLabel="Gate Pass Verification">
          <Suspense
            fallback={
              <PremiumLoadingState
                title="Opening NSTA Messenger Gate Pass..."
                subtitle="Preparing Gate Verification Kiosk"
                tone="dark"
                variant="fullscreen"
                accent="emerald"
                schoolId={gatePassScanSchoolId}
              />
            }
          >
            <GatePassVisitorScanView
              schoolId={gatePassScanSchoolId}
              onBack={() => {
                navigateToPath('/', { clearSearch: true });
              }}
            />
          </Suspense>
        </ErrorBoundary>
        {renderFullScreenNotificationHost()}
      </>
    );
  }

  // Public QR Document Verification Route (Live check for TC, Marksheet & ID Card scans without requiring login)
  const isPublicDocVerify = (() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const docTypeParam = p.get('type') || '';
      return Boolean(
        p.get('verify') ||
        p.get('verify-certificate') ||
        p.get('cNo') ||
        p.get('certNo') ||
        p.get('dispatchNo') ||
        (p.get('v') === 'id') ||
        ['certificate', 'marksheet', 'idcard', 'driver_id', 'fee_receipt', 'admit_card', 'admission', 'gate_pass'].includes(docTypeParam) ||
        routePath === '/verify' ||
        window.location.pathname.startsWith('/verify')
      );
    } catch {
      return false;
    }
  })();

  const navigateToWebsiteSection = (section: Exclude<WebsiteTopNavSection, 'account'>) => {
    if (isNativeApk) {
      if (section === 'admissions') {
        navigateToPath('/admission', { clearSearch: true });
        return;
      }
      if (section === 'verify') {
        navigateToPath('/verify', { clearSearch: true });
        return;
      }
      setShowBootSplash(false);
      setPublicView('hub');
      setShowPublicWebsite(false);
      navigateToPath('/', { clearSearch: true });
      return;
    }
    if (section === 'verify') {
      try {
        sessionStorage.setItem('nst_website_target_section', 'verify');
      } catch {}
    } else {
      try {
        sessionStorage.removeItem('nst_website_target_section');
      } catch {}
    }
    setShowBootSplash(false);
    setPublicView('website');
    setShowPublicWebsite(true);
    navigateToPath(section === 'verify' ? '/' : mapWebsiteSectionToRoute(section, routePath), {
      clearSearch: true,
    });
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  const handleOpenAccountSection = () => {
    setShowPublicWebsite(false);
    triggerSplash('to_app');
    navigateToPath('/login');
  };

  if (isPublicDocVerify) {
    const isLoggedIn = Boolean(user);
    const verifyPortalLabel =
      isDriverUser(user)
        ? 'Switch to Driver Portal'
        : user && (isSchoolAdminRole(user) || isAdminUser(user) || ['TEACHER', 'ACCOUNTANT'].includes((user.role || '').toString().toUpperCase()))
        ? 'Switch to ERP Portal'
        : 'Switch to Student Portal';
    return (
      <div className="min-h-screen min-h-[100dvh] w-full max-w-full flex flex-col bg-slate-900 overflow-x-clip">
        {isNativeApk ? (
          <header className="sticky top-0 z-30 bg-[#070D19]/95 backdrop-blur-md border-b border-slate-800 px-3 sm:px-5 h-14 flex items-center justify-between gap-3 text-white">
            <button
              type="button"
              onClick={() => {
                setPublicView('hub');
                setShowPublicWebsite(false);
                navigateToPath('/', { clearSearch: true });
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to App</span>
            </button>
            <span className="text-xs sm:text-sm font-bold truncate text-slate-200">
              {activePublicSchool?.name || 'Document Verification'}
            </span>
            <div className="w-16 shrink-0" />
          </header>
        ) : (
          <PublicWebsiteTopBar
            school={activePublicSchool}
            schools={publicWebsiteSchools}
            sessions={publicAdmSessions}
            activeSection="verify"
            isAuthenticated={isLoggedIn}
            portalButtonLabel={verifyPortalLabel}
            websiteOnlyMode={true}
            onSelectSection={navigateToWebsiteSection}
            onSelectSchool={isDomainLocked ? undefined : handleSelectPublicSchool}
            onOpenAccount={handleOpenAccountSection}
            onOpenAi={() => setShowTopBarNstaAi(true)}
            onSwitchToPortal={() => {
              if (isDriverUser(user)) {
                setView('DRIVER');
                try { localStorage.setItem('nst_app_view_mode', 'DRIVER'); } catch {}
              } else if (isSchoolPortalUser(user)) {
                setView('SCHOOL_ERP');
                try { localStorage.setItem('nst_app_view_mode', 'SCHOOL_ERP'); } catch {}
              }
              setShowPublicWebsite(false);
              triggerSplash('to_app');
              navigateToPath('/', { clearSearch: true });
            }}
            onOpenAdmission={() => {
              setShowBootSplash(false);
              setShowPublicWebsite(true);
              navigateToPath('/admission', { clearSearch: true });
            }}
          />
        )}
        <div className="flex-1 min-w-0 w-full flex flex-col">
          <ErrorBoundary fallbackLabel="Document Verification Portal">
            <Suspense
              fallback={
                <PremiumLoadingState
                  title="Verifying Official Document..."
                  subtitle="Authenticating certificate & school signature"
                  tone="dark"
                  variant="fullscreen"
                  accent="emerald"
                  className="bg-slate-900"
                />
              }
            >
              <DocumentVerificationView
                onBack={() => {
                  navigateToPath('/', { clearSearch: true });
                }}
              />
            </Suspense>
          </ErrorBoundary>
        </div>
        {renderTopBarNstaAiModal()}
        {renderFullScreenNotificationHost()}
      </div>
    );
  }

  // Dedicated Standalone Objective Quiz View (/quiz or ?quiz=1&class=10&board=bseb) for external app embeds
  const standaloneQuizParams = getStandaloneQuizParams();
  if (standaloneQuizParams.active || routePath === '/quiz') {
    return (
      <>
      <ErrorBoundary fallbackLabel="Objective Quiz">
        <Suspense
          fallback={
            <PremiumLoadingState
              title="Loading Objective Quiz..."
              subtitle="Preparing 1st–12th CBSE & BSEB Quiz"
              tone="dark"
              variant="fullscreen"
              accent="emerald"
              schoolId={activePublicSchool?.id}
              schoolName={activePublicSchool?.name}
            />
          }
        >
          <BoardPracticeModal
            isOpen={true}
            standalone={true}
            hideSchoolPromo={true}
            onClose={() => {}}
            school={activePublicSchool}
            initialClassLevel={standaloneQuizParams.classLevel}
            initialLang={standaloneQuizParams.lang}
          />
        </Suspense>
      </ErrorBoundary>
      {renderFullScreenNotificationHost()}
      </>
    );
  }

  // Dedicated Standalone Driver GPS Dashboard (?driverConsole=1&schoolId=...&busId=...)
  const driverConsoleParams = (() => {
    try {
      const p = new URLSearchParams(window.location.search);
      if (p.get('driverConsole') === '1' || p.get('driver') === '1') {
        return {
          schoolId: (p.get('schoolId') || '').trim(),
          schoolCode: (p.get('schoolCode') || '').trim(),
          schoolName: (p.get('schoolName') || 'School Bus Fleet').trim(),
          busId: (p.get('busId') || '').trim(),
          busNumber: (p.get('busNumber') || '').trim(),
          route: (p.get('route') || '').trim(),
          driverName: (p.get('driverName') || '').trim(),
          driverPhone: (p.get('driverPhone') || '').trim(),
        };
      }
      return null;
    } catch {
      return null;
    }
  })();

  if (driverConsoleParams) {
    return (
      <div className="min-h-screen min-h-[100dvh] w-full flex flex-col bg-slate-950">
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        <ErrorBoundary fallbackLabel="Driver GPS Dashboard">
          <Suspense
            fallback={
              <PremiumLoadingState
                title="Loading Driver GPS Dashboard..."
                subtitle={driverConsoleParams.route ? `Route: ${driverConsoleParams.route}` : "Connecting live fleet telemetry"}
                tone="dark"
                variant="fullscreen"
                accent="amber"
                schoolId={driverConsoleParams.schoolId}
                schoolName={driverConsoleParams.schoolName}
              />
            }
          >
            <DriverTripConsole
              school={{
                id: driverConsoleParams.schoolId,
                code: driverConsoleParams.schoolCode,
                name: driverConsoleParams.schoolName,
              } as any}
              initialBusId={driverConsoleParams.busId || undefined}
              initialBusMeta={
                driverConsoleParams.busId || driverConsoleParams.busNumber
                  ? {
                      id: driverConsoleParams.busId || 'bus_direct',
                      busNumber: driverConsoleParams.busNumber || 'School Bus',
                      route: driverConsoleParams.route || 'School Bus Route',
                      driverName: driverConsoleParams.driverName || 'Driver',
                      driverPhone: driverConsoleParams.driverPhone || '',
                    }
                  : undefined
              }
              standaloneMode={true}
            />
          </Suspense>
        </ErrorBoundary>
        {renderFullScreenNotificationHost()}
      </div>
    );
  }

  const renderBootSplash = () => {
    if (!showBootSplash) return null;
    const isWebsiteContext = !user || showPublicWebsite || routePath === '/admission';
    const splashSchool = bootSplashSchoolOverride || activePublicSchool;
    const activeSid = isWebsiteContext
      ? splashSchool?.id || user?.schoolId
      : user?.schoolId || splashSchool?.id;
    const activeName = isWebsiteContext
      ? splashSchool?.name || user?.schoolName
      : user?.schoolName || splashSchool?.name;
    const hasVideo = isAndroidNativeWebView() && Boolean(bootVideoUrl);
    const splashCfg = splashSchool?.websiteConfig;
    const altVideoUrl =
      hasVideo && splashCfg?.loadingScreenVideoEnabled !== false
        ? [splashCfg?.loadingScreenVideoUrl, splashCfg?.loadingScreenRepeatVideoUrl]
            .map((u) => String(u || '').trim())
            .find((u) => u && u !== bootVideoUrl) || ''
        : '';
    return (
      <AppLoadingScreen
        key={`${activeSid || 'default'}:${bootVideoSlotRef.current}:${hasVideo ? bootVideoUrl : 'default_splash'}`}
        transitionMode={hasVideo || !isAndroidNativeWebView() ? 'boot' : 'to_website'}
        loadingScreenVideoUrl={hasVideo ? bootVideoUrl : ''}
        fallbackVideoUrl={altVideoUrl}
        schoolId={activeSid}
        schoolName={activeName}
        schoolLogoUrl={splashSchool?.logoUrl}
        schoolTagline={splashSchool?.tagline || splashSchool?.websiteConfig?.heroSubheadline}
        developerName={splashSchool?.apkDeveloperName || ''}
        onVideoStarted={() => {
          bootSplashTriggeredRef.current = true;
          try { sessionStorage.setItem(COLD_BOOT_VIDEO_SESSION_KEY, '1'); } catch {}
          if (hasVideo) markFirstBootVideoSeen(activeSid);
        }}
        onComplete={() => {
          if (hasVideo) markFirstBootVideoSeen(activeSid);
          bootVideoCompletedRef.current = true;
          bootSplashTriggeredRef.current = true;
          try { sessionStorage.setItem(COLD_BOOT_VIDEO_SESSION_KEY, '1'); } catch {}
          setBootSplashSchoolOverride(null);
          setShowBootSplash(false);
          setHomeRevealActive(true);
        }}
      />
    );
  };

  const renderSchoolLoader = (subtitle: string, lightBg = false) => {
    if (showBootSplash) {
      return null;
    }
    const loaderThemeClass = lightBg
      ? 'bg-[#eef2f7] text-slate-900'
      : isSchoolErpActive
      ? erpTheme === 'white'
        ? 'bg-[#eef2f7] text-slate-900'
        : erpTheme === 'black'
        ? 'bg-black text-white'
        : 'bg-[#08142c] text-slate-100'
      : erpTheme === 'white'
      ? 'bg-[#eef2f7] text-slate-900'
      : 'bg-[#070B14] text-slate-100';
    return (
      <PremiumLoadingState
        title={subtitle}
        subtitle="Preparing digital campus workspace"
        tone={lightBg || erpTheme === 'white' ? 'light' : 'dark'}
        variant="fullscreen"
        accent="amber"
        className={loaderThemeClass}
        schoolId={user?.schoolId || activePublicSchool?.id}
        schoolName={user?.schoolName || activePublicSchool?.name}
        schoolLogoUrl={activePublicSchool?.logoUrl}
      />
    );
  };

  const handleVisitWebsiteFromPortal = (targetSchoolId?: string) => {
    if (isNativeApk) {
      const sid = targetSchoolId || activePublicSchool?.id || '';
      const baseOrigin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
      const liveUrl = sid ? `${baseOrigin}/?school=${encodeURIComponent(sid)}` : `${baseOrigin}/`;
      safeOpenExternalUrl(appendOpenInChromeParam(liveUrl));
      return;
    }
    if (targetSchoolId) {
      handleSelectPublicSchool(targetSchoolId);
    }
    triggerSplash('to_website');
    setPublicView('website');
    setShowPublicWebsite(true);
    navigateToPath('/');
  };

  const activeSchoolForExamModals: SchoolEntity =
    (user?.schoolId
      ? visiblePublicSchools.find((s) => s.id === user.schoolId)
      : undefined) || activePublicSchool;

  const renderGlobalExamModals = () => (
    <>
      {showGlobalEntranceTest && activeSchoolForExamModals && (
        <ErrorBoundary fallbackLabel="Entrance Exam">
          <Suspense
            fallback={
              <PremiumLoadingState
                title="Loading Entrance Exam..."
                subtitle="Preparing Class 1–8 Admission Assessment"
                tone="dark"
                variant="fullscreen"
                accent="amber"
                schoolId={activeSchoolForExamModals.id}
                schoolName={activeSchoolForExamModals.name}
              />
            }
          >
            <EntranceTestModal
              isOpen={true}
              onClose={() => setShowGlobalEntranceTest(false)}
              school={activeSchoolForExamModals}
              onProceedToAdmission={() => {
                setShowGlobalEntranceTest(false);
                setShowBootSplash(false);
                setShowPublicWebsite(true);
                navigateToPath('/admission');
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}
      {showGlobalBoardTest && activeSchoolForExamModals && (
        <ErrorBoundary fallbackLabel="1st–12th Board Test">
          <Suspense
            fallback={
              <PremiumLoadingState
                title="Loading 1st–12th Board Test..."
                subtitle="Preparing CBSE & BSEB Objective Quiz"
                tone="dark"
                variant="fullscreen"
                accent="emerald"
                schoolId={activeSchoolForExamModals.id}
                schoolName={activeSchoolForExamModals.name}
              />
            }
          >
            <BoardPracticeModal
              isOpen={true}
              onClose={() => setShowGlobalBoardTest(false)}
              school={activeSchoolForExamModals}
              initialClassLevel={10}
              hideSchoolPromo={Boolean(user)}
              onOpenAdmission={() => {
                setShowGlobalBoardTest(false);
                setShowBootSplash(false);
                setShowPublicWebsite(true);
                navigateToPath('/admission');
              }}
              onViewFees={() => {
                setShowGlobalBoardTest(false);
                navigateToWebsiteSection('campus');
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </>
  );

  const renderFullScreenNotificationHost = () => (
    <ErrorBoundary fallback={() => null} fallbackLabel="Full Screen Notification Overlay">
      <Suspense fallback={null}>
        <FullScreenNotificationOverlay />
      </Suspense>
    </ErrorBoundary>
  );

  const renderTopBarNstaAiModal = () => {
    if (!showTopBarNstaAi) return null;
    const effectiveClasses = (publicAdmClasses || []).map((c) =>
      resolveEffectiveClassForAdmission(c, activePublicSchool)
    );
    const classesSummaryText = effectiveClasses
      .map((c) => {
        const eff = Number(c?.feeStructure?.tuitionFee || c?.defaultFee || 0);
        return eff > 0 ? `${c.name} (₹${eff}/mo)` : c.name;
      })
      .filter(Boolean)
      .join(', ');
    const feeSummaryText = [
      'Admission Fee Rule: Admission ke samay 1-Time Registration/Admission & Annual charges ke saath 1 Month ki Advance Monthly Tuition Fee bhi saath me lagegi (bus lene par 1st Month Advance Van Fee bhi).',
      effectiveClasses
        .slice(0, 14)
        .map((c) => {
          const fs = c?.feeStructure || {};
          const tuition = Number(fs.tuitionFee || c?.defaultFee || 0);
          const reg = Number(fs.registrationFee || 0);
          const adm = Number(fs.admissionFee || 0);
          const exam = Number(fs.examinationFee || fs.examFee || 0);
          const kit = Number(fs.diaryKitFee || fs.diaryKitTotal || 0);
          const dev = Number(fs.developmentCharge || 0);
          const annual = Number(fs.annualCharges || 0);
          const total = tuition + reg + adm + exam + kit + dev + annual;
          return total > 0 ? `${c.name}: Tuition ₹${tuition}/mo, Adm Total (1-Mo Advance shamil) ₹${total}` : '';
        })
        .filter(Boolean)
        .join(' | '),
    ]
      .filter(Boolean)
      .join(' ');
    return (
      <ErrorBoundary fallback={() => null} fallbackLabel="NSTA AI">
        <Suspense fallback={null}>
          <NstaAiModalDrawer
            isOpen={showTopBarNstaAi}
            onClose={() => setShowTopBarNstaAi(false)}
            mode="public_website"
            context={{
              schoolId: activePublicSchool?.id,
              schoolName: activePublicSchool?.name,
              schoolPhone: activePublicSchool?.phone || activePublicSchool?.websiteConfig?.contactPhone,
              schoolAddress: activePublicSchool?.address,
              admissionsOpen: activePublicSchool?.websiteConfig?.admissionsOpen !== false,
              classesSummary: classesSummaryText,
              feeSummary: feeSummaryText,
            }}
            onAction={(actionType: string) => {
              if (actionType === 'OPEN_ADMISSION') {
                setShowBootSplash(false);
                setShowPublicWebsite(true);
                navigateToPath('/admission', { clearSearch: true });
              } else if (actionType === 'OPEN_LOGIN') {
                handleOpenAccountSection();
              } else if (actionType === 'OPEN_VERIFY') {
                navigateToPath('/verify', {
                  searchParams: activePublicSchool?.id ? { school: activePublicSchool.id } : undefined,
                });
              } else if (actionType === 'OPEN_ENTRANCE') {
                setShowGlobalEntranceTest(true);
              } else if (actionType === 'OPEN_FEES' || actionType === 'OPEN_WEBSITE') {
                navigateToWebsiteSection('campus');
              }
            }}
          />
        </Suspense>
      </ErrorBoundary>
    );
  };

  const renderPublicAdmissionShell = (loggedInMode: boolean) => {
    const portalBtnLabel =
      isDriverUser(user)
        ? 'Switch to Driver Portal'
        : user && (isSchoolAdminRole(user) || isAdminUser(user) || ['TEACHER', 'ACCOUNTANT'].includes((user.role || '').toString().toUpperCase()))
        ? 'Switch to ERP Portal'
        : 'Switch to Student Portal';
    const activeAdmSessObj = publicAdmSessions.find((s: any) => s?.active) || publicAdmSessions[0] || null;
    const nextYearNum = resolveWebsiteAdmissionSessionLabel({
      school: activePublicSchool,
      activeSession: activeAdmSessObj,
      sessions: publicAdmSessions,
    });
    return (
      <>
      <div className="min-h-screen min-h-[100dvh] w-full max-w-full bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col overflow-x-clip">
        {isNativeApk ? (
          <header className="sticky top-0 z-30 bg-[#070D19]/95 backdrop-blur-md border-b border-slate-800 px-3 sm:px-5 h-14 flex items-center justify-between gap-3 text-white">
            <button
              type="button"
              onClick={() => {
                setShowPublicWebsite(false);
                setPublicView('hub');
                navigateToPath('/', { clearSearch: true });
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to App</span>
            </button>
            <span className="text-xs sm:text-sm font-bold truncate text-slate-200">
              {activePublicSchool?.name || 'Online Admission'}
            </span>
            <div className="w-16 shrink-0" />
          </header>
        ) : (
          <PublicWebsiteTopBar
            school={activePublicSchool}
            schools={publicWebsiteSchools}
            sessions={publicAdmSessions}
            activeSection="admissions"
            isAuthenticated={loggedInMode}
            portalButtonLabel={portalBtnLabel}
            websiteOnlyMode={true}
            onSelectSection={navigateToWebsiteSection}
            onSelectSchool={isDomainLocked ? undefined : handleSelectPublicSchool}
            onOpenAccount={handleOpenAccountSection}
            onOpenAi={() => setShowTopBarNstaAi(true)}
            onSwitchToPortal={() => {
              if (isDriverUser(user)) {
                setView('DRIVER');
                try { localStorage.setItem('nst_app_view_mode', 'DRIVER'); } catch {}
              } else if (isSchoolPortalUser(user)) {
                setView('SCHOOL_ERP');
                try { localStorage.setItem('nst_app_view_mode', 'SCHOOL_ERP'); } catch {}
              }
              setShowPublicWebsite(false);
              triggerSplash('to_app');
              navigateToPath('/');
            }}
            onOpenAdmission={() => {
              try {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              } catch {}
            }}
          />
        )}
        <div className="flex-1 min-w-0 w-full flex flex-col">
          <ErrorBoundary fallbackLabel="Online Admission Form">
            <Suspense fallback={renderSchoolLoader(`Loading Online Admission ${nextYearNum}...`, true)}>
              <OnlineAdmissionManager
                key={activePublicSchool?.id || 'public-adm'}
                school={activePublicSchool}
                classes={publicAdmClasses}
                sessions={publicAdmSessions}
                activeSession={activeAdmSessObj}
                admissionSessionLabel={nextYearNum}
                isAdmin={false}
                viewMode="admissions_only"
                hideTopNavbar={true}
                onBack={() => navigateToPath('/')}
              />
            </Suspense>
          </ErrorBoundary>
        </div>
      </div>
      {renderTopBarNstaAiModal()}
      {renderBootSplash()}
      {renderFullScreenNotificationHost()}
      </>
    );
  };

  // If user is logged out, render Website-First Public Experience (/ , /admission , /login)
  if (!user) {
    if (routePath === '/login') {
      return (
        <>
          <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col ${appBgClass}`}>
            {gmpQuotaExceeded && (
              <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
                <span>
                  Google Maps Platform quota reached. If you are the app owner, visit{' '}
                  <a
                    href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-semibold text-amber-950 hover:text-amber-800"
                  >
                    maps developer site
                  </a>{' '}
                  for instructions to update your account.
                </span>
              </div>
            )}
            <ErrorBoundary fallbackLabel="School Account Login">
              <Suspense fallback={renderSchoolLoader('Loading School Account Portal...', !isDarkMode)}>
                <Auth
                  onLogin={handleLogin}
                  appSettings={settings}
                  logActivity={logActivity}
                  school={activePublicSchool}
                  onOpenAdmission={() => {
                    setShowBootSplash(false);
                    setShowPublicWebsite(!isNativeApk);
                    navigateToPath('/admission');
                  }}
                  backLabel={isNativeApk ? 'App Home' : 'Website'}
                  onBackToWebsite={() => {
                    if (isNativeApk) {
                      setShowPublicWebsite(false);
                      setPublicView('hub');
                      navigateToPath('/');
                      return;
                    }
                    triggerSplash('to_website');
                    setShowPublicWebsite(true);
                    navigateToPath('/');
                  }}
                />
              </Suspense>
            </ErrorBoundary>

            <ErrorBoundary fallback={() => null} fallbackLabel="Notification Gate">
              <Suspense fallback={null}>
                <NotificationPermissionGate userId="" />
              </Suspense>
            </ErrorBoundary>
          </div>
          {renderBootSplash()}
          {renderFullScreenNotificationHost()}
        </>
      );
    }

    if (routePath === '/admission') {
      return renderPublicAdmissionShell(false);
    }

    if (isNativeApk || publicView === 'hub') {
      return (
        <>
        <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col bg-[#F6F8FC] dark:bg-[#070D19] ${homeRevealActive ? 'nst-home-smooth-enter' : ''}`}>
          <ErrorBoundary fallbackLabel="App Launch Hub">
            <Suspense fallback={renderSchoolLoader('Loading Campus Hub...', true)}>
              <PublicLaunchHub
                school={activePublicSchool}
                schools={publicWebsiteSchools}
                sessions={publicAdmSessions}
                onSelectSchool={isDomainLocked ? undefined : handleSelectPublicSchool}
                onOpenSchoolWebsite={
                  isNativeApk
                    ? undefined
                    : () => {
                        setShowBootSplash(false);
                        setPublicView('website');
                        try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch {}
                      }
                }
                onOpenAdmission={() => {
                  setShowBootSplash(false);
                  setShowPublicWebsite(!isNativeApk);
                  navigateToPath('/admission');
                }}
                onOpenLogin={handleOpenAccountSection}
                onOpenEntranceExam={() => setShowGlobalEntranceTest(true)}
                onOpenBoardTest={() => setShowGlobalBoardTest(true)}
                onOpenVerification={() => {
                  navigateToPath('/verify', {
                    searchParams: activePublicSchool?.id ? { school: activePublicSchool.id } : undefined,
                  });
                }}
              />
            </Suspense>
          </ErrorBoundary>
          <ErrorBoundary fallback={() => null} fallbackLabel="PWA Install Prompt">
            <Suspense fallback={null}>
              <PwaInstallPrompt
                schoolName={activePublicSchool?.name}
                schoolLogoUrl={activePublicSchool?.logoUrl}
              />
            </Suspense>
          </ErrorBoundary>
        </div>
        {renderGlobalExamModals()}
        {renderBootSplash()}
        {renderFullScreenNotificationHost()}
        </>
      );
    }

    return (
      <>
      <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col bg-[#F8F9FB] ${homeRevealActive ? 'nst-home-smooth-enter' : ''}`}>
        <ErrorBoundary fallbackLabel="Public School Website">
          <Suspense fallback={renderSchoolLoader('Loading School Campus Website...')}>
            <PublicSchoolWebsite
              school={activePublicSchool}
              schools={publicWebsiteSchools}
              selectedSchoolId={activePublicSchool?.id}
              onSelectSchool={isDomainLocked ? undefined : handleSelectPublicSchool}
              classes={publicAdmClasses}
              sessions={publicAdmSessions}
              isAuthenticated={false}
              websiteOnlyMode={!isNativeApk}
              initialSection={mapRouteToWebsiteSection(routePath)}
              onSectionChange={(sec) => {
                if (sec === 'verify') return;
                const target = mapWebsiteSectionToRoute(sec, routePath);
                if (target !== routePath) {
                  navigateToPath(target);
                }
              }}
              onBackToHub={
                isAppLaunchHubEnabled()
                  ? () => {
                      setPublicView('hub');
                      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch {}
                    }
                  : undefined
              }
              onOpenAccount={handleOpenAccountSection}
              onOpenAdmission={() => {
                setShowBootSplash(false);
                setShowPublicWebsite(true);
                navigateToPath('/admission');
              }}
              onOpenVerification={(type, data) => {
                navigateToPath('/verify', {
                  searchParams: {
                    ...(type ? { type } : {}),
                    ...(data ? { data } : {}),
                    ...(activePublicSchool?.id ? { school: activePublicSchool.id } : {}),
                  },
                });
              }}
            />
          </Suspense>
        </ErrorBoundary>
        <ErrorBoundary fallback={() => null} fallbackLabel="PWA Install Prompt">
          <Suspense fallback={null}>
            <PwaInstallPrompt
              schoolName={activePublicSchool?.name}
              schoolLogoUrl={activePublicSchool?.logoUrl}
            />
          </Suspense>
        </ErrorBoundary>
      </div>
      {renderGlobalExamModals()}
      {renderBootSplash()}
      {renderFullScreenNotificationHost()}
      </>
    );
  }

  // Logged-in user browsing Public School Website (Web only) or Online Admission (/admission)
  if (routePath === '/admission' || (!isNativeApk && showPublicWebsite)) {
    if (routePath === '/admission') {
      return renderPublicAdmissionShell(true);
    }
    const portalLabel =
      isDriverUser(user)
        ? 'Switch to Driver Portal'
        : isSchoolAdminRole(user) || isAdminUser(user) || ['TEACHER', 'ACCOUNTANT'].includes((user.role || '').toString().toUpperCase())
        ? 'Switch to ERP Portal'
        : 'Switch to Student Portal';
    return (
      <>
      <div className={`min-h-screen min-h-[100dvh] w-full flex flex-col bg-[#F8F9FB] ${homeRevealActive ? 'nst-home-smooth-enter' : ''}`}>
        <ErrorBoundary fallbackLabel="Public School Website">
          <Suspense fallback={renderSchoolLoader('Loading School Campus Website...')}>
            <PublicSchoolWebsite
              school={activePublicSchool}
              schools={publicWebsiteSchools}
              selectedSchoolId={activePublicSchool?.id}
              onSelectSchool={isDomainLocked ? undefined : handleSelectPublicSchool}
              classes={publicAdmClasses}
              sessions={publicAdmSessions}
              isAuthenticated={true}
              currentUser={user}
              portalButtonLabel={portalLabel}
              initialSection={mapRouteToWebsiteSection(routePath)}
              onSectionChange={(sec) => {
                if (sec === 'verify') return;
                const target = mapWebsiteSectionToRoute(sec, routePath);
                if (target !== routePath) {
                  navigateToPath(target);
                }
              }}
              onLogout={handleLogout}
              onSwitchToPortal={() => {
                if (isDriverUser(user)) {
                  setView('DRIVER');
                  try {
                    localStorage.setItem('nst_app_view_mode', 'DRIVER');
                  } catch {}
                } else if (isSchoolPortalUser(user)) {
                  setView('SCHOOL_ERP');
                  try {
                    localStorage.setItem('nst_app_view_mode', 'SCHOOL_ERP');
                  } catch {}
                }
                setShowPublicWebsite(false);
                triggerSplash('to_app');
                navigateToPath('/');
              }}
              onOpenAdmission={() => {
                setShowBootSplash(false);
                setShowPublicWebsite(true);
                navigateToPath('/admission');
              }}
              onOpenVerification={(type, data) => {
                navigateToPath('/verify', {
                  searchParams: {
                    ...(type ? { type } : {}),
                    ...(data ? { data } : {}),
                    ...(activePublicSchool?.id ? { school: activePublicSchool.id } : {}),
                  },
                });
              }}
            />
          </Suspense>
        </ErrorBoundary>
        <ErrorBoundary fallback={() => null} fallbackLabel="PWA Install Prompt">
          <Suspense fallback={null}>
            <PwaInstallPrompt
              schoolName={activePublicSchool?.name}
              schoolLogoUrl={activePublicSchool?.logoUrl}
            />
            <InAppNotificationBanner />
          </Suspense>
        </ErrorBoundary>
      </div>
      {renderBootSplash()}
      {renderFullScreenNotificationHost()}
      </>
    );
  }

  return (
    <>
    <div className={`min-h-screen min-h-[100dvh] w-full max-w-full flex flex-col overflow-x-clip ${appBgClass} ${homeRevealActive ? 'nst-home-smooth-enter' : ''}`}>
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* ── MAIN DASHBOARD VIEWPORT WITH SUSPENSE & ERROR ISOLATION ───────────────────────── */}
      <div className="flex-1 min-w-0 w-full flex flex-col">
        <ErrorBoundary fallbackLabel={view === 'DRIVER' || isDriverUser(user) ? 'Driver GPS Dashboard' : 'School ERP Portal'}>
          <Suspense fallback={renderSchoolLoader(`Loading ${view === 'DRIVER' || isDriverUser(user) ? 'Driver GPS' : 'School ERP'}...`)}>
            {view === 'DRIVER' || isDriverUser(user) ? (
              <DriverTripConsole
                school={driverConsoleSchoolProp}
                initialBusId={user.busId || undefined}
                initialBusMeta={
                  user.busId || user.busNumber
                    ? {
                        id: user.busId || 'bus_driver',
                        busNumber: user.busNumber || 'School Bus',
                        route: user.busRoute || 'School Bus Route',
                        driverName: user.name || 'Driver',
                        driverPhone: user.mobile || '',
                        stops: Array.isArray(user.busStops) ? user.busStops : undefined,
                      }
                    : undefined
                }
                standaloneMode={true}
                onOpenEntranceExam={() => setShowGlobalEntranceTest(true)}
                onOpenBoardTest={() => setShowGlobalBoardTest(true)}
                onVisitWebsite={isNativeApk ? undefined : () => handleVisitWebsiteFromPortal(user.schoolId)}
                onLogout={handleLogout}
              />
            ) : (
              <SchoolEcosystem
                key={user.uid || user.id || 'school-ecosystem'}
                uid={user.uid || user.id || ''}
                email={user.email || ''}
                displayName={user.name || (user.role === 'TEACHER' ? 'Teacher' : user.role === 'SCHOOL_ADMIN' ? 'School Admin' : 'Student')}
                isSuperAdmin={Boolean(isSuperAdminEmail(user.email) || user.role === 'SUPERADMIN')}
                userRole={user.role || 'STUDENT'}
                user={user}
                defaultSchoolId={user.schoolId || ''}
                forceAdminView={user.role === 'SCHOOL_ADMIN' || user.role === 'ADMIN' || user.role === 'SUPERADMIN' || user.role === 'PRINCIPAL'}
                onVisitWebsite={isNativeApk ? undefined : handleVisitWebsiteFromPortal}
                onOpenEntranceExam={() => setShowGlobalEntranceTest(true)}
                onOpenBoardTest={() => setShowGlobalBoardTest(true)}
                onOpenPublicAdmission={(sid) => {
                  if (sid) handleSelectPublicSchool(sid, { skipSplash: true });
                  setShowBootSplash(false);
                  setShowPublicWebsite(!isNativeApk);
                  navigateToPath('/admission');
                }}
                onLogout={handleLogout}
              />
            )}
          </Suspense>
        </ErrorBoundary>
      </div>

      <ErrorBoundary fallback={() => null} fallbackLabel="Notifications & Install Prompts">
        <Suspense fallback={null}>
          <PwaInstallPrompt
            schoolName={user?.schoolName || activePublicSchool?.name}
            schoolLogoUrl={activePublicSchool?.logoUrl}
          />
          <NotificationPrompt userId={user?.uid || user?.id || ''} />
          <NotificationPermissionGate userId={user?.uid || user?.id || ''} />
          <InAppNotificationBanner />
        </Suspense>
      </ErrorBoundary>
    </div>
    {renderGlobalExamModals()}
    {renderBootSplash()}
    {renderFullScreenNotificationHost()}
    </>
  );
}

export default App;

