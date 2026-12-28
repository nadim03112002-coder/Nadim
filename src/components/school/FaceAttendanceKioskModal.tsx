// @ts-nocheck
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  X,
  Camera,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  Clock,
  UserCheck,
  Search,
  ShieldCheck,
  Users,
  AlertTriangle,
  Zap,
  Volume2,
  Check,
  ChevronRight,
  UserPlus,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Trash2,
  ShieldAlert,
  Crown,
  Lock,
  QrCode,
  ArrowRight
} from "lucide-react";
import {
  detectFacesInFrame,
  getSchoolFaceDescriptors,
  saveFaceDescriptor,
  deleteFaceDescriptor,
  purgeDummyFaceDescriptors,
  getDeletedFaceIds,
  extractDescriptorFromCanvas,
  assessFaceLightingAndQuality,
  enrollStudentFromPhotoUrl,
  enrollTeacherFromPhotoUrl,
  playAttendanceSuccessChime,
  playCooldownTick,
  EyeBlinkDetector,
  BlinkState,
  FaceDescriptorRecord,
  DetectedFaceBox,
  FaceLightingAssessment,
  loadFaceApiModels,
  isFaceApiLoaded,
  initArcFaceEngine,
  isArcFaceReady,
  upgradeLegacyDescriptors,
  revectorizeLegacyRecord,
  repairAndResyncAllFaceDescriptors,
  purgeFaceDescriptor,
  calculateArcFaceCosineSimilarity,
  calculateCosineSimilarity,
  draw3DHolographicMesh,
  isActiveRosterPerson
} from "../../utils/faceRecognitionEngine";
import { markStudentQrAttendance, markStaffAttendanceAtomic, todayStr, saveNstaMessage } from "../../school-firebase";
import type { NstaMessage } from "../../school-types";
import { sendSchoolPushNotification } from "../../utils/schoolPushClient";
import { recordAttendanceAlertDispatched } from "../../utils/attendanceAlertDispatcher";
import {
  subscribeAttendanceSchedule,
  saveAttendanceSchedule,
  formatTime12h,
  getLiveShiftStatus,
  timeToMinutes,
  DEFAULT_IN_CUTOFF_TIME,
  DEFAULT_OUT_START_TIME,
} from "../../utils/schoolAttendanceSchedule";
import { speakNotification } from "../../utils/voiceNotifyEngine";
import { hapticStrong, hapticMedium } from "../../utils/haptic";
import { FaceEnrollmentModal } from "./FaceEnrollmentModal";
import { UniversalFaceIdStudioModal } from "./UniversalFaceIdStudioModal";
import { authFetch } from "../../utils/authFetch";

export interface FaceAttendanceKioskModalProps {
  isOpen: boolean;
  onClose: () => void;
  schoolId: string;
  schoolName?: string;
  classId?: string;
  className?: string;
  students: any[];
  teachers?: any[];
  teacherId?: string;
  onAttendanceUpdated?: () => void;
  initialTestMode?: boolean;
  hasFaceAccess?: boolean;
  onUpgradeToElite?: () => void;
  onOpenQrScanner?: () => void;
}

interface RecentCheckIn {
  studentId: string;
  name: string;
  role?: "STUDENT" | "TEACHER" | "STAFF";
  designation?: string;
  rollNo?: string;
  className?: string;
  photoUrl?: string;
  time: string;
  status: "PRESENT" | "LATE" | "OUT";
  action: "in" | "out";
  stayDuration?: string;
  confidence: number;
}

const EMPTY_STUDENTS: SchoolStudent[] = [];
const EMPTY_TEACHERS: SchoolTeacher[] = [];

export const FaceAttendanceKioskModal: React.FC<FaceAttendanceKioskModalProps> = ({
  isOpen,
  onClose,
  schoolId,
  schoolName = "School Campus",
  classId,
  className,
  students = EMPTY_STUDENTS,
  teachers = EMPTY_TEACHERS,
  teacherId = "teacher",
  onAttendanceUpdated,
  initialTestMode = false,
  hasFaceAccess = true,
  onUpgradeToElite,
  onOpenQrScanner,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [enrolledMap, setEnrolledMap] = useState<Record<string, FaceDescriptorRecord>>({});
  const [loadingDescriptors, setLoadingDescriptors] = useState<boolean>(true);
  const [recentScans, setRecentScans] = useState<RecentCheckIn[]>([]);
  const [lastMatchedAlert, setLastMatchedAlert] = useState<{
    name: string;
    role?: "STUDENT" | "TEACHER" | "STAFF";
    designation?: string;
    rollNo?: string;
    className?: string;
    photoUrl?: string;
    time: string;
    status: "PRESENT" | "LATE" | "OUT";
    action: "in" | "out";
    stayDuration?: string;
    confidence: number;
  } | null>(null);
  const [kioskScanMode, setKioskScanMode] = useState<"auto" | "in" | "out">("auto");
  const [currentShiftMode, setCurrentShiftMode] = useState<"in" | "out">("in");

  const [cooldownToast, setCooldownToast] = useState<string | null>(null);
  const [manualSearchQuery, setManualSearchQuery] = useState<string>("");
  const [showManualSearch, setShowManualSearch] = useState<boolean>(false);
  const [showEnrollmentModal, setShowEnrollmentModal] = useState<boolean>(false);
  const [currentTimeStr, setCurrentTimeStr] = useState<string>("");
  const [hasFaceInView, setHasFaceInView] = useState<boolean>(false);
  const [detectedFaceCount, setDetectedFaceCount] = useState<number>(0);
  const [aiEngineStatus, setAiEngineStatus] = useState<"loading" | "ready" | "fallback">(() => {
    return isFaceApiLoaded() && isArcFaceReady() ? "ready" : "loading";
  });
  const [isWakeLockActive, setIsWakeLockActive] = useState<boolean>(false);
  const [liveMatchedCandidate, setLiveMatchedCandidate] = useState<any | null>(null);
  const [isFaceUnregistered, setIsFaceUnregistered] = useState<boolean>(false);
  const [isAiWarmingUpInView, setIsAiWarmingUpInView] = useState<boolean>(false);

  // Eye Blink & Liveness + 1-Tap Candidate state
  const [pendingBlinkStudent, setPendingBlinkStudent] = useState<any>(null);
  const [lowConfidenceCandidate, setLowConfidenceCandidate] = useState<any>(null);
  const [activeCooldownInfo, setActiveCooldownInfo] = useState<{ name: string; rollNo?: string; remainingSec: number } | null>(null);
  const blinkDetectorRef = useRef<EyeBlinkDetector>(new EyeBlinkDetector());
  const blinkPromptSpokenForRef = useRef<string | null>(null);
  const lastBlinkVoiceTimeRef = useRef<number>(0);
  const [isVectorizingClass, setIsVectorizingClass] = useState<boolean>(false);

  // Screen Fill Light / Flashlight & Ambient Illumination State
  const [screenFlashActive, setScreenFlashActive] = useState<boolean>(false);
  const [currentLighting, setCurrentLighting] = useState<FaceLightingAssessment | null>(null);
  const [isLowLightWarning, setIsLowLightWarning] = useState<boolean>(false);
  const [isAmbiguousMatchNotice, setIsAmbiguousMatchNotice] = useState<string | null>(null);

  // On-demand Hybrid Gemini AI Face Verify Fallback (silent in normal mode; runs ONLY on tap)
  const [aiVerifying, setAiVerifying] = useState<boolean>(false);
  const [aiVerifyResult, setAiVerifyResult] = useState<{
    matched: boolean;
    candidate?: {
      studentId: string;
      name: string;
      role?: "STUDENT" | "TEACHER" | "STAFF";
      rollNo?: string;
      classId?: string;
      className?: string;
      photoUrl?: string;
    };
    confidencePercent: number;
    reason: string;
  } | null>(null);
  const [aiVerifyError, setAiVerifyError] = useState<string | null>(null);

  // 25s Cooldown Guard tracker: studentId -> timestamp
  const scanCooldownsRef = useRef<Map<string, number>>(new Map());
  // Global Camera Cooldown Guard: freezes scan loop for 2s after any successful punch
  const globalCooldownUntilRef = useRef<number>(0);
  const isPunchingLockRef = useRef<boolean>(false); // Synchronous Punch Lock
  const [globalFreezeCountdown, setGlobalFreezeCountdown] = useState<number>(0);
  const [showEnrolledProfilesModal, setShowEnrolledProfilesModal] = useState<boolean>(false);
  const [confirmDeleteBiometricId, setConfirmDeleteBiometricId] = useState<string | null>(null);

  // Super Admin Configurable IN / OUT Shift Timings
  const [adminInCutoffTime, setAdminInCutoffTime] = useState<string>(() => {
    return localStorage.getItem(`nst_kiosk_in_cutoff_${schoolId}`) || DEFAULT_IN_CUTOFF_TIME;
  });
  const [adminOutStartTime, setAdminOutStartTime] = useState<string>(() => {
    return localStorage.getItem(`nst_kiosk_out_start_${schoolId}`) || DEFAULT_OUT_START_TIME;
  });
  const [showTimeConfigModal, setShowTimeConfigModal] = useState<boolean>(false);

  useEffect(() => {
    if (!schoolId) return;
    return subscribeAttendanceSchedule(schoolId, (sched) => {
      setAdminInCutoffTime(sched.inCutoffTime);
      setAdminOutStartTime(sched.outStartTime);
    });
  }, [schoolId]);

  // ── LIVE FACE TEST PLAYGROUND (1st IN / 2nd OUT Alternating + Live Student Push on Every Scan) ──
  const [isFaceTestMode, setIsFaceTestMode] = useState<boolean>(() => Boolean(initialTestMode));
  const [testMatchCounts, setTestMatchCounts] = useState<Record<string, number>>({});
  const testMatchCountsRef = useRef<Record<string, number>>({});
  const [testActiveMatch, setTestActiveMatch] = useState<{
    studentId: string;
    name: string;
    role?: "STUDENT" | "TEACHER" | "STAFF";
    designation?: string;
    rollNo?: string;
    className?: string;
    photoUrl?: string;
    similarityPercent: number;
    matchCount: number;
    action: "in" | "out";
    lastTime: string;
    distance?: number;
  } | null>(null);
  const [testCooldownRemaining, setTestCooldownRemaining] = useState<number>(0);
  const [testSessionLog, setTestSessionLog] = useState<Array<{
    id: string;
    name: string;
    role?: string;
    className?: string;
    time: string;
    similarityPercent: number;
    matchNumber: number;
    action: "in" | "out";
  }>>([]);
  const testAnnounceCooldownRef = useRef<Map<string, number>>(new Map());
  const testActiveMatchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastMatchedAlertTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [showTestHistoryTray, setShowTestHistoryTray] = useState<boolean>(false);

  useEffect(() => {
    return () => {
      if (testActiveMatchTimeoutRef.current) clearTimeout(testActiveMatchTimeoutRef.current);
      if (lastMatchedAlertTimeoutRef.current) clearTimeout(lastMatchedAlertTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (isOpen && initialTestMode) {
      setIsFaceTestMode(true);
    }
  }, [isOpen, initialTestMode]);

  // Voice Speech Synthesizer for Test Mode: "{Name} IN" / "{Name} OUT"
  const announceFaceTestMatch = useCallback((name: string, count: number, role?: string, action?: "in" | "out") => {
    if (!name) return;
    const spokenText = action === "out" ? `${name} प्रस्थान OUT` : action === "in" ? `${name} उपस्थित IN` : name;
    try {
      speakNotification(spokenText, undefined, {
        force: true,
        playTone: false,
        dedupeKey: `kiosk_test_voice_${name}_${count}_${Date.now()}`,
      });
    } catch (err) {
      console.warn("Speech synthesis error:", err);
    }
  }, []);

  const isProcessingRef = useRef<boolean>(false);
  const streamRef = useRef<MediaStream | null>(null);
  const wakeLockRef = useRef<any>(null);
  const cameraRestartingRef = useRef<boolean>(false);
  const lastVideoProgressRef = useRef<{ time: number; checkedAt: number }>({ time: -1, checkedAt: 0 });
  const lastLiveDescriptorRef = useRef<number[] | null>(null);
  const isDetectingBusyRef = useRef<boolean>(false);
  const lastValidFacesRef = useRef<{ faces: any[]; timestamp: number }>({ faces: [], timestamp: 0 });

  // Stable refs so the continuous requestAnimationFrame loop never tears down mid-session
  const enrolledMapRef = useRef<Record<string, FaceDescriptorRecord>>(enrolledMap);
  enrolledMapRef.current = enrolledMap;
  const isFaceTestModeRef = useRef<boolean>(isFaceTestMode);
  isFaceTestModeRef.current = isFaceTestMode;
  const currentShiftModeRef = useRef<"in" | "out">(currentShiftMode);
  currentShiftModeRef.current = currentShiftMode;
  const schoolIdRef = useRef<string>(schoolId);
  schoolIdRef.current = schoolId;
  const schoolNameRef = useRef<string>(schoolName);
  schoolNameRef.current = schoolName;
  const classNameRef = useRef<string | undefined>(className);
  classNameRef.current = className;
  const classIdRef = useRef<string | undefined>(classId);
  classIdRef.current = classId;
  const onAttendanceUpdatedRef = useRef<(() => void) | undefined>(onAttendanceUpdated);
  onAttendanceUpdatedRef.current = onAttendanceUpdated;
  const announceFaceTestMatchRef = useRef(announceFaceTestMatch);
  announceFaceTestMatchRef.current = announceFaceTestMatch;

  // Global Camera Freeze countdown ticker (3s -> 2s -> 1s -> 0)
  useEffect(() => {
    if (globalFreezeCountdown <= 0) return;
    const timer = setTimeout(() => {
      setGlobalFreezeCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [globalFreezeCountdown]);

  // Compute Shift Routine based on Super Admin configured OUT start time
  const computeRoutineShift = useCallback((): "in" | "out" => {
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const outStartMinutes = timeToMinutes(adminOutStartTime, 750);
    return currentMinutes >= outStartMinutes ? "out" : "in";
  }, [adminOutStartTime]);

  // Live Clock & Shift Ticker
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTimeStr(
        now.toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true
        })
      );
      setCurrentShiftMode(computeRoutineShift());
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [computeRoutineShift]);

  const [isRepairingFaces, setIsRepairingFaces] = useState(false);

  // Manual 1-Tap Trigger for Cleaning Corrupted/Overwritten Biometrics and Re-syncing from Real Photos
  const handleManualRepairBiometrics = useCallback(async () => {
    setIsRepairingFaces(true);
    setCooldownToast("🔄 बायोमेट्रिक डेटा की जांच व फोटो से री-सिंक हो रहा है...");
    try {
      const result = await repairAndResyncAllFaceDescriptors(
        schoolId,
        students,
        teachers,
        (msg) => setCooldownToast(msg)
      );
      const fixedMap = await getSchoolFaceDescriptors(schoolId);
      setEnrolledMap(fixedMap);
      setTestMatchCounts({});
      setTestActiveMatch(null);
      testAnnounceCooldownRef.current.clear();
      setCooldownToast(
        `✅ बायोमेट्रिक डेटा ठीक हो गया! ${result.repairedCount} फोटो से री-सिंक हुए, ${result.totalActive} चेहरे एक्टिव हैं।`
      );
      setTimeout(() => setCooldownToast(null), 4000);
    } catch (e) {
      console.error("[FaceRepair] Error repairing descriptors:", e);
      setCooldownToast("⚠️ बायोमेट्रिक री-सिंक में त्रुटि, कृपया पुनः प्रयास करें।");
      setTimeout(() => setCooldownToast(null), 3000);
    } finally {
      setIsRepairingFaces(false);
    }
  }, [schoolId, students, teachers]);

  const bgEnrollTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isModalActiveRef = useRef<boolean>(false);
  isModalActiveRef.current = Boolean(isOpen && hasFaceAccess);
  const studentsRef = useRef(students);
  studentsRef.current = students;
  const teachersRef = useRef(teachers);
  teachersRef.current = teachers;
  const rosterSig = useMemo(
    () =>
      `${(students || []).length}:${(teachers || []).length}:${(students || [])
        .slice(0, 5)
        .map((s) => s?.id || "")
        .join(",")}:${(teachers || [])
        .slice(0, 5)
        .map((t) => t?.id || "")
        .join(",")}`,
    [students, teachers]
  );

  // Load Enrolled Descriptors from IndexedDB & Auto-Enroll Roster (safe for 100+ students, cancellable)
  const loadDescriptors = useCallback(async (silent = false) => {
    if (!silent) setLoadingDescriptors(true);
    try {
      const currentStudents = studentsRef.current || [];
      const currentTeachers = teachersRef.current || [];
      let map = await getSchoolFaceDescriptors(schoolId);
      const rosterById = new Map<string, any>();
      for (const s of currentStudents) {
        if (s?.id) rosterById.set(s.id, s);
      }
      for (const t of currentTeachers) {
        if (t?.id) rosterById.set(t.id, t);
      }
      const filteredMap: Record<string, FaceDescriptorRecord> = {};
      for (const [id, rec] of Object.entries(map)) {
        const rosterPerson = rosterById.get(id);
        if (rosterPerson && !isActiveRosterPerson(rosterPerson)) {
          continue;
        }
        filteredMap[id] = rec;
      }
      map = filteredMap;
      setEnrolledMap(map);
      if (!silent) setLoadingDescriptors(false);

      // Defer background photo auto-enrollment so live camera inference has 100% priority
      if (bgEnrollTimerRef.current) clearTimeout(bgEnrollTimerRef.current);
      bgEnrollTimerRef.current = setTimeout(async () => {
        if (!isModalActiveRef.current) return;
        try {
          upgradeLegacyDescriptors(map, (upgraded) => {
            if (!isModalActiveRef.current) return;
            setEnrolledMap((prev) => ({ ...prev, [upgraded.studentId]: upgraded }));
          }).catch(() => {});

          const deletedFaceIds = getDeletedFaceIds(schoolId || "default_school");

          if (currentStudents.length > 0) {
            const toEnroll = currentStudents.filter(
              (st) =>
                st &&
                isActiveRosterPerson(st) &&
                st.photoUrl &&
                typeof st.photoUrl === "string" &&
                st.photoUrl.trim() &&
                !map[st.id] &&
                !deletedFaceIds.has(st.id)
            );
            if (toEnroll.length > 0) {
              const updatedMap = { ...map };
              let anyAdded = false;
              for (let i = 0; i < toEnroll.length; i++) {
                if (!isModalActiveRef.current) break;
                const st = toEnroll[i];
                try {
                  const rec = await enrollStudentFromPhotoUrl({
                    id: st.id,
                    schoolId: schoolId || "default_school",
                    name: st.name,
                    rollNo: String(st.rollNo || ""),
                    classId: st.classId || classId,
                    className: st.className || className,
                    photoUrl: st.photoUrl,
                    active: st.active,
                    isDeleted: st.isDeleted,
                    status: st.status,
                    tcIssued: st.tcIssued,
                  });
                  if (rec) {
                    updatedMap[rec.studentId] = rec;
                    anyAdded = true;
                    if ((i + 1) % 10 === 0 && isModalActiveRef.current) {
                      setEnrolledMap({ ...updatedMap });
                    }
                  }
                  await new Promise((r) => setTimeout(r, 120));
                } catch {}
              }
              if (anyAdded && isModalActiveRef.current) {
                setEnrolledMap(updatedMap);
                map = updatedMap;
              }
            }
          }

          if (currentTeachers.length > 0 && isModalActiveRef.current) {
            const teachersToEnroll = currentTeachers.filter(
              (t) =>
                t &&
                isActiveRosterPerson(t) &&
                t.photoUrl &&
                typeof t.photoUrl === "string" &&
                t.photoUrl.trim() &&
                !map[t.id] &&
                !deletedFaceIds.has(t.id)
            );
            if (teachersToEnroll.length > 0) {
              const updatedMap = { ...map };
              let anyAdded = false;
              for (const t of teachersToEnroll) {
                if (!isModalActiveRef.current) break;
                try {
                  const rec = await enrollTeacherFromPhotoUrl({
                    id: t.id,
                    schoolId: schoolId || "default_school",
                    name: t.name,
                    designation: t.designation || (Array.isArray(t.subjects) ? t.subjects.join(", ") : "Faculty"),
                    photoUrl: t.photoUrl,
                    active: t.active,
                    isDeleted: t.isDeleted,
                    status: t.status,
                  });
                  if (rec) {
                    updatedMap[rec.studentId] = rec;
                    anyAdded = true;
                  }
                  await new Promise((r) => setTimeout(r, 120));
                } catch {}
              }
              if (anyAdded && isModalActiveRef.current) {
                setEnrolledMap(updatedMap);
              }
            }
          }
        } catch {}
      }, 1500);
    } catch (e) {
      console.warn("Error loading face descriptors:", e);
      if (!silent) setLoadingDescriptors(false);
    }
  }, [schoolId, rosterSig, classId, className]);


  // Initial model warm-up + periodic 10-minute cloud descriptor sync for 2+ hour kiosk runs
  useEffect(() => {
    if (!isOpen || !hasFaceAccess) return;
    let cancelled = false;

    void loadDescriptors(false);

    const ensureModelsReady = async () => {
      try {
        const [faOk, afOk] = await Promise.all([
          isFaceApiLoaded() ? Promise.resolve(true) : loadFaceApiModels().catch(() => false),
          isArcFaceReady() ? Promise.resolve(true) : initArcFaceEngine(true).catch(() => false),
        ]);
        if (!cancelled) {
          setAiEngineStatus(faOk && afOk ? "ready" : "fallback");
          if (faOk && afOk) {
            setIsAiWarmingUpInView(false);
          }
        }
      } catch {
        if (!cancelled) {
          setAiEngineStatus("fallback");
          setIsAiWarmingUpInView(false);
        }
      }
    };
    void ensureModelsReady();

    // Poll briefly while warming up so HUD reflects exact Ready state as soon as ONNX loads
    const warmupPoll = setInterval(() => {
      if (isFaceApiLoaded() && isArcFaceReady()) {
        setAiEngineStatus("ready");
        setIsAiWarmingUpInView(false);
        clearInterval(warmupPoll);
      }
    }, 600);

    // Every 10 minutes, sync newly enrolled faces from other devices (uses sync_versions guard)
    const syncInterval = setInterval(() => {
      if (!cancelled) void loadDescriptors(true);
    }, 10 * 60 * 1000);

    return () => {
      cancelled = true;
      clearInterval(warmupPoll);
      clearInterval(syncInterval);
      if (bgEnrollTimerRef.current) {
        clearTimeout(bgEnrollTimerRef.current);
        bgEnrollTimerRef.current = null;
      }
    };
  }, [isOpen, hasFaceAccess, loadDescriptors]);

  // Screen Wake Lock so phone/tablet display never sleeps during 2+ hour attendance sessions
  useEffect(() => {
    if (!isOpen || !hasFaceAccess) {
      if (wakeLockRef.current) {
        try { void wakeLockRef.current.release(); } catch {}
        wakeLockRef.current = null;
      }
      setIsWakeLockActive(false);
      return;
    }

    let cancelled = false;
    const requestWakeLock = async () => {
      try {
        if (typeof navigator !== "undefined" && (navigator as any).wakeLock?.request) {
          if (wakeLockRef.current && !wakeLockRef.current.released) return;
          const lock = await (navigator as any).wakeLock.request("screen");
          if (cancelled) {
            try { void lock.release(); } catch {}
            return;
          }
          wakeLockRef.current = lock;
          setIsWakeLockActive(true);
          lock.addEventListener?.("release", () => {
            if (!cancelled) setIsWakeLockActive(false);
          });
        }
      } catch {
        if (!cancelled) setIsWakeLockActive(false);
      }
    };

    void requestWakeLock();

    const onVisibility = () => {
      if (document.visibilityState === "visible" && !cancelled) {
        void requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      if (wakeLockRef.current) {
        try { void wakeLockRef.current.release(); } catch {}
        wakeLockRef.current = null;
      }
      setIsWakeLockActive(false);
    };
  }, [isOpen, hasFaceAccess]);

  // Start Camera Stream with automatic recovery on track end / OS suspension
  const startCamera = useCallback(async () => {
    if (cameraRestartingRef.current) return;
    cameraRestartingRef.current = true;
    setCameraError(null);
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });

      streamRef.current = stream;
      lastVideoProgressRef.current = { time: -1, checkedAt: Date.now() };

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.addEventListener("ended", () => {
          if (isModalActiveRef.current && !showEnrollmentModal) {
            console.warn("[FaceKiosk] Video track ended unexpectedly, auto-restarting camera...");
            setTimeout(() => {
              if (isModalActiveRef.current) void startCamera();
            }, 600);
          }
        });
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      console.warn("[FaceKiosk] Camera access note:", err?.name || err?.message || err);
      setCameraError(
        err?.name === "NotAllowedError" || err?.message?.includes("Permission denied")
          ? "कैमरा परमिशन नहीं मिली (Permission Denied). कृपया ब्राउज़र के URL बार में 🔒 या 📹 आइकन पर क्लिक करके 'Allow' करें।"
          : "कैमरा शुरू नहीं हो पाया। कृपया कैमरा कनेक्शन जांचें या पुनः प्रयास करें।"
      );
    } finally {
      cameraRestartingRef.current = false;
    }
  }, [facingMode, showEnrollmentModal]);

  useEffect(() => {
    if (!isOpen || !hasFaceAccess || showEnrollmentModal) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      return;
    }

    void startCamera();

    // 4-second Camera Health Watchdog: auto-recovers paused or frozen streams during multi-hour runs
    let stallCount = 0;
    const watchdog = setInterval(() => {
      if (!isModalActiveRef.current || document.visibilityState === "hidden") return;
      const stream = streamRef.current;
      const video = videoRef.current;
      const track = stream?.getVideoTracks()?.[0];

      if (!stream || !track || track.readyState !== "live") {
        console.warn("[FaceKiosk] Camera track inactive, auto-restarting...");
        stallCount = 0;
        void startCamera();
        return;
      }

      if (video) {
        if (video.paused) {
          video.play().catch(() => {});
        }
        const curTime = video.currentTime;
        if (curTime === lastVideoProgressRef.current.time && video.readyState >= 2) {
          stallCount++;
          if (stallCount >= 3) {
            console.warn("[FaceKiosk] Video frame stalled for ~12s, restarting camera stream...");
            stallCount = 0;
            void startCamera();
          }
        } else {
          stallCount = 0;
          lastVideoProgressRef.current = { time: curTime, checkedAt: Date.now() };
        }
      }
    }, 4000);

    const handleVisibilityRecovery = () => {
      if (document.visibilityState === "visible" && isModalActiveRef.current) {
        const track = streamRef.current?.getVideoTracks()?.[0];
        if (!track || track.readyState !== "live") {
          void startCamera();
        } else if (videoRef.current?.paused) {
          videoRef.current.play().catch(() => {});
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityRecovery);

    return () => {
      clearInterval(watchdog);
      document.removeEventListener("visibilitychange", handleVisibilityRecovery);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen, hasFaceAccess, showEnrollmentModal, startCamera]);

  // 1-Click Batch Auto-Vectorize whole class from existing photos in ~2 seconds
  const handle1ClickClassVectorize = async () => {
    if (!students || students.length === 0 || isVectorizingClass) return;
    const studentsWithPhotos = students.filter(
      (s) => s && isActiveRosterPerson(s) && s.photoUrl && s.photoUrl.trim()
    );
    if (studentsWithPhotos.length === 0) {
      setCooldownToast("⚠️ सक्रिय छात्रों की प्रोफाइल में कोई फोटो नहीं मिली।");
      setTimeout(() => setCooldownToast(null), 3000);
      return;
    }
    setIsVectorizingClass(true);
    setCooldownToast(`⚡ पूरी क्लास (${studentsWithPhotos.length} छात्र) की फोटो से फेस ID बन रही है...`);
    try {
      let savedCount = 0;
      const updatedMap = { ...enrolledMap };
      for (const st of studentsWithPhotos) {
        try {
          const rec = await enrollStudentFromPhotoUrl({
            id: st.id,
            schoolId: schoolId || "default_school",
            name: st.name,
            rollNo: String(st.rollNo || ""),
            classId: st.classId || classId,
            className: st.className || className,
            photoUrl: st.photoUrl,
            active: st.active,
            isDeleted: st.isDeleted,
            status: st.status,
            tcIssued: st.tcIssued,
          });
          if (rec) {
            updatedMap[rec.studentId] = rec;
            savedCount++;
          }
        } catch {}
      }
      setEnrolledMap(updatedMap);
      playAttendanceSuccessChime();
      setCooldownToast(`✅ पूरी क्लास (${savedCount} छात्र) की फेस ID 2 सेकंड में सेव हो गई!`);
      setTimeout(() => setCooldownToast(null), 3500);
      if (onAttendanceUpdated) onAttendanceUpdated();
    } catch {
      setCooldownToast("❌ क्लास फेस ID सेव करने में त्रुटि आई");
      setTimeout(() => setCooldownToast(null), 3000);
    } finally {
      setIsVectorizingClass(false);
    }
  };

  // On-Demand Gemini Vision Hybrid Face Verification (runs ONLY when admin taps "AI Verify")
  const runOnDemandAiFaceVerify = useCallback(async () => {
    if (aiVerifying) return;
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      setAiVerifyError("कैमरा अभी तैयार नहीं है। कृपया चेहरे को कैमरे के सामने रखें।");
      return;
    }

    setAiVerifyError(null);
    setAiVerifyResult(null);
    setAiVerifying(true);

    try {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const maxSide = 640;
      const scale = Math.min(1, maxSide / Math.max(vw, vh));
      const snapCanvas = document.createElement("canvas");
      snapCanvas.width = Math.max(1, Math.round(vw * scale));
      snapCanvas.height = Math.max(1, Math.round(vh * scale));
      const sctx = snapCanvas.getContext("2d");
      if (!sctx) throw new Error("Canvas capture failed");
      if (facingMode === "user") {
        sctx.translate(snapCanvas.width, 0);
        sctx.scale(-1, 1);
      }
      sctx.drawImage(video, 0, 0, snapCanvas.width, snapCanvas.height);
      const liveFrameBase64 = snapCanvas.toDataURL("image/jpeg", 0.85);

      const poolMap = new Map<string, {
        id: string;
        name: string;
        role: "STUDENT" | "TEACHER" | "STAFF";
        rollNo?: string;
        classId?: string;
        className?: string;
        photoUrl: string;
        score: number;
      }>();

      const liveDesc = lastLiveDescriptorRef.current;
      const addPersonToPool = (person: any, role: "STUDENT" | "TEACHER" | "STAFF") => {
        if (!person?.id || !person?.name || !isActiveRosterPerson(person)) return;
        const enrolledRec = enrolledMap[person.id];
        const photoUrl = String(enrolledRec?.photoUrl || person.photoUrl || "").trim();
        if (!photoUrl || (!photoUrl.startsWith("http") && !photoUrl.startsWith("data:image/"))) return;

        let score = 0;
        if (lowConfidenceCandidate?.studentId === person.id) score += 120;
        if (pendingBlinkStudent?.studentId === person.id) score += 110;
        if (classId && person.classId === classId) score += 15;
        if (enrolledRec) score += 5;

        if (liveDesc && enrolledRec?.descriptor?.length) {
          if (liveDesc.length === 512 && enrolledRec.descriptor.length === 512) {
            score += calculateArcFaceCosineSimilarity(liveDesc, enrolledRec.descriptor) * 100;
          } else if (liveDesc.length === enrolledRec.descriptor.length) {
            score += calculateCosineSimilarity(liveDesc, enrolledRec.descriptor) * 100;
          }
        }

        poolMap.set(person.id, {
          id: person.id,
          name: person.name,
          role,
          rollNo: person.rollNo ? String(person.rollNo) : undefined,
          classId: person.classId || enrolledRec?.classId,
          className: person.className || enrolledRec?.className || (role === "TEACHER" ? "Faculty" : className),
          photoUrl,
          score,
        });
      };

      (students || []).forEach((s) => addPersonToPool(s, "STUDENT"));
      (teachers || []).forEach((t) => addPersonToPool(t, "TEACHER"));
      Object.values(enrolledMap || {}).forEach((rec) => {
        if (!poolMap.has(rec.studentId) && rec.photoUrl) {
          addPersonToPool(
            {
              id: rec.studentId,
              name: rec.name,
              rollNo: rec.rollNo,
              classId: rec.classId,
              className: rec.className,
              photoUrl: rec.photoUrl,
            },
            (rec.role as any) || "STUDENT"
          );
        }
      });

      const topCandidates = Array.from(poolMap.values())
        .sort((a, b) => b.score - a.score)
        .slice(0, 5);

      if (topCandidates.length === 0) {
        setAiVerifyError("कैंपस डेटाबेस में किसी भी छात्र या शिक्षक की सेव की हुई फोटो नहीं मिली।");
        return;
      }

      const resp = await authFetch("/api/admin-ai/face-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId,
          liveFrameBase64,
          liveMimeType: "image/jpeg",
          candidates: topCandidates.map((c) => ({
            id: c.id,
            name: c.name,
            role: c.role,
            className: c.className || "",
            rollNo: c.rollNo || "",
            photoUrl: c.photoUrl,
          })),
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || !json?.ok) {
        throw new Error(json?.error || "Gemini AI चेहरा मिलान असफल रहा।");
      }

      if (json.matched && json.matchedCandidateId) {
        const matchedCand = topCandidates.find((c) => c.id === json.matchedCandidateId);
        if (matchedCand) {
          setAiVerifyResult({
            matched: true,
            candidate: {
              studentId: matchedCand.id,
              name: matchedCand.name,
              role: matchedCand.role,
              rollNo: matchedCand.rollNo,
              classId: matchedCand.classId,
              className: matchedCand.className,
              photoUrl: matchedCand.photoUrl,
            },
            confidencePercent: Number(json.confidencePercent || 85),
            reason: String(json.reason || "Gemini AI द्वारा चेहरा पहचान लिया गया।"),
          });
          playAttendanceSuccessChime();
          try {
            speakNotification(`AI मिलान: ${matchedCand.name}`, undefined, {
              force: true,
              playTone: false,
              dedupeKey: `ai_face_match_${matchedCand.id}_${Date.now()}`,
            });
          } catch {}
          return;
        }
      }

      setAiVerifyResult({
        matched: false,
        confidencePercent: Number(json.confidencePercent || 0),
        reason: String(json.reason || "डेटाबेस फोटो से साफ मिलान नहीं हो सका। कृपया नाम से चुनें।"),
      });
    } catch (err: any) {
      setAiVerifyError(err?.message || "AI जांच करने में नेटवर्क समस्या आई।");
    } finally {
      setAiVerifying(false);
    }
  }, [
    aiVerifying,
    facingMode,
    enrolledMap,
    lowConfidenceCandidate,
    pendingBlinkStudent,
    classId,
    className,
    students,
    teachers,
    schoolId,
  ]);

  // Handle successful attendance marking (With 2-Second Crisp Auto Fade-Out)
  const handleMarkAttendanceSuccess = useCallback(
    async (match: {
      studentId: string;
      name: string;
      rollNo?: string;
      classId?: string;
      className?: string;
      photoUrl?: string;
      similarityPercent: number;
    }) => {
      // Synchronous Lock: Prevent parallel / duplicate requests if called multiple times in same tick
      if (isPunchingLockRef.current) return;
      isPunchingLockRef.current = true;

      const now = Date.now();
      const lastScanned = scanCooldownsRef.current.get(match.studentId) || 0;

      // RULE 1: 25 Second Cooldown Guard
      const COOLDOWN_MS = 25000;
      if (now - lastScanned < COOLDOWN_MS) {
        isPunchingLockRef.current = false;
        const rem = Math.max(1, Math.ceil((COOLDOWN_MS - (now - lastScanned)) / 1000));
        setActiveCooldownInfo({ name: match.name, rollNo: match.rollNo, remainingSec: rem });
        return;
      }

      setActiveCooldownInfo(null);
      setPendingBlinkStudent(null);
      setLowConfidenceCandidate(null);
      setAiVerifyResult(null);
      setAiVerifyError(null);

      const timeFormatted = new Date().toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true
      });

      // Verify person is still active in loaded roster (blocks deactivated/deleted/TC profiles)
      const matchedRosterRecord =
        (students || []).find((s) => s.id === match.studentId) ||
        (teachers || []).find((t) => t.id === match.studentId);
      if (matchedRosterRecord && !isActiveRosterPerson(matchedRosterRecord)) {
        isPunchingLockRef.current = false;
        setCooldownToast(`⚠️ ${match.name} का खाता निष्क्रिय या हटाया गया है। हाजिरी दर्ज नहीं की गई।`);
        setTimeout(() => setCooldownToast(null), 3000);
        return;
      }

      // Check if match is a Teacher
      const descriptorRec = enrolledMap[match.studentId];
      const isTeacherMatch =
        descriptorRec?.role === "TEACHER" ||
        (teachers && teachers.some((t) => t.id === match.studentId));

      if (isTeacherMatch) {
        // ── TEACHER ATTENDANCE PUNCH (Atomic RTDB Transaction + Symmetric IN/OUT Rules) ──
        try {
          const staffRes = await markStaffAttendanceAtomic({
            schoolId,
            staffId: match.studentId,
            staffName: match.name,
            role: "TEACHER",
            employeeId: descriptorRec?.designation || "Faculty",
            date: todayStr(),
            scanMode: kioskScanMode,
            currentShiftMode,
            cutoffTime: adminInCutoffTime,
            outStartTime: adminOutStartTime,
          });

          if (staffRes.alreadyMarked) {
            playCooldownTick();
            setCooldownToast(staffRes.message);
            setTimeout(() => setCooldownToast(null), staffRes.tooEarlyForOut ? 3500 : 2500);

            isPunchingLockRef.current = false;
            setGlobalFreezeCountdown(0);
            globalCooldownUntilRef.current = 0;
            return;
          }

          if (!staffRes.success || !staffRes.cloudSaved) {
            playCooldownTick();
            scanCooldownsRef.current.delete(match.studentId);
            setCooldownToast(staffRes.message || "शिक्षक की हाजिरी क्लाउड पर सेव नहीं हुई। कृपया दोबारा प्रयास करें।");
            setTimeout(() => setCooldownToast(null), 3000);

            isPunchingLockRef.current = false;
            setGlobalFreezeCountdown(0);
            globalCooldownUntilRef.current = 0;
            return;
          }

          // Cooldown only updated on successful committed cloud punch (use completion timestamp!)
          const committedAt = Date.now();
          for (const [k, ts] of scanCooldownsRef.current.entries()) {
            if (committedAt - ts > 60000) scanCooldownsRef.current.delete(k);
          }
          scanCooldownsRef.current.set(match.studentId, committedAt);
          globalCooldownUntilRef.current = committedAt + 2000;
          setGlobalFreezeCountdown(2);

          playAttendanceSuccessChime();
          hapticStrong();

          const action = staffRes.action;
          const staffIsLate = Boolean(staffRes.isLate);
          const recordedTime = action === "out" ? (staffRes.outTime || timeFormatted) : (staffRes.inTime || timeFormatted);

          const checkInEntry: RecentCheckIn = {
            studentId: match.studentId,
            name: match.name,
            role: "TEACHER",
            designation: descriptorRec?.designation || "Faculty",
            className: "शिक्षक (Faculty)",
            photoUrl: match.photoUrl || descriptorRec?.photoUrl,
            time: recordedTime,
            status: action === "out" ? "OUT" : staffIsLate ? "LATE" : "PRESENT",
            action,
            stayDuration: staffRes.stayDuration,
            confidence: match.similarityPercent
          };

          setLastMatchedAlert(checkInEntry);
          if (lastMatchedAlertTimeoutRef.current) clearTimeout(lastMatchedAlertTimeoutRef.current);
          lastMatchedAlertTimeoutRef.current = setTimeout(() => {
            setLastMatchedAlert(null);
            setLiveMatchedCandidate(null);
            setPendingBlinkStudent(null);
            setActiveCooldownInfo(null);
            setGlobalFreezeCountdown(0);
            globalCooldownUntilRef.current = 0;
            isPunchingLockRef.current = false;
            blinkDetectorRef.current.reset();
            blinkPromptSpokenForRef.current = null;
          }, 2000);
          setRecentScans((prev) => [checkInEntry, ...prev.filter((p) => p.studentId !== match.studentId)].slice(0, 8));

          const teacherVoice =
            action === "out"
              ? `${match.name} प्रस्थान`
              : staffIsLate
              ? `${match.name} लेट आगमन दर्ज`
              : `${match.name} उपस्थित`;
          try {
            speakNotification(teacherVoice, undefined, {
              force: true,
              playTone: false,
              dedupeKey: `kiosk_staff_voice_${match.studentId}_${Date.now()}`,
            });
          } catch {}

          if (onAttendanceUpdatedRef.current) onAttendanceUpdatedRef.current();

          // Dispatch Teacher Face Attendance confirmation push to Teacher & alert to Admin
          const teacherPhoto = match.photoUrl || descriptorRec?.photoUrl || undefined;
          const teacherPushTitle = action === "out"
            ? `🚪 शिक्षक प्रस्थान (OUT): ${match.name}`
            : staffIsLate
            ? `⚠️ शिक्षक विलंब आगमन (Late IN): ${match.name}`
            : `✅ शिक्षक उपस्थिति (IN): ${match.name}`;
          const teacherPushBody = action === "out"
            ? `${match.name} ने ${recordedTime} पर Face Attendance से प्रस्थान (OUT) दर्ज किया।${staffRes.stayDuration ? ` कुल समय: ${staffRes.stayDuration}` : ""}`
            : `${match.name} की आज ${recordedTime} पर Face Attendance से उपस्थिति दर्ज हुई (${staffIsLate ? "Late Entry" : "On Time"})।`;

          void sendSchoolPushNotification({
            schoolId,
            userId: match.studentId,
            senderId: "school_kiosk_system",
            senderIds: ["school_kiosk_system"],
            senderName: `${schoolName || "विद्यालय"} फेस अटेंडेंस`,
            title: teacherPushTitle,
            body: teacherPushBody,
            icon: teacherPhoto,
            senderPhoto: teacherPhoto,
            type: "SCHOOL_NOTICE",
            url: `/?schoolPortal=1`,
            urgent: true,
          }).catch(() => {});

          void sendSchoolPushNotification({
            schoolId,
            userId: "STAFF_ADMIN",
            senderId: match.studentId,
            senderIds: ["school_kiosk_system", match.studentId],
            senderName: `${schoolName || "विद्यालय"} फेस अटेंडेंस`,
            title: teacherPushTitle,
            body: teacherPushBody,
            icon: teacherPhoto,
            senderPhoto: teacherPhoto,
            type: "SCHOOL_NOTICE",
            url: `/?schoolPortal=1`,
            urgent: true,
          }).catch(() => {});

          return; // Strict return: NEVER fall through to student flow
        } catch (err) {
          console.error("Teacher attendance punch error:", err);
          scanCooldownsRef.current.delete(match.studentId);
          isPunchingLockRef.current = false;
          setGlobalFreezeCountdown(0);
          globalCooldownUntilRef.current = 0;

          setCooldownToast("शिक्षक की हाजिरी सेव नहीं हुई। कृपया दोबारा प्रयास करें।");
          setTimeout(() => setCooldownToast(null), 3000);
          return; // Strict return on teacher error
        }
      }

      // ── STUDENT ATTENDANCE FLOW ──
      const targetClassId = match.classId || classId || "cls_default";
      const targetClassName = match.className || className || "Class";

      try {
        const res = await markStudentQrAttendance({
          schoolId,
          classId: targetClassId,
          studentId: match.studentId,
          studentName: match.name,
          rollNo: match.rollNo,
          markedBy: teacherId,
          scanMode: kioskScanMode,
          cutoffTime: adminInCutoffTime,
          outStartTime: adminOutStartTime,
        });

        if (res?.alreadyMarked) {
          playCooldownTick();
          setCooldownToast(res.message);
          setTimeout(() => setCooldownToast(null), res?.tooEarlyForOut ? 4000 : 2500);

          isPunchingLockRef.current = false;
          setGlobalFreezeCountdown(0);
          globalCooldownUntilRef.current = 0;
          return;
        }

        if (!res?.success) {
          playCooldownTick();
          setCooldownToast(res?.message || "हाजिरी दर्ज नहीं हो सकी।");
          setTimeout(() => setCooldownToast(null), 3000);

          isPunchingLockRef.current = false;
          setGlobalFreezeCountdown(0);
          globalCooldownUntilRef.current = 0;
          return;
        }

        // Successful punch: Now set cooldown and freeze using completion timestamp
        const committedAt = Date.now();
        for (const [k, ts] of scanCooldownsRef.current.entries()) {
          if (committedAt - ts > 60000) scanCooldownsRef.current.delete(k);
        }
        scanCooldownsRef.current.set(match.studentId, committedAt);
        globalCooldownUntilRef.current = committedAt + 2000;
        setGlobalFreezeCountdown(2);

        playAttendanceSuccessChime();
        hapticStrong();

        const action = res?.action || (kioskScanMode === "out" ? "out" : currentShiftModeRef.current);
        const isLate = Boolean(res?.isLate);
        const status = action === "out" ? "OUT" : isLate ? "LATE" : "PRESENT";
        const stayDuration = res?.stayDuration;
        const recordedTime = action === "out" ? (res?.outTime || timeFormatted) : (res?.inTime || timeFormatted);

        const checkInEntry: RecentCheckIn = {
          studentId: match.studentId,
          name: match.name,
          rollNo: match.rollNo,
          className: targetClassName,
          photoUrl: match.photoUrl,
          time: recordedTime,
          status,
          action,
          stayDuration,
          confidence: match.similarityPercent
        };

        setLastMatchedAlert(checkInEntry);
        if (lastMatchedAlertTimeoutRef.current) clearTimeout(lastMatchedAlertTimeoutRef.current);
        lastMatchedAlertTimeoutRef.current = setTimeout(() => {
          setLastMatchedAlert(null);
          setLiveMatchedCandidate(null);
          setPendingBlinkStudent(null);
          setActiveCooldownInfo(null);
          setGlobalFreezeCountdown(0);
          globalCooldownUntilRef.current = 0;
          isPunchingLockRef.current = false;
          blinkDetectorRef.current.reset();
          blinkPromptSpokenForRef.current = null;
        }, 2000);
        setRecentScans((prev) => [checkInEntry, ...prev.filter((p) => p.studentId !== match.studentId)].slice(0, 8));

        // 2. Dispatch Parent Web Push Arrival / Departure Notification
        const pushTitle = action === "out"
          ? `🏠 विद्यालय प्रस्थान (OUT): ${match.name}`
          : status === "LATE"
          ? `⚠️ विद्यालय आगमन (Late): ${match.name}`
          : `🎒 विद्यालय उपस्थिति (IN): ${match.name}`;

        const rollLabel = match.rollNo ? `, रोल #${match.rollNo}` : "";
        const pushBody = action === "out"
          ? `नमस्ते! आपका बच्चा ${match.name} (${targetClassName}${rollLabel}) आज समय ${recordedTime} पर विद्यालय से प्रस्थान कर चुका है। कुल समय: ${stayDuration || "दर्ज"}।`
          : `नमस्ते! आपका बच्चा ${match.name} (${targetClassName}${rollLabel}) आज समय ${recordedTime} पर विद्यालय सकुशल पहुँच चुका है। स्थिति: ${status === "LATE" ? "विलंब आगमन (Late)" : "समय पर उपस्थित (Present)"}।`;

        void sendSchoolPushNotification({
          schoolId,
          classId: targetClassId,
          className: targetClassName,
          studentIds: [match.studentId],
          senderId: "school_kiosk_system",
          senderIds: ["school_kiosk_system", "STAFF_ADMIN", "school_admin"],
          senderName: `${schoolName || "विद्यालय"} ऑटोमेशन डेस्क`,
          title: pushTitle,
          body: pushBody,
          icon: match.photoUrl || undefined,
          senderPhoto: match.photoUrl || undefined,
          type: "SCHOOL_NOTICE",
          threadType: "SCHOOL_DESK",
          voiceSpeak: true,
          url: `/?schoolPortal=1&studentId=${encodeURIComponent(match.studentId)}&schoolTab=messenger&subTab=school`,
          urgent: true,
        }).catch(() => {});

        // 3. Save Official NSTA Messenger Chat Message in Parent Thread
        try {
          const messengerChatText = action === "out"
            ? `🏠 [विद्यालय प्रस्थान सूचना]\nनमस्ते! आपका बच्चा ${match.name} (${targetClassName}, रोल #${match.rollNo || "—"}) आज समय ${recordedTime} पर विद्यालय से प्रस्थान कर चुका है।\nकुल उपस्थिति समय: ${stayDuration || "दर्ज"}।`
            : `🎒 [विद्यालय आगमन सूचना]\nनमस्ते! आपका बच्चा ${match.name} (${targetClassName}, रोल #${match.rollNo || "—"}) आज समय ${recordedTime} पर विद्यालय सकुशल पहुँच चुका है।\nउपस्थिति स्थिति: ${status === "LATE" ? "विलंब आगमन (Late Arrival)" : "समय पर उपस्थित (Present)"}।`;

          const nstaChatMsg: NstaMessage = {
            id: `msg_att_${Date.now()}_${match.studentId}`,
            schoolId,
            threadType: "SCHOOL_DESK",
            classId: targetClassId,
            studentId: match.studentId,
            studentName: match.name,
            senderId: "school_kiosk_system",
            senderName: `${schoolName || "विद्यालय"} ऑटोमेशन डेस्क`,
            senderRole: "ADMIN",
            text: messengerChatText,
            createdAt: new Date().toISOString(),
            status: "delivered"
          };
          void saveNstaMessage(nstaChatMsg).catch(() => {});
          recordAttendanceAlertDispatched(
            schoolId,
            todayStr(),
            match.studentId,
            action === "out" ? "out" : isLate ? "late" : "in"
          );
        } catch {}

        // Exact requested voice confirmation: In पर "{Name} उपस्थित", Exit पर "{Name} प्रस्थान"
        try {
          const speechVoiceText = action === "out" ? `${match.name} प्रस्थान` : `${match.name} उपस्थित`;
          speakNotification(speechVoiceText, undefined, {
            force: true,
            playTone: false,
            dedupeKey: `kiosk_att_voice_${match.studentId}_${Date.now()}`,
          });
        } catch {}

        if (onAttendanceUpdatedRef.current) {
          onAttendanceUpdatedRef.current();
        }
      } catch (err) {
        console.error("Student attendance punch error:", err);
        scanCooldownsRef.current.delete(match.studentId);
        isPunchingLockRef.current = false;
        setGlobalFreezeCountdown(0);
        globalCooldownUntilRef.current = 0;

        setCooldownToast("हाजिरी सेव नहीं हुई। कृपया दोबारा प्रयास करें।");
        setTimeout(() => setCooldownToast(null), 3000);
      }
    },
    [schoolId, classId, className, teacherId, kioskScanMode, adminInCutoffTime, adminOutStartTime, enrolledMap, teachers, students, schoolName]
  );

  const handleMarkAttendanceSuccessRef = useRef(handleMarkAttendanceSuccess);
  handleMarkAttendanceSuccessRef.current = handleMarkAttendanceSuccess;

  // Manual Attendance Mark (Safe: Records attendance WITHOUT touching biometric descriptors)
  const handleManualMark = (st: any) => {
    setShowManualSearch(false);
    setManualSearchQuery("");
    void handleMarkAttendanceSuccess({
      studentId: st.id,
      name: st.name,
      rollNo: st.rollNo,
      classId: st.classId || classId,
      className: st.className || className,
      photoUrl: st.photoUrl,
      similarityPercent: 100
    });
  };

  // Live Camera Detection Animation Loop (Stable across 2+ hour sessions; uses refs so loop never tears down)
  useEffect(() => {
    if (!isOpen || !hasFaceAccess) return;

    let animId: number;
    let lastScanTime = 0;
    let isDisposed = false;

    const renderLoop = async (time: number) => {
      if (isDisposed) return;

      // Global Camera Cooldown (Freeze scan loop for 2s after any successful punch)
      if (Date.now() < globalCooldownUntilRef.current) {
        animId = requestAnimationFrame(renderLoop);
        return;
      }

      // Concurrency Lock: Never queue overlapping detections if previous frame is still analyzing
      if (isDetectingBusyRef.current) {
        animId = requestAnimationFrame(renderLoop);
        return;
      }

      // Ultra-Fast Group Scan: 140ms inference interval (~7 FPS)
      if (time - lastScanTime >= 140 && videoRef.current && canvasRef.current) {
        lastScanTime = time;

        const video = videoRef.current;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");

        if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0 && ctx) {
          if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth || 640;
            canvas.height = video.videoHeight || 480;
          }

          ctx.clearRect(0, 0, canvas.width, canvas.height);

          isDetectingBusyRef.current = true;
          try {
            const activeEnrolledMap = enrolledMapRef.current;
            const activeSchoolId = schoolIdRef.current;
            const activeSchoolName = schoolNameRef.current;
            const activeClassName = classNameRef.current;
            const testModeActive = isFaceTestModeRef.current;

            // Timeout guard (6s) ensures isDetectingBusyRef can never deadlock permanently
            const detected = await Promise.race<DetectedFaceBox[]>([
              detectFacesInFrame(video, activeEnrolledMap, { schoolId: activeSchoolId }),
              new Promise<DetectedFaceBox[]>((resolve) => setTimeout(() => resolve([]), 6000)),
            ]);

            if (isDisposed) return;

            if (detected[0]?.descriptor && detected[0].descriptor.length === 512) {
              lastLiveDescriptorRef.current = detected[0].descriptor;
            }

            // ── KBY-AI FULLSCREEN DETECTION WITH TEMPORAL SMOOTHING BUFFER ──
            const nowTime = Date.now();
            let detectedFaces = detected || [];

            if (detectedFaces.length > 0) {
              lastValidFacesRef.current = { faces: detectedFaces, timestamp: nowTime };
            } else if (nowTime - lastValidFacesRef.current.timestamp < 350) {
              detectedFaces = lastValidFacesRef.current.faces;
            }

            if (detectedFaces.length === 0) {
              setHasFaceInView(false);
              setDetectedFaceCount(0);
              setLiveMatchedCandidate(null);
              setIsFaceUnregistered(false);
              setIsAiWarmingUpInView(false);
              setPendingBlinkStudent(null);
              setLowConfidenceCandidate(null);
              setActiveCooldownInfo(null);
              setCurrentLighting(null);
              setIsLowLightWarning(false);
              setIsAmbiguousMatchNotice(null);
              blinkDetectorRef.current.reset();
              blinkPromptSpokenForRef.current = null;
              if (testActiveMatchTimeoutRef.current) clearTimeout(testActiveMatchTimeoutRef.current);
              setTestActiveMatch(null);

              // KBY-AI Fullscreen Viewfinder Brackets (Corners of the screen)
              const margin = 28;
              const bracketLen = 32;
              ctx.save();
              ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              // Top-Left
              ctx.moveTo(margin, margin + bracketLen); ctx.lineTo(margin, margin); ctx.lineTo(margin + bracketLen, margin);
              // Top-Right
              ctx.moveTo(canvas.width - margin - bracketLen, margin); ctx.lineTo(canvas.width - margin, margin); ctx.lineTo(canvas.width - margin, margin + bracketLen);
              // Bottom-Left
              ctx.moveTo(margin, canvas.height - margin - bracketLen); ctx.lineTo(margin, canvas.height - margin); ctx.lineTo(margin + bracketLen, canvas.height - margin);
              // Bottom-Right
              ctx.moveTo(canvas.width - margin - bracketLen, canvas.height - margin); ctx.lineTo(canvas.width - margin, canvas.height - margin); ctx.lineTo(canvas.width - margin, canvas.height - margin - bracketLen);
              ctx.stroke();

              // Subtle scanning HUD badge at top
              const scanMsg = "🔍 कैमरे के सामने आएं • AI Face Scanning Active";
              ctx.font = "bold 13px system-ui, -apple-system, sans-serif";
              const msgW = ctx.measureText(scanMsg).width;
              const pillW = msgW + 28;
              const pillH = 30;
              const pillX = canvas.width / 2 - pillW / 2;
              const pillY = margin + 6;
              ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
              ctx.beginPath();
              ctx.roundRect(pillX, pillY, pillW, pillH, 15);
              ctx.fill();
              ctx.strokeStyle = "rgba(255, 255, 255, 0.20)";
              ctx.lineWidth = 1;
              ctx.stroke();
              ctx.fillStyle = "#e2e8f0";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText(scanMsg, canvas.width / 2, pillY + pillH / 2);
              ctx.restore();
            } else {
              // Sort faces by area: largest face in foreground gets priority for attendance / speech
              detectedFaces.sort((a, b) => (b.width * b.height) - (a.width * a.height));
              const primaryFace = detectedFaces[0];
              const matchedStudent = primaryFace.matchedStudent;
              const isMatched = Boolean(matchedStudent);

              setHasFaceInView(true);
              setDetectedFaceCount(detectedFaces.length);
              if (detectedFaces.length > 1) {
                setIsAmbiguousMatchNotice("कैमरे में कई चेहरे हैं: एक समय में केवल एक व्यक्ति सामने आएँ");
              } else {
                setIsAmbiguousMatchNotice(null);
              }

              if (primaryFace.lighting) {
                setCurrentLighting(primaryFace.lighting);
                setIsLowLightWarning(primaryFace.lighting.isLowLight || primaryFace.lighting.isTooDark);
              }

              // ── 1. TEST MODE LOGIC (1st IN / 2nd OUT Alternating + Live Mobile Push Every Time) ──
              if (testModeActive) {
                if (detectedFaces.length > 1) {
                  setTestActiveMatch(null);
                } else if (isMatched && matchedStudent) {
                  const now = Date.now();
                  const lastAnnounced = testAnnounceCooldownRef.current.get(matchedStudent.studentId) || 0;
                  const cooldownMs = 2800;
                  const elapsed = now - lastAnnounced;

                  if (elapsed >= cooldownMs) {
                    for (const [k, ts] of testAnnounceCooldownRef.current.entries()) {
                      if (now - ts > 60000) testAnnounceCooldownRef.current.delete(k);
                    }
                    testAnnounceCooldownRef.current.set(matchedStudent.studentId, now);
                    const newCount = (testMatchCountsRef.current[matchedStudent.studentId] || 0) + 1;
                    testMatchCountsRef.current[matchedStudent.studentId] = newCount;
                    const testAction: "in" | "out" = newCount % 2 === 1 ? "in" : "out";

                    setTestMatchCounts((prev) => ({
                      ...prev,
                      [matchedStudent.studentId]: newCount
                    }));

                    const timeFormatted = new Date().toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                      hour12: true
                    });

                    const resolvedClassId = matchedStudent.classId || classIdRef.current || "";
                    const resolvedClassName =
                      matchedStudent.className || (matchedStudent.role === "TEACHER" ? "शिक्षक (Faculty)" : activeClassName);

                    const activeRecord = {
                      studentId: matchedStudent.studentId,
                      name: matchedStudent.name,
                      role: matchedStudent.role,
                      designation: matchedStudent.designation,
                      className: resolvedClassName,
                      rollNo: matchedStudent.rollNo,
                      photoUrl: matchedStudent.photoUrl || activeEnrolledMap[matchedStudent.studentId]?.photoUrl,
                      similarityPercent: matchedStudent.similarityPercent,
                      matchCount: newCount,
                      action: testAction,
                      lastTime: timeFormatted,
                      distance: matchedStudent.distance
                    };

                    setTestActiveMatch(activeRecord);
                    setTestCooldownRemaining(3);

                    if (testActiveMatchTimeoutRef.current) clearTimeout(testActiveMatchTimeoutRef.current);
                    testActiveMatchTimeoutRef.current = setTimeout(() => {
                      setTestActiveMatch(null);
                    }, 2200);

                    setTestSessionLog((prev) => [
                      {
                        id: `${matchedStudent.studentId}_${now}_${newCount}`,
                        name: matchedStudent.name,
                        role: matchedStudent.role,
                        className: activeRecord.className,
                        time: timeFormatted,
                        similarityPercent: matchedStudent.similarityPercent,
                        matchNumber: newCount,
                        action: testAction,
                      },
                      ...prev
                    ].slice(0, 50));

                    playAttendanceSuccessChime();
                    announceFaceTestMatchRef.current(matchedStudent.name, newCount, matchedStudent.role, testAction);

                    const pushTitle = testAction === "in"
                      ? `🟢 [TEST #${newCount} • IN] ${matchedStudent.name} प्रवेश`
                      : `🔴 [TEST #${newCount} • OUT] ${matchedStudent.name} प्रस्थान`;
                    const pushBody = testAction === "in"
                      ? `टेस्ट मोड: ${matchedStudent.name} (${resolvedClassName}) का प्रवेश समय ${timeFormatted} पर दर्ज हुआ।`
                      : `टेस्ट मोड: ${matchedStudent.name} (${resolvedClassName}) का प्रस्थान समय ${timeFormatted} पर दर्ज हुआ।`;

                    const testPhoto = matchedStudent.photoUrl || activeEnrolledMap[matchedStudent.studentId]?.photoUrl || undefined;
                    void sendSchoolPushNotification({
                      schoolId: activeSchoolId,
                      classId: resolvedClassId,
                      className: resolvedClassName,
                      studentIds: [matchedStudent.studentId],
                      ...(matchedStudent.role === "TEACHER" ? { userId: matchedStudent.studentId } : {}),
                      senderId: "school_kiosk_test",
                      senderName: `${activeSchoolName || "विद्यालय"} टेस्ट डेस्क`,
                      title: pushTitle,
                      body: pushBody,
                      icon: testPhoto,
                      senderPhoto: testPhoto,
                      type: "SCHOOL_NOTICE",
                      threadType: "SCHOOL_DESK",
                      voiceSpeak: true,
                      url: `/?schoolPortal=1&studentId=${encodeURIComponent(matchedStudent.studentId)}&schoolTab=messenger&subTab=school`,
                      urgent: true,
                    }).catch(() => {});

                    if (matchedStudent.role !== "TEACHER") {
                      try {
                        const testMsgText = testAction === "in"
                          ? `🟢 [TEST MODE #${newCount} — Check-IN]\nनमस्ते! ${matchedStudent.name} (${resolvedClassName}${matchedStudent.rollNo ? `, Roll #${matchedStudent.rollNo}` : ""}) का टेस्ट प्रवेश (IN) समय ${timeFormatted} पर दर्ज हुआ।`
                          : `🔴 [TEST MODE #${newCount} — Check-OUT]\nनमस्ते! ${matchedStudent.name} (${resolvedClassName}${matchedStudent.rollNo ? `, Roll #${matchedStudent.rollNo}` : ""}) का टेस्ट प्रस्थान (OUT) समय ${timeFormatted} पर दर्ज हुआ।`;

                        void saveNstaMessage({
                          id: `msg_test_att_${now}_${newCount}_${matchedStudent.studentId}`,
                          schoolId: activeSchoolId,
                          threadType: "SCHOOL_DESK",
                          classId: resolvedClassId,
                          studentId: matchedStudent.studentId,
                          studentName: matchedStudent.name,
                          senderId: "school_kiosk_test",
                          senderName: `${activeSchoolName || "विद्यालय"} टेस्ट डेस्क`,
                          senderRole: "ADMIN",
                          text: testMsgText,
                          createdAt: new Date(now).toISOString(),
                          status: "delivered",
                        }).catch(() => {});
                      } catch {}
                    }
                  } else {
                    const remSec = Math.max(1, Math.ceil((cooldownMs - elapsed) / 1000));
                    setTestCooldownRemaining(remSec);
                  }
                }
              } else {
                // ── 2. NORMAL ATTENDANCE FLOW ──
                const isEngineWarming =
                  aiEngineStatus === "loading" &&
                  Boolean(primaryFace.isAiEngineWarmingUp || !isFaceApiLoaded() || !isArcFaceReady());
                if (detectedFaces.length > 1) {
                  setLiveMatchedCandidate(null);
                  setIsFaceUnregistered(false);
                  setIsAiWarmingUpInView(false);
                  setPendingBlinkStudent(null);
                  setLowConfidenceCandidate(null);
                } else {
                  const lastScanned = matchedStudent ? (scanCooldownsRef.current.get(matchedStudent.studentId) || 0) : 0;
                  const isUnderCooldown = matchedStudent && (Date.now() - lastScanned < 25000);

                  if (isUnderCooldown && matchedStudent) {
                    const rem = Math.max(1, Math.ceil((25000 - (Date.now() - lastScanned)) / 1000));
                    setActiveCooldownInfo({ name: matchedStudent.name, rollNo: matchedStudent.rollNo, remainingSec: rem });
                    setIsAiWarmingUpInView(false);
                    setIsFaceUnregistered(false);
                    setPendingBlinkStudent(null);
                    setLowConfidenceCandidate(null);
                  } else if (isMatched && matchedStudent) {
                    setActiveCooldownInfo(null);
                    setLowConfidenceCandidate(null);
                    setIsFaceUnregistered(false);
                    setIsAiWarmingUpInView(false);
                    setLiveMatchedCandidate(matchedStudent);
                    setPendingBlinkStudent(null);

                    void handleMarkAttendanceSuccessRef.current(matchedStudent);
                  } else if (isEngineWarming || !primaryFace.isArcFaceActive) {
                    // AI still warming up OR frame blurry/side-angled before 512-D landmarks aligned: don't flash false "Unregistered"!
                    setLiveMatchedCandidate(null);
                    setIsAiWarmingUpInView(isEngineWarming);
                    setIsFaceUnregistered(false);
                    setPendingBlinkStudent(null);
                    setLowConfidenceCandidate(null);
                  } else {
                    setLiveMatchedCandidate(null);
                    setIsAiWarmingUpInView(false);
                    setIsFaceUnregistered(true);
                    setPendingBlinkStudent(null);
                    setLowConfidenceCandidate(null);
                  }
                }
              }

              // ── 3. KBY-AI FULLSCREEN BOUNDING BOXES (MAX 2 FOREGROUND FACES) ──
              // GREEN BOX = Matched Student with Name & Confidence Badge!
              // RED BOX = Unknown / Unregistered Face (No Match)!
              // Coordinate Mirroring: In selfie front camera (-scale-x-100), boxX is mirrored to align with displayed face
              const isMirrored = facingMode === "user";
              const foregroundFaces = detectedFaces.slice(0, 2);

              const isMultiFaceFrame = detectedFaces.length > 1;
              foregroundFaces.forEach((f) => {
                const isThisFaceBlockedMulti = isMultiFaceFrame || Boolean(f.multiFaceBlocked);
                const isThisFaceMatched = !isThisFaceBlockedMulti && Boolean(f.matchedStudent);
                const isCooldownFace = isThisFaceMatched && scanCooldownsRef.current.has(f.matchedStudent.studentId) && (Date.now() - (scanCooldownsRef.current.get(f.matchedStudent.studentId) || 0) < 25000);

                const drawX = isMirrored ? Math.max(0, canvas.width - f.x - f.width) : f.x;
                const drawY = f.y;

                const boxColor = isThisFaceBlockedMulti ? "#f59e0b" : isThisFaceMatched ? "#10b981" : "#ef4444";
                const accentColor = isThisFaceBlockedMulti ? "#fbbf24" : isThisFaceMatched ? "#34d399" : "#f87171";
                const glowColor = isThisFaceBlockedMulti
                  ? "rgba(245, 158, 11, 0.45)"
                  : isThisFaceMatched
                  ? "rgba(16, 185, 129, 0.45)"
                  : "rgba(239, 68, 68, 0.45)";

                ctx.save();

                // 1. Sleek Bounding Box with Rounded Corners
                ctx.beginPath();
                ctx.roundRect(drawX, drawY, f.width, f.height, 10);
                ctx.lineWidth = 3.5;
                ctx.strokeStyle = boxColor;
                ctx.shadowColor = glowColor;
                ctx.shadowBlur = 12;
                ctx.stroke();

                // 2. High-Tech KBY-AI Corner Brackets
                const cLen = Math.min(26, f.width * 0.22);
                ctx.lineWidth = 5.5;
                ctx.strokeStyle = accentColor;
                ctx.beginPath();
                // Top-Left Corner
                ctx.moveTo(drawX, drawY + cLen); ctx.lineTo(drawX, drawY); ctx.lineTo(drawX + cLen, drawY);
                // Top-Right Corner
                ctx.moveTo(drawX + f.width - cLen, drawY); ctx.lineTo(drawX + f.width, drawY); ctx.lineTo(drawX + f.width, drawY + cLen);
                // Bottom-Left Corner
                ctx.moveTo(drawX, drawY + f.height - cLen); ctx.lineTo(drawX, drawY + f.height); ctx.lineTo(drawX + cLen, drawY + f.height);
                // Bottom-Right Corner
                ctx.moveTo(drawX + f.width - cLen, drawY + f.height); ctx.lineTo(drawX + f.width, drawY + f.height); ctx.lineTo(drawX + f.width, drawY + f.height - cLen);
                ctx.stroke();

                // 3. Name Badge Floating Directly Above Face
                ctx.shadowBlur = 0;
                let badgeTitle = "";
                let badgeSub = "";

                if (isThisFaceBlockedMulti) {
                  badgeTitle = "⚠️ कई चेहरे (Multi-Face Blocked)";
                  badgeSub = "एक समय में केवल एक व्यक्ति सामने आएँ";
                } else if (isCooldownFace && f.matchedStudent) {
                  badgeTitle = `✓ ${f.matchedStudent.name} (उपस्थिति दर्ज)`;
                  badgeSub = `${f.matchedStudent.className || "छात्र"} • 25s Pause Active`;
                } else if (isThisFaceMatched && f.matchedStudent) {
                  const simPct = f.matchedStudent.similarity !== undefined ? Number((f.matchedStudent.similarity * 100).toFixed(1)) : f.matchedStudent.similarityPercent;
                  badgeTitle = `🟢 ${f.matchedStudent.name} (Sim: ${simPct}%)`;
                  badgeSub = `${f.matchedStudent.className || (f.matchedStudent.role === "TEACHER" ? "शिक्षक (Faculty)" : "छात्र")}${f.matchedStudent.rollNo ? ` • Roll #${f.matchedStudent.rollNo}` : ""}${f.pose?.yaw !== undefined ? ` • Yaw: ${f.pose.yaw.toFixed(0)}°` : ""}`;
                } else if (f.isAiEngineWarmingUp || !f.isArcFaceActive) {
                  badgeTitle = f.isAiEngineWarmingUp ? "⏳ AI मॉडल लोड हो रहा है..." : "🎯 चेहरा सीधा रखें (Aligning...)";
                  badgeSub = "कृपया कैमरे की तरफ सीधा देखें";
                } else {
                  badgeTitle = "🔴 अज्ञात चेहरा (No Match)";
                  badgeSub = "⚠️ Unregistered • डेटाबेस में नहीं मिला";
                }

                ctx.font = "bold 14px system-ui, -apple-system, sans-serif";
                const titleW = ctx.measureText(badgeTitle).width;
                ctx.font = "600 11px system-ui, -apple-system, sans-serif";
                const subW = ctx.measureText(badgeSub).width;
                const badgeW = Math.max(f.width * 0.90, Math.max(titleW, subW) + 26);
                const badgeH = 40;
                const badgeX = Math.max(10, Math.min(canvas.width - badgeW - 10, drawX + f.width / 2 - badgeW / 2));
                const badgeY = Math.max(10, drawY - badgeH - 10);

                // Badge Background with Dark Glow
                ctx.fillStyle = isThisFaceBlockedMulti
                  ? "rgba(120, 53, 15, 0.94)"
                  : isThisFaceMatched
                  ? "rgba(6, 78, 59, 0.94)"
                  : (f.isAiEngineWarmingUp || !f.isArcFaceActive)
                  ? "rgba(15, 23, 42, 0.92)"
                  : "rgba(127, 29, 29, 0.94)";
                ctx.beginPath();
                ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 10);
                ctx.fill();

                ctx.strokeStyle = isThisFaceBlockedMulti
                  ? "#fbbf24"
                  : isThisFaceMatched
                  ? "#34d399"
                  : (f.isAiEngineWarmingUp || !f.isArcFaceActive)
                  ? "#38bdf8"
                  : "#f87171";
                ctx.lineWidth = 1.8;
                ctx.stroke();

                // Text: Title
                ctx.fillStyle = "#ffffff";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.font = "bold 13.5px system-ui, -apple-system, sans-serif";
                ctx.fillText(badgeTitle, badgeX + badgeW / 2, badgeY + 14);

                // Text: Subtitle
                ctx.fillStyle = isThisFaceBlockedMulti
                  ? "#fde68a"
                  : isThisFaceMatched
                  ? "#a7f3d0"
                  : (f.isAiEngineWarmingUp || !f.isArcFaceActive)
                  ? "#bae6fd"
                  : "#fca5a5";
                ctx.font = "600 11px system-ui, -apple-system, sans-serif";
                ctx.fillText(badgeSub, badgeX + badgeW / 2, badgeY + 29);

                ctx.restore();
              });
            }
          } catch (e) {
            // Frame processing blip ignored
          } finally {
            isDetectingBusyRef.current = false;
          }
        }
      }

      if (!isDisposed) {
        animId = requestAnimationFrame(renderLoop);
      }
    };

    animId = requestAnimationFrame(renderLoop);
    return () => {
      isDisposed = true;
      cancelAnimationFrame(animId);
      isDetectingBusyRef.current = false;
      isPunchingLockRef.current = false;
      globalCooldownUntilRef.current = 0;
    };
  }, [isOpen, hasFaceAccess, facingMode]);

  if (!isOpen) return null;

  if (!hasFaceAccess) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
        <div className="w-full max-w-md rounded-3xl bg-slate-900 border-2 border-amber-500/50 shadow-2xl overflow-hidden text-slate-100">
          <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-600 via-amber-500 to-orange-500 text-slate-950 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-slate-950/15 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider bg-slate-950/15 px-2 py-0.5 rounded-full">
                  Elite Subscription Only
                </span>
                <h3 className="text-sm sm:text-base font-black leading-tight mt-0.5">
                  🤖 AI Face Attendance Lock Hai
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-slate-950/15 hover:bg-slate-950/25 text-slate-950 transition cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30">
              <Lock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed text-slate-200">
                <p className="font-black text-amber-300 mb-1">
                  Face Attendance sirf 👑 Elite Plan walon ko milega!
                </p>
                <p className="text-slate-300">
                  Aapke current <strong>⚡ Lite Subscription</strong> mein <strong>📷 QR Code Scan Attendance</strong> puri tarah active hai. 0.2s AI Face Kiosk aur Live Face ID Studio unlock karne ke liye Elite Plan mein upgrade karein.
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                <QrCode className="w-4 h-4 text-sky-400 shrink-0" />
                <span className="flex-1 font-bold text-slate-200">⚡ Lite Plan: QR Code Scan &amp; Class QR</span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Active ✓
                </span>
              </div>
              <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-amber-950/30 border border-amber-500/30">
                <Camera className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="flex-1 font-bold text-amber-200">👑 Elite Plan: AI Face Kiosk &amp; Face ID</span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  🔒 Elite
                </span>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              {onUpgradeToElite && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onUpgradeToElite();
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/25 transition active:scale-95 cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  <span>👑 Elite Plan Store Dekhein &amp; Upgrade Karein</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              {onOpenQrScanner && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenQrScanner();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  <span>📷 QR Code Scan Attendance Chalayein (Lite ✓)</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer"
              >
                Band Karein
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const enrolledCount = Object.keys(enrolledMap).length;
  const filteredStudents = manualSearchQuery.trim()
    ? students.filter((s) => {
        const q = manualSearchQuery.toLowerCase();
        return (
          (s.name && s.name.toLowerCase().includes(q)) ||
          (s.rollNo && s.rollNo.toString().includes(q)) ||
          (s.admissionNo && s.admissionNo.toLowerCase().includes(q))
        );
      })
    : students;

  return (
    <div className="nst-isolated-modal fixed inset-0 z-50 bg-slate-950 flex flex-col select-none overflow-hidden font-sans">
      {/* ── TOP HUD HEADER ── */}
      <header className="h-14 sm:h-16 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-2 sm:px-4 flex items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
          <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-white shadow-lg shrink-0 transition-all ${
            isFaceTestMode
              ? "bg-gradient-to-br from-amber-500 to-amber-700 shadow-amber-500/20"
              : "bg-gradient-to-br from-emerald-500 to-teal-700 shadow-emerald-500/20"
          }`}>
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 flex flex-col">
            <div className="flex items-center gap-1.5 min-w-0">
              <h1 className="text-xs sm:text-sm font-black text-white truncate">
                {isFaceTestMode ? "Face Test" : "Face Kiosk"}
              </h1>
              <span className={`hidden sm:inline-flex px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shrink-0 border ${
                isFaceTestMode
                  ? "bg-amber-400/20 border-amber-400/40 text-amber-300"
                  : aiEngineStatus === "ready"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                  : aiEngineStatus === "fallback"
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                  : "bg-cyan-500/10 border-cyan-500/30 text-cyan-300"
              }`}>
                {isFaceTestMode ? "🧪 Test" : aiEngineStatus === "ready" ? (isWakeLockActive ? "Live • 24/7" : "Live") : aiEngineStatus === "fallback" ? "Basic AI" : "AI Loading"}
              </span>
            </div>
            <p className="sm:hidden text-[10px] font-bold text-emerald-300/90 truncate">
              {isFaceTestMode ? "Test Mode" : aiEngineStatus === "ready" ? "AI Live" : aiEngineStatus === "fallback" ? "Ready" : "AI Loading..."}
            </p>
            <p className="hidden md:block text-[11px] text-slate-400 truncate">
              {isFaceTestMode
                ? "1st IN • 2nd OUT • हर बार Student के मोबाइल पर Push अलर्ट जाएगा"
                : `${schoolName} ${className ? `• ${className}` : ""}`}
            </p>
          </div>
        </div>

        {/* Mode Switcher & Quick Controls (Strictly fits on mobile without overflowing) */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Main Function Switch: Attendance vs Test Playground */}
          <div className="flex items-center p-0.5 rounded-xl bg-slate-800/90 border border-slate-700 text-xs font-black shadow-inner shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsFaceTestMode(false);
                setTestActiveMatch(null);
              }}
              className={`px-2 sm:px-2.5 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer text-xs ${
                !isFaceTestMode
                  ? "bg-emerald-600 text-white shadow-xs font-bold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="हाजिरी दर्ज करने का सामान्य मोड"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>हाजिरी</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsFaceTestMode(true);
                setActiveCooldownInfo(null);
                setLastMatchedAlert(null);
              }}
              className={`px-2 sm:px-2.5 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer text-xs ${
                isFaceTestMode
                  ? "bg-amber-400 text-slate-950 font-black shadow-xs ring-1 ring-amber-300/80"
                  : "text-amber-400 hover:text-amber-300 font-bold"
              }`}
              title="टेस्ट मोड: 1st IN, 2nd OUT और हर बार मोबाइल पर Push नोटिफिकेशन"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>🧪 टेस्ट</span>
              <span className="hidden sm:inline text-[10px] font-semibold text-slate-800">(IN/OUT Push)</span>
            </button>
          </div>

          {/* Gate Scan Mode Toggle (Only shown during normal attendance, hidden during Test Mode) */}
          {!isFaceTestMode && (
            <div className="hidden sm:flex items-center p-0.5 rounded-xl bg-slate-800/90 border border-slate-700 text-xs font-bold shrink-0">
              <button
                type="button"
                onClick={() => setKioskScanMode("auto")}
                className={`px-2 py-1 rounded-lg transition ${
                  kioskScanMode === "auto"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-400 hover:text-slate-200"
                }`}
                title="स्वतः पहचानें (सुबह 10:00 AM तक IN, बाद में OUT)"
              >
                Auto
              </button>
              <button
                type="button"
                onClick={() => setKioskScanMode("in")}
                className={`px-1.5 py-1 rounded-lg transition flex items-center gap-1 ${
                  kioskScanMode === "in"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-400 hover:text-slate-200"
                }`}
                title="केवल Check-IN"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span>IN</span>
              </button>
              <button
                type="button"
                onClick={() => setKioskScanMode("out")}
                className={`px-1.5 py-1 rounded-lg transition flex items-center gap-1 ${
                  kioskScanMode === "out"
                    ? "bg-rose-600 text-white shadow-xs"
                    : "text-slate-400 hover:text-slate-200"
                }`}
                title="केवल Check-OUT"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
                <span>OUT</span>
              </button>
              <button
                type="button"
                onClick={() => setShowTimeConfigModal(true)}
                className="px-1.5 py-1 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-700 transition flex items-center gap-1 cursor-pointer"
                title="शिफ्ट टाइमिंग"
              >
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
              </button>
            </div>
          )}

          {/* Quick Camera Flip in Header */}
          <button
            type="button"
            onClick={() => setFacingMode((prev) => (prev === "user" ? "environment" : "user"))}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-300 hover:text-white flex items-center justify-center transition border border-slate-700 cursor-pointer shrink-0"
            title={facingMode === "user" ? "Switch to Rear Camera" : "Switch to Front Camera"}
          >
            <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          {/* 1-Click Auto-Vectorize Whole Class Photos */}
          <button
            type="button"
            onClick={handle1ClickClassVectorize}
            disabled={isVectorizingClass}
            className="px-2 sm:px-2.5 py-1 sm:py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 active:scale-95 text-slate-950 font-black rounded-xl text-xs transition cursor-pointer shadow-sm flex items-center gap-1 shrink-0 disabled:opacity-50"
            title="पूरी क्लास के फोटो 1-क्लिक में 2 सेकंड में सेव करें"
          >
            <Zap className={`w-3.5 h-3.5 ${isVectorizingClass ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">1-क्लिक सेव</span>
          </button>

          {/* Enrolled Profiles */}
          <button
            type="button"
            onClick={() => setShowEnrolledProfilesModal(true)}
            className="px-2 sm:px-2.5 py-1 sm:py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-sm flex items-center gap-1 shrink-0"
            title="एनरोल किए गए चेहरे"
          >
            <Camera className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300" />
            <span className="hidden md:inline">Profiles</span>
            <span className="text-[10px] sm:text-[11px] text-emerald-100 font-mono">({enrolledCount})</span>
          </button>

          {/* 1-Tap Biometric Re-Sync & Auto-Clean */}
          <button
            type="button"
            onClick={handleManualRepairBiometrics}
            disabled={isRepairingFaces}
            className="px-2 sm:px-2.5 py-1 sm:py-1.5 bg-indigo-600/40 hover:bg-indigo-600/60 active:scale-95 text-indigo-200 border border-indigo-500/50 rounded-xl text-xs font-bold transition cursor-pointer shadow-sm flex items-center gap-1 shrink-0 disabled:opacity-50"
            title="बायोमेट्रिक डेटा चेक व फोटो से री-सिंक करें (Clean & Re-sync Faces)"
          >
            <Sparkles className={`w-3.5 h-3.5 text-indigo-300 ${isRepairingFaces ? "animate-spin" : ""}`} />
            <span className="hidden md:inline">री-सिंक</span>
          </button>

          {/* Close [X] Button - Always Accessible and prominent on top right */}
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-800 hover:bg-rose-950 hover:text-rose-400 hover:border-rose-700 active:scale-95 text-slate-200 flex items-center justify-center transition border border-slate-700 cursor-pointer shrink-0"
            title="Exit Kiosk"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </header>

      {/* Mobile + Desktop Always-Visible IN / OUT Schedule & Mode Bar */}
      {!isFaceTestMode && (() => {
        const liveShift = getLiveShiftStatus({
          inCutoffTime: adminInCutoffTime,
          outStartTime: adminOutStartTime,
        });
        return (
          <div className="sm:hidden bg-slate-900/95 border-b border-slate-800 px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0 z-20">
            <div className="flex items-center p-0.5 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-black shrink-0">
              <button
                type="button"
                onClick={() => setKioskScanMode("auto")}
                className={`px-2 py-0.5 rounded-md transition ${
                  kioskScanMode === "auto" ? "bg-indigo-600 text-white" : "text-slate-400"
                }`}
              >
                Auto
              </button>
              <button
                type="button"
                onClick={() => setKioskScanMode("in")}
                className={`px-2 py-0.5 rounded-md transition ${
                  kioskScanMode === "in" ? "bg-emerald-600 text-white" : "text-slate-400"
                }`}
              >
                IN
              </button>
              <button
                type="button"
                onClick={() => setKioskScanMode("out")}
                className={`px-2 py-0.5 rounded-md transition ${
                  kioskScanMode === "out" ? "bg-rose-600 text-white" : "text-slate-400"
                }`}
              >
                OUT
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowTimeConfigModal(true)}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/90 border border-cyan-500/40 text-[10px] font-bold text-cyan-200 truncate cursor-pointer"
            >
              <Clock className="w-3 h-3 text-cyan-400 shrink-0" />
              <span className="truncate">
                IN:{liveShift.inCutoffLabel} • OUT:{liveShift.outStartLabel}
              </span>
              <span className="underline text-cyan-300 shrink-0">बदलें</span>
            </button>
          </div>
        );
      })()}

      {/* ── MAIN VIEWFINDER CANVAS & TARGETING RETICLE ── */}
      <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden">
        {/* Camera Video Stream (mirror naturally when using front selfie camera) */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover transition-transform ${
            facingMode === "user" ? "-scale-x-100" : ""
          }`}
        />

        {/* Real-time Facial Bounding Box Overlay Canvas */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none z-10"
        />

        {/* ── TEST MODE ACTIVE COMPACT HUD PILL (Ultra Slim, Unblocks Camera & Reticle) ── */}
        {isFaceTestMode && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 z-35 max-w-md w-[95%] pointer-events-auto animate-in fade-in slide-in-from-top-1 duration-150">
            <div className="bg-slate-900/90 border border-amber-400/90 rounded-full px-3 py-1 shadow-xl backdrop-blur-md flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping shrink-0" />
                <span className="text-[11px] sm:text-xs font-black text-amber-300 shrink-0">
                  🧪 टेस्ट मोड
                </span>
                <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 text-[9px] font-black border border-emerald-400/30 shrink-0">
                  1st IN • 2nd OUT
                </span>
                <span className="hidden sm:inline text-[10px] text-slate-300 truncate">
                  • हर बार Push अलर्ट
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    testMatchCountsRef.current = {};
                    setTestMatchCounts({});
                    setTestActiveMatch(null);
                    setTestSessionLog([]);
                    testAnnounceCooldownRef.current.clear();
                  }}
                  className="px-2 py-0.5 rounded-full bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 text-[10px] font-bold transition flex items-center gap-1 cursor-pointer"
                  title="टेस्ट काउंटर रीसेट करें"
                >
                  <RefreshCw className="w-2.5 h-2.5" />
                  <span>रीसेट</span>
                </button>
                {testSessionLog.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowTestHistoryTray((prev) => !prev)}
                    className="px-2 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[10px] transition cursor-pointer"
                  >
                    {showTestHistoryTray ? "बंद" : `लॉग (${testSessionLog.length})`}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── TEST MODE LIVE MATCH CARD (Alternating IN/OUT + Push Notification) ── */}
        {isFaceTestMode && testActiveMatch && (
          <div className="absolute top-12 sm:top-14 left-1/2 -translate-x-1/2 z-35 max-w-md w-[92%] animate-in fade-in zoom-in-95 duration-200 pointer-events-auto">
            <div className={`bg-slate-900/95 border-2 rounded-2xl sm:rounded-3xl p-3 sm:p-4 shadow-2xl backdrop-blur-md ring-4 flex flex-col gap-2.5 sm:gap-3 ${
              testActiveMatch.action === "out"
                ? "border-rose-400 ring-rose-500/20"
                : "border-emerald-400 ring-emerald-500/20"
            }`}>
              <div className="flex items-center gap-3">
                <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border-2 overflow-hidden shrink-0 bg-slate-800 flex items-center justify-center text-white text-xl font-bold shadow-md ${
                  testActiveMatch.action === "out" ? "border-rose-400" : "border-emerald-400"
                }`}>
                  {testActiveMatch.photoUrl ? (
                    <img src={testActiveMatch.photoUrl} alt={testActiveMatch.name} className="w-full h-full object-cover" />
                  ) : (
                    <span>{testActiveMatch.name.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2 py-0.5 rounded-full font-black text-[11px] uppercase flex items-center gap-1 shadow-sm ${
                      testActiveMatch.action === "out"
                        ? "bg-rose-500 text-white"
                        : "bg-emerald-500 text-slate-950"
                    }`}>
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>{testActiveMatch.action === "out" ? "🔴 TEST OUT" : "🟢 TEST IN"} (#{testActiveMatch.matchCount})</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[11px] shadow-sm">
                      📲 Push Sent
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-white truncate mt-1">
                    {testActiveMatch.name}
                  </h3>
                  <p className="text-xs text-slate-300 truncate">
                    {testActiveMatch.className} {testActiveMatch.rollNo ? `• Roll #${testActiveMatch.rollNo}` : ""}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => announceFaceTestMatch(testActiveMatch.name, testActiveMatch.matchCount, testActiveMatch.role, testActiveMatch.action)}
                  className="flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200 font-bold font-mono transition cursor-pointer"
                  title="नाम दोबारा बोलकर सुनें"
                >
                  <Volume2 className="w-4 h-4 text-emerald-400 animate-pulse" />
                  <span>वॉयस: "{testActiveMatch.name} {testActiveMatch.action.toUpperCase()}"</span>
                </button>
                <div className="flex items-center gap-2 font-mono text-slate-400">
                  <span className="text-emerald-400 font-bold">Sim: {testActiveMatch.similarityPercent}%</span>
                  <span>•</span>
                  <span>{testActiveMatch.lastTime}</span>
                </div>
              </div>

              <div className="bg-slate-950/80 rounded-xl px-3 py-1.5 border border-slate-800 flex items-center justify-between text-[11px] text-slate-300">
                <span>अगला स्कैन {testActiveMatch.action === "in" ? "OUT" : "IN"} होगा + मोबाइल पर Push जाएगा</span>
                <span className="font-bold text-amber-300">रिपीट कूलडाउन: 3s</span>
              </div>
            </div>
          </div>
        )}

        {/* ── TEST MODE HISTORY LOG TRAY ── */}
        {isFaceTestMode && showTestHistoryTray && (
          <div className="absolute inset-x-4 top-20 bottom-24 z-40 max-w-lg mx-auto bg-slate-900/95 border-2 border-amber-400/80 rounded-3xl p-4 shadow-2xl backdrop-blur-md flex flex-col pointer-events-auto animate-in fade-in slide-in-from-top-4 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <span className="text-base font-black text-amber-300">📋 टेस्ट IN/OUT व Push लॉग</span>
                <span className="text-xs text-slate-400">({testSessionLog.length} स्कैन)</span>
              </div>
              <button
                type="button"
                onClick={() => setShowTestHistoryTray(false)}
                className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-800 py-2">
              {testSessionLog.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  अभी कोई टेस्ट मैच दर्ज नहीं हुआ है
                </div>
              ) : (
                testSessionLog.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded font-black text-[10px] ${
                          item.action === "out"
                            ? "bg-rose-500/25 text-rose-300 border border-rose-500/40"
                            : "bg-emerald-500/25 text-emerald-300 border border-emerald-500/40"
                        }`}>
                          #{item.matchNumber} {item.action.toUpperCase()}
                        </span>
                        <p className="font-bold text-white truncate">{item.name}</p>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {item.className} • 📲 Push Dispatched
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono font-bold text-[10px]">
                        Sim {item.similarityPercent}%
                      </span>
                      <p className="text-[10px] text-slate-500 font-mono mt-0.5">{item.time}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                यूनिक चेहरे: {Object.keys(testMatchCounts).length}
              </span>
              <button
                type="button"
                onClick={() => {
                  testMatchCountsRef.current = {};
                  setTestMatchCounts({});
                  setTestActiveMatch(null);
                  setTestSessionLog([]);
                  testAnnounceCooldownRef.current.clear();
                  setShowTestHistoryTray(false);
                }}
                className="text-xs text-amber-400 hover:underline cursor-pointer"
              >
                लॉग साफ़ करें
              </button>
            </div>
          </div>
        )}

        {/* Low light warning without intrusive flashlight toggle */}

        {/* Ambiguous Match Notice */}
        {isAmbiguousMatchNotice && (
          <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-25 max-w-lg w-[92%] px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-amber-500/80 text-amber-200 text-xs backdrop-blur-md shadow-2xl flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <p className="font-semibold text-white truncate text-xs">{isAmbiguousMatchNotice}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowManualSearch(true)}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shrink-0 cursor-pointer"
            >
              हाजिरी चुनें
            </button>
          </div>
        )}

        {/* Camera Error Display */}
        {cameraError && (
          <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center z-30">
            <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mb-4">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Camera Access Issue</h3>
            <p className="text-sm text-slate-400 max-w-md mb-6">{cameraError}</p>
            <button
              onClick={startCamera}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-bold rounded-xl text-sm transition shadow-lg shadow-emerald-600/30 cursor-pointer"
            >
              Retry Camera
            </button>
          </div>
        )}

        {/* ── 2-SECOND AUTO FADE-OUT ATTENDANCE CELEBRATION CARD ── */}
        {lastMatchedAlert && (
          <div className="absolute inset-0 z-35 flex flex-col items-center justify-center p-4 pointer-events-none animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-slate-900/95 border-2 border-emerald-400 rounded-3xl p-5 shadow-2xl backdrop-blur-md max-w-xs w-full flex flex-col items-center text-center ring-4 ring-emerald-500/30">
              <div className="w-20 h-20 rounded-2xl border-2 border-emerald-400 overflow-hidden mb-3 bg-slate-800 flex items-center justify-center text-white text-2xl font-black shadow-lg">
                {lastMatchedAlert.photoUrl ? (
                  <img src={lastMatchedAlert.photoUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span>{lastMatchedAlert.name.slice(0, 2).toUpperCase()}</span>
                )}
              </div>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase mb-1 ${
                lastMatchedAlert.action === "out" ? "bg-rose-500 text-white" : "bg-emerald-500 text-slate-950"
              }`}>
                {lastMatchedAlert.action === "out" ? "🔴 OUT दर्ज (प्रस्थान)" : `🟢 IN दर्ज (${lastMatchedAlert.status})`}
              </span>
              <h3 className="text-xl font-black text-white truncate max-w-full">
                {lastMatchedAlert.action === "out"
                  ? `${lastMatchedAlert.name} प्रस्थान (OUT)`
                  : `${lastMatchedAlert.name} उपस्थित (IN)`}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5 font-mono">
                {lastMatchedAlert.time} {lastMatchedAlert.rollNo ? `• Roll #${lastMatchedAlert.rollNo}` : ""}
              </p>
              <div className="mt-3 pt-2.5 border-t border-slate-800/80 w-full flex items-center justify-center gap-1.5 text-[11px] font-bold text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span>हाजिरी दर्ज • 2 सेकंड में साफ़ (Ready)</span>
              </div>
            </div>
          </div>
        )}

        {/* ── KBY-AI FULLSCREEN HUD OVERLAYS (NO RESTRICTIVE CIRCLES) ── */}
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 z-10">
          {/* Top HUD Floating Banner */}
          <div className="flex justify-center pt-2">
            <div className="pointer-events-auto">
              {isFaceTestMode ? (
                testActiveMatch ? (
                  <span className="text-[12px] font-black tracking-wider text-amber-200 bg-amber-950/95 border-2 border-amber-400 px-4 py-2 rounded-full backdrop-blur-md flex items-center gap-2 shadow-2xl animate-pulse">
                    <span>🎯</span>
                    <span>{testActiveMatch.name} • {testActiveMatch.matchCount} बार पहचाने गए (Sim: {testActiveMatch.similarityPercent}%)</span>
                  </span>
                ) : hasFaceInView ? (
                  <span className="text-[12px] font-black tracking-wider text-emerald-200 bg-slate-900/90 border border-emerald-400 px-4 py-1.5 rounded-full backdrop-blur-md flex items-center gap-2 shadow-xl">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                    <span>🧪 KBY-AI टेस्ट मैचिंग सक्रिय...</span>
                  </span>
                ) : (
                  <span className="text-[12px] font-black tracking-wider text-amber-300 bg-black/80 border border-amber-400/60 px-4 py-1.5 rounded-full backdrop-blur-md flex items-center gap-2 shadow-xl">
                    <span>🧪</span>
                    <span>टेस्ट मोड • फुलस्क्रीन AI स्कैनर सक्रिय ({enrolledCount} सेव चेहरे)</span>
                  </span>
                )
              ) : activeCooldownInfo ? (
                <span className="text-[12px] font-bold tracking-wider uppercase text-emerald-300 bg-emerald-950/90 border border-emerald-500/60 px-4 py-1.5 rounded-full backdrop-blur-md flex items-center gap-2 shadow-2xl">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                  <span>{activeCooldownInfo.name} • उपस्थिति दर्ज ({activeCooldownInfo.remainingSec}s Pause)</span>
                </span>
              ) : liveMatchedCandidate ? (
                <span className="text-[12px] font-bold tracking-wider text-emerald-300 bg-emerald-950/95 border border-emerald-400 px-4 py-1.5 rounded-full backdrop-blur-md flex items-center gap-2 shadow-2xl animate-pulse">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                  <span>🟢 {liveMatchedCandidate.name} (Sim: {liveMatchedCandidate.similarityPercent}%)</span>
                </span>
              ) : isAiWarmingUpInView || aiEngineStatus === "loading" ? (
                <span className="text-[12px] font-bold tracking-wider text-cyan-200 bg-slate-900/90 border border-cyan-400/60 px-4 py-1.5 rounded-full backdrop-blur-md flex items-center gap-2 shadow-2xl">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
                  <span>⏳ AI Face Engine लोड हो रहा है...</span>
                </span>
              ) : aiEngineStatus === "fallback" && !isArcFaceReady() ? (
                <button
                  type="button"
                  onClick={async () => {
                    setAiEngineStatus("loading");
                    setIsAiWarmingUpInView(true);
                    const [faOk, afOk] = await Promise.all([
                      isFaceApiLoaded() ? Promise.resolve(true) : loadFaceApiModels().catch(() => false),
                      initArcFaceEngine(true).catch(() => false),
                    ]);
                    setIsAiWarmingUpInView(false);
                    setAiEngineStatus(faOk && afOk ? "ready" : "fallback");
                  }}
                  className="pointer-events-auto text-[12px] font-bold tracking-wider text-amber-200 bg-amber-950/90 border border-amber-400/70 px-4 py-1.5 rounded-full backdrop-blur-md flex items-center gap-2 shadow-2xl cursor-pointer"
                >
                  <span>🔄</span>
                  <span>AI Engine पुनः लोड करें (Retry)</span>
                </button>
              ) : isFaceUnregistered ? (
                <span className="text-[12px] font-bold tracking-wider text-rose-200 bg-rose-950/90 border border-rose-400 px-4 py-1.5 rounded-full backdrop-blur-md flex items-center gap-2 shadow-2xl animate-pulse">
                  <span>🔴</span>
                  <span>अज्ञात चेहरा • नीचे नाम पर टैप करें</span>
                </span>
              ) : hasFaceInView ? (
                <span className="text-[12px] font-bold tracking-wider text-cyan-200 bg-slate-900/85 border border-cyan-400/50 px-4 py-1.5 rounded-full backdrop-blur-xs flex items-center gap-2 shadow-lg">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" />
                  <span>चेहरा स्कैन हो रहा है...</span>
                </span>
              ) : (
                <span className="text-[12px] font-bold tracking-wider text-white/90 bg-black/60 px-4 py-1.5 rounded-full backdrop-blur-xs border border-white/20 flex items-center gap-2 shadow-lg">
                  <span>👤</span>
                  <span>कैमरे के सामने आएं (Fullscreen Scanning Active)</span>
                </span>
              )}
            </div>
          </div>

          {/* Bottom Floating Shift & Enrolled Faces Pill */}
          <div className="flex justify-center pb-24 sm:pb-20">
            <div className="pointer-events-auto">
              {isFaceTestMode ? (
                <div className="text-[11px] font-black px-4 py-1.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/50 backdrop-blur-md shadow-xl flex items-center gap-2">
                  <span>🧪</span>
                  <span>जीरो अटेंडेंस मोड • {enrolledCount} सेव चेहरे (KBY-AI Fullscreen)</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 flex-wrap justify-center">
                  <button
                    type="button"
                    onClick={() => setShowTimeConfigModal(true)}
                    className="text-[11px] font-bold px-3 py-1.5 rounded-full backdrop-blur-md flex items-center gap-1.5 border bg-black/75 hover:bg-black/90 border-cyan-500/40 text-cyan-200 transition cursor-pointer shadow-xl"
                    title="IN व OUT शिफ्ट टाइमिंग बदलें"
                  >
                    <Clock className="w-3 h-3 text-cyan-400" />
                    <span>
                      {kioskScanMode === "out"
                        ? "🔴 Force OUT (प्रस्थान)"
                        : kioskScanMode === "in"
                        ? "🟢 Force IN (आगमन)"
                        : currentShiftMode === "out"
                        ? `🔴 Auto OUT सक्रिय (${formatTime12h(adminOutStartTime)} से)`
                        : `🟢 Auto IN (OUT: ${formatTime12h(adminOutStartTime)} से)`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEnrolledProfilesModal(true)}
                    className={`text-[11px] font-bold px-3 py-1.5 rounded-full backdrop-blur-md flex items-center gap-1.5 border transition cursor-pointer shadow-xl ${
                      enrolledCount === 0
                        ? "text-amber-300 bg-amber-950/85 border-amber-400/60 animate-pulse"
                        : "text-emerald-400/95 bg-black/75 hover:bg-black/90 border-emerald-500/40"
                    }`}
                    title="एनरोल किए गए चेहरे देखें व साफ़ करें"
                  >
                    <span>{enrolledCount > 0 ? `${enrolledCount} सेव चेहरे` : "⚠️ 0 चेहरे सेव"}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* On-Demand Gemini AI Face Verification Result / Error Overlay */}
        {(aiVerifying || aiVerifyResult || aiVerifyError) && (
          <div className="absolute top-16 sm:top-20 left-1/2 -translate-x-1/2 z-40 max-w-md w-[94%] pointer-events-auto animate-in fade-in slide-in-from-top-3 duration-200">
            {aiVerifying ? (
              <div className="bg-slate-950/95 border-2 border-indigo-400 rounded-2xl p-3.5 shadow-2xl backdrop-blur-md flex items-center gap-3 text-white">
                <RefreshCw className="w-5 h-5 text-indigo-400 animate-spin shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-black text-indigo-200">✨ Gemini AI चेहरा मिला रहा है...</p>
                  <p className="text-[11px] text-slate-300">कृपया 2 सेकंड कैमरे की ओर देखें</p>
                </div>
              </div>
            ) : aiVerifyError ? (
              <div className="bg-rose-950/95 border border-rose-400/80 rounded-2xl p-3 shadow-2xl backdrop-blur-md flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-rose-200">AI Verify समस्या</p>
                  <p className="text-[11px] text-rose-100/90 leading-snug">{aiVerifyError}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setAiVerifyError(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : aiVerifyResult?.matched && aiVerifyResult.candidate ? (
              <div className="bg-gradient-to-r from-indigo-950/95 via-slate-900/95 to-emerald-950/95 border-2 border-emerald-400 rounded-2xl p-3 shadow-2xl backdrop-blur-md flex items-center justify-between gap-2.5">
                <div className="min-w-0 flex items-center gap-2.5">
                  <div className="w-11 h-11 rounded-xl bg-emerald-500/20 border border-emerald-400/50 overflow-hidden shrink-0 flex items-center justify-center text-white font-bold text-xs">
                    {aiVerifyResult.candidate.photoUrl ? (
                      <img src={aiVerifyResult.candidate.photoUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span>{aiVerifyResult.candidate.name.slice(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-black text-emerald-300 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 shrink-0" />
                      <span>Gemini AI Match · {aiVerifyResult.confidencePercent}%</span>
                    </p>
                    <p className="text-xs font-extrabold text-white truncate">
                      {aiVerifyResult.candidate.name}
                      {aiVerifyResult.candidate.className ? ` (${aiVerifyResult.candidate.className})` : ""}
                    </p>
                    <p className="text-[10px] text-slate-300 truncate">{aiVerifyResult.reason}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const cand = aiVerifyResult.candidate!;
                      void handleMarkAttendanceSuccess({
                        studentId: cand.studentId,
                        name: cand.name,
                        rollNo: cand.rollNo,
                        classId: cand.classId,
                        className: cand.className,
                        photoUrl: cand.photoUrl,
                        similarityPercent: aiVerifyResult.confidencePercent,
                      });
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs active:scale-95 shadow-lg cursor-pointer flex items-center gap-1 whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>हाजिरी लगाएं</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiVerifyResult(null)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                    aria-label="Close AI result"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : aiVerifyResult ? (
              <div className="bg-slate-900/95 border border-amber-400/80 rounded-2xl p-3 shadow-2xl backdrop-blur-md flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-amber-300 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>AI मिलान पक्का नहीं हुआ ({aiVerifyResult.confidencePercent}%)</span>
                  </p>
                  <p className="text-[11px] text-slate-200 leading-snug">{aiVerifyResult.reason}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setAiVerifyResult(null);
                      setShowManualSearch(true);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer"
                  >
                    नाम खोजें
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiVerifyResult(null)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Dedicated Unregistered Face Help Banner */}
        {isFaceUnregistered && !activeCooldownInfo && !aiVerifyResult && !aiVerifying && (
          <div className="absolute top-16 sm:top-20 left-1/2 -translate-x-1/2 z-30 max-w-sm w-[92%] pointer-events-auto animate-in fade-in slide-in-from-top-3 duration-200">
            <div className="bg-gradient-to-r from-amber-950/95 via-slate-900/95 to-amber-950/95 border-2 border-amber-400/90 rounded-2xl p-3 shadow-2xl backdrop-blur-md flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5 text-amber-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-amber-200 truncate flex items-center gap-1.5">
                    <span>अज्ञात / नया चेहरा (Unregistered Face)</span>
                  </p>
                  <p className="text-[11px] text-slate-200 leading-snug">
                    पहचान न हो तो <b>AI Verify</b> दबाएं या नीचे नाम खोजें।
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void runOnDemandAiFaceVerify()}
                  disabled={aiVerifying}
                  className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:opacity-95 text-white font-black text-xs shrink-0 active:scale-95 shadow cursor-pointer whitespace-nowrap flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>AI</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualSearch(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shrink-0 active:scale-95 shadow cursor-pointer whitespace-nowrap"
                >
                  खोजें
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 1-Tap Low-Confidence Assisted Attendance Help (when 52% - 87% match in low light/angle) */}
        {lowConfidenceCandidate && !activeCooldownInfo && !aiVerifyResult && !aiVerifying && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 max-w-sm w-[90%] pointer-events-auto animate-in fade-in slide-in-from-top-3 duration-200">
            <div className="bg-amber-950/90 border border-amber-400/80 rounded-2xl p-3 shadow-2xl backdrop-blur-md flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex items-center gap-2">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                  {lowConfidenceCandidate.photoUrl ? (
                    <img src={lowConfidenceCandidate.photoUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span>{lowConfidenceCandidate.name.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">
                    क्या आप {lowConfidenceCandidate.name} हैं?
                  </p>
                  <p className="text-[10px] text-amber-300">
                    कम रोशनी / कोण (Sim: {lowConfidenceCandidate.similarityPercent}%)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void runOnDemandAiFaceVerify()}
                  disabled={aiVerifying}
                  className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs shrink-0 active:scale-95 shadow cursor-pointer flex items-center gap-1"
                  title="Gemini AI से कन्फर्म करें"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>AI</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleMarkAttendanceSuccess(lowConfidenceCandidate);
                    setLowConfidenceCandidate(null);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shrink-0 active:scale-95 transition shadow-lg shadow-emerald-500/30 cursor-pointer flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>हाँ</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Notification Toast for Already Scanned Student */}
        {cooldownToast && (
          <div className="absolute top-6 left-1/2 -translate-x-1/2 z-30 animate-in fade-in slide-in-from-top-4 duration-200">
            <div className="px-4 py-2.5 bg-amber-500/90 text-slate-950 font-bold text-xs sm:text-sm rounded-2xl shadow-xl flex items-center gap-2 backdrop-blur-md">
              <Clock className="w-4 h-4 shrink-0" />
              <span>{cooldownToast}</span>
            </div>
          </div>
        )}


        {/* Live 1-Tap Candidate Bar on Viewfinder */}
        {students && students.length > 0 && (
          <div className="absolute left-2 sm:left-4 right-14 sm:right-20 bottom-2 sm:bottom-3 z-20 pointer-events-auto">
            <div className={`backdrop-blur-md rounded-xl p-1.5 sm:p-2 shadow-xl flex items-center justify-between gap-1.5 flex-nowrap transition-all ${
              isFaceUnregistered
                ? "bg-slate-900/95 border border-amber-400 ring-2 ring-amber-400/25"
                : "bg-slate-900/90 border border-slate-700/80"
            }`}>
              <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${
                  isFaceTestMode
                    ? "bg-amber-400 animate-pulse"
                    : isFaceUnregistered
                    ? "bg-amber-400 animate-ping"
                    : hasFaceInView
                    ? "bg-emerald-400 animate-pulse"
                    : "bg-amber-400"
                }`} />
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-[11px] font-black text-white truncate max-w-[90px] sm:max-w-none">
                    {isFaceTestMode
                      ? "🧪 1-टैप टेस्ट"
                      : isFaceUnregistered
                      ? "⚡ नाम चुनें"
                      : hasFaceInView
                      ? "⚡ चेहरा सक्रिय"
                      : "📷 1-टैप"}
                  </p>
                  <p className="hidden md:block text-[9px] text-amber-300 font-semibold truncate">
                    {isFaceTestMode
                      ? "टैप करने पर नाम बोलेगा (No Attn)"
                      : "चेहरा सेव व हाजिरी:"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 overflow-x-auto py-0.5 max-w-full sm:max-w-md scrollbar-none">
                {(() => {
                  const allCandidates = [
                    ...(teachers || []).map(t => ({ ...t, isTeacher: true })),
                    ...(students || [])
                  ];
                  const sorted = [
                    ...allCandidates.filter(c => Boolean(enrolledMap[c.id])),
                    ...allCandidates.filter(c => !enrolledMap[c.id])
                  ].slice(0, 10);
                  return sorted;
                })().map((st) => {
                  const isEnrolled = Boolean(enrolledMap[st.id]);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        if (isFaceTestMode) {
                          const now = Date.now();
                          const newCount = (testMatchCountsRef.current[st.id] || 0) + 1;
                          testMatchCountsRef.current[st.id] = newCount;
                          const testAction: "in" | "out" = newCount % 2 === 1 ? "in" : "out";
                          setTestMatchCounts((prev) => ({ ...prev, [st.id]: newCount }));
                          const timeFormatted = new Date(now).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                            hour12: true
                          });
                          const resolvedRole = st.role || (st.isTeacher ? "TEACHER" : "STUDENT");
                          const resolvedClassId = st.classId || classId || "";
                          const resolvedClassName = st.className || (st.isTeacher ? "शिक्षक (Faculty)" : className || "Class");
                          const testPhoto = st.photoUrl || enrolledMap[st.id]?.photoUrl || undefined;
                          const act = {
                            studentId: st.id,
                            name: st.name,
                            role: resolvedRole,
                            className: resolvedClassName,
                            rollNo: st.rollNo,
                            photoUrl: testPhoto,
                            similarityPercent: 100,
                            matchCount: newCount,
                            action: testAction,
                            lastTime: timeFormatted
                          };
                          setTestActiveMatch(act);
                          if (testActiveMatchTimeoutRef.current) clearTimeout(testActiveMatchTimeoutRef.current);
                          testActiveMatchTimeoutRef.current = setTimeout(() => {
                            setTestActiveMatch(null);
                          }, 2200);
                          setTestSessionLog((prev) => [
                            {
                              id: `${st.id}_${now}_${newCount}`,
                              name: st.name,
                              role: act.role,
                              className: act.className,
                              time: timeFormatted,
                              similarityPercent: 100,
                              matchNumber: newCount,
                              action: testAction,
                            },
                            ...prev
                          ].slice(0, 30));
                          playAttendanceSuccessChime();
                          announceFaceTestMatch(st.name, newCount, act.role, testAction);

                          const pushTitle = testAction === "in"
                            ? `🟢 [TEST #${newCount} • IN] ${st.name} प्रवेश`
                            : `🔴 [TEST #${newCount} • OUT] ${st.name} प्रस्थान`;
                          const pushBody = testAction === "in"
                            ? `टेस्ट मोड: ${st.name} (${resolvedClassName}) का प्रवेश समय ${timeFormatted} पर दर्ज हुआ।`
                            : `टेस्ट मोड: ${st.name} (${resolvedClassName}) का प्रस्थान समय ${timeFormatted} पर दर्ज हुआ।`;

                          void sendSchoolPushNotification({
                            schoolId,
                            classId: resolvedClassId,
                            className: resolvedClassName,
                            studentIds: [st.id],
                            ...(resolvedRole === "TEACHER" ? { userId: st.id } : {}),
                            senderId: "school_kiosk_test",
                            senderName: `${schoolName || "विद्यालय"} टेस्ट डेस्क`,
                            title: pushTitle,
                            body: pushBody,
                            icon: testPhoto,
                            senderPhoto: testPhoto,
                            type: "SCHOOL_NOTICE",
                            threadType: "SCHOOL_DESK",
                            voiceSpeak: true,
                            url: `/?schoolPortal=1&studentId=${encodeURIComponent(st.id)}&schoolTab=messenger&subTab=school`,
                            urgent: true,
                          }).catch(() => {});

                          if (resolvedRole !== "TEACHER") {
                            const testMsgText = testAction === "in"
                              ? `🟢 [TEST MODE #${newCount} — Check-IN]\nनमस्ते! ${st.name} (${resolvedClassName}${st.rollNo ? `, Roll #${st.rollNo}` : ""}) का टेस्ट प्रवेश (IN) समय ${timeFormatted} पर दर्ज हुआ।`
                              : `🔴 [TEST MODE #${newCount} — Check-OUT]\nनमस्ते! ${st.name} (${resolvedClassName}${st.rollNo ? `, Roll #${st.rollNo}` : ""}) का टेस्ट प्रस्थान (OUT) समय ${timeFormatted} पर दर्ज हुआ।`;
                            void saveNstaMessage({
                              id: `msg_test_tap_${now}_${newCount}_${st.id}`,
                              schoolId,
                              threadType: "SCHOOL_DESK",
                              classId: resolvedClassId,
                              studentId: st.id,
                              studentName: st.name,
                              senderId: "school_kiosk_test",
                              senderName: `${schoolName || "विद्यालय"} टेस्ट डेस्क`,
                              senderRole: "ADMIN",
                              text: testMsgText,
                              createdAt: new Date(now).toISOString(),
                              status: "delivered",
                            }).catch(() => {});
                          }
                        } else {
                          handleManualMark(st);
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-xl active:scale-95 text-white font-bold text-xs shrink-0 flex items-center gap-1 shadow-sm transition cursor-pointer ${
                        isFaceTestMode
                          ? isEnrolled
                            ? "bg-amber-600 hover:bg-amber-500 ring-1 ring-amber-300"
                            : "bg-slate-800 hover:bg-slate-700 text-slate-300"
                          : isEnrolled
                          ? "bg-emerald-600 hover:bg-emerald-500 ring-1 ring-emerald-300/50"
                          : isFaceUnregistered
                          ? "bg-amber-600 hover:bg-amber-500 ring-2 ring-amber-300 animate-pulse shadow-md"
                          : "bg-indigo-600 hover:bg-indigo-500"
                      }`}
                      title={
                        isFaceTestMode
                          ? `टेस्ट करें: ${st.name} (वॉयस से नाम बोलेगा)`
                          : isEnrolled
                          ? `${st.name} (चेहरा सेव है)`
                          : `${st.name} का चेहरा सेव करें व हाजिरी लगाएं`
                      }
                    >
                      <span>{isEnrolled ? "✓📷" : "+📸"} {st.name.split(" ")[0]} {st.rollNo ? `(#${st.rollNo})` : "(Staff)"}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowManualSearch(true)}
                  className="px-2 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[11px] shrink-0"
                >
                  खोजें...
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Viewfinder Floating Tool Buttons (Compact, Touch-friendly) */}
        <div className="absolute right-3 bottom-20 sm:bottom-24 flex flex-col gap-2 z-20">
          <button
            type="button"
            onClick={() => void runOnDemandAiFaceVerify()}
            disabled={aiVerifying}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-600 hover:opacity-95 disabled:opacity-60 text-white border border-cyan-300/50 shadow-lg flex flex-col items-center justify-center transition active:scale-95 cursor-pointer backdrop-blur-md"
            title="AI Face Verify — जब चेहरा मैच न हो तो Gemini AI से पहचानें (Normal mode मे शांत रहता है)"
          >
            {aiVerifying ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span className="text-[8px] font-black leading-none mt-0.5">AI</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setFacingMode((prev) => (prev === "user" ? "environment" : "user"))}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-white border border-slate-700 shadow-lg flex items-center justify-center transition active:scale-95 cursor-pointer backdrop-blur-md"
            title="Switch Front/Rear Camera"
          >
            <RefreshCw className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <button
            type="button"
            onClick={() => setShowManualSearch(true)}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-indigo-600/90 hover:bg-indigo-500 text-white border border-indigo-400/40 shadow-lg flex items-center justify-center transition active:scale-95 cursor-pointer backdrop-blur-md"
            title="Manual Student Search"
          >
            <Search className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </div>

      {/* ── BOTTOM TAPE: TEST MODE vs RECENT CHECK-INS ── */}
      {isFaceTestMode ? (
        <footer className="h-14 sm:h-16 bg-slate-900/95 border-t border-slate-800 px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 z-20 overflow-hidden">
          <div className="flex items-center gap-2 shrink-0 pr-2 border-r border-slate-800">
            <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center text-xs font-bold">
              🧪
            </div>
            <div>
              <div className="text-[10px] sm:text-[11px] font-black text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                <span>टेस्ट IN/OUT</span>
                <span className="text-[9px] px-1 rounded bg-emerald-500/20 text-emerald-300 font-mono">Push Live</span>
              </div>
              <div className="text-[9px] sm:text-[10px] text-slate-400">
                चेहरे: {Object.keys(testMatchCounts).length} • पुश: {testSessionLog.length}
              </div>
            </div>
          </div>

          {/* Horizontal Quick Match Pills */}
          <div className="flex-1 flex items-center gap-1.5 overflow-x-auto py-1 scrollbar-none">
            {Object.entries(testMatchCounts).length === 0 ? (
              <div className="text-xs text-slate-500 italic pl-1">
                1st स्कैन = IN, 2nd स्कैन = OUT — हर बार स्टूडेंट मोबाइल पर Push जाएगा...
              </div>
            ) : (
              Object.entries(testMatchCounts).map(([id, count]) => {
                const person = (students || []).find((s) => s.id === id) || (teachers || []).find((t) => t.id === id);
                const pName = person?.name || "चेहरा";
                const lastWasOut = count % 2 === 0;
                return (
                  <div
                    key={id}
                    className={`px-2 py-0.5 rounded-lg bg-slate-800 border flex items-center gap-1.5 text-xs text-white shrink-0 animate-in fade-in ${
                      lastWasOut ? "border-rose-500/50" : "border-emerald-500/50"
                    }`}
                  >
                    <span className="font-bold truncate max-w-[90px]">{pName}</span>
                    <span className={`px-1.5 py-0.2 rounded-full font-black text-[10px] font-mono ${
                      lastWasOut ? "bg-rose-500 text-white" : "bg-emerald-400 text-slate-950"
                    }`}>
                      {count}x {lastWasOut ? "OUT" : "IN"}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {testSessionLog.length > 0 && (
              <button
                type="button"
                onClick={() => setShowTestHistoryTray(true)}
                className="px-2 sm:px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-xs font-bold transition cursor-pointer"
              >
                लॉग ({testSessionLog.length})
              </button>
            )}
          </div>
        </footer>
      ) : (
        <footer className="h-16 sm:h-20 bg-slate-900/95 border-t border-slate-800 px-3 sm:px-4 flex items-center justify-between gap-3 shrink-0 z-20 overflow-hidden">
          <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center text-xs font-bold">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-black text-slate-300 uppercase tracking-wider">
                Recent Check-Ins
              </div>
              <div className="text-[10px] text-slate-500">
                {recentScans.length} marked this session
              </div>
            </div>
          </div>

          {/* Horizontal Card List */}
          <div className="flex-1 flex items-center gap-2 overflow-x-auto py-1 scrollbar-none">
            {recentScans.length === 0 ? (
              <div className="text-xs text-slate-500 italic pl-2">
                Walk into camera view to automatically mark attendance...
              </div>
            ) : (
              recentScans.map((sc, idx) => (
                <div
                  key={`${sc.studentId}-${idx}`}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/90 border border-slate-700 shrink-0 text-left animate-in fade-in slide-in-from-right-3 duration-200"
                >
                  <div className="w-7 h-7 rounded-lg bg-slate-700 overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-white">
                    {sc.photoUrl ? (
                      <img src={sc.photoUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span>{sc.name.slice(0, 1)}</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1 py-0.2 rounded text-[8px] font-black uppercase ${
                          sc.action === "out" ? "bg-rose-500/20 text-rose-300" : "bg-emerald-500/20 text-emerald-300"
                        }`}
                      >
                        {sc.action === "out" ? "OUT" : "IN"}
                      </span>
                      <span className="text-xs font-bold text-white truncate max-w-[100px]">
                        {sc.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                      <span className={sc.action === "out" ? "text-rose-400 font-mono" : "text-emerald-400 font-mono"}>
                        {sc.time}
                      </span>
                      <span>•</span>
                      <span>#{sc.rollNo || "—"}</span>
                      {sc.stayDuration && (
                        <>
                          <span>•</span>
                          <span className="text-amber-400 text-[9px] font-medium">{sc.stayDuration}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </footer>
      )}

      {/* ── MANUAL STUDENT SEARCH MODAL (FALLBACK) ── */}
      {showManualSearch && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-5 shadow-2xl flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Search className="w-5 h-5 text-indigo-400" />
                <h3 className="text-base font-bold text-white">
                  Manual Student Check-In (मैन्युअल खोजें)
                </h3>
              </div>
              <button
                onClick={() => setShowManualSearch(false)}
                className="w-8 h-8 rounded-lg bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3">
              <input
                type="text"
                value={manualSearchQuery}
                onChange={(e) => setManualSearchQuery(e.target.value)}
                placeholder="Search by student name or roll number..."
                className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                autoFocus
              />
            </div>

            <div className="flex-1 overflow-y-auto mt-3 divide-y divide-slate-800/60 max-h-80 pr-1">
              {filteredStudents.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  No students found matching "{manualSearchQuery}"
                </div>
              ) : (
                filteredStudents.map((st) => (
                  <div
                    key={st.id}
                    className="py-2.5 px-2 flex items-center justify-between hover:bg-slate-800/40 rounded-xl transition cursor-pointer"
                    onClick={() => handleManualMark(st)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center text-xs font-bold text-white border border-slate-700">
                        {st.photoUrl ? (
                          <img src={st.photoUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span>{st.name?.slice(0, 2).toUpperCase()}</span>
                        )}
                      </div>
                      <div>
                        <div className="text-sm font-bold text-white">{st.name}</div>
                        <div className="text-xs text-slate-400">
                          Roll #{st.rollNo || "—"} • ID: {st.admissionNo || "—"}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 transition"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Present</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── ENROLLED PROFILES & BIOMETRIC HEALTH MODAL ── */}
      {showEnrolledProfilesModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl p-4 sm:p-6 shadow-2xl flex flex-col max-h-[90vh] text-white">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center font-bold">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                    <span>पंजीकृत चेहरे (Enrolled Profiles)</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-mono text-xs border border-emerald-500/30">
                      {Object.keys(enrolledMap).length} Active
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    AI फेस डेटाबेस में सुरक्षित 128-D वेक्टर्स। गलत पहचान से बचने के लिए धुंधले चेहरे हटाएँ या री-एनरोल करें।
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEnrolledProfilesModal(false)}
                className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer transition border border-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Actions Bar */}
            <div className="mt-3 flex items-center justify-between gap-2 flex-wrap bg-slate-950/60 p-2.5 rounded-2xl border border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span className="font-semibold text-emerald-300">512-D ArcFace Deep Biometric AI (KBY-AI Grade, Zero False Match)</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleManualRepairBiometrics}
                  disabled={isRepairingFaces}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/40 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  title="सभी चेहरों की फोटो से री-सिंक करें और ओवरराइट/करप्ट चेहरे साफ करें"
                >
                  <Sparkles className={`w-3.5 h-3.5 text-emerald-400 ${isRepairingFaces ? "animate-spin" : ""}`} />
                  <span>🔄 बायोमेट्रिक क्लीन व फोटो से री-सिंक</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const validIds = [...students.map(s => s.id), ...teachers.map(t => t.id)];
                    await purgeDummyFaceDescriptors(schoolId, validIds);
                    await loadDescriptors();
                    setCooldownToast("✨ अमान्य / डमी वेक्टर्स सफलतापूर्वक साफ़ कर दिए गए!");
                    setTimeout(() => setCooldownToast(null), 3000);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                  title="डमी / अमान्य वेक्टर्स हटाएँ"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                  <span>डमी वेक्टर्स साफ़ करें</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowEnrolledProfilesModal(false);
                    setShowEnrollmentModal(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm shadow-emerald-700/30"
                >
                  <Camera className="w-3.5 h-3.5 text-amber-300" />
                  <span>नया चेहरा एनरोल करें</span>
                </button>
              </div>
            </div>

            {/* Profiles List */}
            <div className="flex-1 overflow-y-auto mt-3 divide-y divide-slate-800/80 pr-1 space-y-2">
              {Object.keys(enrolledMap).length === 0 ? (
                <div className="py-12 text-center text-slate-500">
                  <UserCheck className="w-12 h-12 mx-auto text-slate-600 mb-2" />
                  <p className="font-bold">अभी कोई चेहरा एनरोल नहीं है</p>
                  <p className="text-xs text-slate-500 mt-1">नीचे 'नया चेहरा एनरोल करें' पर क्लिक करके फोटो लें।</p>
                </div>
              ) : (
                Object.values(enrolledMap).map((rec) => {
                  const isArcFace = rec.source === "arcface_512d" || rec.descriptor?.length === 512 || Boolean(rec.arcfaceDescriptor);
                  const isNeural = isArcFace;
                  const isTeacher = rec.role === "TEACHER" || (teachers && teachers.some((t: any) => t.id === rec.studentId));
                  return (
                    <div
                      key={rec.studentId}
                      className="pt-2.5 pb-2 px-2 flex items-center justify-between gap-3 hover:bg-slate-800/50 rounded-2xl transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-2xl bg-slate-800 overflow-hidden shrink-0 border border-slate-700 flex items-center justify-center font-bold text-sm text-slate-300">
                          {rec.photoUrl ? (
                            <img src={rec.photoUrl} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span>{rec.name?.slice(0, 2).toUpperCase()}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-black text-white truncate">{rec.name}</h4>
                            <span className={`px-2 py-0.2 rounded-full text-[10px] font-black uppercase ${
                              isTeacher ? "bg-purple-500/20 text-purple-300 border border-purple-500/40" : "bg-blue-500/20 text-blue-300 border border-blue-500/40"
                            }`}>
                              {isTeacher ? "शिक्षक (Faculty)" : (rec.className || "छात्र")}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5 truncate font-mono">
                            {rec.rollNo ? `Roll #${rec.rollNo} • ` : ""}{rec.designation ? `${rec.designation} • ` : ""}ID: {rec.studentId}
                          </p>
                          <div className="flex items-center gap-2 mt-1 text-[11px]">
                            <span className={`w-1.5 h-1.5 rounded-full ${isNeural ? "bg-emerald-400" : "bg-amber-400 animate-pulse"}`}></span>
                            <span className={isNeural ? "text-emerald-400 font-semibold" : "text-amber-400 font-semibold"}>
                              {isArcFace
                                ? "512-D ArcFace Gold AI (99.83% LFW)"
                                : "Auto-Upgrading to 512-D ArcFace..."}
                            </span>
                            <span className="text-slate-500">•</span>
                            <span className="text-slate-400 font-mono text-[10px]">
                              {rec.enrolledAt ? new Date(rec.enrolledAt).toLocaleDateString("en-IN") : "Enrolled"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setShowEnrolledProfilesModal(false);
                            setShowEnrollmentModal(true);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 font-bold text-xs flex items-center gap-1 transition cursor-pointer"
                          title="इस व्यक्ति का नया साफ़ फ्रंट फेस फोटो लें"
                        >
                          <Camera className="w-3.5 h-3.5 text-amber-400" />
                          <span className="hidden sm:inline">री-एनरोल</span>
                        </button>
                        {confirmDeleteBiometricId === rec.studentId ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                setConfirmDeleteBiometricId(null);
                                setEnrolledMap((prev) => {
                                  const next = { ...prev };
                                  delete next[rec.studentId];
                                  return next;
                                });
                                await deleteFaceDescriptor(rec.studentId, schoolId);
                                await loadDescriptors();
                                setCooldownToast(`🗑️ ${rec.name} का बायोमेट्रिक वेक्टर स्थायी रूप से हटा दिया गया`);
                                setTimeout(() => setCooldownToast(null), 3000);
                              }}
                              className="px-2 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] transition cursor-pointer"
                            >
                              हटाएं
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBiometricId(null)}
                              className="px-2 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[11px] transition cursor-pointer"
                            >
                              रद्द
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBiometricId(rec.studentId)}
                            className="w-8 h-8 rounded-xl bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 flex items-center justify-center transition cursor-pointer"
                            title="चेहरा वेक्टर डिलीट करें (खराब या धुंधला होने पर)"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── SUPER ADMIN SHIFT TIMING CONFIG MODAL ── */}
      {showTimeConfigModal && (
        <div className="fixed inset-0 z-70 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center border border-cyan-500/30">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">सुपर एडमिन: शिफ्ट टाइमिंग कंट्रोल</h3>
                  <p className="text-xs text-slate-400">IN व OUT हाजिरी का समय निर्धारित करें</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTimeConfigModal(false)}
                className="w-8 h-8 rounded-lg bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-left">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  <span>सुबह विद्यालय प्रवेश (IN) बंद होने का समय</span>
                </label>
                <input
                  type="time"
                  value={adminInCutoffTime}
                  onChange={(e) => setAdminInCutoffTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-sm focus:border-cyan-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  इस समय (जैसे {adminInCutoffTime}) तक आने वाले छात्रों की केवल <strong>IN (प्रवेश)</strong> हाजिरी लगेगी।
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-400"></span>
                  <span>दोपहर विद्यालय प्रस्थान (OUT) शुरू होने का समय</span>
                </label>
                <input
                  type="time"
                  value={adminOutStartTime}
                  onChange={(e) => setAdminOutStartTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-sm focus:border-cyan-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  इस समय (जैसे {adminOutStartTime}) के बाद छुट्टी पर जाने वाले छात्रों की <strong>OUT (प्रस्थान)</strong> हाजिरी लगेगी।
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-300 space-y-1">
                <p className="font-bold text-cyan-300">🛡️ सुरक्षित नियम (Duplicate Protection Active):</p>
                <p>• एक दिन में केवल 1 IN और 1 OUT दर्ज होगा।</p>
                <p>• बिना IN लगे कभी भी OUT दर्ज नहीं होगा।</p>
                <p>• IN और OUT के बीच न्यूनतम 30 मिनट का अनिवार्य अंतराल लागू रहेगा।</p>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await saveAttendanceSchedule(schoolId, {
                      inCutoffTime: adminInCutoffTime,
                      outStartTime: adminOutStartTime,
                    });
                    setShowTimeConfigModal(false);
                    setCooldownToast(
                      `✅ शिफ्ट टाइमिंग सुरक्षित: Late IN ${formatTime12h(adminInCutoffTime)}, Auto OUT ${formatTime12h(adminOutStartTime)} से`
                    );
                    setTimeout(() => setCooldownToast(null), 3500);
                  } catch {
                    setShowTimeConfigModal(false);
                  }
                }}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-xs shadow-lg shadow-cyan-600/30 transition cursor-pointer"
              >
                टाइमिंग सेव करें (Save Schedule)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── UNIVERSAL LIVE FACE ID STUDIO & ENROLLMENT MODAL ── */}
      {showEnrollmentModal && (
        <UniversalFaceIdStudioModal
          isOpen={showEnrollmentModal}
          onClose={() => {
            setShowEnrollmentModal(false);
            loadDescriptors();
          }}
          schoolId={schoolId}
          students={students}
          classes={className ? [{ id: classId, name: className }] : []}
          hasFaceAccess={hasFaceAccess}
          onUpgradeToElite={onUpgradeToElite}
          onOpenQrScanner={onOpenQrScanner}
          onEnrollmentUpdated={loadDescriptors}
        />
      )}
    </div>
  );
};
