// @ts-nocheck
import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import type { User, SystemSettings } from '../types';
import { ADMIN_EMAIL } from '../constants';
import {
  saveUserToLive,
  auth,
  rtdb,
  getUserByEmail,
  getUserByMobileOrId,
  getUserData,
  getFreshUserData,
  ensureFirebaseAuthSession
} from '../firebase';
import { authFetch, hasValidAppSessionToken, setAppSessionToken } from '../utils/authFetch';
import { ref as dbRef, get as rtdbGet } from 'firebase/database';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithCustomToken,
  sendEmailVerification,
  signOut,
  setPersistence,
  browserLocalPersistence,
  updatePassword
} from 'firebase/auth';
import {
  Lock,
  User as UserIcon,
  Phone,
  Mail,
  ShieldCheck,
  KeyRound,
  Copy,
  Check,
  XCircle,
  HelpCircle,
  Eye,
  EyeOff,
  ShieldQuestion,
  Loader2,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  QrCode,
  Users,
  Camera,
  Upload,
  RefreshCw,
  GraduationCap,
  School,
  ChevronDown,
  ChevronUp,
  X,
  ScanFace,
  ArrowLeft,
  Globe,
  Fingerprint,
  Smartphone,
  Trash2,
  Zap
} from 'lucide-react';
import { LoginGuide } from './LoginGuide';
import { CustomAlert } from './CustomDialogs';
const FaceLoginModal = lazy(() =>
  import('./school/FaceLoginModal').then((m) => ({ default: m.FaceLoginModal }))
);
const NstaAiModalDrawer = lazy(() =>
  import('./school/NstaAiWorkspace').then((m) => ({ default: m.NstaAiModalDrawer }))
);
import { parseLoginQrToken } from '../services/sessionManager';
import { isQrVerificationExpired } from '../utils/qrVerifyUrl';
import { getDemoSchoolDataset } from './school/demoDataStore';
import { INITIAL_STUDENTS } from './school/feeReceiptUtils';
import {
  DEFAULT_SCHOOL_ID,
  saveSchoolUserProfile,
  getStudent,
  getSchool,
  findStudentInSchoolRemote,
  saveUserLinkedStudents,
  getUserLinkedStudents,
  getStudentLinkKey,
  getLocalStudents,
  setLocalStudents,
  getStudentOrAdmissionRecord,
  getSchoolUserProfile,
  dispatchOfficialSchoolWelcomeMessage,
  registerStudentIdCardLinkSlot,
} from '../school-firebase';
const isActiveRosterPerson = (person: any): boolean => {
  if (!person || typeof person !== 'object') return false;
  if (person.isDeleted === true || person.deleted === true || person.active === false) return false;
  const st = String(person.status || '').trim().toLowerCase();
  return !['inactive', 'deleted', 'tc_issued', 'left', 'archived'].includes(st);
};
const deleteFaceDescriptor = (studentId: string, schoolId: string) =>
  import('../utils/faceRecognitionEngine').then((m) => m.deleteFaceDescriptor(studentId, schoolId));
import { useBackHandler } from '../utils/backNavigation';
import {
  isDriverUser,
  isCorruptedDriverStudentRecord,
  looksLikeDriverIdString,
  promoteCorruptedUserToDriverIfApplicable,
  purgeCorruptedDriverEntriesFromLocalCache,
  resolveDriverFromLocalAndCloudStores,
} from '../utils/driverIdentity';
import {
  getPasskeyCapabilities,
  listSavedPasskeyAccounts,
  findSavedPasskeyForAccount,
  findCloudPasskeyForAccount,
  syncPasskeysFromCloud,
  enrollPasskeyForUser,
  authenticateWithPasskey,
  authenticateWithDiscoverableWebAuthn,
  persistRestoredWebAuthnEntry,
  removeSavedPasskeyAccount,
  updateSavedPasskeySnapshot,
  type PasskeySavedAccount
} from '../services/passkeyAuthService';

interface Props {
  onLogin: (user: User) => void;
  logActivity?: (action: string, details: string, user?: User) => void;
  appSettings?: SystemSettings;
  school?: any;
  onOpenAdmission?: () => void;
  onBackToWebsite?: () => void;
  backLabel?: string;
}

type AuthView = 'LOGIN' | 'SIGNUP' | 'RECOVERY' | 'SUCCESS_ID';

const BLOCKED_DOMAINS = [
  'tempmail.com', 'throwawaymail.com', 'mailinator.com', 'yopmail.com',
  '10minutemail.com', 'guerrillamail.com', 'sharklasers.com', 'getairmail.com'
];

const DEFAULT_QUESTIONS = [
  "Aapka favorite subject kaunsa hai?",
  "Aapka favorite sport ya game kya hai?",
  "Aapka favorite teacher kaun hai?",
  "Aapka birth city / gaon kaunsa hai?"
];

const formatOtpCooldown = (totalSec: number): string => {
  const sec = Math.max(0, Math.ceil(totalSec));
  if (sec <= 0) return '';
  if (sec >= 3600) {
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  if (sec >= 60) {
    const mins = Math.floor(sec / 60);
    const remSec = sec % 60;
    return `${mins}m ${String(remSec).padStart(2, '0')}s`;
  }
  return `${sec}s`;
};

const getOtpCooldownStorageKey = (email: string): string => {
  const clean = email.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (Math.imul(hash, 31) + clean.charCodeAt(i)) >>> 0;
  }
  return `nst_otp_cd_${hash.toString(36)}`;
};

const readLocalOtpCooldown = (email: string): { remainingSec: number; sendCount: number } => {
  try {
    const clean = email.trim().toLowerCase();
    if (!clean || !clean.includes('@')) return { remainingSec: 0, sendCount: 0 };
    const raw = localStorage.getItem(getOtpCooldownStorageKey(clean));
    if (!raw) return { remainingSec: 0, sendCount: 0 };
    const parsed = JSON.parse(raw);
    const until = Number(parsed?.until || 0);
    const rem = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    if (rem <= 0) {
      localStorage.removeItem(getOtpCooldownStorageKey(clean));
      return { remainingSec: 0, sendCount: 0 };
    }
    return { remainingSec: rem, sendCount: Number(parsed?.sendCount || 1) };
  } catch {
    return { remainingSec: 0, sendCount: 0 };
  }
};

const saveLocalOtpCooldown = (email: string, seconds: number, sendCount = 1, cooldownUntil?: number): void => {
  try {
    const clean = email.trim().toLowerCase();
    if (!clean || !clean.includes('@') || seconds <= 0) return;
    const until = cooldownUntil && cooldownUntil > Date.now() ? cooldownUntil : Date.now() + seconds * 1000;
    localStorage.setItem(
      getOtpCooldownStorageKey(clean),
      JSON.stringify({ until, sendCount })
    );
  } catch {}
};

// Persistent session
setPersistence(auth, browserLocalPersistence).catch(() => {});

export const Auth: React.FC<Props> = ({ onLogin, logActivity, appSettings, school, onOpenAdmission, onBackToWebsite, backLabel = 'Website' }) => {
  const [view, setView] = useState<AuthView>('LOGIN');
  const [generatedId, setGeneratedId] = useState<string>('');

  const [formData, setFormData] = useState({
    id: '',
    password: '',
    confirmPassword: '',
    name: '',
    mobile: '',
    email: '',
    securityQuestion: DEFAULT_QUESTIONS[0],
    securityAnswer: ''
  });

  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showNstaAiHelp, setShowNstaAiHelp] = useState(false);
  const [alertConfig, setAlertConfig] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' });
  const [pendingLoginUser, setPendingLoginUser] = useState<User | null>(null);

  const [showPassword, setShowPassword] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);

  // Forgot Password (Email + OTP -> New Password) States
  const [recoveryUserObj, setRecoveryUserObj] = useState<any>(null);
  const [recoveryStep, setRecoveryStep] = useState<1 | 2 | 3>(1);
  const [recoveryEmailInput, setRecoveryEmailInput] = useState('');
  const [recoveryNewPassword, setRecoveryNewPassword] = useState('');
  const [recoveryConfirmPassword, setRecoveryConfirmPassword] = useState('');
  const [showRecoveryNewPassword, setShowRecoveryNewPassword] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);

  // Email OTP Auth States (Signup & Forgot Password only)
  const [emailOtpStatus, setEmailOtpStatus] = useState<{ configured: boolean; maskedSender?: string } | null>(null);
  const [otpCooldownSec, setOtpCooldownSec] = useState(0);
  const [otpSendCount, setOtpSendCount] = useState(0);

  const [signupStep, setSignupStep] = useState<1 | 2>(1);
  const [signupOtpChallengeToken, setSignupOtpChallengeToken] = useState('');
  const [signupOtpCode, setSignupOtpCode] = useState('');
  const [signupOtpSentToMasked, setSignupOtpSentToMasked] = useState('');
  const [signupOtpVerifiedEmail, setSignupOtpVerifiedEmail] = useState('');
  const [signupOtpSending, setSignupOtpSending] = useState(false);
  const [signupOtpVerifying, setSignupOtpVerifying] = useState(false);
  const [signupOtpNotice, setSignupOtpNotice] = useState<string | null>(null);

  const [recoveryOtpChallengeToken, setRecoveryOtpChallengeToken] = useState('');
  const [recoveryOtpCode, setRecoveryOtpCode] = useState('');
  const [recoveryOtpSentToMasked, setRecoveryOtpSentToMasked] = useState('');
  const [recoveryResetProofToken, setRecoveryResetProofToken] = useState('');
  const [recoveryOtpSending, setRecoveryOtpSending] = useState(false);
  const [recoveryOtpVerifying, setRecoveryOtpVerifying] = useState(false);

  // Quick Login, Passkey, QR Scanner & Face ID Login States
  const [passkeyCaps] = useState(() => getPasskeyCapabilities());
  const [savedPasskeys, setSavedPasskeys] = useState<PasskeySavedAccount[]>(() => listSavedPasskeyAccounts());
  const [enablePasskeyOnLogin, setEnablePasskeyOnLogin] = useState(false);
  const [showQuickLoginModal, setShowQuickLoginModal] = useState(false);
  const [showPasskeyDrawerInModal, setShowPasskeyDrawerInModal] = useState(false);
  const [showPasskeyEnrollForm, setShowPasskeyEnrollForm] = useState(false);
  const [passkeyLinkId, setPasskeyLinkId] = useState('');
  const [passkeyLinkPassword, setPasskeyLinkPassword] = useState('');
  const [showPasskeyLinkPassword, setShowPasskeyLinkPassword] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeySyncing, setPasskeySyncing] = useState(false);
  const [quickModalError, setQuickModalError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showFaceLoginModal, setShowFaceLoginModal] = useState(false);
  const [pendingQrFactorChallenge, setPendingQrFactorChallenge] = useState<{
    kind: 'STUDENT' | 'TEACHER' | 'DRIVER';
    user: User;
    schoolId: string;
    schoolName?: string;
    maskedPhone?: string;
    expectedPhones: string[];
    expectedDob?: string;
    expectedFallbackId?: string;
    verificationToken?: string;
    qrExpiresAt?: string;
    admissionNo?: string;
  } | null>(null);
  const [qrFactorInput, setQrFactorInput] = useState('');
  const [qrFactorError, setQrFactorError] = useState<string | null>(null);
  const [qrFactorVerifying, setQrFactorVerifying] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const scannerInstanceRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const s = localStorage.getItem('nst_system_settings');
    if (s) {
      try { setSettings(JSON.parse(s)); } catch {}
    }
    const activeSid = getActiveSchoolIdForOtp();
    const statusUrl = activeSid
      ? `/api/auth/email-otp-status?schoolId=${encodeURIComponent(activeSid)}`
      : '/api/auth/email-otp-status';
    fetch(statusUrl)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.configured === 'boolean') {
          setEmailOtpStatus({ configured: data.configured, maskedSender: data.maskedSender || '' });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (otpCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldownSec]);

  useEffect(() => {
    if (!passkeyCaps.supported) return;
    let active = true;
    const syncTimer = window.setTimeout(() => {
      if (!active) return;
      setPasskeySyncing(true);
      syncPasskeysFromCloud(true)
        .then((list) => {
          if (active) setSavedPasskeys(list);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setPasskeySyncing(false);
        });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(syncTimer);
    };
  }, [passkeyCaps.supported]);

  const triggerAuthHaptic = (kind: 'light' | 'success' | 'error' = 'light') => {
    try {
      (window as any).LifeMakerAndroid?.triggerHaptic?.(kind);
    } catch {}
  };

  useEffect(() => {
    if (error) {
      triggerAuthHaptic('error');
    }
  }, [error]);

  useEffect(() => {
    if (showQrModal) {
      const t = setTimeout(() => {
        startScanner();
      }, 250);
      return () => clearTimeout(t);
    } else {
      stopScanner();
    }
  }, [showQrModal, facingMode]);

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  useBackHandler(Boolean(alertConfig.isOpen), () => setAlertConfig((prev) => ({ ...prev, isOpen: false })), 35);
  useBackHandler(showQuickLoginModal, () => setShowQuickLoginModal(false), 32);
  useBackHandler(showQrModal, () => {
    stopScanner();
    setShowQrModal(false);
  }, 30);
  useBackHandler(showFaceLoginModal, () => setShowFaceLoginModal(false), 30);
  useBackHandler(showGuide, () => setShowGuide(false), 20);
  useBackHandler(view !== 'LOGIN', () => {
    setError(null);
    setView('LOGIN');
  }, 10);

  const startScanner = async () => {
    try {
      const el = document.getElementById('auth-qr-reader');
      if (!el) return;

      if (scannerInstanceRef.current) {
        try {
          if (scannerInstanceRef.current.isScanning) {
            await scannerInstanceRef.current.stop();
          }
          await scannerInstanceRef.current.clear();
        } catch {}
      }

      const { Html5Qrcode } = await import('html5-qrcode');
      const instance = new Html5Qrcode('auth-qr-reader');
      scannerInstanceRef.current = instance;

      await instance.start(
        { facingMode: facingMode },
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          handleQrDecoded(decodedText);
        },
        () => {}
      );
      setCameraActive(true);
    } catch (err: any) {
      console.warn('[Auth Scanner] camera init notice:', err);
      setCameraActive(false);
    }
  };

  const stopScanner = async () => {
    if (scannerInstanceRef.current) {
      try {
        if (scannerInstanceRef.current.isScanning) {
          await scannerInstanceRef.current.stop();
        }
        await scannerInstanceRef.current.clear();
      } catch (e) {
      } finally {
        scannerInstanceRef.current = null;
        setCameraActive(false);
      }
    }
  };

  const switchCamera = async () => {
    await stopScanner();
    setFacingMode(prev => (prev === 'environment' ? 'user' : 'environment'));
  };

  // ── HELPER: Resolve student from all available local & demo stores ──
  // STRICT UNIQUE MATCHING ONLY: Match on id, admissionNo, exact name, or full phone.
  const resolveStudent = (queryId: string, schoolId: string = DEFAULT_SCHOOL_ID) => {
    const q = (queryId || '').trim().toLowerCase();
    if (!q) return null;
    const cleanDigits = q.replace(/\D/g, '');

    // 1. Current school local students
    const currentLocals = getLocalStudents(schoolId);
    let match = currentLocals.find(s =>
      (s.id && s.id.toLowerCase() === q) ||
      (s.admissionNo && s.admissionNo.toLowerCase() === q) ||
      (s.name && s.name.trim().toLowerCase() === q) ||
      (cleanDigits.length >= 10 && s.phone && s.phone.replace(/\D/g, '').endsWith(cleanDigits.slice(-10)))
    );
    if (match) return match;

    // 2. Check all localStorage school student pools
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('nst_school_students_')) {
          const val = localStorage.getItem(k);
          if (val) {
            const list: any[] = JSON.parse(val);
            match = list.find(s =>
              (s.id && s.id.toLowerCase() === q) ||
              (s.admissionNo && s.admissionNo.toLowerCase() === q) ||
              (s.name && s.name.trim().toLowerCase() === q) ||
              (cleanDigits.length >= 10 && s.phone && s.phone.replace(/\D/g, '').endsWith(cleanDigits.slice(-10)))
            );
            if (match) return match;
          }
        }
      }
    } catch {}

    // 3. Check demo school dataset & INITIAL_STUDENTS safely
    try {
      const dataset = getDemoSchoolDataset();
      const safeInitial = Array.isArray(INITIAL_STUDENTS) ? INITIAL_STUDENTS : [];
      const demoPool = [...(dataset.students || []), ...safeInitial];
      match = demoPool.find(s =>
        (s.id && s.id.toLowerCase() === q) ||
        (s.admissionNo && s.admissionNo.toLowerCase() === q) ||
        (s.name && s.name.trim().toLowerCase() === q) ||
        (cleanDigits.length >= 10 && s.phone && s.phone.replace(/\D/g, '').endsWith(cleanDigits.slice(-10)))
      );
    } catch {}
    return match || null;
  };

  // ── HELPER: Resolve teacher or staff member across all school faculty stores ──
  const resolveTeacherOrStaff = (rawQuery: string, schoolId?: string): any => {
    if (!rawQuery) return null;
    const q = rawQuery.trim().toLowerCase();
    const cleanDigits = q.replace(/\D/g, '');

    // 1. Check demo school dataset staff & teachers
    try {
      const dataset = getDemoSchoolDataset();
      const staffPool: any[] = [...(dataset.staffEmployees || []), ...(dataset.teachers || [])];
      const match = staffPool.find(st => {
        if (!st) return false;
        const stPhone = (st.phone || '').replace(/\D/g, '');
        return (
          (st.id && st.id.toLowerCase() === q) ||
          (st.employeeId && st.employeeId.toLowerCase() === q) ||
          (st.name && st.name.trim().toLowerCase() === q) ||
          (st.email && st.email.toLowerCase() === q) ||
          (cleanDigits.length >= 10 && stPhone && (stPhone === cleanDigits || stPhone.endsWith(cleanDigits.slice(-10))))
        );
      });
      if (match) return match;
    } catch {}

    // 2. Check localStorage school faculty teachers, accountants, and staff pools
    try {
      let matchedTeacherRec: any = null;
      let matchedAccountantRec: any = null;
      let matchedStaffRec: any = null;

      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        const isTeacherKey = k.startsWith('nst_school_teachers_') || k.startsWith('nst_teachers_');
        const isAccKey = k.startsWith('nst_school_accountants_');
        const isStaffKey = k.startsWith('nst_school_staff_') || k.startsWith('nst_staff_');
        if (!isTeacherKey && !isAccKey && !isStaffKey) continue;

        const val = localStorage.getItem(k);
        if (!val) continue;
        const list: any[] = JSON.parse(val);
        if (!Array.isArray(list)) continue;

        const match = list.find(st => {
          if (!st || st.active === false || st.isDeleted === true) return false;
          const stPhone = (st.phone || '').replace(/\D/g, '');
          return (
            (st.id && st.id.toLowerCase() === q) ||
            (st.employeeId && st.employeeId.toLowerCase() === q) ||
            (st.name && st.name.trim().toLowerCase() === q) ||
            (st.email && st.email.toLowerCase() === q) ||
            (cleanDigits.length >= 10 && stPhone && (stPhone === cleanDigits || stPhone.endsWith(cleanDigits.slice(-10))))
          );
        });
        if (match) {
          if (isTeacherKey && !matchedTeacherRec) matchedTeacherRec = match;
          else if (isAccKey && !matchedAccountantRec) matchedAccountantRec = match;
          else if (isStaffKey && !matchedStaffRec) matchedStaffRec = match;
        }
      }

      if (matchedTeacherRec) {
        return {
          ...matchedTeacherRec,
          _resolvedRole: 'TEACHER',
          _hasAccountantAccess: Boolean(matchedAccountantRec),
        };
      }
      if (matchedAccountantRec) {
        return {
          ...matchedAccountantRec,
          _resolvedRole: 'ACCOUNTANT',
        };
      }
      if (matchedStaffRec) {
        return {
          ...matchedStaffRec,
          _resolvedRole: 'TEACHER',
        };
      }
    } catch {}

    // 3. Fallback for demo teacher (e.g. Anjali Singh / R. K. Verma)
    if (q.includes('anjali') || q.includes('9871234005') || (q.includes('demo_') && !q.includes('std'))) {
      return {
        id: 'staff_anjali_singh',
        name: 'Anjali Singh',
        employeeId: 'DEMO_',
        designation: 'PRT PRIMARY TEACHER',
        department: 'Primary',
        phone: '9871234005',
        schoolId: schoolId || DEFAULT_SCHOOL_ID
      };
    }

    if (q.includes('verma') || q.includes('9811023460') || q === 'emp_tea_1') {
      return {
        id: 'emp_tea_1',
        name: 'Mr. R. K. Verma',
        employeeId: 'TEA-RKVERMA',
        designation: 'Senior Faculty - Mathematics',
        department: 'Academic',
        phone: '9811023460',
        schoolId: schoolId || DEFAULT_SCHOOL_ID
      };
    }

    return null;
  };

  // ── UNIVERSAL QR DECODER (RESILIENT, NON-BLOCKING & 0-PERMISSION FAILURE) ──
  const handleQrDecoded = async (decodedText: string) => {
    const raw = (decodedText || '').trim();
    if (!raw) return;

    setLoading(true);
    setError(null);
    stopScanner();

    try {
      let matchedStudentUser: User | null = null;
      let matchedTeacherUser: User | null = null;
      let matchedDriverUser: any = null;
      let targetSchoolId = DEFAULT_SCHOOL_ID;
      let resolvedStudentRecord: any = null;
      let resolvedSchoolNameForQr = '';
      let resolvedMaskedPhoneHint = '';
      let resolvedExpectedPhones: string[] = [];
      let resolvedExpectedDob = '';
      let resolvedVerificationToken = '';
      let resolvedQrExpiresAt = '';
      let resolvedFallbackCode = '';

      // ── BRANCH 0: Official School Bus Driver ID Card QR ──
      // Format: NSTA-SCHOOL-DRIVER:schoolId:busId:busNumber:route:driverName:driverPhone:schoolCode:schoolName
      if (
        raw.startsWith('NSTA-SCHOOL-DRIVER:') ||
        raw.startsWith('NSTA-DRIVER:') ||
        raw.includes('NSTA-SCHOOL-DRIVER:') ||
        raw.includes('NSTA-DRIVER:')
      ) {
        const token = raw.includes('NSTA-SCHOOL-DRIVER:')
          ? raw.split('NSTA-SCHOOL-DRIVER:')[1]
          : raw.split('NSTA-DRIVER:')[1];
        const cleanToken = token.split('\n')[0].split('\r')[0];
        const parts = cleanToken.split(':').map((p) => {
          try { return decodeURIComponent(p); } catch { return p; }
        });
        const cleanSchoolId = !parts[0] || parts[0] === 'dps_gurgaon_sector45' ? DEFAULT_SCHOOL_ID : parts[0];
        const cleanBusId = parts[1] || `bus_${Date.now()}`;
        const cleanBusNumber = parts[2] || 'School Bus';
        const cleanRoute = parts[3] || 'School Bus Route';
        const cleanDriverName = parts[4] || 'Bus Driver';
        const cleanDriverPhone = parts[5] || '';
        const cleanSchoolCode = parts[6] || '';
        const cleanSchoolName = parts[7] || 'School Bus Fleet';
        const phone10 = cleanDriverPhone.replace(/\D/g, '').slice(-10);

        matchedDriverUser = {
          id: `driver_${cleanBusId}`,
          uid: `driver_${cleanBusId}`,
          displayId: `DRV-${(phone10 || cleanBusId).slice(-5).toUpperCase()}`,
          name: cleanDriverName,
          email: `driver.${phone10 || cleanBusId}@school.internal`,
          mobile: phone10 || cleanDriverPhone,
          role: 'DRIVER',
          schoolId: cleanSchoolId,
          schoolCode: cleanSchoolCode,
          schoolName: cleanSchoolName,
          busId: cleanBusId,
          busNumber: cleanBusNumber,
          busRoute: cleanRoute,
          profileCompleted: true,
          provider: 'qr_driver_id',
          isQrLogin: true,
        };
      }

      // ── BRANCH 1: Official School ID Card QR (Student OR Teacher/Staff) ──
      // Format: NSTA-SCHOOL[-STAFF]:schoolId:id:rollOrEmp:classOrDept:name:admNo:phone:father:mother:blood:dob:address:fee:title:schoolName
      else if (
        raw.startsWith('NSTA-SCHOOL-STAFF:') ||
        raw.startsWith('NSTA-STAFF:') ||
        raw.startsWith('NSTA-SCHOOL:') ||
        raw.includes('NSTA-SCHOOL-STAFF:') ||
        raw.includes('NSTA-STAFF:') ||
        raw.includes('NSTA-SCHOOL:')
      ) {
        const isExplicitStaffPrefix =
          raw.startsWith('NSTA-SCHOOL-STAFF:') ||
          raw.startsWith('NSTA-STAFF:') ||
          raw.includes('NSTA-SCHOOL-STAFF:') ||
          raw.includes('NSTA-STAFF:');

        const token = raw.includes('NSTA-SCHOOL-STAFF:')
          ? raw.split('NSTA-SCHOOL-STAFF:')[1]
          : raw.includes('NSTA-STAFF:')
            ? raw.split('NSTA-STAFF:')[1]
            : raw.includes('NSTA-SCHOOL:')
              ? raw.split('NSTA-SCHOOL:')[1]
              : raw;

        // Strip trailing newline if receipt text follows
        const cleanToken = token.split('\n')[0].split('\r')[0];
        const parts = cleanToken.split(':').map(decodeURIComponent);
        const cleanSchoolId = !parts[0] || parts[0] === 'dps_gurgaon_sector45' ? DEFAULT_SCHOOL_ID : parts[0];
        const cleanEntityId = parts[1] || '';
        const cleanRollOrEmp = parts[2] || '';
        const cleanClassOrDept = parts[3] || '';
        const embeddedName = parts[4] || '';
        const embeddedAdmNo = parts[5] || '';
        const embeddedPhone = parts[6] || '';
        const embeddedFatherName = parts[7] || '';
        const embeddedMotherName = parts[8] || '';
        const embeddedBloodGroup = parts[9] || '';
        const embeddedDob = parts[10] || '';
        const embeddedAddress = parts[11] || '';
        const embeddedMonthlyFee = parts[12] && !isNaN(Number(parts[12])) ? Number(parts[12]) : undefined;
        const embeddedTitle = parts[13] || ''; // className for student, designation for staff
        const embeddedSchoolName = parts[14] || '';
        targetSchoolId = cleanSchoolId;

        // Extract URL verification params if QR came from chrome verify URL
        let urlVt = '';
        let urlExp = '';
        if (raw.startsWith('http://') || raw.startsWith('https://')) {
          try {
            const parsedUrl = new URL(raw);
            urlVt = parsedUrl.searchParams.get('vt') || '';
            urlExp = parsedUrl.searchParams.get('exp') || '';
          } catch {}
        }
        const embeddedVt = (parts[15] || urlVt || '').trim();
        const embeddedExp = (parts[16] || urlExp || '').trim();

        if (embeddedExp && isQrVerificationExpired(embeddedExp)) {
          setError('यह ID Card QR कोड समाप्त (Expired) हो चुका है। कृपया स्कूल कार्यालय से नया डिजिटल ID जारी कराएं।');
          setLoading(false);
          return;
        }

        // Staff / Teacher detection
        const staffKeywords = /teacher|prt|tgt|pgt|staff|faculty|instructor|coordinator|clerk|principal|educator|headmistress|director|librarian/i;
        const isStaffCard =
          isExplicitStaffPrefix ||
          staffKeywords.test(embeddedTitle) ||
          staffKeywords.test(cleanClassOrDept) ||
          cleanEntityId.startsWith('staff_') ||
          cleanEntityId.startsWith('tea_') ||
          cleanRollOrEmp.startsWith('EMP-') ||
          cleanRollOrEmp.startsWith('DEMO_') ||
          cleanRollOrEmp.startsWith('STAFF') ||
          cleanRollOrEmp.startsWith('TEA') ||
          Boolean(resolveTeacherOrStaff(cleanEntityId || cleanRollOrEmp || embeddedName || embeddedPhone, cleanSchoolId));

        if (isStaffCard) {
          const foundStaff = resolveTeacherOrStaff(cleanEntityId || cleanRollOrEmp || embeddedName || embeddedPhone, cleanSchoolId);
          const realTeacherId = cleanEntityId || foundStaff?.id || `staff_${(cleanRollOrEmp || embeddedName || Date.now()).toString().replace(/[^a-zA-Z0-9]/g, '_')}`;
          const realTeacherName = embeddedName || foundStaff?.name || 'Teacher';
          const realEmpId = cleanRollOrEmp || foundStaff?.employeeId || 'EMP-01';
          const realPhone = embeddedPhone || foundStaff?.phone || '';
          const realDesignation = embeddedTitle || foundStaff?.designation || 'Teacher';
          const realDept = cleanClassOrDept || foundStaff?.department || 'Academic';
          const realSchoolName = embeddedSchoolName || foundStaff?.schoolName || 'Registered School Campus';
          const realEmail = foundStaff?.email || `${realTeacherName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'staff'}@school.edu.in`;
          resolvedSchoolNameForQr = realSchoolName;
          if (realPhone) resolvedExpectedPhones.push(realPhone);
          resolvedFallbackCode = realEmpId;

          matchedTeacherUser = {
            id: realTeacherId,
            uid: realTeacherId,
            displayId: realEmpId ? `EMP-${realEmpId}` : `TEA-${realTeacherId.slice(0, 6).toUpperCase()}`,
            name: realTeacherName,
            email: realEmail,
            mobile: realPhone,
            role: 'TEACHER',
            schoolId: cleanSchoolId,
            schoolName: realSchoolName,
            department: realDept,
            designation: realDesignation,
            credits: 500,
            streak: 1,
            totalScore: 0,
            profileCompleted: true,
            subscriptionTier: 'PRO',
            provider: 'qr_teacher_id',
            isQrLogin: true,
            photoURL: foundStaff?.photoUrl || ''
          };
        } else {
          // Try local/dataset resolution first (unique ID -> unique AdmNo -> unique Name)
          let found = (cleanEntityId ? resolveStudent(cleanEntityId, cleanSchoolId) : null) ||
                      (embeddedAdmNo ? resolveStudent(embeddedAdmNo, cleanSchoolId) : null) ||
                      (embeddedName ? resolveStudent(embeddedName, cleanSchoolId) : null);

          // Try remote getStudent without throwing
          if (!found && cleanEntityId) {
            try {
              found = await getStudent(cleanSchoolId, cleanEntityId);
            } catch {}
          }

          // Extra enrichment from remote or admissions if fields were missing from old QR
          if (!found || !found.fatherName || !found.className) {
            try {
              const enriched = await getStudentOrAdmissionRecord(cleanSchoolId, {
                id: cleanEntityId,
                admissionNo: embeddedAdmNo,
                name: embeddedName,
                phone: embeddedPhone
              });
              if (enriched) {
                found = { ...(found || {}), ...enriched };
              }
            } catch {}
          }

          // Check active/revoked status locally before proceeding
          if (found && (found.active === false || found.isDeleted || found.tcIssued || String(found.qrStatus || '').toUpperCase() === 'REVOKED')) {
            setError('यह Student Digital ID स्कूल द्वारा निष्क्रिय या रद्द (Revoked) किया जा चुका है।');
            setLoading(false);
            return;
          }

          // Server-side verification check (non-blocking if offline, strict rejection if EXPIRED/REVOKED/MISMATCH)
          let serverVerifyResp: any = null;
          try {
            const verifyRes = await fetch('/api/qr/verify-id', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                schoolId: cleanSchoolId,
                studentId: cleanEntityId || found?.id || '',
                admissionNo: embeddedAdmNo || found?.admissionNo || '',
                vt: embeddedVt,
                exp: embeddedExp || found?.qrExpiresAt || '',
              }),
            });
            if (verifyRes.ok) {
              serverVerifyResp = await verifyRes.json();
              if (
                serverVerifyResp &&
                serverVerifyResp.verified === false &&
                (serverVerifyResp.status === 'EXPIRED' ||
                  serverVerifyResp.status === 'REVOKED' ||
                  serverVerifyResp.status === 'TOKEN_MISMATCH')
              ) {
                setError(serverVerifyResp.reason || 'ID Card QR सत्यापन विफल रहा (Expired/Revoked)।');
                setLoading(false);
                return;
              }
            }
          } catch {}

          // Scan parts for human-readable class name (e.g. "Class 9", "Nursery", "KG 1")
          // Never check parts[0..2] (schoolId, studentId, rollNo) or phone/fee fields!
          let discoveredClassName = embeddedTitle?.trim() || '';
          if (!discoveredClassName || discoveredClassName.length >= 18 || /^[0-9a-zA-Z]{15,}$/.test(discoveredClassName)) {
            discoveredClassName = '';
            for (let i = 3; i < parts.length; i++) {
              if (i === 4 || i === 5 || i === 6 || i === 7 || i === 8 || i === 9 || i === 10 || i === 11 || i === 12 || i === 14 || i >= 15) continue;
              const p = parts[i]?.trim();
              if (p && (/^Class\s*\d+/i.test(p) || /^(Nursery|LKG|UKG|KG|Play|Prep)/i.test(p) || /^\d+(st|nd|rd|th)(\s*[A-Z])?$/i.test(p))) {
                discoveredClassName = p;
                break;
              }
            }
          }

          // Scan parts for embedded monthly fee if index shifted
          let resolvedFee = embeddedMonthlyFee;
          if (resolvedFee === undefined) {
            for (let i = 0; i < parts.length; i++) {
              if (i >= 15) continue;
              const p = parts[i]?.trim();
              if (p && !isNaN(Number(p)) && Number(p) >= 200 && Number(p) <= 50000 && i !== 2 && i !== 6) {
                resolvedFee = Number(p);
                break;
              }
            }
          }

          const isCrypticClassId = cleanClassOrDept && cleanClassOrDept.length >= 14 && /[A-Z]/.test(cleanClassOrDept) && /[0-9]/.test(cleanClassOrDept);
          const realStudentId = cleanEntityId || found?.id || `stu_${(embeddedAdmNo || embeddedName || Date.now()).toString().replace(/[^a-zA-Z0-9]/g, '_')}`;
          const realName = embeddedName || found?.name || serverVerifyResp?.studentName || (cleanRollOrEmp ? `Student (Roll ${cleanRollOrEmp})` : `Student (${realStudentId.slice(-4)})`);
          const realRollNo = cleanRollOrEmp || found?.rollNo || serverVerifyResp?.rollNo || '01';
          const realAdmissionNo = (embeddedAdmNo && !embeddedAdmNo.startsWith('NSTA-') && !embeddedAdmNo.includes(':'))
            ? embeddedAdmNo
            : (found?.admissionNo || serverVerifyResp?.admissionNo || `ADM-${(cleanEntityId || realStudentId).slice(-6).toUpperCase()}`);
          const realClassName =
            discoveredClassName ||
            found?.className ||
            serverVerifyResp?.className ||
            (!isCrypticClassId && cleanClassOrDept ? cleanClassOrDept.replace(/^cls_/i, '') : '') ||
            'Class 1';
          const realClass = cleanClassOrDept || found?.classGrade || found?.classId || 'cls_1';
          const realPhone = embeddedPhone || found?.phone || found?.whatsappNo || '';
          const realFather = embeddedFatherName || found?.fatherName || '';
          const realMother = embeddedMotherName || found?.motherName || '';
          const realBlood = embeddedBloodGroup || found?.bloodGroup || '';
          const realDob = embeddedDob || found?.dateOfBirth || '';
          const realAddress = embeddedAddress || found?.address || '';
          const realFee = (found?.monthlyFee !== undefined && found.monthlyFee > 0)
            ? found.monthlyFee
            : ((resolvedFee !== undefined && resolvedFee > 0) ? resolvedFee : 0);
          const realSchoolName = embeddedSchoolName || found?.schoolName || serverVerifyResp?.schoolName || 'Registered School Campus';
          const realEmail = found?.email || (realAdmissionNo ? `${realAdmissionNo.toLowerCase().replace(/[^a-z0-9]/g, '')}@student.school.edu.in` : `student_${realStudentId.slice(-6)}@school.edu.in`);

          resolvedStudentRecord = found;
          resolvedSchoolNameForQr = realSchoolName;
          resolvedMaskedPhoneHint = serverVerifyResp?.maskedPhone || '';
          resolvedVerificationToken = embeddedVt || serverVerifyResp?.verificationToken || found?.verificationToken || '';
          resolvedQrExpiresAt = embeddedExp || serverVerifyResp?.qrExpiresAt || found?.qrExpiresAt || '';
          resolvedFallbackCode = realAdmissionNo;
          if (realDob) resolvedExpectedDob = realDob;
          [embeddedPhone, found?.phone, found?.whatsappNo, found?.fatherPhone, found?.motherPhone, found?.emergencyPhone]
            .filter(Boolean)
            .forEach((p) => resolvedExpectedPhones.push(String(p)));

          // Check if an existing account already exists with this student's ID, admission no, or phone
          let existingLinkedUser: any = null;
          try {
            const cachedDirect = localStorage.getItem(`nst_user_profile_${cleanEntityId}`);
            if (cachedDirect) {
              const u = JSON.parse(cachedDirect);
              if (u && (u.id || u.uid)) existingLinkedUser = u;
            }

            if (!existingLinkedUser) {
              for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && (k.startsWith('nst_user_profile_') || k === 'nst_current_user' || k === 'nsta_cached_user')) {
                  try {
                    const u = JSON.parse(localStorage.getItem(k) || '{}');
                    if (u && (u.id || u.uid)) {
                      const matchesSchool = !u.schoolId || u.schoolId === cleanSchoolId;
                      const matchesId = u.id === cleanEntityId || u.uid === cleanEntityId;
                      const matchesAdm = embeddedAdmNo && u.admissionNo && u.admissionNo.toLowerCase() === embeddedAdmNo.toLowerCase();
                      const matchesPhone = embeddedPhone && u.mobile && u.mobile.replace(/\D/g, '').endsWith((embeddedPhone.replace(/\D/g, '')).slice(-10));
                      if ((matchesId || matchesAdm || matchesPhone) && matchesSchool) {
                        existingLinkedUser = u;
                        break;
                      }
                    }
                  } catch {}
                }
              }
            }

            if (!existingLinkedUser && cleanEntityId) {
              const remote = await getFreshUserData(cleanEntityId);
              if (remote) existingLinkedUser = remote;
            }
            if (!existingLinkedUser && embeddedPhone) {
              const remote = await getUserByMobileOrId(embeddedPhone);
              if (remote) existingLinkedUser = remote;
            }
          } catch {}

          if (existingLinkedUser) {
            matchedStudentUser = {
              ...existingLinkedUser,
              studentId: realStudentId,
              schoolId: cleanSchoolId,
              schoolName: realSchoolName || existingLinkedUser.schoolName,
              classLevel: realClassName || existingLinkedUser.classLevel || realClass,
              classId: realClass || existingLinkedUser.classId,
              className: realClassName || existingLinkedUser.className,
              admissionNo: realAdmissionNo || existingLinkedUser.admissionNo,
              rollNo: realRollNo || existingLinkedUser.rollNo,
              fatherName: realFather || existingLinkedUser.fatherName,
              motherName: realMother || existingLinkedUser.motherName,
              bloodGroup: realBlood || existingLinkedUser.bloodGroup,
              dateOfBirth: realDob || existingLinkedUser.dateOfBirth,
              address: realAddress || existingLinkedUser.address,
              monthlyFee: realFee || existingLinkedUser.monthlyFee,
              provider: existingLinkedUser.provider || 'qr_student_id',
              isQrLogin: true,
            };
          } else {
            matchedStudentUser = {
              id: realStudentId,
              uid: realStudentId,
              displayId: realRollNo ? `ROLL-${realRollNo}` : `STU-${realStudentId.slice(0, 6).toUpperCase()}`,
              name: realName,
              email: realEmail,
              mobile: realPhone,
              role: 'STUDENT',
              userType: 'SCHOOL_STUDENT',
              schoolRole: 'STUDENT',
              schoolId: cleanSchoolId,
              schoolName: realSchoolName,
              classLevel: realClassName || realClass,
              classId: realClass,
              className: realClassName,
              stream: 'General',
              credits: 100,
              diamonds: 50,
              streak: 1,
              totalScore: 0,
              profileCompleted: true,
              subscriptionTier: 'PRO',
              provider: 'qr_student_id',
              isQrLogin: true,
              admissionNo: realAdmissionNo,
              rollNo: realRollNo,
              fatherName: realFather,
              motherName: realMother,
              bloodGroup: realBlood,
              dateOfBirth: realDob,
              address: realAddress,
              monthlyFee: realFee,
              photoURL: found?.photoUrl || ''
            };
          }

        // Cache into local students list so school panel finds student immediately
        try {
          const cur = getLocalStudents(cleanSchoolId);
          const studentObj: any = {
            id: realStudentId,
            schoolId: cleanSchoolId,
            sessionId: '2026-27',
            classId: realClass,
            className: realClassName,
            name: realName,
            rollNo: realRollNo,
            admissionNo: realAdmissionNo,
            fatherName: realFather,
            motherName: realMother,
            bloodGroup: realBlood,
            dateOfBirth: realDob,
            address: realAddress,
            phone: realPhone,
            monthlyFee: realFee,
            photoUrl: found?.photoUrl || '',
            active: true,
            createdAt: new Date().toISOString()
          };
          const existingIdx = cur.findIndex(s => s.id === realStudentId || (s.admissionNo && s.admissionNo === realAdmissionNo));
          if (existingIdx !== -1) {
            cur[existingIdx] = { ...cur[existingIdx], ...studentObj };
            setLocalStudents(cleanSchoolId, cur);
          } else {
            setLocalStudents(cleanSchoolId, [studentObj, ...cur]);
          }
        } catch {}
      }
    }

      // ── BRANCH 1.5: Official Admission & Monthly Fee Receipt QR (DPS-RECEIPT) ──
      // Format: DPS-RECEIPT\nReceiptNo: ...\nAdmNo: ...\nStudent: ...\nClass: ...
      else if (raw.startsWith('DPS-RECEIPT') || raw.includes('DPS-RECEIPT') || raw.includes('ReceiptNo:') || raw.includes('AdmNo:') || (raw.includes('Student:') && raw.includes('TotalPaid:'))) {
        const lines = raw.split(/\r?\n/);
        const map: Record<string, string> = {};
        for (const line of lines) {
          const idx = line.indexOf(':');
          if (idx !== -1) {
            const key = line.slice(0, idx).trim().toLowerCase();
            const val = line.slice(idx + 1).trim();
            map[key] = val;
          }
        }
        const admNo = map['admno'] || map['admissionno'] || map['adm no'] || '';
        const studentName = map['student'] || map['studentname'] || map['name'] || '';
        const receiptClass = map['class'] || '10';
        const receiptNo = map['receiptno'] || map['receipt no'] || '';
        const schoolId = map['schoolid'] || targetSchoolId;
        targetSchoolId = schoolId;

        // Try resolution by Admission No (unique) or Student Name
        let found = (admNo ? resolveStudent(admNo, schoolId) : null) ||
                    (studentName ? resolveStudent(studentName, schoolId) : null);

        const realId = found?.id || `stu_${(admNo || studentName || receiptNo || Date.now()).toString().replace(/[^a-zA-Z0-9]/g, '_')}`;
        const realName = studentName || found?.name || 'Student';
        const realAdm = admNo || found?.admissionNo || '';
        const realRoll = found?.rollNo || (realAdm ? realAdm.replace(/\D/g, '').slice(-2) : '01') || '01';
        const realClass = found?.classGrade || found?.classId || receiptClass || '10';
        const realPhone = found?.phone || '';
        const realEmail = found?.email || (realAdm ? `${realAdm.toLowerCase().replace(/[^a-z0-9]/g, '')}@student.school.edu.in` : `student_${realId.slice(-6)}@school.edu.in`);
        if (found?.phone) resolvedExpectedPhones.push(found.phone);
        if (found?.dateOfBirth) resolvedExpectedDob = found.dateOfBirth;
        resolvedFallbackCode = realAdm || receiptNo;

        matchedStudentUser = {
          id: realId,
          uid: realId,
          displayId: realRoll ? `ROLL-${realRoll}` : `STU-${realId.slice(0, 6).toUpperCase()}`,
          name: realName,
          email: realEmail,
          mobile: realPhone,
          role: 'STUDENT',
          userType: 'SCHOOL_STUDENT',
          schoolRole: 'STUDENT',
          schoolId: schoolId,
          classLevel: realClass,
          stream: 'General',
          credits: 100,
          diamonds: 50,
          streak: 1,
          totalScore: 0,
          profileCompleted: true,
          subscriptionTier: 'PRO',
          provider: 'qr_student_id',
          isQrLogin: true,
          monthlyFee: 1800,
          admissionNo: realAdm,
          photoURL: found?.photoUrl || ''
        };
      }

      // ── BRANCH 2: STUDENT pipe format ──
      // Format: STUDENT:Name|ROLL:...|CLASS:...|ADM:...|BLOOD:...
      else if (raw.startsWith('STUDENT:') || (raw.includes('|ROLL:') && raw.includes('|CLASS:')) || raw.includes('|ADM:')) {
        const parts = raw.split('|');
        const map: Record<string, string> = {};
        for (const p of parts) {
          const idx = p.indexOf(':');
          if (idx !== -1) {
            const k = p.slice(0, idx).trim().toUpperCase();
            const v = p.slice(idx + 1).trim();
            map[k] = v;
          }
        }
        const studentName = map['STUDENT'] || map['NAME'] || '';
        const rollNo = map['ROLL'] || '';
        const className = map['CLASS'] || '10';
        const admNo = map['ADM'] || map['ADMISSION'] || '';
        const blood = map['BLOOD'] || '';
        const rawSid = map['SCHOOL'];
        const schoolId = !rawSid || rawSid === 'dps_gurgaon_sector45' ? DEFAULT_SCHOOL_ID : rawSid;
        targetSchoolId = schoolId;

        const found = (admNo ? resolveStudent(admNo, schoolId) : null) || (studentName ? resolveStudent(studentName, schoolId) : null);

        const realId = found?.id || `stu_${(admNo || studentName || rollNo || Date.now()).toString().replace(/[^a-zA-Z0-9]/g, '_')}`;
        const realName = studentName || found?.name || (rollNo ? `Student (Roll ${rollNo})` : 'Student');
        const realRoll = found?.rollNo || rollNo;
        const realClass = found?.classGrade || found?.classId || className;
        const realAdm = found?.admissionNo || admNo || '';
        const realPhone = found?.phone || '';
        const realEmail = found?.email || (realAdm ? `${realAdm.toLowerCase().replace(/[^a-z0-9]/g, '')}@student.school.edu.in` : `student_${realId.slice(-6)}@school.edu.in`);
        if (found?.phone) resolvedExpectedPhones.push(found.phone);
        if (found?.dateOfBirth) resolvedExpectedDob = found.dateOfBirth;
        resolvedFallbackCode = realAdm || realRoll;

        matchedStudentUser = {
          id: realId,
          uid: realId,
          displayId: realRoll ? `ROLL-${realRoll}` : `STU-${realId.slice(0, 6).toUpperCase()}`,
          name: realName,
          email: realEmail,
          mobile: realPhone,
          role: 'STUDENT',
          userType: 'SCHOOL_STUDENT',
          schoolRole: 'STUDENT',
          schoolId: schoolId,
          classLevel: realClass,
          stream: 'General',
          credits: 100,
          diamonds: 50,
          streak: 1,
          totalScore: 0,
          profileCompleted: true,
          subscriptionTier: 'PRO',
          provider: 'qr_student_id',
          isQrLogin: true,
          monthlyFee: 1800,
          admissionNo: realAdm,
          bloodGroup: blood || found?.bloodGroup
        };
      }

      // ── BRANCH 3: Teacher / Staff ID Card QR ──
      else if (
        raw.startsWith('NSTA-SCHOOL-TEACHER:') ||
        raw.startsWith('STAFF:') ||
        raw.startsWith('TEACHER:') ||
        (raw.includes('TEACHER') && (raw.includes(':') || raw.includes('|')))
      ) {
        const parts = raw.split(':');
        const rawSid = parts[1];
        const schoolId = !rawSid || rawSid === 'dps_gurgaon_sector45' ? DEFAULT_SCHOOL_ID : rawSid;
        const teacherId = parts[2] || 'emp_tea_1';
        const teacherName = parts[3] ? decodeURIComponent(parts[3]) : 'Teacher';

        const foundStaff = resolveTeacherOrStaff(teacherId || teacherName || raw, schoolId);
        const realId = foundStaff?.id || teacherId;
        const realName = foundStaff?.name || teacherName;
        if (foundStaff?.phone) resolvedExpectedPhones.push(foundStaff.phone);
        resolvedFallbackCode = foundStaff?.employeeId || realId;
        matchedTeacherUser = {
          id: realId,
          uid: realId,
          displayId: foundStaff?.employeeId ? `EMP-${foundStaff.employeeId}` : `TEA-${realId.slice(0, 5).toUpperCase()}`,
          name: realName,
          email: foundStaff?.email || 'teacher@school.edu.in',
          mobile: foundStaff?.phone || '',
          role: 'TEACHER',
          schoolId: schoolId,
          schoolName: foundStaff?.schoolName || 'Registered School Campus',
          department: foundStaff?.department || 'Academic',
          designation: foundStaff?.designation || 'Teacher',
          credits: 500,
          streak: 12,
          profileCompleted: true,
          provider: 'qr_teacher_id',
          isQrLogin: true,
          photoURL: foundStaff?.photoUrl || ''
        };
      }

      // ── BRANCH 4: URL Format (e.g. from mobile browser scan or portal link) ──
      else if (raw.startsWith('http://') || raw.startsWith('https://')) {
        try {
          const urlObj = new URL(raw);
          const urlDocType = (urlObj.searchParams.get('type') || '').toLowerCase();
          const isDriverLink =
            urlObj.searchParams.get('driverConsole') === '1' ||
            urlObj.searchParams.get('driver') === '1' ||
            urlDocType === 'driver_id';
          const qSchoolRaw = urlObj.searchParams.get('school') || urlObj.searchParams.get('schoolId') || urlObj.searchParams.get('s') || '';
          const qSchool = !qSchoolRaw || qSchoolRaw === 'dps_gurgaon_sector45' ? DEFAULT_SCHOOL_ID : qSchoolRaw;

          if (isDriverLink) {
            const qBusId = urlObj.searchParams.get('busId') || urlObj.searchParams.get('driverId') || `bus_${Date.now()}`;
            const qBusNo = urlObj.searchParams.get('busNumber') || 'School Bus';
            const qRoute = urlObj.searchParams.get('route') || 'School Bus Route';
            const qDriverName = urlObj.searchParams.get('driverName') || 'Bus Driver';
            const qDriverPhone = urlObj.searchParams.get('driverPhone') || '';
            const qSchoolCode = urlObj.searchParams.get('schoolCode') || '';
            const qSchoolName = urlObj.searchParams.get('schoolName') || 'School Bus Fleet';
            const resolvedFromStore = await resolveDriverFromLocalAndCloudStores(
              qDriverPhone || qBusId,
              qSchool
            ).catch(() => null);
            matchedDriverUser = resolvedFromStore
              ? { ...resolvedFromStore, provider: 'qr_driver_id', isQrLogin: true }
              : {
                  id: `driver_${qBusId}`,
                  uid: `driver_${qBusId}`,
                  displayId: `DRV-${qBusId.slice(-5).toUpperCase()}`,
                  name: qDriverName,
                  email: `driver.${qBusId}@school.internal`,
                  mobile: qDriverPhone,
                  role: 'DRIVER',
                  schoolRole: 'DRIVER',
                  schoolId: qSchool,
                  schoolCode: qSchoolCode,
                  schoolName: qSchoolName,
                  busId: qBusId,
                  busNumber: qBusNo,
                  busRoute: qRoute,
                  profileCompleted: true,
                  provider: 'qr_driver_id',
                  isQrLogin: true,
                };
          } else {
            const qStudent = urlObj.searchParams.get('student') || urlObj.searchParams.get('studentId') || urlObj.searchParams.get('u') || urlObj.searchParams.get('uid') || urlObj.searchParams.get('id');
            const qRoll = urlObj.searchParams.get('roll') || urlObj.searchParams.get('rollNo') || urlObj.searchParams.get('r');
            const qName = urlObj.searchParams.get('name') || urlObj.searchParams.get('n');
            const qAdm = urlObj.searchParams.get('adm') || urlObj.searchParams.get('admissionNo');
            const qVt = (urlObj.searchParams.get('t') || urlObj.searchParams.get('vt') || '').trim();
            const qExp = (urlObj.searchParams.get('exp') || '').trim();

            if (qExp && isQrVerificationExpired(qExp)) {
              setError('यह Verification QR लिंक समाप्त (Expired) हो चुका है। नया QR कोड स्कैन करें।');
              setLoading(false);
              return;
            }

            if (qStudent || qRoll || qName || qAdm || qVt) {
              targetSchoolId = qSchool;
              let found: any = resolveStudent(qStudent || qRoll || qAdm || qName || '', qSchool);
              if (!found && qVt) {
                const schoolList = getLocalStudents(qSchool) || [];
                const revokedPrev = schoolList.find(
                  (s: any) => Array.isArray(s.previousVerificationTokens) && s.previousVerificationTokens.includes(qVt)
                );
                if (revokedPrev) {
                  setError('पुराने सत्र का QR कार्ड समाप्त/रद्द (Revoked) हो चुका है। कृपया नया डिजिटल ID कार्ड स्कैन करें।');
                  setLoading(false);
                  return;
                }
                found = schoolList.find((s: any) => s.verificationToken === qVt) || null;
              }

              let serverVerifyResp: any = null;
              if (qVt || qStudent) {
                try {
                  const vRes = await fetch('/api/qr/verify-id', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      schoolId: qSchool,
                      studentId: qStudent || found?.id || '',
                      admissionNo: qAdm || found?.admissionNo || '',
                      t: qVt,
                      vt: qVt,
                      exp: qExp || found?.qrExpiresAt || '',
                    }),
                  });
                  if (vRes.ok) {
                    serverVerifyResp = await vRes.json();
                    if (
                      serverVerifyResp &&
                      serverVerifyResp.verified === false &&
                      (serverVerifyResp.status === 'EXPIRED' ||
                        serverVerifyResp.status === 'REVOKED' ||
                        serverVerifyResp.status === 'TOKEN_MISMATCH')
                    ) {
                      setError(serverVerifyResp.reason || 'ID Card QR सत्यापन विफल रहा (Expired/Revoked)।');
                      setLoading(false);
                      return;
                    }
                  }
                } catch {}
              }

              if (!found && serverVerifyResp?.studentId) {
                found = resolveStudent(serverVerifyResp.studentId, qSchool);
                if (!found) {
                  try {
                    found = await getStudent(qSchool, serverVerifyResp.studentId);
                  } catch {}
                }
              }

              if (found && (found.active === false || found.isDeleted || found.tcIssued || String(found.qrStatus || '').toUpperCase() === 'REVOKED')) {
                setError('यह Student Account निष्क्रिय (Inactive/Revoked) है।');
                setLoading(false);
                return;
              }
              const realId = found?.id || serverVerifyResp?.studentId || qStudent || `stu_${Date.now()}`;
              if (found?.phone) resolvedExpectedPhones.push(found.phone);
              if (found?.whatsappNo) resolvedExpectedPhones.push(found.whatsappNo);
              if (found?.dateOfBirth) resolvedExpectedDob = found.dateOfBirth;
              resolvedStudentRecord = found;
              resolvedSchoolNameForQr = serverVerifyResp?.schoolName || found?.schoolName || '';
              resolvedMaskedPhoneHint = serverVerifyResp?.maskedPhone || '';
              resolvedVerificationToken = qVt || found?.verificationToken || serverVerifyResp?.verificationToken || '';
              resolvedQrExpiresAt = qExp || found?.qrExpiresAt || serverVerifyResp?.qrExpiresAt || '';
              resolvedFallbackCode = found?.admissionNo || qAdm || '';
              matchedStudentUser = {
                id: realId,
                uid: realId,
                displayId: (found?.rollNo || serverVerifyResp?.rollNo || qRoll) ? `ROLL-${found?.rollNo || serverVerifyResp?.rollNo || qRoll}` : `STU-${realId.slice(0, 6).toUpperCase()}`,
                name: found?.name || serverVerifyResp?.studentName || qName || 'Student',
                email: found?.email || `${realId}@student.school.edu.in`,
                mobile: found?.phone || '',
                role: 'STUDENT',
                userType: 'SCHOOL_STUDENT',
                schoolRole: 'STUDENT',
                schoolId: qSchool,
                classLevel: found?.classGrade || found?.classId || '10',
                stream: 'General',
                credits: 100,
                diamonds: 50,
                streak: 1,
                totalScore: 0,
                profileCompleted: true,
                subscriptionTier: 'PRO',
                provider: 'qr_student_id',
                isQrLogin: true,
                admissionNo: found?.admissionNo || qAdm || ''
              };
            }
          }
        } catch {}
      }

      // ── BRANCH 5: JSON payload ──
      else if (raw.startsWith('{') && raw.endsWith('}')) {
        try {
          const parsed = JSON.parse(raw);
          if (
            parsed.type === 'DRIVER_ID' ||
            parsed.role === 'DRIVER' ||
            parsed.busId ||
            /^(drv|driver)[-_]/i.test(String(parsed.id || parsed.driverId || ''))
          ) {
            const cleanBusId = parsed.busId || `bus_${Date.now()}`;
            matchedDriverUser = {
              id: `driver_${cleanBusId}`,
              uid: `driver_${cleanBusId}`,
              displayId: `DRV-${cleanBusId.slice(-5).toUpperCase()}`,
              name: parsed.driverName || parsed.name || 'Bus Driver',
              email: `driver.${cleanBusId}@school.internal`,
              mobile: parsed.driverPhone || parsed.mobile || parsed.phone || '',
              role: 'DRIVER',
              schoolId: parsed.schoolId && parsed.schoolId !== 'dps_gurgaon_sector45' ? parsed.schoolId : DEFAULT_SCHOOL_ID,
              schoolCode: parsed.schoolCode || '',
              schoolName: parsed.schoolName || 'School Bus Fleet',
              busId: cleanBusId,
              busNumber: parsed.busNumber || parsed.vehicleNumber || 'School Bus',
              busRoute: parsed.route || 'School Bus Route',
              profileCompleted: true,
              provider: 'qr_driver_id',
              isQrLogin: true,
            };
          } else if (parsed.type === 'STUDENT_ID' || parsed.studentId || parsed.studentName || parsed.name) {
            const cleanId = parsed.studentId || parsed.id || `stu_${Date.now()}`;
            if (parsed.exp && isQrVerificationExpired(String(parsed.exp))) {
              setError('यह Student QR कोड समाप्त (Expired) हो चुका है।');
              setLoading(false);
              return;
            }
            if (parsed.mobile || parsed.phone) resolvedExpectedPhones.push(String(parsed.mobile || parsed.phone));
            if (parsed.dob || parsed.dateOfBirth) resolvedExpectedDob = String(parsed.dob || parsed.dateOfBirth);
            resolvedFallbackCode = parsed.admissionNo || '';
            matchedStudentUser = {
              id: cleanId,
              uid: cleanId,
              displayId: parsed.rollNo ? `ROLL-${parsed.rollNo}` : 'NSTA-STUDENT',
              name: parsed.name || parsed.studentName || 'Student',
              email: parsed.email || `${cleanId}@student.school.edu.in`,
              mobile: parsed.mobile || parsed.phone || '',
              role: 'STUDENT',
              userType: 'SCHOOL_STUDENT',
              schoolRole: 'STUDENT',
              schoolId: parsed.schoolId && parsed.schoolId !== 'dps_gurgaon_sector45' ? parsed.schoolId : DEFAULT_SCHOOL_ID,
              classLevel: parsed.classGrade || parsed.classId || '10',
              credits: 100,
              streak: 1,
              profileCompleted: true,
              provider: 'qr_student_id',
              isQrLogin: true,
              admissionNo: parsed.admissionNo || ''
            };
          } else if (parsed.type === 'TEACHER_ID' || parsed.teacherId || parsed.role === 'TEACHER') {
            const cleanId = parsed.teacherId || `tea_${Date.now()}`;
            if (parsed.phone || parsed.mobile) resolvedExpectedPhones.push(String(parsed.phone || parsed.mobile));
            resolvedFallbackCode = cleanId;
            matchedTeacherUser = {
              id: cleanId,
              uid: cleanId,
              displayId: 'NSTA-TEACHER',
              name: parsed.name || 'Teacher',
              email: parsed.email || 'teacher@school.edu.in',
              mobile: parsed.phone || parsed.mobile || '',
              role: 'TEACHER',
              schoolId: parsed.schoolId && parsed.schoolId !== 'dps_gurgaon_sector45' ? parsed.schoolId : DEFAULT_SCHOOL_ID,
              credits: 200,
              profileCompleted: true,
              provider: 'qr_teacher_id',
              isQrLogin: true
            };
          }
        } catch {}
      }

      // ── BRANCH 6: Standard NSTA Session QR (Cross-device dynamic login with strict expiry + server replay check) ──
      if (!matchedDriverUser && !matchedStudentUser && !matchedTeacherUser) {
        const loginPayload = parseLoginQrToken(raw);
        if (loginPayload && loginPayload.uid) {
          if (loginPayload.isExpired) {
            setError('यह Login QR समाप्त (Expired) हो चुका है या असुरक्षित है। कृपया नया डायनामिक QR कोड जनरेट करें।');
            setLoading(false);
            return;
          }

          // Server-side validation (checks TTL, expiry window, and single-use nonce anti-replay)
          let qrCustomToken = '';
          try {
            const valRes = await fetch('/api/qr/login-validate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                uid: loginPayload.uid,
                ts: loginPayload.ts,
                exp: loginPayload.exp,
                nonce: loginPayload.nonce || '',
              }),
            });
            const valData = await valRes.json().catch(() => null);
            if (!valRes.ok || (valData && valData.valid === false)) {
              setError(valData?.reason || 'Login QR अमान्य या पहले ही उपयोग किया जा चुका है। नया QR कोड जनरेट करें।');
              setLoading(false);
              return;
            }
            if (valData?.appSessionToken) {
              setAppSessionToken(String(valData.appSessionToken));
            }
            if (valData?.firebaseCustomToken) {
              qrCustomToken = String(valData.firebaseCustomToken);
            }
          } catch {
            setError('QR सत्यापन सर्वर से संपर्क नहीं हो सका। कृपया इंटरनेट जांचें।');
            setLoading(false);
            return;
          }

          if (qrCustomToken) {
            await signInWithCustomToken(auth, qrCustomToken).catch(() => {});
          }

          let fresh = await getFreshUserData(loginPayload.uid);
          if (!fresh) fresh = await getUserData(loginPayload.uid);

          if (!fresh) {
            setError('यह खाता रिकॉर्ड में नहीं मिला। कृपया पुनः लॉगिन करें।');
            setLoading(false);
            return;
          }

          completeQrLogin(fresh);
          return;
        }
      }

      // ── BRANCH 7: Match by Admission number, Roll number or Name directly ──
      if (!matchedDriverUser && !matchedStudentUser && !matchedTeacherUser) {
        const found = resolveStudent(raw, DEFAULT_SCHOOL_ID);
        if (found) {
          matchedStudentUser = {
            id: found.id,
            uid: found.id,
            displayId: `ROLL-${found.rollNo}`,
            name: found.name,
            email: found.email || `${found.admissionNo.toLowerCase().replace(/[^a-z0-9]/g, '')}@student.lifemaker.edu.in`,
            mobile: found.phone || '',
            role: 'STUDENT',
            userType: 'SCHOOL_STUDENT',
            schoolRole: 'STUDENT',
            schoolId: found.schoolId && found.schoolId !== 'dps_gurgaon_sector45' ? found.schoolId : DEFAULT_SCHOOL_ID,
            classLevel: found.classGrade || found.classId || '10',
            credits: 100,
            streak: 1,
            profileCompleted: true,
            provider: 'qr_student_id',
            isQrLogin: true,
            monthlyFee: 350,
            admissionNo: found.admissionNo
          };
        }
      }

      // ── REQUIRE SECOND-FACTOR / DEVICE VERIFICATION FOR STATIC ID CARD QR LOGINS ──
      const maskPhoneForHint = (p?: string) => {
        const digits = String(p || '').replace(/\D/g, '');
        if (digits.length < 4) return '';
        return `${'*'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
      };

      if (matchedDriverUser) {
        if (matchedDriverUser.mobile) resolvedExpectedPhones.push(matchedDriverUser.mobile);
        const uniquePhones = Array.from(new Set(resolvedExpectedPhones.map((p) => String(p).replace(/\D/g, '')).filter((p) => p.length >= 4)));
        setPendingQrFactorChallenge({
          kind: 'DRIVER',
          user: matchedDriverUser,
          schoolId: matchedDriverUser.schoolId || targetSchoolId,
          schoolName: matchedDriverUser.schoolName || resolvedSchoolNameForQr,
          maskedPhone: resolvedMaskedPhoneHint || maskPhoneForHint(uniquePhones[0]),
          expectedPhones: uniquePhones,
          expectedFallbackId: matchedDriverUser.busNumber || matchedDriverUser.busId || '',
        });
        setQrFactorInput('');
        setQrFactorError(null);
        setShowQrModal(true);
        setLoading(false);
        return;
      }

      if (matchedStudentUser) {
        if (matchedStudentUser.mobile) resolvedExpectedPhones.push(matchedStudentUser.mobile);
        if (matchedStudentUser.dateOfBirth && !resolvedExpectedDob) resolvedExpectedDob = String(matchedStudentUser.dateOfBirth);
        const uniquePhones = Array.from(new Set(resolvedExpectedPhones.map((p) => String(p).replace(/\D/g, '')).filter((p) => p.length >= 4)));
        setPendingQrFactorChallenge({
          kind: 'STUDENT',
          user: matchedStudentUser,
          schoolId: matchedStudentUser.schoolId || targetSchoolId,
          schoolName: resolvedSchoolNameForQr || matchedStudentUser.schoolName || '',
          maskedPhone: resolvedMaskedPhoneHint || maskPhoneForHint(uniquePhones[0]),
          expectedPhones: uniquePhones,
          expectedDob: resolvedExpectedDob,
          expectedFallbackId: resolvedFallbackCode || matchedStudentUser.admissionNo || '',
          verificationToken: resolvedVerificationToken,
          qrExpiresAt: resolvedQrExpiresAt,
          admissionNo: matchedStudentUser.admissionNo || '',
        });
        setQrFactorInput('');
        setQrFactorError(null);
        setShowQrModal(true);
        setLoading(false);
        return;
      }

      if (matchedTeacherUser) {
        if (matchedTeacherUser.mobile) resolvedExpectedPhones.push(matchedTeacherUser.mobile);
        const uniquePhones = Array.from(new Set(resolvedExpectedPhones.map((p) => String(p).replace(/\D/g, '')).filter((p) => p.length >= 4)));
        setPendingQrFactorChallenge({
          kind: 'TEACHER',
          user: matchedTeacherUser,
          schoolId: matchedTeacherUser.schoolId || targetSchoolId,
          schoolName: matchedTeacherUser.schoolName || resolvedSchoolNameForQr,
          maskedPhone: resolvedMaskedPhoneHint || maskPhoneForHint(uniquePhones[0]),
          expectedPhones: uniquePhones,
          expectedFallbackId: resolvedFallbackCode || matchedTeacherUser.displayId || '',
        });
        setQrFactorInput('');
        setQrFactorError(null);
        setShowQrModal(true);
        setLoading(false);
        return;
      }

      // No match found
      setError(`QR Code recognize nahi hua (${raw.slice(0, 30)}...). Kripya Student ID Card ka QR code scan karein.`);
      setLoading(false);
      startScanner();
    } catch (e: any) {
      console.warn('[QR Scan Decode Error]:', e);
      setError('QR Scan decode notice: ' + (e?.message || 'Check card and scan again'));
      setLoading(false);
      startScanner();
    }
  };

  // ── COMPLETE STATIC ID QR LOGIN AFTER 2ND-FACTOR / DEVICE VERIFICATION ──
  const handleVerifyQrSecondFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingQrFactorChallenge) return;
    const rawVal = qrFactorInput.trim();
    if (!rawVal) {
      setQrFactorError('कृपया पंजीकृत मोबाइल नंबर (या अंतिम 4 अंक) / जन्मतिथि दर्ज करें।');
      return;
    }
    setQrFactorVerifying(true);
    setQrFactorError(null);

    try {
      const ch = pendingQrFactorChallenge;
      const enteredDigits = rawVal.replace(/\D/g, '');
      const normalizeDob = (v?: string) => {
        const s = String(v || '').trim();
        if (!s) return '';
        const parts = s.split(/[-/]/).map((p) => p.trim());
        if (parts.length === 3) {
          if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
          if (parts[2].length === 4) return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
        return s.replace(/\D/g, '');
      };

      let verifiedOk = false;

      if (ch.kind === 'STUDENT') {
        let serverNetworkFailure = false;
        try {
          const res = await fetch('/api/qr/verify-second-factor', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              schoolId: ch.schoolId,
              studentId: ch.user.id,
              factorValue: rawVal,
              deviceId: localStorage.getItem('nst_device_id') || navigator.userAgent.slice(0, 48),
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data.verified === true) {
            if (data.appSessionToken) {
              setAppSessionToken(String(data.appSessionToken));
            }
            if (data.firebaseCustomToken) {
              await signInWithCustomToken(auth, data.firebaseCustomToken).catch(() => {});
            }
            verifiedOk = true;
          } else if (res.status >= 500) {
            serverNetworkFailure = true;
          } else {
            setQrFactorError(data?.reason || 'मोबाइल नंबर या जन्मतिथि रिकॉर्ड से मेल नहीं खाती।');
            setQrFactorVerifying(false);
            return;
          }
        } catch {
          serverNetworkFailure = true;
        }

        if (!verifiedOk && serverNetworkFailure) {
          const phoneHit =
            enteredDigits.length >= 10 &&
            ch.expectedPhones.some((p) => p.slice(-10) === enteredDigits.slice(-10));
          const dobHit = Boolean(ch.expectedDob && normalizeDob(rawVal) && normalizeDob(rawVal) === normalizeDob(ch.expectedDob));
          verifiedOk = phoneHit || dobHit;
        }
      } else {
        const phoneHit =
          enteredDigits.length >= 10 &&
          ch.expectedPhones.some((p) => p.slice(-10) === enteredDigits.slice(-10));
        verifiedOk = phoneHit;
      }

      if (!verifiedOk) {
        setQrFactorError('सत्यापन विफल: कृपया पूरा 10-अंकों का पंजीकृत मोबाइल नंबर या सही जन्मतिथि दर्ज करें।');
        setQrFactorVerifying(false);
        return;
      }

      const verifiedUser = ch.user;
      setPendingQrFactorChallenge(null);
      setShowQrModal(false);

      if (ch.kind === 'DRIVER') {
        try {
          const sid = ch.schoolId;
          const fitKey = `bus_fitness_${sid}`;
          const existingFit = JSON.parse(localStorage.getItem(fitKey) || '[]');
          if (Array.isArray(existingFit) && !existingFit.some((b: any) => b.id === (verifiedUser as any).busId)) {
            localStorage.setItem(
              fitKey,
              JSON.stringify([
                {
                  id: (verifiedUser as any).busId,
                  schoolId: sid,
                  vehicleNumber: (verifiedUser as any).busNumber,
                  route: (verifiedUser as any).busRoute,
                  driverName: verifiedUser.name,
                  driverPhone: verifiedUser.mobile,
                },
                ...existingFit,
              ])
            );
          }
          localStorage.setItem('nst_current_user', JSON.stringify(verifiedUser));
          localStorage.setItem('nsta_cached_user', JSON.stringify(verifiedUser));
          localStorage.setItem('nst_app_view_mode', 'DRIVER');
          if (sid) localStorage.setItem('nst_active_school_id', sid);
        } catch {}
        await establishVerifiedPortalSession({
          mode: 'qr_staff',
          kind: 'DRIVER',
          schoolId: ch.schoolId,
          targetId: (verifiedUser as any).driverId || (verifiedUser as any).busId || verifiedUser.id,
          factorValue: rawVal,
        });
        triggerLoginSuccess(verifiedUser);
        return;
      }

      if (ch.kind === 'TEACHER') {
        localStorage.setItem('nst_current_user', JSON.stringify(verifiedUser));
        localStorage.setItem('nsta_cached_user', JSON.stringify(verifiedUser));
        localStorage.setItem(
          `nst_school_user_${verifiedUser.id}`,
          JSON.stringify({
            uid: verifiedUser.id,
            schoolId: ch.schoolId,
            role: 'TEACHER',
            name: verifiedUser.name,
            email: verifiedUser.email,
            teacherRef: verifiedUser.id,
          })
        );
        await establishVerifiedPortalSession({
          mode: 'qr_staff',
          kind: 'TEACHER',
          schoolId: ch.schoolId,
          targetId: verifiedUser.id,
          factorValue: rawVal,
        });
        triggerLoginSuccess(verifiedUser);
        saveUserToLive(verifiedUser).catch(() => {});
        saveSchoolUserProfile({
          uid: verifiedUser.id,
          schoolId: ch.schoolId,
          role: 'TEACHER',
          name: verifiedUser.name,
          email: verifiedUser.email,
          teacherRef: verifiedUser.id,
        }).catch(() => {});
        return;
      }

      // Execute Student Login after 2nd factor passes
      localStorage.setItem('nst_current_user', JSON.stringify(verifiedUser));
      localStorage.setItem('nsta_cached_user', JSON.stringify(verifiedUser));
      localStorage.setItem(`nst_user_profile_${verifiedUser.id}`, JSON.stringify(verifiedUser));
      localStorage.setItem(
        `nst_school_user_${verifiedUser.id}`,
        JSON.stringify({
          uid: verifiedUser.id,
          schoolId: ch.schoolId,
          role: 'SCHOOL_STUDENT',
          name: verifiedUser.name,
          email: verifiedUser.email,
          studentRef: verifiedUser.id,
          classId: verifiedUser.classLevel,
          sessionId: '2026-27',
        })
      );

      try {
        const sid = ch.schoolId;
        const targetStudentId = (verifiedUser as any).studentId || verifiedUser.id;
        const studentEntry = {
          type: 'STUDENT',
          id: targetStudentId,
          schoolId: sid,
          schoolName: ch.schoolName || (verifiedUser as any).schoolName || '',
          name: verifiedUser.name,
          rollNo: (verifiedUser.displayId || '').replace('ROLL-', '') || '01',
          admissionNo: verifiedUser.admissionNo || '',
          phone: verifiedUser.mobile || '',
          classId: verifiedUser.classLevel || 'cls_1',
          monthlyFee: (verifiedUser as any).monthlyFee || 0,
          verificationToken: ch.verificationToken,
          qrExpiresAt: ch.qrExpiresAt,
          active: true,
          createdAt: new Date().toISOString(),
          linkedAt: new Date().toISOString(),
        };
        const curPool = getLocalStudents(sid);
        setLocalStudents(sid, [
          studentEntry,
          ...curPool.filter((s) => s.id !== targetStudentId && (!verifiedUser.admissionNo || s.admissionNo !== verifiedUser.admissionNo)),
        ]);

        // Enforce permanent ID card linking + Lite(1) / Elite(2) / Ultra(4) slot limits & auto-unlink oldest holder
        await registerStudentIdCardLinkSlot({
          schoolId: sid,
          studentId: targetStudentId,
          studentName: verifiedUser.name,
          uid: verifiedUser.id,
          holderLabel: verifiedUser.email || verifiedUser.name,
        }).catch(() => {});

        const existingLinks =
          verifiedUser.id !== targetStudentId
            ? await getUserLinkedStudents(verifiedUser.id).catch(() => null)
            : null;
        const mergedStudents = Array.isArray(existingLinks?.students)
          ? [
              studentEntry,
              ...existingLinks!.students.filter(
                (s: any) => !(s?.id === targetStudentId && (s?.schoolId || sid) === sid)
              ),
            ]
          : [studentEntry];

        const activeKey = getStudentLinkKey(studentEntry, sid);
        localStorage.setItem('nst_linked_students', JSON.stringify(mergedStudents));
        localStorage.setItem(
          `nst_user_linked_students_${verifiedUser.id}`,
          JSON.stringify({ students: mergedStudents, activeStudentKey: activeKey, activeStudentId: studentEntry.id })
        );
        void saveUserLinkedStudents(verifiedUser.id, mergedStudents, activeKey);
      } catch {}

      triggerLoginSuccess(verifiedUser);
      try {
        void dispatchOfficialSchoolWelcomeMessage(verifiedUser, {
          force: false,
          triggerPopup: true,
          schoolName: ch.schoolName || undefined,
        });
        localStorage.setItem(`nst_show_welcome_popup_${verifiedUser.id}`, 'true');
      } catch {}

      saveUserToLive(verifiedUser).catch(() => {});
      saveSchoolUserProfile({
        uid: verifiedUser.id,
        schoolId: ch.schoolId,
        role: 'SCHOOL_STUDENT',
        name: verifiedUser.name,
        email: verifiedUser.email,
        studentRef: verifiedUser.id,
        classId: verifiedUser.classLevel,
        sessionId: '2026-27',
      }).catch(() => {});
    } catch (err: any) {
      setQrFactorError(err?.message || 'Verification failed. Please retry.');
    } finally {
      setQrFactorVerifying(false);
    }
  };

  // Image Upload Scan via jsQR
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setError('Canvas context initialize nahi ho paya.');
          setLoading(false);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, img.width, img.height);
        const jsQR = (await import('jsqr')).default;
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code && code.data) {
          handleQrDecoded(code.data);
        } else {
          setError('Is photo me koi QR code nahi mila. Kripya saaf photo upload karein.');
          setLoading(false);
        }
      };
      img.onerror = () => {
        setError('Photo load karne me problem aayi.');
        setLoading(false);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const isSuperAdminEmailClean = (emailStr?: string | null): boolean => {
    if (!emailStr) return false;
    return emailStr.trim().toLowerCase() === 'nadimanwar794@gmail.com';
  };

  const isSchoolAdminEmailClean = (_emailOrId?: string | null): boolean => {
    return false;
  };

  const completeQrLogin = (targetUser: User) => {
    saveUserToLive(targetUser, { immediate: true });
    localStorage.setItem('nst_current_user', JSON.stringify(targetUser));
    localStorage.setItem('nst_last_user_id', targetUser.id || targetUser.uid);
    localStorage.removeItem('nst_logged_out');
    if ((targetUser as any)?.studentId && targetUser?.schoolId) {
      void registerStudentIdCardLinkSlot({
        schoolId: targetUser.schoolId,
        studentId: (targetUser as any).studentId,
        studentName: targetUser.name,
        uid: targetUser.id || targetUser.uid,
        holderLabel: targetUser.email || targetUser.name,
      }).catch(() => {});
    }
    triggerLoginSuccess(targetUser);
  };

  const establishVerifiedPortalSession = async (payload: Record<string, any>): Promise<boolean> => {
    try {
      const mode = String(payload?.mode || '').trim().toLowerCase();
      const res = await authFetch(
        '/api/auth/portal-session',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        { allowAnonymous: false }
      );
      if (!res.ok) return false;
      const data = await res.json().catch(() => null);
      if (!data?.ok) return false;
      if (data.appSessionToken) {
        setAppSessionToken(String(data.appSessionToken));
      }
      const curEmail = String(auth?.currentUser?.email || '').trim().toLowerCase();
      if (data.firebaseCustomToken && curEmail !== ADMIN_EMAIL.toLowerCase() && mode !== 'claim_refresh') {
        await signInWithCustomToken(auth, String(data.firebaseCustomToken)).catch(() => {});
      } else if (
        data.firebaseCustomToken &&
        curEmail !== ADMIN_EMAIL.toLowerCase() &&
        (!auth?.currentUser || auth.currentUser.isAnonymous)
      ) {
        await signInWithCustomToken(auth, String(data.firebaseCustomToken)).catch(() => {});
      }
      return Boolean(data.appSessionToken || data.firebaseCustomToken);
    } catch {
      return false;
    }
  };

  const triggerLoginSuccess = (rawUserToLogin: User) => {
    const promotedDriver = promoteCorruptedUserToDriverIfApplicable(rawUserToLogin);
    const userToLogin: any = promotedDriver || rawUserToLogin;
    if (promotedDriver) {
      purgeCorruptedDriverEntriesFromLocalCache(userToLogin.id || userToLogin.uid);
    }

    try {
      const prevRaw = localStorage.getItem('nst_current_user');
      if (prevRaw) {
        const prev = JSON.parse(prevRaw);
        const prevEmail = String(prev?.email || '').trim().toLowerCase();
        const nextEmail = String(userToLogin?.email || '').trim().toLowerCase();
        const prevId = String(prev?.uid || prev?.id || '').trim();
        const nextId = String(userToLogin?.uid || userToLogin?.id || '').trim();
        if ((prevEmail && nextEmail && prevEmail !== nextEmail) || (prevId && nextId && prevId !== nextId)) {
          [
            'nsta_cached_user',
            'nst_user_profile',
            'nst_school_user_profile',
            'nst_linked_school_info',
            'nst_linked_students',
            'nst_active_student',
            'nst_cached_student',
            'nst_active_teacher_id',
            'nst_school_admin_active_tab',
            'nst_active_school_id',
          ].forEach((k) => localStorage.removeItem(k));
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && k.startsWith('nst_school_user_')) {
              localStorage.removeItem(k);
            }
          }
        }
      }
    } catch {}

    setLoading(false);
    localStorage.setItem('nst_current_user', JSON.stringify(userToLogin));
    localStorage.removeItem('nst_logged_out');
    try {
      updateSavedPasskeySnapshot(userToLogin as Record<string, any>);
      setSavedPasskeys(listSavedPasskeyAccounts());
    } catch {}
    ensureFirebaseAuthSession().catch(() => {});
    
    // Direct School Routing: Ensure school accounts open directly in SCHOOL_ERP (and Drivers in DRIVER)
    const isSchoolAdmin = !isDriverUser(userToLogin) && Boolean(
      userToLogin?.role === 'SCHOOL_ADMIN' ||
      userToLogin?.role === 'PRINCIPAL' ||
      userToLogin?.role === 'SCHOOLADMIN' ||
      userToLogin?.role === 'SCHOOL_SUB_ADMIN' ||
      userToLogin?.userType === 'SCHOOL_ADMIN' ||
      userToLogin?.schoolRole === 'ADMIN' ||
      userToLogin?.schoolRole === 'SCHOOL_ADMIN' ||
      (userToLogin?.email && isSchoolAdminEmailClean(userToLogin.email))
    );

    const rawRoleUpper = (userToLogin?.role || '').toString().trim().toUpperCase();
    const isSchoolAccount = !isDriverUser(userToLogin) && Boolean(
      isSchoolAdmin ||
      userToLogin?.userType === 'SCHOOL_STUDENT' ||
      rawRoleUpper === 'SCHOOL_STUDENT' ||
      userToLogin?.schoolRole ||
      userToLogin?.admissionNo ||
      userToLogin?.studentId ||
      userToLogin?.teacherId ||
      (userToLogin?.email && (userToLogin.email.toLowerCase().endsWith('.edu.in') || userToLogin.email.toLowerCase().includes('@student.'))) ||
      rawRoleUpper === 'TEACHER' ||
      rawRoleUpper === 'ACCOUNTANT' ||
      (Boolean(userToLogin?.schoolId) && String(userToLogin.schoolId).trim() !== '' && rawRoleUpper !== 'SUPERADMIN' && rawRoleUpper !== 'ADMIN')
    );

    if (userToLogin?.role === 'DRIVER' || isDriverUser(userToLogin)) {
      userToLogin.role = 'DRIVER';
      try {
        localStorage.setItem('nst_app_view_mode', 'DRIVER');
        if (userToLogin.schoolId) {
          localStorage.setItem('nst_active_school_id', userToLogin.schoolId);
        }
      } catch {}
    } else if (isSchoolAdmin) {
      try {
        localStorage.setItem('nst_app_view_mode', 'SCHOOL_ERP');
        const rawSid = userToLogin.schoolId || localStorage.getItem('nst_active_school_id') || '';
        const schId = !rawSid || rawSid === 'dps_gurgaon_sector45' ? DEFAULT_SCHOOL_ID : rawSid;
        localStorage.setItem('nst_active_school_id', schId);
        localStorage.setItem('nst_school_admin_active_tab', 'home');
      } catch {}
    } else if (isSchoolAccount) {
      try {
        localStorage.setItem('nst_app_view_mode', 'SCHOOL_ERP');
        if (userToLogin.schoolId) {
          localStorage.setItem('nst_active_school_id', userToLogin.schoolId);
        }
      } catch {}
    } else {
      try {
        localStorage.setItem('nst_app_view_mode', 'STUDENT');
      } catch {}
    }

    if (logActivity) logActivity('LOGIN', `Logged in as: ${userToLogin.name}`, userToLogin);
    try {
      window.dispatchEvent(new CustomEvent('user-signed-up-prompt-notifications'));
    } catch {}
    onLogin(userToLogin);
  };

  // ── ON-DEVICE AI FACE ID LOGIN HANDLER (BINA QR & BINA PASSWORD) ──
  const handleFaceLoginSuccess = async (matched: any) => {
    setShowFaceLoginModal(false);
    setLoading(true);
    setError(null);

    try {
      const studentId = matched?.studentId || matched?.id;
      const targetSchoolId = matched?.schoolId || localStorage.getItem('nst_active_school_id') || '';
      const cleanSchoolId = targetSchoolId;

      if (!studentId || !cleanSchoolId) {
        setError("Face ID से स्कूल/छात्र की पहचान पूरी नहीं हो सकी। कृपया अपना स्कूल चुनकर पुनः प्रयास करें।");
        return;
      }

      // 1. Verify against authoritative cloud record first so deleted/inactive students cannot log in
      const [remoteStudent, localOrDbStudent, schoolRecord] = await Promise.all([
        findStudentInSchoolRemote(cleanSchoolId, studentId, matched.admissionNo).catch(() => null),
        getStudent(cleanSchoolId, studentId).catch(() => null),
        getSchool(cleanSchoolId).catch(() => null),
      ]);

      const authoritativeRecord = remoteStudent || localOrDbStudent;
      if (remoteStudent && !isActiveRosterPerson(remoteStudent)) {
        void deleteFaceDescriptor(studentId, cleanSchoolId).catch(() => {});
        setError("यह छात्र रिकॉर्ड स्कूल से हटाया जा चुका है या निष्क्रिय है। कृपया स्कूल एडमिन से संपर्क करें।");
        return;
      }

      let matchedStudent: any = authoritativeRecord;
      if (!matchedStudent) {
        matchedStudent = await getStudentOrAdmissionRecord(cleanSchoolId, {
          id: studentId,
          admissionNo: matched.admissionNo,
          name: matched.name,
        }).catch(() => null);
      }
      if (!matchedStudent) {
        const pool = getLocalStudents(cleanSchoolId);
        matchedStudent = pool.find(
          (s: any) =>
            isActiveRosterPerson(s) &&
            (s.id === studentId ||
              (matched.admissionNo && s.admissionNo === matched.admissionNo) ||
              (s.rollNo === matched.rollNo && s.name?.toLowerCase() === matched.name?.toLowerCase()))
        );
      }

      if (matchedStudent && !isActiveRosterPerson(matchedStudent)) {
        void deleteFaceDescriptor(studentId, cleanSchoolId).catch(() => {});
        setError("यह छात्र रिकॉर्ड स्कूल से हटाया जा चुका है। कृपया स्कूल एडमिन से संपर्क करें।");
        return;
      }

      // Check if existing user account exists for this student's email/phone to retain auth identity
      let existingAccount: any = null;
      if (matchedStudent?.email) {
        try {
          existingAccount = await getUserByEmail(matchedStudent.email);
        } catch {}
      }
      if (!existingAccount && (matchedStudent?.phone || matched.phone)) {
        try {
          existingAccount = await getUserByMobileOrId(matchedStudent?.phone || matched.phone);
        } catch {}
      }

      const rollVal = matchedStudent?.rollNo || matched.rollNo || '01';
      const studentName = matchedStudent?.name || matched.name || 'Student';
      const classLevel = matchedStudent?.classId || matched.classId || 'cls_nursery';
      const className = matchedStudent?.className || matched.className || '';
      const resolvedSchoolName =
        schoolRecord?.name ||
        matched.schoolName ||
        (matchedStudent as any)?.schoolName ||
        'School';
      const studentPhoto = matchedStudent?.photoUrl || matched.photoUrl || '';
      const admNo = matchedStudent?.admissionNo || matched.admissionNo || `ADM-${String(studentId).slice(-6).toUpperCase()}`;
      const parentPhone = matchedStudent?.phone || matched.phone || existingAccount?.mobile || '';
      const resolvedMonthlyFee = Number(matchedStudent?.monthlyFee ?? matched.monthlyFee ?? 0);
      const finalEmail =
        matchedStudent?.email ||
        existingAccount?.email ||
        `${(studentName || 'student').toLowerCase().replace(/[^a-z0-9]/g, '')}@student.nsta.in`;
      const finalUserId = existingAccount?.id || existingAccount?.uid || studentId;

      const studentUser: User = {
        ...(existingAccount || {}),
        id: finalUserId,
        uid: finalUserId,
        studentId: studentId,
        name: studentName,
        email: finalEmail,
        role: 'STUDENT',
        displayId: `ROLL-${rollVal}`,
        schoolId: cleanSchoolId,
        schoolName: resolvedSchoolName,
        userType: 'SCHOOL_STUDENT',
        classLevel: classLevel,
        classId: classLevel,
        className: className,
        admissionNo: admNo,
        rollNo: rollVal,
        mobile: parentPhone,
        avatar: studentPhoto,
        fatherName: matchedStudent?.fatherName || matched.fatherName || existingAccount?.fatherName || '',
        motherName: matchedStudent?.motherName || matched.motherName || existingAccount?.motherName || '',
        bloodGroup: matchedStudent?.bloodGroup || matched.bloodGroup || existingAccount?.bloodGroup || '',
        monthlyFee: resolvedMonthlyFee,
        provider: 'face_recognition_login',
        isFaceLogin: true,
        loginTimestamp: new Date().toISOString()
      };

      const studentEntry: any = {
        type: 'STUDENT',
        id: studentId,
        schoolId: cleanSchoolId,
        schoolName: resolvedSchoolName,
        name: studentName,
        rollNo: rollVal,
        admissionNo: admNo,
        phone: parentPhone,
        fatherName: studentUser.fatherName,
        motherName: studentUser.motherName,
        bloodGroup: studentUser.bloodGroup,
        classId: classLevel,
        className: className,
        photoUrl: studentPhoto,
        monthlyFee: resolvedMonthlyFee,
        active: true,
        createdAt: matchedStudent?.createdAt || new Date().toISOString(),
        linkedAt: new Date().toISOString(),
      };

      // 2. Sync active student cache, permanent slot registration (Lite=1/Elite=2/Ultra=4), & linked student binding cleanly
      try {
        localStorage.setItem('nst_active_school_id', cleanSchoolId);
        const curPool = getLocalStudents(cleanSchoolId);
        setLocalStudents(cleanSchoolId, [
          studentEntry,
          ...curPool.filter((s: any) => s.id !== studentId && (!admNo || s.admissionNo !== admNo)),
        ]);
        await registerStudentIdCardLinkSlot({
          schoolId: cleanSchoolId,
          studentId,
          studentName,
          uid: finalUserId,
          school: schoolRecord,
          holderLabel: studentUser.email || studentName,
        }).catch(() => {});
        const compositeKey = getStudentLinkKey(studentEntry, cleanSchoolId);
        const existingLinks = existingAccount
          ? await getUserLinkedStudents(finalUserId).catch(() => null)
          : null;
        const mergedLinks = Array.isArray(existingLinks?.students)
          ? [
              studentEntry,
              ...existingLinks!.students.filter(
                (s: any) => !(s.id === studentId && (s.schoolId || cleanSchoolId) === cleanSchoolId)
              ),
            ]
          : [studentEntry];
        await saveUserLinkedStudents(finalUserId, mergedLinks, compositeKey).catch(() => {});
      } catch {}

      // 3. Issue verified non-anonymous Firebase Custom Token + Portal App Session Token before finishing login
      await establishVerifiedPortalSession({
        mode: 'face_id',
        schoolId: cleanSchoolId,
        studentId,
        preferredUid: finalUserId,
        admissionNo: admNo,
        role: 'STUDENT',
      });
      triggerLoginSuccess(studentUser);

      // 4. Dispatch official welcome message in NSTA Messenger School Desk
      try {
        void dispatchOfficialSchoolWelcomeMessage(studentUser, {
          force: false,
          triggerPopup: true,
          schoolName: resolvedSchoolName,
        });
        localStorage.setItem(`nst_show_welcome_popup_${studentUser.id}`, 'true');
      } catch {}

      // 5. Non-blocking background sync
      saveUserToLive(studentUser).catch(() => {});
      saveSchoolUserProfile({
        uid: studentUser.id,
        schoolId: cleanSchoolId,
        role: 'SCHOOL_STUDENT',
        name: studentUser.name,
        email: studentUser.email,
        studentRef: studentId,
        classId: studentUser.classLevel,
        sessionId: '2026-27'
      }).catch(() => {});
    } catch (err: any) {
      console.error("[FaceLogin] Error processing login:", err);
      setError("Face ID Login me samasya aayi. Kripya punah prayas karein.");
    } finally {
      setLoading(false);
    }
  };



  // ── BUS DRIVER RECORD LOOKUP (FOR UNIFIED LOGIN + QR) ──────────────────────
  const resolveDriverByMobileOrId = async (rawQuery: string): Promise<any | null> => {
    return resolveDriverFromLocalAndCloudStores(rawQuery);
  };

  // ── FORM FIELD HANDLERS ───────────────────────────────────────────────────
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setError(null);
  };

  const generateUserId = () => {
    const prefix = (appSettings?.appShortName || settings?.appShortName || 'NSTA')?.toUpperCase().replace(/[^A-Z0-9]/g, '') || 'NSTA';
    const randomPart = String(Math.floor(100000 + Math.random() * 900000));
    return `${prefix}-${randomPart}`;
  };

  const handleCopyId = () => {
    navigator.clipboard.writeText(generatedId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // ── SHARED CREDENTIAL VERIFICATION (LOGIN + PASSKEY LINKING) ───────────────
  const verifyCredentialsAndResolveUser = async (
    rawId: string,
    rawPassword: string
  ): Promise<{ ok: true; user: any } | { ok: false; error: string }> => {
    const cleanId = rawId.trim();
    const cleanPassword = rawPassword.trim();

    if (!cleanId || !cleanPassword) {
      return { ok: false, error: 'Kripya apna Mobile / Email / ID aur Password dono daalein.' };
    }

    const isSuperAdmin = isSuperAdminEmailClean(cleanId);

    let matchedUser: any = null;
    let verifiedByFirebaseAuth = false;
    let verifiedByServerAuth = false;

    if (cleanId.includes('@')) {
      const cleanLoginEmail = cleanId.toLowerCase();
      try { sessionStorage.setItem('nst_auth_in_progress', '1'); } catch {}
      try {
        if (auth.currentUser && !auth.currentUser.isAnonymous) {
          const curFbEmail = String(auth.currentUser.email || '').trim().toLowerCase();
          if (curFbEmail && curFbEmail !== cleanLoginEmail) {
            await signOut(auth).catch(() => {});
          }
        }

        let fbAuthErrorCode = '';
        try {
          const userCredential = await Promise.race([
            signInWithEmailAndPassword(auth, cleanLoginEmail, cleanPassword),
            new Promise<never>((_, reject) => setTimeout(() => reject(new Error('auth_timeout')), 8000)),
          ]);
          if (userCredential?.user) {
            const fbUser = userCredential.user;
            const cleanFbEmail = String(fbUser.email || cleanLoginEmail).trim().toLowerCase();
            const isSuperAdm = isSuperAdminEmailClean(cleanFbEmail);
            if (isSuperAdm && !fbUser.emailVerified) {
              // Check if SuperAdmin already verified via Gmail OTP password reset on server
              let otpResetVerified = false;
              try {
                const saRes = await fetch('/api/auth/legacy-email-login', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ email: cleanFbEmail, password: cleanPassword }),
                });
                const saData = await saRes.json().catch(() => ({}));
                if (saRes.ok && saData?.ok && saData?.userProfile) {
                  otpResetVerified = true;
                  verifiedByServerAuth = true;
                  if (saData.appSessionToken) setAppSessionToken(String(saData.appSessionToken));
                  if (saData.firebaseCustomToken) {
                    await signInWithCustomToken(auth, saData.firebaseCustomToken).catch(() => null);
                  }
                  matchedUser = saData.userProfile;
                }
              } catch {}
              if (!otpResetVerified) {
                await sendEmailVerification(fbUser).catch(() => {});
                return {
                  ok: false,
                  error:
                    'SuperAdmin email (nadimanwar794@gmail.com) abhi Firebase me verify nahi hai. Humne verification link aapke Gmail par bhej diya hai — link par click karke dubara login karein (ya "Forgot Password?" se OTP verify karein).',
                };
              }
            }
            if (!matchedUser) {
              verifiedByFirebaseAuth = true;
              const matchesEmailStrict = (rec: any): boolean => {
                if (!rec || typeof rec !== 'object') return false;
                const em = String(rec.email || '').trim().toLowerCase();
                return !em || em === cleanFbEmail;
              };
              let fresh = await getFreshUserData(fbUser.uid).catch(() => null);
              if (!matchesEmailStrict(fresh)) fresh = null;
              if (!fresh) {
                const u = await getUserData(fbUser.uid).catch(() => null);
                if (matchesEmailStrict(u)) fresh = u;
              }
              if (!fresh && cleanFbEmail) {
                const uByEmail = await getUserByEmail(cleanFbEmail).catch(() => null);
                if (matchesEmailStrict(uByEmail)) fresh = uByEmail;
              }

              let schoolProfile: any = null;
              const freshRoleUpper = String(fresh?.role || '').trim().toUpperCase();
              if (!isSuperAdm && (!freshRoleUpper || ['STUDENT', 'SCHOOL_STUDENT', 'ADMIN', 'USER'].includes(freshRoleUpper) || !fresh?.schoolId)) {
                schoolProfile = await getSchoolUserProfile(fbUser.uid, cleanFbEmail).catch(() => null);
              }

              const isFbAdmin =
                !isSuperAdm &&
                !schoolProfile?.role &&
                (freshRoleUpper === 'ADMIN' ||
                  fresh?.isAdmin === true ||
                  fresh?.userType === 'ADMIN');

              const resolvedRole = isSuperAdm
                ? 'SUPERADMIN'
                : schoolProfile?.role || (isFbAdmin ? 'ADMIN' : fresh?.role || 'STUDENT');
              const resolvedSchoolId = isSuperAdm
                ? ''
                : schoolProfile?.schoolId || fresh?.schoolId || '';

              matchedUser = fresh
                ? {
                    ...fresh,
                    uid: fbUser.uid,
                    id: fresh.id || fbUser.uid,
                    email: cleanFbEmail,
                    role: resolvedRole,
                    schoolId: resolvedSchoolId,
                    ...(resolvedRole === 'SCHOOL_ADMIN' ? { schoolRole: 'SCHOOL_ADMIN' } : {}),
                    ...(isSuperAdm ? { isAdmin: true, isSuperAdmin: true } : {}),
                  }
                : {
                    id: fbUser.uid,
                    uid: fbUser.uid,
                    name: fbUser.displayName || schoolProfile?.name || (isSuperAdm ? 'Nadim Anwar (Super Admin)' : cleanFbEmail.split('@')[0]),
                    email: cleanFbEmail,
                    role: resolvedRole,
                    schoolId: resolvedSchoolId,
                    ...(resolvedRole === 'SCHOOL_ADMIN' ? { schoolRole: 'SCHOOL_ADMIN' } : {}),
                    classLevel: '10',
                    credits: isSuperAdm || isFbAdmin ? 99999 : resolvedRole === 'SCHOOL_ADMIN' ? 10000 : 50,
                    streak: 1,
                    profileCompleted: true,
                    provider: isSuperAdm ? 'superadmin_login' : isFbAdmin ? 'firebase_admin_login' : 'firebase_auth',
                    ...(isSuperAdm ? { isAdmin: true, isSuperAdmin: true } : {}),
                  };
            }
          }
        } catch (err: any) {
          fbAuthErrorCode = String(err?.code || err?.message || '');
        }

        if (!matchedUser) {
          if (
            fbAuthErrorCode === 'auth/too-many-requests' ||
            fbAuthErrorCode === 'auth/user-disabled'
          ) {
            return { ok: false, error: 'Bahut zyada galat koshish ya account disabled hai. Kuch der baad try karein.' };
          }

          // Server-side verified credential login (handles OTP-reset accounts & SuperAdmin OTP-verified password & legacy DB accounts)
          try {
            const legacyRes = await fetch('/api/auth/legacy-email-login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: cleanLoginEmail, password: cleanPassword }),
            });
            const legacyData = await legacyRes.json().catch(() => ({}));
            if (legacyRes.status === 401 || legacyRes.status === 429) {
              return { ok: false, error: legacyData?.error || 'Email ya Password galat hai.' };
            }
            if (legacyRes.status === 403 && isSuperAdmin) {
              return { ok: false, error: legacyData?.error || 'SuperAdmin account ke liye Gmail OTP reset ya sahi Firebase password use karein.' };
            }
            if (legacyRes.ok && legacyData?.ok && legacyData?.userProfile) {
              verifiedByServerAuth = true;
              if (legacyData.appSessionToken) {
                setAppSessionToken(String(legacyData.appSessionToken));
              }
              if (legacyData.firebaseCustomToken) {
                await signInWithCustomToken(auth, legacyData.firebaseCustomToken).catch(() => null);
                verifiedByFirebaseAuth = true;
              }
              const lp = legacyData.userProfile;
              const lpRoleUpper = String(lp.role || '').trim().toUpperCase();
              let schoolProf: any = null;
              if (!isSuperAdminEmailClean(lp.email || cleanLoginEmail) && (!lpRoleUpper || ['STUDENT', 'SCHOOL_STUDENT', 'ADMIN', 'USER'].includes(lpRoleUpper) || !lp.schoolId)) {
                schoolProf = await getSchoolUserProfile(lp.uid || lp.id, lp.email || cleanLoginEmail).catch(() => null);
              }
              const resolvedLpRole = isSuperAdminEmailClean(lp.email || cleanLoginEmail)
                ? 'SUPERADMIN'
                : schoolProf?.role || lp.role || 'STUDENT';
              matchedUser = {
                ...lp,
                email: cleanLoginEmail,
                role: resolvedLpRole,
                schoolId: isSuperAdminEmailClean(cleanLoginEmail) ? '' : (schoolProf?.schoolId || lp.schoolId || ''),
                ...(resolvedLpRole === 'SCHOOL_ADMIN' ? { schoolRole: 'SCHOOL_ADMIN' } : {}),
              };
            }
          } catch {}

          if (!matchedUser && !isSuperAdmin) {
            await ensureFirebaseAuthSession().catch(() => null);
            const dbFallbackUser = await getUserByEmail(cleanLoginEmail).catch(() => null);
            if (
              dbFallbackUser &&
              (!dbFallbackUser.email || String(dbFallbackUser.email).trim().toLowerCase() === cleanLoginEmail)
            ) {
              const savedPass = String(dbFallbackUser.password || '').trim();
              const savedRecoveryPass = String(dbFallbackUser.recoveryPassword || '').trim();
              const hasStoredPassMatch =
                Boolean(savedPass && savedPass === cleanPassword) ||
                Boolean(savedRecoveryPass && savedRecoveryPass === cleanPassword);

              if (!hasStoredPassMatch) {
                return { ok: false, error: 'Email ya Password galat hai. Kripya sahi password daalein.' };
              }

              let schoolProf: any = null;
              const dbRoleUpper = String(dbFallbackUser.role || '').trim().toUpperCase();
              if (!dbRoleUpper || ['STUDENT', 'SCHOOL_STUDENT', 'ADMIN', 'USER'].includes(dbRoleUpper) || !dbFallbackUser.schoolId) {
                schoolProf = await getSchoolUserProfile(
                  dbFallbackUser.uid || dbFallbackUser.id,
                  cleanLoginEmail
                ).catch(() => null);
              }
              const resolvedDbRole = schoolProf?.role || dbFallbackUser.role || 'STUDENT';
              matchedUser = {
                ...dbFallbackUser,
                email: cleanLoginEmail,
                role: resolvedDbRole,
                schoolId: schoolProf?.schoolId || dbFallbackUser.schoolId || '',
                ...(resolvedDbRole === 'SCHOOL_ADMIN' ? { schoolRole: 'SCHOOL_ADMIN' } : {}),
              };
            } else if (
              fbAuthErrorCode === 'auth/wrong-password' ||
              fbAuthErrorCode === 'auth/invalid-credential' ||
              fbAuthErrorCode === 'auth/user-not-found'
            ) {
              return { ok: false, error: 'Email ya Password galat hai. Kripya check karke dobara try karein.' };
            }
          } else if (!matchedUser && isSuperAdmin) {
            return {
              ok: false,
              error:
                'SuperAdmin Email ya Password galat hai. Agar password bhool gaye hain to "Forgot Password?" se Gmail OTP reset karein.',
            };
          }
        }
      } finally {
        try { sessionStorage.removeItem('nst_auth_in_progress'); } catch {}
      }
    } else {
      const [foundDriverFirst, foundUser] = await Promise.all([
        resolveDriverByMobileOrId(cleanId).catch(() => null),
        getUserByMobileOrId(cleanId).catch(() => null),
      ]);
      if (foundDriverFirst) {
        matchedUser = foundDriverFirst;
      } else {
        matchedUser = foundUser;
        if (matchedUser && isCorruptedDriverStudentRecord(matchedUser)) {
          const promoted = promoteCorruptedUserToDriverIfApplicable(matchedUser);
          matchedUser = promoted || null;
        }
      }
    }

    if (!matchedUser) {
      try {
        const userPool: any[] = [];
        const profileRaw = localStorage.getItem('nst_user_profile');
        if (profileRaw) {
          try { userPool.push(JSON.parse(profileRaw)); } catch {}
        }
        const currentRaw = localStorage.getItem('nst_current_user');
        if (currentRaw) {
          try { userPool.push(JSON.parse(currentRaw)); } catch {}
        }
        const usersListRaw = localStorage.getItem('nst_users');
        if (usersListRaw) {
          try {
            const parsedList = JSON.parse(usersListRaw);
            if (Array.isArray(parsedList)) userPool.push(...parsedList);
          } catch {}
        }
        for (let i = 0; i < localStorage.length; i++) {
          const storageKey = localStorage.key(i);
          if (storageKey && storageKey.startsWith('nst_user_profile_')) {
            try {
              const itemVal = localStorage.getItem(storageKey);
              if (itemVal) userPool.push(JSON.parse(itemVal));
            } catch {}
          }
        }

        const cleanLower = cleanId.toLowerCase();
        const cleanDigits = cleanId.replace(/\D/g, '');

        for (const u of userPool) {
          if (!u || isCorruptedDriverStudentRecord(u)) continue;
          const uid = String(u.id || u.uid || '').toLowerCase();
          const udisp = String(u.displayId || '').toLowerCase();
          const uemail = String(u.email || '').toLowerCase();
          const umobile = String(u.mobile || u.phone || '').replace(/\D/g, '');
          const uadm = String(u.admissionNo || '').toLowerCase();
          const uroll = String(u.rollNo || '').toLowerCase();

          if (
            uid === cleanLower ||
            udisp === cleanLower ||
            uemail === cleanLower ||
            (cleanDigits.length >= 4 && (uid.includes(cleanDigits) || udisp.includes(cleanDigits))) ||
            (cleanDigits.length >= 10 && umobile.endsWith(cleanDigits.slice(-10))) ||
            (uadm && uadm === cleanLower) ||
            (uroll && uroll === cleanLower)
          ) {
            matchedUser = u;
            break;
          }
        }
      } catch {}
    }

    if (!matchedUser) {
      const foundTeacher = resolveTeacherOrStaff(cleanId);
      if (foundTeacher) {
        const resolvedRole = foundTeacher._resolvedRole === 'ACCOUNTANT' ? 'ACCOUNTANT' : 'TEACHER';
        matchedUser = {
          id: foundTeacher.id || `tea_${Date.now()}`,
          uid: foundTeacher.id || `tea_${Date.now()}`,
          displayId: foundTeacher.employeeId ? `EMP-${foundTeacher.employeeId}` : `${resolvedRole === 'ACCOUNTANT' ? 'ACC' : 'TEA'}-${(foundTeacher.id || '').slice(0, 6).toUpperCase()}`,
          name: foundTeacher.name,
          email: foundTeacher.email || `${foundTeacher.name.toLowerCase().replace(/[^a-z0-9]/g, '')}@${resolvedRole === 'ACCOUNTANT' ? 'accountant' : 'teacher'}.lifemaker.edu.in`,
          mobile: foundTeacher.phone || cleanId,
          role: resolvedRole,
          schoolId: foundTeacher.schoolId && foundTeacher.schoolId !== 'dps_gurgaon_sector45' ? foundTeacher.schoolId : DEFAULT_SCHOOL_ID,
          department: foundTeacher.department || (resolvedRole === 'ACCOUNTANT' ? 'Accounts' : 'Academic'),
          designation: foundTeacher.designation || (resolvedRole === 'ACCOUNTANT' ? 'Accountant' : 'Teacher'),
          credits: 500,
          streak: 1,
          profileCompleted: true,
          subscriptionTier: 'PRO',
          provider: resolvedRole === 'ACCOUNTANT' ? 'accountant_record' : 'teacher_record'
        };
      }
    }

    if (!matchedUser) {
      const foundStudent = resolveStudent(cleanId);
      if (foundStudent) {
        matchedUser = {
          id: foundStudent.id,
          uid: foundStudent.id,
          displayId: foundStudent.rollNo ? `ROLL-${foundStudent.rollNo}` : (foundStudent.admissionNo || cleanId),
          name: foundStudent.name,
          email: foundStudent.email || `${foundStudent.id}@student.nsta.app`,
          mobile: foundStudent.phone || cleanId,
          role: 'STUDENT',
          userType: 'SCHOOL_STUDENT',
          schoolId: foundStudent.schoolId && foundStudent.schoolId !== 'dps_gurgaon_sector45' ? foundStudent.schoolId : DEFAULT_SCHOOL_ID,
          classLevel: foundStudent.classGrade || foundStudent.className || '10',
          className: foundStudent.className,
          admissionNo: foundStudent.admissionNo,
          rollNo: foundStudent.rollNo,
          credits: 100,
          diamonds: 50,
          streak: 3,
          profileCompleted: true,
          provider: 'student_record'
        };
      }
    }

    if (!matchedUser) {
      if (looksLikeDriverIdString(cleanId)) {
        return {
          ok: false,
          error: 'Yeh Bus Driver ID school transport records me nahi mila. Kripya school admin se apna Driver ID / Mobile check karwayein.'
        };
      }
      const isEmailFormat = cleanId.includes('@');

      if (isEmailFormat) {
        return {
          ok: false,
          error: 'Yeh Email registered nahi hai. Kripya pehle Create Account par jaakar account banayein.'
        };
      }
      return {
        ok: false,
        error: 'Yeh Mobile / Email / Student ID match nahi hua. Kripya apna ID check karein ya naya account banayein.'
      };
    }

    const savedPass = (matchedUser.password || '').trim();
    const savedRecoveryPass = (matchedUser.recoveryPassword || '').trim();
    if (!verifiedByFirebaseAuth && !verifiedByServerAuth) {
      if (savedPass || savedRecoveryPass) {
        if (savedPass !== cleanPassword && savedRecoveryPass !== cleanPassword) {
          return { ok: false, error: 'Password galat hai. Kripya sahi password daalein.' };
        }
      } else {
        const matchedRoleUpper = String(matchedUser.role || '').toUpperCase();
        if (['ADMIN', 'SUPERADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(matchedRoleUpper)) {
          return { ok: false, error: 'Admin login ke liye registered Email aur sahi Password zaroori hai.' };
        }
      }
    }

    const matchedRoleUpper = String(matchedUser?.role || '').trim().toUpperCase();
    const hasDedicatedPortalRole = [
      'SCHOOL_ADMIN',
      'SCHOOLADMIN',
      'PRINCIPAL',
      'SCHOOL_SUB_ADMIN',
      'TEACHER',
      'ACCOUNTANT',
      'DRIVER',
    ].includes(matchedRoleUpper);

    if ((verifiedByFirebaseAuth || verifiedByServerAuth) && isSuperAdmin && isSuperAdminEmailClean(matchedUser.email)) {
      matchedUser.role = 'SUPERADMIN';
      matchedUser.isAdmin = true;
      matchedUser.isSuperAdmin = true;
    } else if (
      matchedUser &&
      !hasDedicatedPortalRole &&
      !matchedUser.schoolId &&
      (matchedRoleUpper === 'ADMIN' || matchedUser.isAdmin === true || matchedUser.userType === 'ADMIN')
    ) {
      matchedUser.role = 'ADMIN';
    }

    return { ok: true, user: matchedUser };
  };

  // ── MANUAL LOGIN SUBMIT ───────────────────────────────────────────────────
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await Promise.race([
        verifyCredentialsAndResolveUser(formData.id, formData.password),
        new Promise<{ ok: false; error: string }>((resolve) =>
          setTimeout(
            () =>
              resolve({
                ok: false,
                error: 'Network slow hai — login verify karne me samay lag raha hai. Kripya dubara try karein.',
              }),
            12000
          )
        ),
      ]);
      if (!result.ok) {
        setError(result.error);
        setLoading(false);
        return;
      }

      const matchedUser = result.user;

      if (enablePasskeyOnLogin && passkeyCaps.supported) {
        try {
          const enrolled = await enrollPasskeyForUser(matchedUser);
          if (enrolled.ok) {
            setSavedPasskeys(listSavedPasskeyAccounts());
            triggerAuthHaptic('success');
          }
        } catch {}
      }

      if (
        !isSuperAdminEmailClean(matchedUser?.email || '') &&
        (!auth?.currentUser || auth.currentUser.isAnonymous || !hasValidAppSessionToken())
      ) {
        const useClaimRefresh = Boolean(auth?.currentUser && !auth.currentUser.isAnonymous);
        await establishVerifiedPortalSession(
          useClaimRefresh
            ? {
                mode: 'claim_refresh',
                schoolId: matchedUser.schoolId || '',
                studentIds: matchedUser.studentId ? [matchedUser.studentId] : [],
              }
            : {
                mode: 'password_or_id',
                identifier: formData.id,
                password: formData.password,
                uid: matchedUser.uid || matchedUser.id,
                email: matchedUser.email || '',
                schoolId: matchedUser.schoolId || '',
                studentId: matchedUser.studentId || '',
              }
        );
      }

      triggerLoginSuccess(matchedUser);
    } catch (err: any) {
      setError(err?.message || 'Login fail hua. Kripya check karke dobara try karein.');
      setLoading(false);
    }
  };

  // ── PASSKEY QUICK UNLOCK & ENROLLMENT HANDLERS ────────────────────────────
  const handlePasskeyUnlock = async (entry: PasskeySavedAccount) => {
    setQuickModalError(null);
    setError(null);
    setPasskeyBusy(true);

    try {
      const res = await authenticateWithPasskey(entry, `Unlock · ${entry.name}`);
      if (!res.ok || !res.user) {
        setQuickModalError(res.error || 'Passkey verify nahi hua.');
        triggerAuthHaptic('error');
        return;
      }

      let finalUser: any = { ...res.user };
      try {
        const uid = String(entry.uid || entry.userId || '').trim();
        let freshUser: any = null;
        if (uid) freshUser = await getFreshUserData(uid).catch(() => null);
        if (!freshUser && entry.email) freshUser = await getUserByEmail(entry.email).catch(() => null);
        if (!freshUser && (entry.mobile || entry.displayId)) {
          freshUser = await getUserByMobileOrId(entry.mobile || entry.displayId || '').catch(() => null);
        }
        if (freshUser) {
          finalUser = { ...finalUser, ...freshUser };
        }
        const stuId = finalUser.studentId || (finalUser.userType === 'SCHOOL_STUDENT' ? finalUser.id : '');
        const schId = finalUser.schoolId;
        if (stuId && schId) {
          const remoteStu = await getStudent(schId, stuId).catch(() => null);
          if (remoteStu && !isActiveRosterPerson(remoteStu)) {
            removeSavedPasskeyAccount(entry.key);
            setSavedPasskeys(listSavedPasskeyAccounts());
            setQuickModalError('Yeh student record school se hata diya gaya hai ya inactive hai.');
            return;
          }
        }
      } catch {}

      finalUser = {
        ...finalUser,
        provider: finalUser.provider || 'passkey_login',
        loginTimestamp: new Date().toISOString(),
      };

      await establishVerifiedPortalSession({
        mode: 'passkey',
        identifier: finalUser.email || finalUser.mobile || finalUser.id,
        uid: finalUser.uid || finalUser.id,
        email: finalUser.email || '',
        schoolId: finalUser.schoolId || '',
        studentId: finalUser.studentId || (finalUser.userType === 'SCHOOL_STUDENT' ? finalUser.id : ''),
      });
      triggerAuthHaptic('success');
      setShowQuickLoginModal(false);
      setShowPasskeyDrawerInModal(false);
      setShowPasskeyEnrollForm(false);
      triggerLoginSuccess(finalUser);
    } catch (err: any) {
      setQuickModalError(err?.message || 'Passkey login fail hua.');
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleDiscoverablePasskeyUnlock = async () => {
    setQuickModalError(null);
    setError(null);
    setPasskeyBusy(true);

    try {
      const res = await authenticateWithDiscoverableWebAuthn();
      if (!res.ok) {
        setQuickModalError(res.error || 'Saved Passkey verify nahi hua.');
        triggerAuthHaptic('error');
        return;
      }

      let finalUser: any = res.user ? { ...res.user } : null;
      const uid = String(res.entry?.uid || res.entry?.userId || res.resolvedUid || '').trim();

      try {
        let freshUser: any = null;
        if (uid) freshUser = await getFreshUserData(uid).catch(() => null);
        if (!freshUser && res.entry?.email) freshUser = await getUserByEmail(res.entry.email).catch(() => null);
        if (!freshUser && (res.entry?.mobile || res.entry?.displayId || uid)) {
          freshUser = await getUserByMobileOrId(res.entry?.mobile || res.entry?.displayId || uid).catch(() => null);
        }
        if (freshUser) {
          finalUser = finalUser ? { ...finalUser, ...freshUser } : freshUser;
        }
      } catch {}

      if (!finalUser) {
        setQuickModalError('Is Passkey se juda account cloud par nahi mila. Ek baar ID & Password se link karein.');
        triggerAuthHaptic('error');
        return;
      }

      const stuId = finalUser.studentId || (finalUser.userType === 'SCHOOL_STUDENT' ? finalUser.id : '');
      const schId = finalUser.schoolId;
      if (stuId && schId) {
        const remoteStu = await getStudent(schId, stuId).catch(() => null);
        if (remoteStu && !isActiveRosterPerson(remoteStu)) {
          if (res.entry) removeSavedPasskeyAccount(res.entry.key, res.entry);
          setSavedPasskeys(listSavedPasskeyAccounts());
          setQuickModalError('Yeh student record school se hata diya gaya hai ya inactive hai.');
          return;
        }
      }

      if (!res.entry && res.credentialId) {
        await persistRestoredWebAuthnEntry(finalUser, res.credentialId);
      }

      setSavedPasskeys(listSavedPasskeyAccounts());
      finalUser = {
        ...finalUser,
        provider: finalUser.provider || 'passkey_login',
        loginTimestamp: new Date().toISOString(),
      };

      await establishVerifiedPortalSession({
        mode: 'passkey',
        identifier: finalUser.email || finalUser.mobile || finalUser.id,
        uid: finalUser.uid || finalUser.id,
        email: finalUser.email || '',
        schoolId: finalUser.schoolId || '',
        studentId: finalUser.studentId || (finalUser.userType === 'SCHOOL_STUDENT' ? finalUser.id : ''),
      });
      triggerAuthHaptic('success');
      setShowQuickLoginModal(false);
      setShowPasskeyDrawerInModal(false);
      setShowPasskeyEnrollForm(false);
      triggerLoginSuccess(finalUser);
    } catch (err: any) {
      setQuickModalError(err?.message || 'Saved Passkey unlock fail hua.');
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleLinkPasskeyAndLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickModalError(null);
    setPasskeyBusy(true);

    try {
      const credResult = await verifyCredentialsAndResolveUser(passkeyLinkId, passkeyLinkPassword);
      if (!credResult.ok) {
        setQuickModalError(credResult.error);
        triggerAuthHaptic('error');
        return;
      }

      const enrollResult = await enrollPasskeyForUser(credResult.user);
      if (!enrollResult.ok) {
        setQuickModalError(enrollResult.error || 'Passkey link nahi ho saka.');
        triggerAuthHaptic('error');
        return;
      }

      setSavedPasskeys(listSavedPasskeyAccounts());
      setPasskeyLinkId('');
      setPasskeyLinkPassword('');
      setShowPasskeyEnrollForm(false);
      setShowPasskeyDrawerInModal(false);
      setShowQuickLoginModal(false);
      triggerAuthHaptic('success');
      triggerLoginSuccess(credResult.user);
    } catch (err: any) {
      setQuickModalError(err?.message || 'Passkey setup me samasya aayi.');
    } finally {
      setPasskeyBusy(false);
    }
  };

  // ── EMAIL OTP HELPERS & HANDLERS ──────────────────────────────────────────
  const isDeliverableEmail = (rawEmail?: string | null): boolean => {
    const clean = String(rawEmail || '').trim().toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return false;
    const domain = clean.split('@')[1] || '';
    if (
      BLOCKED_DOMAINS.includes(domain) ||
      domain === 'example.com' ||
      domain === 'demo-school.example' ||
      domain.endsWith('.internal') ||
      domain.endsWith('.example') ||
      domain === 'nsta.app' ||
      domain === 'school.edu.in'
    ) {
      return false;
    }
    return true;
  };

  const findExistingAccountByEmail = async (rawEmail: string): Promise<any | null> => {
    const cleanEmail = rawEmail.trim().toLowerCase();
    if (!cleanEmail) return null;

    await ensureFirebaseAuthSession().catch(() => null);
    let matched: any = await getUserByEmail(cleanEmail).catch(() => null);

    if (!matched) {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('nst_user_profile_') || k === 'nst_current_user' || k === 'nsta_cached_user')) {
            const raw = localStorage.getItem(k);
            if (!raw) continue;
            const parsed = JSON.parse(raw);
            if (parsed && String(parsed.email || '').trim().toLowerCase() === cleanEmail) {
              matched = parsed;
              break;
            }
          }
        }
        if (!matched) {
          const usersRaw = localStorage.getItem('nst_users');
          if (usersRaw) {
            const list = JSON.parse(usersRaw);
            if (Array.isArray(list)) {
              matched = list.find((u: any) => String(u?.email || '').trim().toLowerCase() === cleanEmail) || null;
            }
          }
        }
      } catch {}
    }

    if (!matched) {
      const foundDriver = await resolveDriverByMobileOrId(cleanEmail).catch(() => null);
      if (foundDriver) matched = foundDriver;
    }

    if (!matched) {
      const foundTeacher = resolveTeacherOrStaff(cleanEmail);
      if (foundTeacher) {
        const resolvedRole = foundTeacher._resolvedRole === 'ACCOUNTANT' ? 'ACCOUNTANT' : 'TEACHER';
        matched = {
          id: foundTeacher.id || `tea_${Date.now()}`,
          uid: foundTeacher.id || `tea_${Date.now()}`,
          name: foundTeacher.name,
          email: foundTeacher.email || cleanEmail,
          mobile: foundTeacher.phone || '',
          role: resolvedRole,
          schoolId: foundTeacher.schoolId || DEFAULT_SCHOOL_ID,
        };
      }
    }

    if (!matched) {
      const foundStudent = resolveStudent(cleanEmail);
      if (foundStudent) {
        matched = {
          id: foundStudent.id,
          uid: foundStudent.id,
          displayId: foundStudent.rollNo ? `ROLL-${foundStudent.rollNo}` : foundStudent.admissionNo,
          name: foundStudent.name,
          email: foundStudent.email || cleanEmail,
          mobile: foundStudent.phone || '',
          role: 'STUDENT',
          userType: 'SCHOOL_STUDENT',
          schoolId: foundStudent.schoolId || DEFAULT_SCHOOL_ID,
        };
      }
    }

    if (!matched) {
      try {
        const res = await fetch('/api/auth/check-recovery-account', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.ok && data?.exists) {
          matched = {
            email: cleanEmail,
            name: cleanEmail.split('@')[0],
            provider: 'firebase_auth',
          };
        }
      } catch {}
    }

    return matched;
  };

  const getActiveSchoolIdForOtp = (): string => {
    try {
      return (
        new URLSearchParams(window.location.search).get('school') ||
        new URLSearchParams(window.location.search).get('schoolId') ||
        localStorage.getItem('nst_active_school_id') ||
        ''
      );
    } catch {
      return '';
    }
  };

  const handleSendSignupEmailOtp = async () => {
    setError(null);
    setSignupOtpNotice(null);
    const cleanEmail = formData.email.trim().toLowerCase();
    if (!isDeliverableEmail(cleanEmail)) {
      setError('OTP ke liye valid Email / Gmail ID daalein.');
      return;
    }

    const localCd = readLocalOtpCooldown(cleanEmail);
    if (localCd.remainingSec > 0) {
      setOtpCooldownSec(localCd.remainingSec);
      setOtpSendCount(localCd.sendCount);
      setError(`Kripya ${formatOtpCooldown(localCd.remainingSec)} baad dubara OTP bhejein.`);
      return;
    }

    setSignupOtpSending(true);
    try {
      const existing = await findExistingAccountByEmail(cleanEmail);
      if (existing && (existing.password || existing.recoveryPassword)) {
        setError('Yeh Email pehle se registered hai. Kripya Login karein ya Forgot Password use karein.');
        return;
      }

      const activeSchoolId = getActiveSchoolIdForOtp();
      const res = await fetch('/api/auth/send-email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, purpose: 'signup', ...(activeSchoolId ? { schoolId: activeSchoolId } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        if (data?.retryAfter) {
          const sec = Number(data.retryAfter);
          const cnt = Number(data.sendCount || 1);
          setOtpCooldownSec(sec);
          setOtpSendCount(cnt);
          saveLocalOtpCooldown(cleanEmail, sec, cnt, data.cooldownUntil);
        }
        setError(data?.error || 'Signup Email OTP nahi ja saka.');
        return;
      }
      const sec = Number(data.cooldownSeconds || 600);
      const cnt = Number(data.sendCount || 1);
      setSignupOtpChallengeToken(data.challengeToken || '');
      setSignupOtpSentToMasked(data.maskedEmail || cleanEmail);
      setOtpCooldownSec(sec);
      setOtpSendCount(cnt);
      saveLocalOtpCooldown(cleanEmail, sec, cnt, data.cooldownUntil);
      const nextStepNote =
        cnt >= 3
          ? 'Limit poori (agla OTP 24 hours baad).'
          : cnt === 2
          ? 'Agla resend 1 hour baad available hoga.'
          : 'Agla resend 10 minutes baad available hoga.';
      setSignupOtpNotice(`${data.maskedEmail || cleanEmail} par 6-digit OTP bheja gaya hai. Spam/Promotions folder bhi check karein. (${nextStepNote})`);
      triggerAuthHaptic('success');
    } catch {
      setError('Network error — Signup Email OTP bhejne me samasya aayi.');
    } finally {
      setSignupOtpSending(false);
    }
  };

  const handleVerifySignupEmailOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    const cleanEmail = formData.email.trim().toLowerCase();
    const cleanOtp = signupOtpCode.replace(/\D/g, '').trim();
    if (!signupOtpChallengeToken || cleanOtp.length !== 6) {
      setError('Kripya valid 6-digit OTP daalein.');
      return;
    }
    setSignupOtpVerifying(true);
    try {
      const res = await fetch('/api/auth/verify-email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          otp: cleanOtp,
          purpose: 'signup',
          challengeToken: signupOtpChallengeToken,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.verified) {
        setError(data?.error || 'Email OTP galat hai.');
        return;
      }
      setSignupOtpVerifiedEmail(cleanEmail);
      setSignupOtpNotice('Email verify ho gaya! Ab apna Naam aur Password set karein.');
      setSignupOtpChallengeToken('');
      setSignupOtpCode('');
      setSignupStep(2);
      triggerAuthHaptic('success');
    } catch {
      setError('Email OTP verify nahi ho saka.');
    } finally {
      setSignupOtpVerifying(false);
    }
  };

  const handleSendForgotPasswordOtp = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    const cleanEmail = recoveryEmailInput.trim().toLowerCase();
    if (!isDeliverableEmail(cleanEmail)) {
      setError('Kripya apna valid registered Gmail / Email daalein.');
      return;
    }
    setError(null);
    setRecoveryNotice(null);

    const localCd = readLocalOtpCooldown(cleanEmail);
    if (localCd.remainingSec > 0) {
      setOtpCooldownSec(localCd.remainingSec);
      setOtpSendCount(localCd.sendCount);
      if (recoveryOtpChallengeToken && recoveryUserObj) {
        setRecoveryStep(2);
      }
      setError(`Kripya ${formatOtpCooldown(localCd.remainingSec)} baad dubara OTP bhejein.`);
      return;
    }

    setRecoveryOtpSending(true);
    try {
      const matched = await findExistingAccountByEmail(cleanEmail);
      if (!matched) {
        setError('Yeh Email kisi bhi account se registered nahi hai. Kripya pehle Create Account karein.');
        return;
      }

      const activeSchoolId = getActiveSchoolIdForOtp();
      const res = await fetch('/api/auth/send-email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, purpose: 'recovery', ...(activeSchoolId ? { schoolId: activeSchoolId } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        if (data?.retryAfter) {
          const sec = Number(data.retryAfter);
          const cnt = Number(data.sendCount || 1);
          setOtpCooldownSec(sec);
          setOtpSendCount(cnt);
          saveLocalOtpCooldown(cleanEmail, sec, cnt, data.cooldownUntil);
        }
        setError(data?.error || 'Password reset OTP bhejne me samasya aayi.');
        return;
      }
      const sec = Number(data.cooldownSeconds || 600);
      const cnt = Number(data.sendCount || 1);
      setRecoveryUserObj(matched);
      setRecoveryOtpChallengeToken(data.challengeToken || '');
      setRecoveryOtpSentToMasked(data.maskedEmail || cleanEmail);
      setOtpCooldownSec(sec);
      setOtpSendCount(cnt);
      saveLocalOtpCooldown(cleanEmail, sec, cnt, data.cooldownUntil);
      const nextStepNote =
        cnt >= 3
          ? 'Limit poori (agla OTP 24 hours baad).'
          : cnt === 2
          ? 'Agla resend 1 hour baad available hoga.'
          : 'Agla resend 10 minutes baad available hoga.';
      setRecoveryNotice(`${data.maskedEmail || cleanEmail} par 6-digit OTP bhej diya gaya hai. Spam/Promotions folder bhi check karein. (${nextStepNote})`);
      setRecoveryStep(2);
      triggerAuthHaptic('success');
    } catch {
      setError('Network error — OTP nahi ja saka.');
    } finally {
      setRecoveryOtpSending(false);
    }
  };

  const handleVerifyRecoveryEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = recoveryEmailInput.trim().toLowerCase();
    const cleanOtp = recoveryOtpCode.replace(/\D/g, '').trim();
    if (!recoveryOtpChallengeToken || cleanOtp.length !== 6) {
      setError('Kripya 6-digit OTP daalein.');
      return;
    }
    setError(null);
    setRecoveryOtpVerifying(true);
    try {
      const res = await fetch('/api/auth/verify-email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          otp: cleanOtp,
          purpose: 'recovery',
          challengeToken: recoveryOtpChallengeToken,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.verified) {
        setError(data?.error || 'OTP verify nahi ho saka.');
        return;
      }
      triggerAuthHaptic('success');
      setRecoveryResetProofToken(data.verificationToken || '');
      setRecoveryOtpChallengeToken('');
      setRecoveryOtpCode('');
      setRecoveryNotice('OTP verify ho gaya! Ab apna naya password set karein.');
      setRecoveryNewPassword('');
      setRecoveryConfirmPassword('');
      setRecoveryStep(3);
    } catch {
      setError('OTP verification fail hua.');
    } finally {
      setRecoveryOtpVerifying(false);
    }
  };

  // ── MANUAL SIGNUP SUBMIT ──────────────────────────────────────────────────
  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanSignupEmail = formData.email.trim().toLowerCase();
    if (!signupOtpVerifiedEmail || signupOtpVerifiedEmail !== cleanSignupEmail) {
      setError('Pehle apna Email OTP se verify karein.');
      setSignupStep(1);
      return;
    }

    if (!formData.name.trim()) {
      setError('Kripya apna Poora Naam daalein.');
      return;
    }

    const cleanPass = formData.password.trim();
    const cleanConfirm = formData.confirmPassword.trim();
    if (cleanPass.length < 6) {
      setError('Password kam se kam 6 characters ka hona chahiye.');
      return;
    }
    if (cleanPass !== cleanConfirm) {
      setError('Dono password match nahi ho rahe hain. Dobara check karein.');
      return;
    }

    setLoading(true);
    try {
      const fbCred = await createUserWithEmailAndPassword(auth, cleanSignupEmail, cleanPass).catch(() => null);
      const newId = fbCred?.user?.uid || generateUserId();
      const newUser: User = {
        id: newId,
        uid: newId,
        displayId: generateUserId(),
        name: formData.name.trim(),
        mobile: formData.mobile.trim(),
        email: cleanSignupEmail,
        password: cleanPass,
        role: 'STUDENT',
        classLevel: '10',
        schoolId: DEFAULT_SCHOOL_ID,
        credits: 50,
        streak: 1,
        totalScore: 0,
        profileCompleted: true,
        provider: fbCred?.user ? 'firebase_auth' : 'email_password',
        emailVerified: true,
        createdAt: new Date().toISOString()
      };

      await saveUserToLive(newUser, { immediate: true });
      localStorage.setItem('nst_last_registered_id', newId);

      // Auto-dispatch official welcome message & set welcome celebratory popup flag
      try {
        void dispatchOfficialSchoolWelcomeMessage(newUser, { force: true, triggerPopup: true });
        localStorage.setItem(`nst_show_welcome_popup_${newUser.id}`, 'true');
      } catch {}

      triggerLoginSuccess(newUser);
    } catch (err: any) {
      setError(err?.message || 'Account create nahi ho saka.');
      setLoading(false);
    }
  };

  // ── FORGOT PASSWORD RESET SUBMIT ──────────────────────────────────────────
  const handleForgotPasswordResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryUserObj) return;
    setError(null);

    const newPass = recoveryNewPassword.trim();
    const confirmPass = recoveryConfirmPassword.trim();

    if (newPass.length < 6) {
      setError('Naya password kam se kam 6 characters ka hona chahiye.');
      return;
    }
    if (newPass !== confirmPass) {
      setError('Dono password match nahi ho rahe hain. Dobara check karein.');
      return;
    }

    setLoading(true);
    try { sessionStorage.setItem('nst_auth_in_progress', '1'); } catch {}
    try {
      const cleanRecoveryEmail = (recoveryEmailInput || recoveryUserObj.email || '').trim().toLowerCase();
      let updatedUser: any = null;

      if (recoveryResetProofToken && cleanRecoveryEmail) {
        const resetRes = await fetch('/api/auth/complete-password-reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanRecoveryEmail,
            newPassword: newPass,
            verificationToken: recoveryResetProofToken,
          }),
        });
        const resetData = await resetRes.json().catch(() => ({}));
        if (!resetRes.ok || !resetData?.ok || !resetData?.userProfile) {
          throw new Error(resetData?.error || 'Password reset server par save nahi ho saka.');
        }
        setRecoveryResetProofToken('');
        if (resetData.appSessionToken) {
          setAppSessionToken(String(resetData.appSessionToken));
        }
        if (resetData.firebaseCustomToken) {
          await signInWithCustomToken(auth, resetData.firebaseCustomToken).catch(() => null);
        } else if (
          auth.currentUser &&
          !auth.currentUser.isAnonymous &&
          String(auth.currentUser.email || '').trim().toLowerCase() !== cleanRecoveryEmail
        ) {
          await signOut(auth).catch(() => {});
        }
        if (
          auth.currentUser &&
          String(auth.currentUser.email || '').trim().toLowerCase() === cleanRecoveryEmail
        ) {
          await updatePassword(auth.currentUser, newPass).catch(() => {});
        }
        updatedUser = resetData.userProfile;
        if (!isSuperAdminEmailClean(updatedUser.email) && (!updatedUser.schoolId || updatedUser.role === 'STUDENT')) {
          const schoolProf = await getSchoolUserProfile(updatedUser.uid || updatedUser.id, updatedUser.email).catch(() => null);
          if (schoolProf) {
            updatedUser = {
              ...updatedUser,
              role: schoolProf.role || updatedUser.role,
              schoolId: schoolProf.schoolId || updatedUser.schoolId || '',
              ...(schoolProf.role === 'SCHOOL_ADMIN' ? { schoolRole: 'SCHOOL_ADMIN' } : {}),
            };
          }
        }
        if (!resetData.serverPersisted) {
          await saveUserToLive(
            {
              ...updatedUser,
              password: newPass,
              recoveryPassword: newPass,
              passwordUpdatedAt: updatedUser.passwordUpdatedAt || new Date().toISOString(),
              emailVerified: true,
            },
            { immediate: true }
          ).catch(() => {});
        }
      } else {
        updatedUser = {
          ...recoveryUserObj,
          password: newPass,
          recoveryPassword: newPass,
          passwordUpdatedAt: new Date().toISOString(),
          emailVerified: true,
          provider: recoveryUserObj.provider || 'email_password',
        };
        await saveUserToLive(updatedUser, { immediate: true });
        try {
          if (auth.currentUser && (auth.currentUser.uid === updatedUser.uid || auth.currentUser.email === updatedUser.email)) {
            await updatePassword(auth.currentUser, newPass).catch(() => {});
          }
        } catch {}
      }

      try {
        if (updatedUser.id) {
          localStorage.setItem(`nst_user_profile_${updatedUser.id}`, JSON.stringify(updatedUser));
        }
        const usersRaw = localStorage.getItem('nst_users');
        if (usersRaw) {
          const parsed = JSON.parse(usersRaw);
          if (Array.isArray(parsed)) {
            const nextUsers = parsed.map((u: any) => {
              if (
                u &&
                (u.id === updatedUser.id ||
                  u.uid === updatedUser.uid ||
                  (updatedUser.email && String(u.email || '').trim().toLowerCase() === String(updatedUser.email).trim().toLowerCase()))
              ) {
                const { password: _oldP, recoveryPassword: _oldRp, ...rest } = u;
                return { ...rest, passwordUpdatedAt: updatedUser.passwordUpdatedAt, emailVerified: true };
              }
              return u;
            });
            localStorage.setItem('nst_users', JSON.stringify(nextUsers));
          }
        }
        updateSavedPasskeySnapshot(updatedUser);
        setSavedPasskeys(listSavedPasskeyAccounts());
      } catch {}

      triggerAuthHaptic('success');
      triggerLoginSuccess(updatedUser);
    } catch (err: any) {
      setError(err?.message || 'Naya password save karne me samasya aayi.');
      setLoading(false);
    } finally {
      try { sessionStorage.removeItem('nst_auth_in_progress'); } catch {}
    }
  };

  const isFlipped = view === 'SIGNUP';
  const schoolBrandTitle = (() => {
    const raw = String(settings?.appName || appSettings?.appName || '').trim();
    return !raw || ['School ERP', 'LIFE MAKER', 'Life Maker', 'LIFE MAKER PUBLIC SCHOOL'].includes(raw) ? 'SCHOOL+' : raw;
  })();

  const signupPwd = formData.password || '';
  const signupPwdScore =
    (signupPwd.length >= 6 ? 1 : 0) +
    (/[A-Z]/.test(signupPwd) || /[0-9]/.test(signupPwd) ? 1 : 0) +
    (signupPwd.length >= 8 && /[^A-Za-z0-9]/.test(signupPwd) ? 1 : 0);

  const recoveryPwd = recoveryNewPassword || '';
  const recoveryPwdScore =
    (recoveryPwd.length >= 6 ? 1 : 0) +
    (/[A-Z]/.test(recoveryPwd) || /[0-9]/.test(recoveryPwd) ? 1 : 0) +
    (recoveryPwd.length >= 8 && /[^A-Za-z0-9]/.test(recoveryPwd) ? 1 : 0);

  const openRecoveryFromAuth = (prefillEmail?: string) => {
    const cleanEmail = (prefillEmail || '').includes('@') ? (prefillEmail || '').trim() : '';
    setRecoveryStep(1);
    setRecoveryUserObj(null);
    setRecoveryEmailInput(cleanEmail);
    setRecoveryNotice(null);
    setRecoveryNewPassword('');
    setRecoveryConfirmPassword('');
    setRecoveryOtpChallengeToken('');
    setRecoveryOtpCode('');
    const cd = cleanEmail ? readLocalOtpCooldown(cleanEmail) : { remainingSec: 0, sendCount: 0 };
    setOtpCooldownSec(cd.remainingSec);
    setOtpSendCount(cd.sendCount);
    setView('RECOVERY');
    setError(null);
  };

  const openSignupFromAuth = () => {
    setSignupStep(signupOtpVerifiedEmail && signupOtpVerifiedEmail === formData.email.trim().toLowerCase() ? 2 : 1);
    const cd = readLocalOtpCooldown(formData.email);
    setOtpCooldownSec(cd.remainingSec);
    setOtpSendCount(cd.sendCount);
    setView('SIGNUP');
    setError(null);
  };

  return (
    <div className="nst-auth-shell auth-surface-white min-h-screen min-h-[100dvh] w-full flex flex-col justify-between bg-white text-zinc-950 font-sans relative overflow-x-hidden select-none px-5 sm:px-8 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <CustomAlert
        isOpen={alertConfig.isOpen}
        message={alertConfig.message}
        onClose={() => {
          setAlertConfig({ ...alertConfig, isOpen: false });
          if (pendingLoginUser) onLogin(pendingLoginUser);
        }}
      />

      {showGuide && (
        <LoginGuide
          onClose={() => setShowGuide(false)}
          onOpenRecovery={() => openRecoveryFromAuth(formData.id)}
          onOpenSignup={openSignupFromAuth}
        />
      )}

      {/* ── COMPACT PROFESSIONAL TOP BAR ── */}
      <div className="w-full max-w-[420px] lg:max-w-4xl mx-auto flex items-center justify-between gap-2 py-2.5 border-b auth-border-hairline z-10 shrink-0 lm-enter">
        {onBackToWebsite ? (
          <button
            type="button"
            onClick={() => { triggerAuthHaptic('light'); onBackToWebsite(); }}
            className="auth-btn-compact inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border text-[11.5px] font-semibold tracking-tight transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <ArrowLeft size={13} className="auth-ink-muted shrink-0" />
            {backLabel === 'Website' && <Globe size={12} className="auth-ink-primary shrink-0" />}
            <span className="auth-ink-primary">{backLabel}</span>
          </button>
        ) : (
          <span className="text-xs font-extrabold auth-ink-primary tracking-wide">
            {schoolBrandTitle}
          </span>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => { triggerAuthHaptic('light'); setShowNstaAiHelp(true); }}
            className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-600 text-white text-[11.5px] font-bold tracking-tight transition-all cursor-pointer shrink-0 active:scale-95 whitespace-nowrap shadow-sm shadow-indigo-500/25"
            title="Ask NSTA AI Help"
          >
            <Sparkles size={13} className="shrink-0" />
            <span>NSTA AI</span>
          </button>
          <button
            type="button"
            onClick={() => { triggerAuthHaptic('light'); setShowGuide(true); }}
            className="auth-btn-compact inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border text-[11.5px] font-semibold tracking-tight transition-all cursor-pointer shrink-0 active:scale-95 whitespace-nowrap"
            title="Login Help Guide"
          >
            <HelpCircle size={13} className="auth-ink-primary shrink-0" />
            <span className="auth-ink-primary">Login Help</span>
          </button>
        </div>
      </div>

      {/* ── CARD-FREE FULL-PAGE AUTH STAGE ── */}
      <div className="w-full max-w-[420px] lg:max-w-4xl mx-auto flex-1 flex flex-col justify-center py-5 sm:py-8 z-10">
        <div className="w-full lg:grid lg:grid-cols-12 lg:gap-12 lg:items-center">
          {/* Desktop Brand Panel (No Card, Hairline Divider Only) */}
          <div className="hidden lg:flex lg:col-span-6 flex-col justify-center space-y-6 lg:border-r auth-border-hairline lg:pr-10 lm-enter">
            <div className="flex items-center gap-4">
              <div className="relative w-14 h-14 rounded-2xl auth-surface-white flex items-center justify-center p-1.5 border auth-border-hairline shrink-0">
                <GraduationCap size={26} className="auth-ink-primary" />
                <img
                  src={settings?.appLogo || '/icons/icon-512.png?v=4'}
                  alt="SCHOOL+"
                  referrerPolicy="no-referrer"
                  className="absolute inset-1.5 w-[calc(100%-0.75rem)] h-[calc(100%-0.75rem)] object-contain rounded-xl bg-white"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                />
              </div>
              <div>
                <h1 className="text-3xl font-black tracking-tight auth-ink-primary leading-tight [text-wrap:balance]">
                  {schoolBrandTitle}
                </h1>
                <p className="text-sm font-semibold auth-ink-muted mt-0.5">
                  Digital Smart Campus &amp; School ERP
                </p>
              </div>
            </div>

            <p className="text-base auth-ink-secondary leading-relaxed max-w-md">
              Ek hi surakshit portal par attendance alerts, digital ID card login, fees receipt, aur live classes access karein.
            </p>

            <div className="border-t auth-border-hairline pt-5 space-y-3.5 text-sm auth-ink-secondary font-medium">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg auth-surface-soft border auth-border-hairline flex items-center justify-center shrink-0">
                  <ScanFace size={16} className="auth-ink-primary" />
                </div>
                <span>Instant Face ID aur Student/Staff QR Card sign-in</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg auth-surface-soft border auth-border-hairline flex items-center justify-center shrink-0">
                  <ShieldCheck size={16} className="auth-ink-primary" />
                </div>
                <span>Real-time lock-screen voice attendance &amp; notice alerts</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg auth-surface-soft border auth-border-hairline flex items-center justify-center shrink-0">
                  <School size={16} className="auth-ink-primary" />
                </div>
                <span>Parent, Student, Teacher, Driver aur Admin unified access</span>
              </div>
            </div>
          </div>

          {/* Direct Full-Page Auth Form Column (No Box/Card Wrapper) */}
          <div className="lg:col-span-6 w-full max-w-[400px] mx-auto flex flex-col">
            {/* Mobile Brand Lockup Directly on Pure White Page */}
            <header className="flex lg:hidden items-center gap-3 mb-6 lm-enter">
              <div className="relative w-11 h-11 rounded-xl auth-surface-white flex items-center justify-center p-1 border auth-border-hairline shrink-0">
                <GraduationCap size={20} className="auth-ink-primary" />
                <img
                  src={settings?.appLogo || '/icons/icon-512.png?v=4'}
                  alt="SCHOOL+"
                  referrerPolicy="no-referrer"
                  className="absolute inset-1 w-[calc(100%-0.5rem)] h-[calc(100%-0.5rem)] object-contain rounded-lg bg-white"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                />
              </div>
              <div className="min-w-0 text-left">
                <h1 className="text-lg font-black tracking-tight auth-ink-primary leading-tight truncate">
                  {schoolBrandTitle}
                </h1>
                <p className="text-xs font-medium auth-ink-muted">
                  Digital Smart Campus
                </p>
              </div>
            </header>

            <div className="w-full">
              {/* ── ERROR NOTICE ── */}
              {error && (
                <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-between gap-2 lm-shake">
                  <div className="flex items-center gap-2 min-w-0">
                    <XCircle size={15} className="shrink-0 text-rose-600" />
                    <span className="break-words">{error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    className="text-rose-600 hover:text-rose-900 font-bold p-1 shrink-0 cursor-pointer"
                    aria-label="Dismiss error"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* ── SUB-VIEW: FORGOT PASSWORD (EMAIL + OTP -> NEW PASSWORD) ── */}
              {view === 'RECOVERY' && (
                <div key="auth-recovery" className="w-full space-y-5 lm-enter">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl auth-surface-soft auth-ink-primary flex items-center justify-center border auth-border-hairline shrink-0">
                        <KeyRound size={18} />
                      </div>
                      <span className="text-[11px] font-bold auth-ink-muted uppercase tracking-wider tabular-nums">
                        Step {recoveryStep} of 3
                      </span>
                    </div>

                    {/* Minimal 3-Step Track */}
                    <div className="grid grid-cols-3 gap-2 mb-4">
                      {[
                        { num: 1, label: '01 · Email' },
                        { num: 2, label: '02 · OTP' },
                        { num: 3, label: '03 · Reset' },
                      ].map((item) => {
                        const isDone = recoveryStep > item.num;
                        const isActive = recoveryStep === item.num;
                        return (
                          <div key={item.num} className="space-y-1.5">
                            <div
                              className={`h-[3px] rounded-full transition-all duration-200 ${
                                isDone
                                  ? 'bg-emerald-600'
                                  : isActive
                                  ? 'bg-zinc-950'
                                  : 'bg-zinc-200'
                              }`}
                            />
                            <p
                              className={`text-[10.5px] font-bold tabular-nums truncate ${
                                isDone
                                  ? 'text-emerald-700'
                                  : isActive
                                  ? 'auth-ink-primary'
                                  : 'auth-ink-muted'
                              }`}
                            >
                              {item.label}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    <h2 className="text-2xl sm:text-[26px] font-black auth-ink-primary tracking-tight">
                      {recoveryStep === 3
                        ? 'Set New Password'
                        : recoveryStep === 2
                        ? 'Verify Email OTP'
                        : 'Forgot Password'}
                    </h2>
                    <p className="text-xs sm:text-sm auth-ink-secondary mt-1">
                      {recoveryStep === 1
                        ? 'Apna registered Gmail / Email daalein — password reset OTP bheja jayega'
                        : recoveryStep === 2
                        ? 'Email par aaya 6-digit OTP darj karke verify karein'
                        : 'OTP verify ho gaya — ab apna naya password banayein'}
                    </p>
                  </div>

                  {recoveryNotice && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-start gap-2">
                      <CheckCircle2 size={15} className="shrink-0 mt-0.5 text-emerald-700" />
                      <span>{recoveryNotice}</span>
                    </div>
                  )}

                  {recoveryStep === 1 && (
                    <form onSubmit={handleSendForgotPasswordOtp} className="space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold auth-ink-primary block">
                          Registered Email / Gmail Address
                        </label>
                        <div className="relative flex items-center">
                          <Mail size={16} className="absolute left-3.5 auth-ink-muted pointer-events-none" />
                          <input
                            type="email"
                            required
                            placeholder="name@gmail.com"
                            value={recoveryEmailInput}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setRecoveryEmailInput(nextVal);
                              setError(null);
                              const cd = readLocalOtpCooldown(nextVal);
                              setOtpCooldownSec(cd.remainingSec);
                              setOtpSendCount(cd.sendCount);
                            }}
                            autoCapitalize="none"
                            className="w-full rounded-xl pl-10 pr-3.5 py-3 text-sm border font-medium outline-none transition"
                          />
                        </div>
                        {recoveryEmailInput.trim().length > 0 && !recoveryEmailInput.includes('@') && (
                          <div className="flex justify-end pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                const nextVal = `${recoveryEmailInput.trim()}@gmail.com`;
                                setRecoveryEmailInput(nextVal);
                                const cd = readLocalOtpCooldown(nextVal);
                                setOtpCooldownSec(cd.remainingSec);
                                setOtpSendCount(cd.sendCount);
                              }}
                              className="text-[11px] font-bold auth-ink-primary hover:underline cursor-pointer whitespace-nowrap"
                            >
                              + @gmail.com add karein
                            </button>
                          </div>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={recoveryOtpSending || otpCooldownSec > 0}
                        className="auth-btn-black w-full min-h-[48px] py-3 rounded-xl text-sm font-black tracking-wider disabled:opacity-60 transition-all duration-200 flex items-center justify-center gap-2 uppercase cursor-pointer active:scale-[0.98] whitespace-nowrap"
                      >
                        {recoveryOtpSending ? (
                          <Loader2 size={16} className="animate-spin" />
                        ) : otpCooldownSec > 0 ? (
                          <span className="auth-btn-shimmer-text tabular-nums">WAIT {formatOtpCooldown(otpCooldownSec)}</span>
                        ) : (
                          <span className="auth-btn-shimmer-text">SEND RESET OTP</span>
                        )}
                        <ArrowRight size={16} />
                      </button>
                    </form>
                  )}

                  {recoveryStep === 2 && (
                    <form onSubmit={handleVerifyRecoveryEmailOtp} className="space-y-4">
                      <div className="p-3 rounded-xl auth-surface-soft border auth-border-hairline flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold auth-ink-primary truncate">
                          {recoveryOtpSentToMasked || recoveryEmailInput}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setRecoveryStep(1);
                            setRecoveryOtpChallengeToken('');
                            setRecoveryOtpCode('');
                            setRecoveryNotice(null);
                            setError(null);
                          }}
                          className="font-bold auth-ink-primary hover:underline shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          Change Email
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold auth-ink-primary block">
                          6-Digit Verification OTP
                        </label>
                        <div className="relative flex items-center">
                          <ShieldCheck size={16} className="absolute left-3.5 auth-ink-primary pointer-events-none" />
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            required
                            placeholder="Enter 6-digit OTP"
                            value={recoveryOtpCode}
                            onChange={(e) => {
                              setRecoveryOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                              setError(null);
                            }}
                            className="w-full rounded-xl pl-10 pr-3.5 py-3 text-base border font-mono font-bold tracking-[0.25em] placeholder:text-sm placeholder:font-sans placeholder:tracking-normal outline-none transition tabular-nums"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={recoveryOtpVerifying}
                        className="auth-btn-black w-full min-h-[48px] py-3 rounded-xl text-sm font-black tracking-wider transition flex items-center justify-center gap-2 uppercase cursor-pointer active:scale-[0.98] whitespace-nowrap"
                      >
                        {recoveryOtpVerifying ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                        <span className="auth-btn-shimmer-text">{recoveryOtpVerifying ? 'VERIFYING...' : 'VERIFY OTP'}</span>
                      </button>

                      <div className="flex items-center justify-between text-xs pt-0.5">
                        <span className="auth-ink-muted">
                          OTP nahi mila? Spam folder check karein
                        </span>
                        <button
                          type="button"
                          disabled={recoveryOtpSending || otpCooldownSec > 0}
                          onClick={handleSendForgotPasswordOtp}
                          className="font-bold auth-ink-primary disabled:opacity-40 hover:underline cursor-pointer whitespace-nowrap tabular-nums"
                        >
                          {recoveryOtpSending
                            ? 'Sending...'
                            : otpCooldownSec > 0
                            ? `Resend (${formatOtpCooldown(otpCooldownSec)})`
                            : 'Resend OTP'}
                        </button>
                      </div>
                    </form>
                  )}

                  {recoveryStep === 3 && (
                    <form onSubmit={handleForgotPasswordResetSubmit} className="space-y-3.5">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold auth-ink-primary block">
                          Naya Password
                        </label>
                        <div className="relative flex items-center">
                          <Lock size={16} className="absolute left-3.5 auth-ink-muted pointer-events-none" />
                          <input
                            type={showRecoveryNewPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            placeholder="Kam se kam 6 characters"
                            value={recoveryNewPassword}
                            onChange={(e) => { setRecoveryNewPassword(e.target.value); setError(null); }}
                            className="w-full rounded-xl pl-10 pr-11 py-3 text-sm border outline-none transition font-medium"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRecoveryNewPassword((v) => !v)}
                            className="absolute right-1.5 min-w-[40px] min-h-[40px] flex items-center justify-center auth-ink-muted hover:text-zinc-950 cursor-pointer rounded-lg"
                            aria-label={showRecoveryNewPassword ? 'Hide password' : 'Show password'}
                          >
                            {showRecoveryNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        {recoveryPwd.length > 0 && (
                          <div className="flex items-center gap-2 pt-1">
                            <div className="flex-1 grid grid-cols-3 gap-1">
                              {[1, 2, 3].map((lvl) => (
                                <div
                                  key={lvl}
                                  className={`h-1 rounded-full transition-colors ${
                                    recoveryPwdScore >= lvl
                                      ? recoveryPwdScore === 3
                                        ? 'bg-emerald-600'
                                        : recoveryPwdScore === 2
                                        ? 'bg-zinc-700'
                                        : 'bg-rose-500'
                                      : 'bg-zinc-200'
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="text-[10.5px] font-bold auth-ink-muted whitespace-nowrap">
                              {recoveryPwdScore === 3 ? 'Strong' : recoveryPwdScore === 2 ? 'Good' : 'Min 6 chars'}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold auth-ink-primary block">
                          Confirm New Password
                        </label>
                        <div className="relative flex items-center">
                          <ShieldCheck size={16} className="absolute left-3.5 auth-ink-muted pointer-events-none" />
                          <input
                            type={showRecoveryNewPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            placeholder="Naya password dobara daalein"
                            value={recoveryConfirmPassword}
                            onChange={(e) => { setRecoveryConfirmPassword(e.target.value); setError(null); }}
                            className="w-full rounded-xl pl-10 pr-3.5 py-3 text-sm border outline-none transition font-medium"
                          />
                        </div>
                        {recoveryConfirmPassword.length > 0 && (
                          <p className={`text-[11px] font-semibold ${recoveryConfirmPassword === recoveryNewPassword ? 'text-emerald-700' : 'text-rose-600'}`}>
                            {recoveryConfirmPassword === recoveryNewPassword ? 'Passwords match' : 'Passwords do not match'}
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="auth-btn-black w-full min-h-[48px] py-3 rounded-xl text-sm font-black tracking-wider transition flex items-center justify-center gap-2 uppercase cursor-pointer active:scale-[0.98] whitespace-nowrap"
                      >
                        {loading ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                        <span className="auth-btn-shimmer-text">CHANGE PASSWORD &amp; LOGIN</span>
                      </button>
                    </form>
                  )}

                  <div className="pt-3 border-t auth-border-hairline text-center">
                    <p className="text-xs auth-ink-muted">
                      Wapas login par jaane ke liye:{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setView('LOGIN');
                          setRecoveryStep(1);
                          setRecoveryNotice(null);
                          setError(null);
                        }}
                        className="font-black auth-ink-primary hover:underline cursor-pointer py-1 whitespace-nowrap"
                      >
                        Login karein
                      </button>
                    </p>
                  </div>
                </div>
              )}

              {/* ── SUB-VIEW: LOGIN (PASSWORD ONLY — NO OTP TAB) ── */}
              {view === 'LOGIN' && (
                <div key="auth-login" className="w-full space-y-5 lm-enter">
                  <div>
                    <h2 className="text-2xl sm:text-[26px] font-black auth-ink-primary tracking-tight leading-tight">
                      Welcome Back
                    </h2>
                    <p className="text-xs sm:text-sm auth-ink-secondary mt-1">
                      Sign in with your Email &amp; Password to access your portal
                    </p>
                  </div>

                  <form onSubmit={handleLoginSubmit} className="w-full space-y-4">
                    <div className="space-y-1.5 lm-enter-delay-1">
                      <label className="text-xs font-bold auth-ink-primary block">
                        Email / Mobile / ID (Student, Staff, Driver)
                      </label>
                      <div className="relative flex items-center">
                        <UserIcon size={16} className="absolute left-3.5 auth-ink-muted pointer-events-none" />
                        <input
                          name="id"
                          type="text"
                          required
                          placeholder="name@gmail.com ya Mobile / Student ID"
                          value={formData.id}
                          onChange={handleChange}
                          className="w-full rounded-xl pl-10 pr-3.5 py-3 text-sm border font-medium outline-none transition-all duration-200"
                          autoCapitalize="none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5 lm-enter-delay-1">
                      <label className="text-xs font-bold auth-ink-primary block">
                        Password
                      </label>
                      <div className="relative flex items-center">
                        <Lock size={16} className="absolute left-3.5 auth-ink-muted pointer-events-none" />
                        <input
                          name="password"
                          type={showPassword ? "text" : "password"}
                          required
                          placeholder="Enter password"
                          value={formData.password}
                          onChange={handleChange}
                          onFocus={() => setIsPasswordFocused(true)}
                          onBlur={() => setIsPasswordFocused(false)}
                          className="w-full rounded-xl pl-10 pr-11 py-3 text-sm border font-medium outline-none transition-all duration-200"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-1.5 min-w-[40px] min-h-[40px] flex items-center justify-center auth-ink-muted hover:text-zinc-950 cursor-pointer rounded-lg"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 pt-0.5">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <label className="inline-flex items-center gap-2.5 auth-ink-secondary hover:text-zinc-950 cursor-pointer select-none font-semibold py-1">
                          <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            className="sr-only peer"
                          />
                          <span
                            className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center transition-all shrink-0 ${
                              rememberMe
                                ? 'bg-zinc-950 border-zinc-950 text-white'
                                : 'bg-white border-zinc-300 text-transparent'
                            }`}
                          >
                            <Check size={12} strokeWidth={3} />
                          </span>
                          <span>Remember me</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            triggerAuthHaptic('light');
                            openRecoveryFromAuth(formData.id);
                          }}
                          className="font-extrabold auth-ink-primary hover:underline cursor-pointer py-1 whitespace-nowrap"
                        >
                          Forgot Password?
                        </button>
                      </div>

                      {passkeyCaps.supported && (
                        <label className="inline-flex items-center gap-2.5 text-xs auth-ink-secondary hover:text-zinc-950 cursor-pointer select-none font-medium py-0.5">
                          <input
                            type="checkbox"
                            checked={enablePasskeyOnLogin}
                            onChange={(e) => setEnablePasskeyOnLogin(e.target.checked)}
                            className="sr-only peer"
                          />
                          <span
                            className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center transition-all shrink-0 ${
                              enablePasskeyOnLogin
                                ? 'bg-zinc-950 border-zinc-950 text-white'
                                : 'bg-white border-zinc-300 text-transparent'
                            }`}
                          >
                            <Check size={12} strokeWidth={3} />
                          </span>
                          <span>Save Passkey (Fingerprint / Face Lock) on this device</span>
                        </label>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      onClick={() => triggerAuthHaptic('light')}
                      className="auth-btn-black w-full min-h-[48px] py-3 rounded-xl text-sm font-black tracking-wider transition-all duration-200 flex items-center justify-center gap-2 uppercase cursor-pointer hover:-translate-y-0.5 active:scale-[0.98] whitespace-nowrap lm-enter-delay-2"
                    >
                      {loading ? <Loader2 size={16} className="animate-spin" /> : <span className="auth-btn-shimmer-text">LOGIN</span>}
                      <ArrowRight size={16} />
                    </button>

                    {/* ── UNIFIED QUICK LOGIN TRIGGER ── */}
                    <div className="pt-1 lm-enter-delay-2">
                      <button
                        type="button"
                        onClick={() => {
                          triggerAuthHaptic('light');
                          setError(null);
                          setQuickModalError(null);
                          setSavedPasskeys(listSavedPasskeyAccounts());
                          if (passkeyCaps.supported) {
                            setPasskeySyncing(true);
                            syncPasskeysFromCloud(true)
                              .then((list) => setSavedPasskeys(list))
                              .catch(() => {})
                              .finally(() => setPasskeySyncing(false));
                          }
                          setShowPasskeyDrawerInModal(false);
                          setShowPasskeyEnrollForm(false);
                          setShowQuickLoginModal(true);
                        }}
                        disabled={loading}
                        className="auth-surface-soft auth-border-hairline w-full min-h-[52px] py-2.5 px-3.5 rounded-xl text-xs sm:text-sm font-bold border hover:border-zinc-900 transition-all duration-200 flex items-center justify-between gap-3 cursor-pointer active:scale-[0.98]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg auth-surface-white border auth-border-hairline flex items-center justify-center shrink-0">
                            <Zap size={16} className="auth-ink-primary" />
                          </div>
                          <div className="text-left min-w-0">
                            <span className="block text-sm font-extrabold auth-ink-primary truncate">
                              Quick Login
                            </span>
                            <span className="block text-[11px] font-medium auth-ink-muted truncate">
                              Face ID · Passkey · QR Code
                              {savedPasskeys.length > 0 ? ` · ${savedPasskeys.length} saved` : ''}
                            </span>
                          </div>
                        </div>
                        <ArrowRight size={16} className="auth-ink-muted shrink-0" />
                      </button>
                    </div>
                  </form>

                  <div className="pt-3 border-t auth-border-hairline text-center">
                    <p className="text-xs auth-ink-muted">
                      Naya student account banana hai?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          triggerAuthHaptic('light');
                          openSignupFromAuth();
                        }}
                        className="font-black auth-ink-primary hover:underline cursor-pointer py-1 whitespace-nowrap"
                      >
                        Create Account
                      </button>
                    </p>
                  </div>
                </div>
              )}

              {/* ── SUB-VIEW: CREATE ACCOUNT (STEP 1: EMAIL + OTP -> STEP 2: NAME + PASSWORD) ── */}
              {view === 'SIGNUP' && (
                <div key="auth-signup" className="w-full space-y-5 lm-enter">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-2.5">
                      <span className="text-[11px] font-extrabold auth-ink-primary uppercase tracking-wider">
                        Student Registration
                      </span>
                      <span className="text-[11px] font-bold auth-ink-muted uppercase tracking-wider tabular-nums">
                        Step {signupStep} of 2
                      </span>
                    </div>

                    {/* 2-Step Minimalist Track */}
                    <div className="grid grid-cols-2 gap-2.5 mb-4">
                      {[
                        { num: 1, label: '01 · Verify Email' },
                        { num: 2, label: '02 · Name & Password' },
                      ].map((stepItem) => {
                        const isDone = signupStep > stepItem.num;
                        const isActive = signupStep === stepItem.num;
                        return (
                          <div key={stepItem.num} className="space-y-1.5">
                            <div
                              className={`h-[3px] rounded-full transition-all duration-200 ${
                                isDone
                                  ? 'bg-emerald-600'
                                  : isActive
                                  ? 'bg-zinc-950'
                                  : 'bg-zinc-200'
                              }`}
                            />
                            <p
                              className={`text-[11px] font-bold tabular-nums truncate ${
                                isDone
                                  ? 'text-emerald-700'
                                  : isActive
                                  ? 'auth-ink-primary'
                                  : 'auth-ink-muted'
                              }`}
                            >
                              {stepItem.label}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    <h2 className="text-2xl sm:text-[26px] font-black auth-ink-primary tracking-tight leading-tight">
                      Create Account
                    </h2>
                    <p className="text-xs sm:text-sm auth-ink-secondary mt-1">
                      {signupStep === 1
                        ? 'Pehle apna Gmail / Email OTP se verify karein'
                        : 'Email verify ho gaya — ab apna Naam aur Password banayein'}
                    </p>
                  </div>

                  {signupStep === 1 ? (
                    <div className="w-full space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold auth-ink-primary block">
                          Gmail / Email Address
                        </label>
                        <div className="relative flex items-center">
                          <Mail size={16} className="absolute left-3.5 auth-ink-muted pointer-events-none" />
                          <input
                            name="email"
                            type="email"
                            required
                            placeholder="name@gmail.com"
                            value={formData.email}
                            onChange={(e) => {
                              handleChange(e);
                              setSignupOtpNotice(null);
                              const nextEmail = e.target.value.trim().toLowerCase();
                              if (signupOtpVerifiedEmail && nextEmail !== signupOtpVerifiedEmail) {
                                setSignupOtpVerifiedEmail('');
                              }
                              const cd = readLocalOtpCooldown(nextEmail);
                              setOtpCooldownSec(cd.remainingSec);
                              setOtpSendCount(cd.sendCount);
                            }}
                            autoCapitalize="none"
                            className="w-full rounded-xl pl-10 pr-3.5 py-3 text-sm border font-medium outline-none transition"
                          />
                        </div>
                        {formData.email.trim().length > 0 && !formData.email.includes('@') && (
                          <div className="flex justify-end pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                const nextEmail = `${formData.email.trim()}@gmail.com`;
                                setFormData((prev) => ({ ...prev, email: nextEmail }));
                                setSignupOtpNotice(null);
                                const cd = readLocalOtpCooldown(nextEmail.toLowerCase());
                                setOtpCooldownSec(cd.remainingSec);
                                setOtpSendCount(cd.sendCount);
                              }}
                              className="text-[11px] font-bold auth-ink-primary hover:underline cursor-pointer whitespace-nowrap"
                            >
                              + @gmail.com add karein
                            </button>
                          </div>
                        )}
                      </div>

                      {signupOtpNotice && (
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-start gap-2">
                          <CheckCircle2 size={15} className="shrink-0 mt-0.5 text-emerald-700" />
                          <span>{signupOtpNotice}</span>
                        </div>
                      )}

                      {signupOtpChallengeToken ? (
                        <form onSubmit={handleVerifySignupEmailOtp} className="space-y-3.5">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <label className="font-bold auth-ink-primary">
                                6-Digit Email OTP
                              </label>
                              {signupOtpSentToMasked && (
                                <span className="text-[11px] auth-ink-muted">
                                  Sent to {signupOtpSentToMasked}
                                </span>
                              )}
                            </div>
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              required
                              placeholder="Enter 6-digit OTP"
                              value={signupOtpCode}
                              onChange={(e) => {
                                setSignupOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                                setError(null);
                              }}
                              className="w-full rounded-xl px-4 py-3 text-base border font-mono font-bold tracking-[0.25em] placeholder:text-sm placeholder:font-sans placeholder:tracking-normal outline-none transition tabular-nums"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={signupOtpVerifying}
                            className="auth-btn-black w-full min-h-[48px] py-3 rounded-xl text-sm font-black tracking-wider transition-all flex items-center justify-center gap-2 uppercase cursor-pointer active:scale-[0.98] whitespace-nowrap"
                          >
                            {signupOtpVerifying ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                            <span className="auth-btn-shimmer-text">{signupOtpVerifying ? 'VERIFYING...' : 'VERIFY EMAIL & CONTINUE'}</span>
                          </button>

                          <div className="flex items-center justify-between text-xs pt-0.5">
                            <span className="auth-ink-muted">
                              Spam/Promotions folder check karein
                            </span>
                            <button
                              type="button"
                              disabled={signupOtpSending || otpCooldownSec > 0}
                              onClick={handleSendSignupEmailOtp}
                              className="font-bold auth-ink-primary disabled:opacity-40 hover:underline cursor-pointer whitespace-nowrap tabular-nums"
                            >
                              {signupOtpSending
                                ? 'Sending...'
                                : otpCooldownSec > 0
                                ? `Resend (${formatOtpCooldown(otpCooldownSec)})`
                                : 'Resend OTP'}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="px-3.5 py-2.5 rounded-xl auth-surface-soft border auth-border-hairline flex items-center gap-2.5 text-xs auth-ink-secondary">
                            <ShieldCheck size={16} className="auth-ink-primary shrink-0" />
                            <span>6-digit OTP verification ke baad turant Student ID generate hogi.</span>
                          </div>

                          <button
                            type="button"
                            disabled={signupOtpSending || otpCooldownSec > 0}
                            onClick={handleSendSignupEmailOtp}
                            className="auth-btn-black w-full min-h-[48px] py-3 rounded-xl text-sm font-black tracking-wider disabled:opacity-60 transition-all duration-200 flex items-center justify-center gap-2 uppercase cursor-pointer active:scale-[0.98] whitespace-nowrap"
                          >
                            {signupOtpSending ? (
                              <Loader2 size={16} className="animate-spin" />
                            ) : otpCooldownSec > 0 ? (
                              <span className="auth-btn-shimmer-text tabular-nums">WAIT {formatOtpCooldown(otpCooldownSec)}</span>
                            ) : (
                              <span className="auth-btn-shimmer-text">SEND EMAIL OTP</span>
                            )}
                            <ArrowRight size={16} />
                          </button>
                        </>
                      )}
                    </div>
                  ) : (
                    <form onSubmit={handleSignupSubmit} className="w-full space-y-3.5">
                      <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 size={15} className="shrink-0 text-emerald-700" />
                          <span className="font-bold text-emerald-950 truncate">
                            {signupOtpVerifiedEmail}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSignupStep(1);
                            setSignupOtpVerifiedEmail('');
                            setSignupOtpNotice(null);
                            setError(null);
                          }}
                          className="font-bold auth-ink-primary hover:underline shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          Change
                        </button>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold auth-ink-primary">Full Name</label>
                        <div className="relative flex items-center">
                          <UserIcon size={16} className="absolute left-3.5 auth-ink-muted pointer-events-none" />
                          <input
                            name="name"
                            type="text"
                            required
                            placeholder="Poora Naam (Full Name)"
                            value={formData.name}
                            onChange={handleChange}
                            className="w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm border font-medium outline-none transition"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold auth-ink-primary">Mobile Number (Optional)</label>
                        <div className="relative flex items-center">
                          <Phone size={16} className="absolute left-3.5 auth-ink-muted pointer-events-none" />
                          <input
                            name="mobile"
                            type="tel"
                            placeholder="10-digit Mobile Number"
                            value={formData.mobile}
                            onChange={handleChange}
                            className="w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm border font-medium outline-none transition"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold auth-ink-primary">Create Password</label>
                        <div className="relative flex items-center">
                          <Lock size={16} className="absolute left-3.5 auth-ink-muted pointer-events-none" />
                          <input
                            name="password"
                            type={showPassword ? "text" : "password"}
                            required
                            minLength={6}
                            placeholder="Kam se kam 6 characters"
                            value={formData.password}
                            onChange={handleChange}
                            className="w-full rounded-xl pl-10 pr-11 py-2.5 text-sm border font-medium outline-none transition"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-1.5 min-w-[40px] min-h-[40px] flex items-center justify-center auth-ink-muted hover:text-zinc-950 cursor-pointer rounded-lg"
                            aria-label={showPassword ? "Hide password" : "Show password"}
                          >
                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        {signupPwd.length > 0 && (
                          <div className="flex items-center gap-2 pt-1">
                            <div className="flex-1 grid grid-cols-3 gap-1">
                              {[1, 2, 3].map((lvl) => (
                                <div
                                  key={lvl}
                                  className={`h-1 rounded-full transition-colors ${
                                    signupPwdScore >= lvl
                                      ? signupPwdScore === 3
                                        ? 'bg-emerald-600'
                                        : signupPwdScore === 2
                                        ? 'bg-zinc-700'
                                        : 'bg-rose-500'
                                      : 'bg-zinc-200'
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="text-[10.5px] font-bold auth-ink-muted whitespace-nowrap">
                              {signupPwdScore === 3 ? 'Strong' : signupPwdScore === 2 ? 'Good' : 'Min 6 chars'}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold auth-ink-primary">Confirm Password</label>
                        <div className="relative flex items-center">
                          <ShieldCheck size={16} className="absolute left-3.5 auth-ink-muted pointer-events-none" />
                          <input
                            name="confirmPassword"
                            type={showPassword ? "text" : "password"}
                            required
                            minLength={6}
                            placeholder="Password dobara daalein"
                            value={formData.confirmPassword}
                            onChange={handleChange}
                            className="w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm border font-medium outline-none transition"
                          />
                        </div>
                        {formData.confirmPassword.length > 0 && (
                          <p className={`text-[11px] font-semibold ${formData.confirmPassword === formData.password ? 'text-emerald-700' : 'text-rose-600'}`}>
                            {formData.confirmPassword === formData.password ? 'Passwords match' : 'Passwords do not match'}
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="auth-btn-black w-full min-h-[48px] py-3 rounded-xl text-sm font-black tracking-wider transition-all flex items-center justify-center gap-2 uppercase cursor-pointer active:scale-[0.98] mt-1 whitespace-nowrap"
                      >
                        {loading ? <Loader2 size={16} className="animate-spin" /> : <span className="auth-btn-shimmer-text">CREATE ACCOUNT</span>}
                        <CheckCircle2 size={16} />
                      </button>
                    </form>
                  )}

                  <div className="pt-3 border-t auth-border-hairline text-center">
                    <p className="text-xs auth-ink-muted">
                      Pehle se account hai?{' '}
                      <button
                        type="button"
                        onClick={() => { triggerAuthHaptic('light'); setView('LOGIN'); setError(null); }}
                        className="font-black auth-ink-primary hover:underline cursor-pointer py-1 whitespace-nowrap"
                      >
                        Login karein
                      </button>
                    </p>
                  </div>
                </div>
              )}

              {/* ── SUB-VIEW: SUCCESS ID ── */}
              {view === 'SUCCESS_ID' && (
                <div key="auth-success" className="w-full text-center space-y-5 lm-enter">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto border border-emerald-200">
                    <CheckCircle2 size={24} />
                  </div>
                  <div>
                    <h3 className="text-2xl font-black auth-ink-primary">Account Ban Gaya!</h3>
                    <p className="text-xs auth-ink-muted mt-1">Yeh aapki permanent NSTA Student ID hai:</p>
                  </div>

                  <div className="p-3.5 auth-surface-soft border auth-border-hairline rounded-xl flex items-center justify-between gap-2">
                    <span className="font-mono text-base sm:text-lg font-black auth-ink-primary tabular-nums">{generatedId}</span>
                    <button
                      type="button"
                      onClick={handleCopyId}
                      className="auth-btn-compact px-3 min-h-[38px] rounded-lg border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                      <span>{copied ? 'Copied!' : 'Copy'}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (pendingLoginUser) onLogin(pendingLoginUser);
                    }}
                    className="auth-btn-black w-full min-h-[48px] py-3 rounded-xl font-bold text-xs uppercase tracking-wider transition cursor-pointer active:scale-[0.98] whitespace-nowrap"
                  >
                    <span className="auth-btn-shimmer-text">Start Learning Now</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* FOOTER */}
      <footer className="w-full max-w-[420px] lg:max-w-4xl mx-auto text-center pt-3 pb-1 border-t auth-border-hairline z-10 text-xs auth-ink-muted shrink-0 font-medium">
        <p>{schoolBrandTitle} · Smart School ERP &amp; Learning Portal</p>
      </footer>

      {/* ── ID CARD QR SCANNER MODAL (+ 2-FACTOR DEVICE VERIFICATION) ── */}
      {showQrModal && (
        <div className="nst-auth-backdrop fixed inset-0 z-[99999] backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="nst-auth-sheet auth-surface-white auth-border-hairline w-full max-w-sm rounded-2xl border p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b auth-border-hairline">
              <div className="flex items-center gap-2">
                {pendingQrFactorChallenge ? (
                  <ShieldCheck size={19} className="text-emerald-600" />
                ) : (
                  <QrCode size={19} className="auth-ink-primary" />
                )}
                <h3 className="text-sm font-black tracking-wide auth-ink-primary">
                  {pendingQrFactorChallenge ? 'Device & Identity Verification' : 'ID Card QR Scanner'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopScanner();
                  setPendingQrFactorChallenge(null);
                  setQrFactorError(null);
                  setShowQrModal(false);
                }}
                className="auth-btn-compact min-w-[34px] min-h-[34px] rounded-lg border flex items-center justify-center auth-ink-secondary transition cursor-pointer"
                aria-label="Close QR scanner"
              >
                <X size={16} />
              </button>
            </div>

            {pendingQrFactorChallenge ? (
              <form onSubmit={handleVerifyQrSecondFactor} className="space-y-4">
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800">
                      ✓ QR ID Verified
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-zinc-900 text-[10px] font-mono tabular-nums">
                      {pendingQrFactorChallenge.user.displayId}
                    </span>
                  </div>
                  <p className="text-sm font-black text-zinc-950">
                    {pendingQrFactorChallenge.user.name}
                  </p>
                  {pendingQrFactorChallenge.schoolName && (
                    <p className="text-[11px] text-zinc-700">
                      {pendingQrFactorChallenge.schoolName}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold auth-ink-primary block">
                    {pendingQrFactorChallenge.kind === 'STUDENT'
                      ? 'सुरक्षा सत्यापन: अभिभावक मोबाइल (पूरा या अंतिम 4 अंक) या जन्मतिथि दर्ज करें'
                      : 'सुरक्षा सत्यापन: पंजीकृत मोबाइल नंबर (या अंतिम 4 अंक / Staff ID) दर्ज करें'}
                  </label>
                  {pendingQrFactorChallenge.maskedPhone && (
                    <p className="text-[11px] auth-ink-secondary font-semibold tabular-nums">
                      Registered Mobile Hint: {pendingQrFactorChallenge.maskedPhone}
                    </p>
                  )}
                  <input
                    type="text"
                    autoFocus
                    required
                    value={qrFactorInput}
                    onChange={(e) => {
                      setQrFactorInput(e.target.value);
                      setQrFactorError(null);
                    }}
                    placeholder={
                      pendingQrFactorChallenge.kind === 'STUDENT'
                        ? 'Mobile Last 4 Digits / Full Mobile / YYYY-MM-DD'
                        : 'Registered Mobile / Last 4 Digits / ID'
                    }
                    className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none"
                  />
                  <p className="text-[10.5px] auth-ink-muted leading-relaxed">
                    सुरक्षा कारणों से केवल प्रिंटेड QR से सीधा लॉगिन नहीं होता; डिवाइस सत्यापन आवश्यक है।
                  </p>
                </div>

                {qrFactorError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                    {qrFactorError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingQrFactorChallenge(null);
                      setQrFactorError(null);
                      startScanner();
                    }}
                    className="auth-btn-compact min-h-[44px] py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer whitespace-nowrap"
                  >
                    Scan Another QR
                  </button>
                  <button
                    type="submit"
                    disabled={qrFactorVerifying}
                    className="auth-btn-black min-h-[44px] py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    {qrFactorVerifying ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                    <span className="auth-btn-shimmer-text">Verify &amp; Login</span>
                  </button>
                </div>
              </form>
            ) : (
              <>
                <p className="text-xs auth-ink-muted text-center">
                  Student, Teacher ya Driver ID Card ka QR code camera ke saamne laayein
                </p>

                {/* Camera Scanner Viewport */}
                <div className="relative w-full aspect-square bg-zinc-950 rounded-2xl overflow-hidden border auth-border-hairline flex items-center justify-center">
                  <div id="auth-qr-reader" className="w-full h-full" />
                  <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-amber-400/80 rounded-2xl flex items-center justify-center" />
                </div>

                {/* Action Buttons */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={switchCamera}
                    className="auth-btn-compact min-h-[44px] py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw size={14} />
                    Flip Camera
                  </button>

                  <label className="auth-btn-compact min-h-[44px] py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer text-center whitespace-nowrap">
                    <Upload size={14} />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        handleFileUpload(e);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    stopScanner();
                    setShowQrModal(false);
                  }}
                  className="auth-btn-compact w-full min-h-[44px] py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── UNIFIED QUICK LOGIN MODAL (FACE ID · PASSKEY · QR CODE) ── */}
      {showQuickLoginModal && (
        <div
          onClick={() => !passkeyBusy && setShowQuickLoginModal(false)}
          className="nst-auth-backdrop fixed inset-0 z-[99990] backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="nst-auth-sheet auth-surface-white auth-border-hairline w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border shadow-2xl p-5 sm:p-6 space-y-4 max-h-[88dvh] overflow-y-auto pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <div className="w-10 h-1 bg-zinc-200 rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-black auth-ink-primary tracking-tight">
                  Quick Login
                </h3>
                <p className="text-xs auth-ink-muted">
                  Apna fast sign-in option chunein
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickLoginModal(false)}
                className="auth-btn-compact min-w-[36px] min-h-[36px] rounded-lg border flex items-center justify-center auth-ink-secondary transition cursor-pointer"
                aria-label="Close quick login"
              >
                <X size={17} />
              </button>
            </div>

            {quickModalError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-start gap-2">
                <XCircle size={15} className="shrink-0 mt-0.5 text-rose-600" />
                <span>{quickModalError}</span>
              </div>
            )}

            <div className="space-y-2.5">
              {/* Option 1: Face ID Login */}
              <button
                type="button"
                disabled={passkeyBusy}
                onClick={() => {
                  triggerAuthHaptic('light');
                  setShowQuickLoginModal(false);
                  setShowFaceLoginModal(true);
                }}
                className="auth-surface-soft auth-border-hairline w-full min-h-[60px] p-3.5 rounded-xl border hover:border-zinc-900 flex items-center justify-between gap-3 transition cursor-pointer active:scale-[0.98]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg auth-surface-white border auth-border-hairline flex items-center justify-center shrink-0">
                    <ScanFace size={19} className="auth-ink-primary" />
                  </div>
                  <div className="text-left min-w-0">
                    <span className="block text-sm font-black auth-ink-primary truncate">
                      Face ID Login
                    </span>
                    <span className="block text-xs auth-ink-muted truncate">
                      Camera AI face scan se instant login
                    </span>
                  </div>
                </div>
                <ArrowRight size={16} className="auth-ink-muted shrink-0" />
              </button>

              {/* Option 2: Passkey (Fingerprint / Mobile Face Lock) */}
              <div className="rounded-xl border auth-border-hairline auth-surface-soft overflow-hidden">
                <button
                  type="button"
                  disabled={passkeyBusy}
                  onClick={() => {
                    triggerAuthHaptic('light');
                    setQuickModalError(null);
                    if (!passkeyCaps.supported) {
                      setQuickModalError('Is device ya browser me Fingerprint / Passkey support uplabdh nahi hai.');
                      return;
                    }
                    if (savedPasskeys.length === 1 && !showPasskeyDrawerInModal && !showPasskeyEnrollForm) {
                      void handlePasskeyUnlock(savedPasskeys[0]);
                      return;
                    }
                    setShowPasskeyDrawerInModal((prev) => !prev);
                    if (savedPasskeys.length === 0) {
                      setShowPasskeyEnrollForm(true);
                    }
                  }}
                  className="w-full min-h-[60px] p-3.5 hover:bg-zinc-100/70 flex items-center justify-between gap-3 transition cursor-pointer active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg auth-surface-white border auth-border-hairline flex items-center justify-center shrink-0">
                      {passkeyBusy ? (
                        <Loader2 size={19} className="animate-spin auth-ink-primary" />
                      ) : (
                        <Fingerprint size={19} className="auth-ink-primary" />
                      )}
                    </div>
                    <div className="text-left min-w-0">
                      <span className="block text-sm font-black auth-ink-primary truncate">
                        Passkey
                      </span>
                      <span className="block text-xs auth-ink-muted truncate">
                        {savedPasskeys.length === 1
                          ? `1-Tap Unlock · ${savedPasskeys[0].name}`
                          : savedPasskeys.length > 1
                          ? `${savedPasskeys.length} saved accounts · Fingerprint / Face Lock`
                          : `${passkeyCaps.label} se link karein`}
                      </span>
                    </div>
                  </div>
                  <ArrowRight size={16} className="auth-ink-muted shrink-0" />
                </button>

                {passkeyCaps.supported && (
                  <div className="px-3.5 pb-2.5 flex items-center justify-between gap-2 border-t auth-border-hairline pt-2">
                    <span className="text-[11px] font-medium auth-ink-muted flex items-center gap-1.5 truncate">
                      <Smartphone size={12} className="shrink-0" />
                      <span>
                        {passkeySyncing
                          ? 'Syncing saved passkeys...'
                          : passkeyCaps.hasAndroidBiometric
                          ? 'Native APK Lock · Cloud Synced'
                          : 'Device Passkey · Cloud Synced'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickModalError(null);
                        setShowPasskeyDrawerInModal((prev) => !prev);
                        if (savedPasskeys.length === 0) setShowPasskeyEnrollForm(true);
                      }}
                      className="text-[11px] font-bold auth-ink-primary hover:underline py-1 whitespace-nowrap cursor-pointer"
                    >
                      {showPasskeyDrawerInModal ? 'Hide options' : savedPasskeys.length > 0 ? 'Manage / Link ID' : 'Link ID'}
                    </button>
                  </div>
                )}

                {showPasskeyDrawerInModal && passkeyCaps.supported && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t auth-border-hairline space-y-2.5 auth-surface-white">
                    {passkeyCaps.hasWebAuthn && (
                      <button
                        type="button"
                        disabled={passkeyBusy}
                        onClick={handleDiscoverablePasskeyUnlock}
                        className="w-full min-h-[44px] py-2.5 px-3 rounded-xl auth-surface-soft border auth-border-hairline hover:border-zinc-900 text-left flex items-center justify-between gap-2.5 transition cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Fingerprint size={17} className="auth-ink-primary shrink-0" />
                          <div className="min-w-0">
                            <span className="block text-xs font-black auth-ink-primary truncate">
                              Use Saved Google / Device Passkey
                            </span>
                            <span className="block text-[10px] font-medium auth-ink-muted truncate">
                              Clear data ya reinstall ke baad saved passkey se unlock karein
                            </span>
                          </div>
                        </div>
                        <ArrowRight size={14} className="auth-ink-muted shrink-0" />
                      </button>
                    )}

                    {savedPasskeys.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold auth-ink-muted">
                          Saved accounts on this phone
                        </p>
                        {savedPasskeys.map((entry) => (
                          <div
                            key={entry.key}
                            className="flex items-center justify-between gap-2 p-2 rounded-xl auth-surface-soft border auth-border-hairline"
                          >
                            <button
                              type="button"
                              disabled={passkeyBusy}
                              onClick={() => handlePasskeyUnlock(entry)}
                              className="flex-1 min-w-0 min-h-[40px] flex items-center gap-2.5 text-left cursor-pointer"
                            >
                              <Fingerprint size={16} className="auth-ink-primary shrink-0" />
                              <div className="min-w-0">
                                <span className="block text-xs font-bold auth-ink-primary truncate">
                                  {entry.name}
                                </span>
                                <span className="block text-[11px] auth-ink-muted truncate">
                                  {entry.role || 'USER'} {entry.displayId ? `· ${entry.displayId}` : ''}
                                </span>
                              </div>
                            </button>
                            <button
                              type="button"
                              disabled={passkeyBusy}
                              onClick={() => {
                                removeSavedPasskeyAccount(entry.key, entry);
                                const updated = listSavedPasskeyAccounts();
                                setSavedPasskeys(updated);
                                if (updated.length === 0) setShowPasskeyEnrollForm(true);
                              }}
                              className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center auth-ink-muted hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                              title="Remove saved passkey"
                              aria-label="Remove saved passkey"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {!showPasskeyEnrollForm ? (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickModalError(null);
                          setShowPasskeyEnrollForm(true);
                        }}
                        className="auth-btn-compact w-full min-h-[42px] py-2 px-3 rounded-xl border border-dashed text-xs font-bold transition cursor-pointer"
                      >
                        + Link New ID with Passkey
                      </button>
                    ) : (
                      <form onSubmit={handleLinkPasskeyAndLogin} className="space-y-2.5 pt-1">
                        <p className="text-xs font-bold auth-ink-primary">
                          Pehli baar ID &amp; Password se verify karke Passkey link karein:
                        </p>
                        <input
                          type="text"
                          required
                          placeholder="Mobile / Email / Student ID"
                          value={passkeyLinkId}
                          onChange={(e) => { setPasskeyLinkId(e.target.value); setQuickModalError(null); }}
                          autoCapitalize="none"
                          className="w-full px-3 py-2.5 rounded-xl border text-xs sm:text-sm outline-none"
                        />
                        <div className="relative flex items-center">
                          <input
                            type={showPasskeyLinkPassword ? 'text' : 'password'}
                            required
                            placeholder="Password"
                            value={passkeyLinkPassword}
                            onChange={(e) => { setPasskeyLinkPassword(e.target.value); setQuickModalError(null); }}
                            className="w-full px-3 pr-10 py-2.5 rounded-xl border text-xs sm:text-sm outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPasskeyLinkPassword((v) => !v)}
                            className="absolute right-1 min-w-[36px] min-h-[36px] flex items-center justify-center auth-ink-muted hover:text-zinc-950 cursor-pointer"
                            aria-label={showPasskeyLinkPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPasskeyLinkPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={passkeyBusy}
                            className="auth-btn-black flex-1 min-h-[42px] py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                          >
                            {passkeyBusy ? <Loader2 size={14} className="animate-spin" /> : <Fingerprint size={15} />}
                            <span className="auth-btn-shimmer-text">Verify &amp; Link Passkey</span>
                          </button>
                          {savedPasskeys.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setShowPasskeyEnrollForm(false)}
                              className="auth-btn-compact min-h-[42px] px-3 rounded-xl border text-xs font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>

              {/* Option 3: QR Code Login */}
              <button
                type="button"
                disabled={passkeyBusy}
                onClick={() => {
                  triggerAuthHaptic('light');
                  setShowQuickLoginModal(false);
                  setShowQrModal(true);
                }}
                className="auth-surface-soft auth-border-hairline w-full min-h-[60px] p-3.5 rounded-xl border hover:border-zinc-900 flex items-center justify-between gap-3 transition cursor-pointer active:scale-[0.98]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg auth-surface-white border auth-border-hairline flex items-center justify-center shrink-0">
                    <QrCode size={19} className="auth-ink-primary" />
                  </div>
                  <div className="text-left min-w-0">
                    <span className="block text-sm font-black auth-ink-primary truncate">
                      QR Code Login
                    </span>
                    <span className="block text-xs auth-ink-muted truncate">
                      Student, Teacher ya Driver ID Card scan karein
                    </span>
                  </div>
                </div>
                <ArrowRight size={16} className="auth-ink-muted shrink-0" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── ON-DEVICE AI FACE ID LOGIN MODAL ── */}
      {showFaceLoginModal && (
        <Suspense fallback={null}>
          <FaceLoginModal
            isOpen={showFaceLoginModal}
            onClose={() => setShowFaceLoginModal(false)}
            onStudentMatched={handleFaceLoginSuccess}
          />
        </Suspense>
      )}

      {showNstaAiHelp && (
        <Suspense fallback={null}>
          <NstaAiModalDrawer
            isOpen={showNstaAiHelp}
            onClose={() => setShowNstaAiHelp(false)}
            mode="login_help"
            context={{
              schoolId: school?.id,
              schoolName: school?.name || schoolBrandTitle,
              schoolPhone: school?.phone || school?.websiteConfig?.contactPhone,
              admissionsOpen: school?.websiteConfig?.admissionsOpen !== false,
              feeSummary: 'Admission ke samay 1-Time Registration/Annual charges ke saath 1 Month ki Advance Monthly Tuition Fee bhi saath me lagegi (aur bus suvidha lene par 1st Month Advance Van Fee).',
            }}
            onAction={(actionType) => {
              if (actionType === 'OPEN_ADMISSION' && onOpenAdmission) {
                onOpenAdmission();
              } else if (actionType === 'OPEN_LOGIN') {
                setView('LOGIN');
              } else if (actionType === 'OPEN_WEBSITE' && onBackToWebsite) {
                onBackToWebsite();
              }
            }}
          />
        </Suspense>
      )}
    </div>
  );
};

export default Auth;


