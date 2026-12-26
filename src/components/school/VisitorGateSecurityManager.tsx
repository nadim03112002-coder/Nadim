import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { toast } from "sonner";
import QRCode from "react-qr-code";
import {
  Shield,
  UserCheck,
  UserX,
  Camera,
  Plus,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Search,
  X,
  BadgeCheck,
  User,
  ScanFace,
  RefreshCw,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Users,
  ImagePlus,
} from "lucide-react";
import type {
  School,
  SecurityVisitorPass,
  StudentEarlyGatePass,
  SchoolStudent,
  SchoolClass,
  AuthorizedPickupPerson,
  VisitorFaceProfile,
} from "../../school-types";
import { loadSchoolSubcollection, syncSchoolSubcollection } from "../../utils/schoolCloudSync";
import { shouldUseDemoForSchool } from "../../school-firebase";
import { printElementInIframe } from "./AdmissionFormPrintModal";
import { buildGatePassQrUrl } from "../../utils/qrVerifyUrl";
import {
  ARCFACE_MATCH_THRESHOLD,
  ARCFACE_MAX_DISTANCE,
  calculateArcFaceCosineSimilarity,
  calculateArcFaceEuclideanDistance,
  extractNeuralDescriptor,
  initArcFaceEngine,
  loadFaceApiModels,
} from "../../utils/faceRecognitionEngineV2";
import {
  compressSnapshotToDataUrl,
  computeVisitorStats,
  dispatchParentVisitorAlert,
  getLocalYmd,
  normalizePhoneDigits,
  resolveVisitorDateYmd,
} from "../../utils/visitorTrustUtils";

interface Props {
  school: School;
  students?: SchoolStudent[];
  classes?: SchoolClass[];
  onBack?: () => void;
}

const DEFAULT_VISITORS: SecurityVisitorPass[] = [
  {
    id: "vp_1",
    passNumber: "VP-2026-042",
    schoolId: "demo_school",
    visitorName: "Mahesh Kumar Mishra",
    visitorPhone: "+91 98765 44001",
    visitorType: "PARENT",
    relation: "Father",
    purpose: "Fee Payment & Discussion with Class Teacher",
    personToMeet: "Mr. Rakesh Sharma (Class 10-A Incharge)",
    studentName: "Aman Mishra",
    studentClass: "Class 10-A",
    inTime: "10:15 AM, 11 Nov 2026",
    visitDateYmd: "2026-11-11",
    idProofType: "Aadhaar Card",
    status: "CHECKED_IN",
    guardName: "Security Guard Rampal",
    faceVerified: true,
    visitCountAtCheckIn: 6,
  },
  {
    id: "vp_2",
    passNumber: "VP-2026-041",
    schoolId: "demo_school",
    visitorName: "Sunil Chopra",
    visitorPhone: "+91 98765 44002",
    visitorType: "VENDOR",
    purpose: "Uniform & Stationery Sample Delivery",
    personToMeet: "Accountant Desk / Store Manager",
    inTime: "09:30 AM, 11 Nov 2026",
    outTime: "10:05 AM, 11 Nov 2026",
    visitDateYmd: "2026-11-11",
    idProofType: "Driving License",
    status: "CHECKED_OUT",
    guardName: "Security Guard Rampal",
  },
  {
    id: "vp_3",
    passNumber: "VP-2026-040",
    schoolId: "demo_school",
    visitorName: "Dr. Pratibha Rao",
    visitorPhone: "+91 98765 44003",
    visitorType: "OFFICIAL",
    purpose: "State Education Board Academic Inspection",
    personToMeet: "Principal Office",
    inTime: "09:00 AM, 11 Nov 2026",
    visitDateYmd: "2026-11-11",
    idProofType: "Govt Department ID",
    status: "CHECKED_IN",
    guardName: "Security Guard Rampal",
  },
];

const DEFAULT_EARLY_PASSES: StudentEarlyGatePass[] = [
  {
    id: "egp_1",
    passNumber: "EGP-2026-101",
    schoolId: "demo_school",
    studentId: "std_1",
    studentName: "Rohan Sharma",
    className: "Class 10-A",
    rollNo: "12",
    parentName: "Shri Ashok Sharma (Father)",
    parentPhone: "+91 98765 11001",
    reason: "Severe viral fever during 3rd period, picked by father",
    approvedBy: "Principal",
    approvalStatus: "APPROVED",
    requestTime: "11:20 AM, 11 Nov 2026",
    exitTime: "11:35 AM",
    gateSecurityConfirmed: true,
  },
  {
    id: "egp_2",
    passNumber: "EGP-2026-102",
    schoolId: "demo_school",
    studentId: "std_2",
    studentName: "Pooja Verma",
    className: "Class 9-B",
    rollNo: "08",
    parentName: "Mrs. Geeta Verma (Mother)",
    parentPhone: "+91 98765 11002",
    reason: "Urgent dental clinic surgery scheduled at 1:00 PM",
    approvedBy: "Mrs. Meenakshi (Class Teacher)",
    approvalStatus: "APPROVED",
    requestTime: "12:10 PM, 11 Nov 2026",
    gateSecurityConfirmed: false,
  },
];

const RELATION_CHOICES = [
  "Father (पिता)",
  "Mother (माता)",
  "Grandparent (दादा/दादी)",
  "Uncle / Aunt (चाचा/मामा/बुआ)",
  "Brother / Sister (भाई/बहन)",
  "Authorized Guardian (अभिभावक)",
  "Relative / Family Guest",
  "Vendor / Official",
];

interface FaceMatchHit {
  profile: VisitorFaceProfile;
  cosSim: number;
  matchPercent: number;
}

export const VisitorGateSecurityManager: React.FC<Props> = ({
  school,
  students = [],
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<
    "visitors" | "face_profiles" | "early_exit" | "authorized_pickup"
  >("visitors");
  const [pickupPersons, setPickupPersons] = useState<AuthorizedPickupPerson[]>([]);
  const [pickupSearch, setPickupSearch] = useState("");
  const [verifyCodeInput, setVerifyCodeInput] = useState("");

  const isDemo = shouldUseDemoForSchool(school?.id);
  const currentYear = new Date().getFullYear();

  const [visitors, setVisitors] = useState<SecurityVisitorPass[]>(() => {
    try {
      const saved = localStorage.getItem(`gate_visitors_${school?.id || "demo"}`);
      if (saved) return JSON.parse(saved);
    } catch (err) {
      console.warn("[VisitorGateSecurityManager] Failed reading visitors:", err);
    }
    return isDemo ? DEFAULT_VISITORS : [];
  });

  const [visitorProfiles, setVisitorProfiles] = useState<VisitorFaceProfile[]>(() => {
    try {
      const saved = localStorage.getItem(`visitor_face_profiles_${school?.id || "demo"}`);
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [earlyPasses, setEarlyPasses] = useState<StudentEarlyGatePass[]>(() => {
    try {
      const saved = localStorage.getItem(`gate_early_passes_${school?.id || "demo"}`);
      if (saved) return JSON.parse(saved);
    } catch (err) {
      console.warn("[VisitorGateSecurityManager] Failed reading early passes:", err);
    }
    return isDemo ? DEFAULT_EARLY_PASSES : [];
  });

  const [registerSearch, setRegisterSearch] = useState("");
  const [registerDateFilter, setRegisterDateFilter] = useState("");
  const [profileSearch, setProfileSearch] = useState("");
  const [profileTierFilter, setProfileTierFilter] = useState<
    "ALL" | "TRUSTED_REGULAR" | "FAMILIAR" | "CAUTION" | "BLOCKED"
  >("ALL");

  const [printPass, setPrintPass] = useState<SecurityVisitorPass | StudentEarlyGatePass | null>(null);
  const gateSlipRef = useRef<HTMLDivElement>(null);
  const auditPrintRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const sid = school?.id;
    if (!sid) return;
    const suffix = sid || "demo";
    loadSchoolSubcollection<SecurityVisitorPass>(sid, "gate_visitors", `gate_visitors_${suffix}`).then((data) => {
      if (active && data.length > 0) setVisitors(data);
    });
    loadSchoolSubcollection<VisitorFaceProfile>(
      sid,
      "visitor_face_profiles",
      `visitor_face_profiles_${suffix}`
    ).then((data) => {
      if (active) setVisitorProfiles(data);
    });
    loadSchoolSubcollection<StudentEarlyGatePass>(sid, "gate_early_passes", `gate_early_passes_${suffix}`).then(
      (data) => {
        if (active && data.length > 0) setEarlyPasses(data);
      }
    );
    loadSchoolSubcollection<AuthorizedPickupPerson>(
      sid,
      "authorized_pickup_persons",
      `nst_pickup_persons_${sid}`
    ).then((data) => {
      if (active) setPickupPersons(data);
    });
    return () => {
      active = false;
    };
  }, [school?.id]);

  // Manual New Visitor Form State
  const [showAddVisitorModal, setShowAddVisitorModal] = useState(false);
  const [vName, setVName] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vRelation, setVRelation] = useState("Father (पिता)");
  const [vType, setVType] = useState<"PARENT" | "VENDOR" | "OFFICIAL" | "GUEST" | "ALUMNI">("PARENT");
  const [vPurpose, setVPurpose] = useState("Meeting Class Teacher");
  const [vPersonToMeet, setVPersonToMeet] = useState("Class Teacher / Principal");
  const [vStudentId, setVStudentId] = useState("");
  const [vStudentSearch, setVStudentSearch] = useState("");
  const [vStudentName, setVStudentName] = useState("");
  const [vStudentClass, setVStudentClass] = useState("");
  const [vIdProof, setVIdProof] = useState("Aadhaar Card");
  const [vGuard, setVGuard] = useState("Main Gate Guard");

  // Early Exit Form State
  const [showAddEarlyModal, setShowAddEarlyModal] = useState(false);
  const [eStudentName, setEStudentName] = useState("");
  const [eClassName, setEClassName] = useState("Class 10-A");
  const [eParentName, setEParentName] = useState("");
  const [eParentPhone, setEParentPhone] = useState("");
  const [eReason, setEReason] = useState("High fever / Medical emergency");
  const [eApprover, setEApprover] = useState("Principal Office");

  // Live Face-Scan Gate Desk Modal State
  const [showFaceScanModal, setShowFaceScanModal] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">("environment");
  const [isAiPreparing, setIsAiPreparing] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanPhase, setScanPhase] = useState<"SCANNING" | "MATCHED" | "NEW_FACE">("SCANNING");
  const [liveStatusText, setLiveStatusText] = useState("Initializing face scanner...");
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState("");
  const [capturedDescriptor, setCapturedDescriptor] = useState<number[] | null>(null);
  const [matchedHit, setMatchedHit] = useState<FaceMatchHit | null>(null);

  // Check-in Confirmation Fields inside Face Scan Modal (shared for Known & New Face)
  const [scanVisitorName, setScanVisitorName] = useState("");
  const [scanVisitorPhone, setScanVisitorPhone] = useState("");
  const [scanRelation, setScanRelation] = useState("Father (पिता)");
  const [scanVisitorType, setScanVisitorType] = useState<
    "PARENT" | "VENDOR" | "OFFICIAL" | "GUEST" | "ALUMNI"
  >("PARENT");
  const [scanPurpose, setScanPurpose] = useState("Meeting Student / Class Teacher");
  const [scanPersonToMeet, setScanPersonToMeet] = useState("Class Teacher / Office");
  const [scanIdProof, setScanIdProof] = useState("Face AI Verified");
  const [scanSelectedStudentId, setScanSelectedStudentId] = useState("");
  const [scanStudentSearch, setScanStudentSearch] = useState("");
  const [scanNotifyParent, setScanNotifyParent] = useState(true);
  const [allowBlockedOverride, setAllowBlockedOverride] = useState(false);
  const [isSubmittingScan, setIsSubmittingScan] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const saveVisitors = useCallback(
    (updated: SecurityVisitorPass[]) => {
      setVisitors(updated);
      try {
        localStorage.setItem(`gate_visitors_${school?.id || "demo"}`, JSON.stringify(updated));
      } catch (err) {
        console.warn("[VisitorGateSecurityManager] Failed caching visitors:", err);
      }
      void syncSchoolSubcollection(school?.id, "gate_visitors", updated);
    },
    [school?.id]
  );

  const saveVisitorProfiles = useCallback(
    (updated: VisitorFaceProfile[]) => {
      setVisitorProfiles(updated);
      try {
        localStorage.setItem(`visitor_face_profiles_${school?.id || "demo"}`, JSON.stringify(updated));
      } catch (err) {
        console.warn("[VisitorGateSecurityManager] Failed caching profiles:", err);
      }
      void syncSchoolSubcollection(school?.id, "visitor_face_profiles", updated);
    },
    [school?.id]
  );

  const saveEarlyPasses = useCallback(
    (updated: StudentEarlyGatePass[]) => {
      setEarlyPasses(updated);
      try {
        localStorage.setItem(`gate_early_passes_${school?.id || "demo"}`, JSON.stringify(updated));
      } catch (err) {
        console.warn("[VisitorGateSecurityManager] Failed caching early passes:", err);
      }
      void syncSchoolSubcollection(school?.id, "gate_early_passes", updated);
    },
    [school?.id]
  );

  const stopCameraStream = useCallback(() => {
    if (scanTimerRef.current) {
      clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const findBestVisitorMatch = useCallback(
    (liveVec: number[]): FaceMatchHit | null => {
      let bestHit: FaceMatchHit | null = null;
      for (const prof of visitorProfiles) {
        if (!Array.isArray(prof.faceDescriptor) || prof.faceDescriptor.length !== 512) continue;
        const cosSim = calculateArcFaceCosineSimilarity(liveVec, prof.faceDescriptor);
        const eucDist = calculateArcFaceEuclideanDistance(liveVec, prof.faceDescriptor);
        if (cosSim >= ARCFACE_MATCH_THRESHOLD && eucDist <= ARCFACE_MAX_DISTANCE) {
          if (!bestHit || cosSim > bestHit.cosSim) {
            bestHit = {
              profile: prof,
              cosSim,
              matchPercent: Math.max(0, Math.min(100, Math.round(cosSim * 100))),
            };
          }
        }
      }
      return bestHit;
    },
    [visitorProfiles]
  );

  const applyMatchResult = useCallback(
    (hit: FaceMatchHit | null, photoDataUrl: string, descriptor: number[] | null) => {
      setCapturedPhotoUrl(photoDataUrl);
      setCapturedDescriptor(descriptor);
      setAllowBlockedOverride(false);

      if (hit) {
        const prof = hit.profile;
        setMatchedHit(hit);
        setScanPhase("MATCHED");
        setScanVisitorName(prof.visitorName);
        setScanVisitorPhone(prof.phone);
        setScanRelation(prof.relation || "Father (पिता)");
        setScanVisitorType(prof.visitorType || "PARENT");
        setScanPurpose("Meeting Student / Class Teacher");
        setScanPersonToMeet("Class Teacher / Office");
        setScanIdProof("Face AI Verified");
        const primaryStudentId = prof.linkedStudents?.[0]?.studentId || "";
        setScanSelectedStudentId(primaryStudentId);
        setScanStudentSearch("");
        stopCameraStream();
      } else {
        setMatchedHit(null);
        setScanPhase("NEW_FACE");
        setScanVisitorName("");
        setScanVisitorPhone("");
        setScanRelation("Father (पिता)");
        setScanVisitorType("PARENT");
        setScanPurpose("Meeting Student / Class Teacher");
        setScanPersonToMeet("Class Teacher / Office");
        setScanIdProof("Aadhaar Card + Gate Photo");
        setScanSelectedStudentId("");
        setScanStudentSearch("");
        stopCameraStream();
      }
    },
    [stopCameraStream]
  );

  const resetFaceScanModalState = useCallback(() => {
    setScanPhase("SCANNING");
    setCapturedPhotoUrl("");
    setCapturedDescriptor(null);
    setMatchedHit(null);
    setCameraError(null);
    setLiveStatusText("Camera aur Face AI ready ho raha hai...");
    setScanVisitorName("");
    setScanVisitorPhone("");
    setScanRelation("Father (पिता)");
    setScanVisitorType("PARENT");
    setScanPurpose("Meeting Student / Class Teacher");
    setScanPersonToMeet("Class Teacher / Office");
    setScanSelectedStudentId("");
    setScanStudentSearch("");
    setAllowBlockedOverride(false);
    setScanNotifyParent(true);
  }, []);

  const openFaceScanDesk = () => {
    resetFaceScanModalState();
    setShowFaceScanModal(true);
  };

  const closeFaceScanDesk = () => {
    stopCameraStream();
    setShowFaceScanModal(false);
  };

  // Start camera & continuous Face AI recognition when Face Scan Modal is in SCANNING phase
  useEffect(() => {
    if (!showFaceScanModal || scanPhase !== "SCANNING") return;
    let cancelled = false;

    const bootScanner = async () => {
      setIsAiPreparing(true);
      setCameraError(null);
      setLiveStatusText("Face recognition models load ho rahe hain...");

      await Promise.all([
        initArcFaceEngine().catch(() => false),
        loadFaceApiModels().catch(() => false),
      ]);
      if (cancelled) return;
      setIsAiPreparing(false);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Browser camera available nahi hai — neeche Photo Upload button use karein.");
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: cameraFacing, width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraActive(true);
        setLiveStatusText(
          visitorProfiles.length > 0
            ? "Visitor ka chehra camera ke saamne rakhein (Auto Identify ON)..."
            : "Camera ready hai — visitor ka chehra saamne rakhein ya Capture dabayein..."
        );
      } catch (err: any) {
        setCameraError(
          err?.name === "NotAllowedError"
            ? "Camera permission denied hai. Browser me camera allow karein ya photo upload karein."
            : "Camera start nahi ho paya. Photo Upload fallback use karein."
        );
        return;
      }

      let missCount = 0;
      const loopScan = async () => {
        if (cancelled || !videoRef.current) return;
        const vid = videoRef.current;
        if (vid.readyState >= 2 && vid.videoWidth > 0) {
          try {
            const det = await extractNeuralDescriptor(vid);
            if (cancelled) return;
            const liveVec = det?.arcfaceDescriptor || det?.descriptor;
            if (Array.isArray(liveVec) && liveVec.length === 512) {
              const hit = findBestVisitorMatch(liveVec);
              if (hit) {
                const snap = await compressSnapshotToDataUrl(vid, 320, 0.8);
                if (!cancelled) {
                  toast.success(`Recognized: ${hit.profile.visitorName} (${hit.matchPercent}% match)`);
                  applyMatchResult(hit, snap, liveVec);
                }
                return;
              }
              missCount += 1;
              if (visitorProfiles.length === 0 || missCount >= 3) {
                const snap = await compressSnapshotToDataUrl(vid, 320, 0.8);
                if (!cancelled) {
                  applyMatchResult(null, snap, liveVec);
                }
                return;
              }
              setLiveStatusText("Chehra mila, database check ho raha hai...");
            } else {
              missCount = 0;
              setLiveStatusText("Visitor ka seedha chehra camera frame me rakhein...");
            }
          } catch {}
        }
        if (!cancelled) {
          scanTimerRef.current = setTimeout(loopScan, 580);
        }
      };

      scanTimerRef.current = setTimeout(loopScan, 650);
    };

    void bootScanner();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [
    showFaceScanModal,
    scanPhase,
    cameraFacing,
    visitorProfiles.length,
    findBestVisitorMatch,
    applyMatchResult,
    stopCameraStream,
  ]);

  const handleManualVideoCapture = async () => {
    const vid = videoRef.current;
    if (!vid || vid.readyState < 2 || vid.videoWidth === 0) {
      toast.error("Camera frame ready nahi hai.");
      return;
    }
    setLiveStatusText("Chehra scan ho raha hai...");
    const snap = await compressSnapshotToDataUrl(vid, 320, 0.8);
    let vec: number[] | null = null;
    try {
      const det = await extractNeuralDescriptor(vid);
      const raw = det?.arcfaceDescriptor || det?.descriptor;
      if (Array.isArray(raw) && raw.length === 512) vec = raw;
    } catch {}
    const hit = vec ? findBestVisitorMatch(vec) : null;
    applyMatchResult(hit, snap, vec);
  };

  const handleUploadedPhotoScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setLiveStatusText("Uploaded photo scan ho rahi hai...");
      const snap = await compressSnapshotToDataUrl(file, 320, 0.82);
      const vec = await new Promise<number[] | null>((resolve) => {
        const img = new Image();
        img.onload = async () => {
          try {
            await Promise.all([initArcFaceEngine().catch(() => false), loadFaceApiModels().catch(() => false)]);
            const det = await extractNeuralDescriptor(img);
            const raw = det?.arcfaceDescriptor || det?.descriptor;
            resolve(Array.isArray(raw) && raw.length === 512 ? raw : null);
          } catch {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = snap;
      });
      const hit = vec ? findBestVisitorMatch(vec) : null;
      applyMatchResult(hit, snap, vec);
      if (hit) {
        toast.success(`Recognized: ${hit.profile.visitorName} (${hit.matchPercent}% match)`);
      } else {
        toast.info(vec ? "Naya chehra detect hua — details confirm karke save karein." : "Photo save hui — details fill karein.");
      }
    } catch {
      toast.error("Photo process nahi ho saki.");
    }
  };

  const filteredScanStudents = useMemo(() => {
    const q = scanStudentSearch.trim().toLowerCase();
    const list = students || [];
    if (!q) return list.slice(0, 12);
    return list
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          String(s.className || "").toLowerCase().includes(q) ||
          String(s.rollNo || "").toLowerCase().includes(q) ||
          String(s.fatherName || "").toLowerCase().includes(q) ||
          String(s.phone || "").toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [students, scanStudentSearch]);

  const filteredManualStudents = useMemo(() => {
    const q = vStudentSearch.trim().toLowerCase();
    const list = students || [];
    if (!q) return list.slice(0, 10);
    return list
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          String(s.className || "").toLowerCase().includes(q) ||
          String(s.rollNo || "").toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [students, vStudentSearch]);

  const selectedScanStudent = useMemo(
    () => (students || []).find((s) => s.id === scanSelectedStudentId) || null,
    [students, scanSelectedStudentId]
  );

  const handleConfirmFaceScanCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanVisitorName.trim()) {
      toast.error("Visitor ka naam likhna zaroori hai.");
      return;
    }
    if (matchedHit?.profile.trustStatus === "BLOCKED" && !allowBlockedOverride) {
      toast.error("Yeh visitor BLOCKED hai. Entry dene se pehle Guard Override checkbox confirm karein.");
      return;
    }
    if (scanVisitorType === "PARENT" && students.length > 0 && !scanSelectedStudentId && !matchedHit?.profile.linkedStudents?.[0]) {
      toast.error("Kripya student select karein jisse milne aaye hain.");
      return;
    }

    setIsSubmittingScan(true);
    try {
      const now = new Date();
      const todayYmd = getLocalYmd(now);
      const nowTime = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const nowDateShort = now.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      const passNo = `VP-${currentYear}-${Math.floor(100 + Math.random() * 900)}`;

      const linkedFallback = matchedHit?.profile.linkedStudents?.find(
        (ls) => ls.studentId === scanSelectedStudentId
      ) || matchedHit?.profile.linkedStudents?.[0];

      const resolvedStudentId = selectedScanStudent?.id || linkedFallback?.studentId;
      const resolvedStudentName = selectedScanStudent?.name || linkedFallback?.studentName;
      const resolvedStudentClass = selectedScanStudent?.className || linkedFallback?.className;

      let profileId = matchedHit?.profile.id || `vfp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      let visitCountForPass = 1;
      let trustTierForPass: SecurityVisitorPass["trustTierAtCheckIn"] = "FIRST_TIME";

      if (matchedHit) {
        const existingStats = computeVisitorStats(matchedHit.profile, visitors, currentYear);
        visitCountForPass = existingStats.yearlyVisits + 1;
        trustTierForPass =
          matchedHit.profile.trustStatus === "BLOCKED"
            ? "BLOCKED"
            : matchedHit.profile.trustStatus === "CAUTION"
            ? "CAUTION"
            : visitCountForPass >= 10
            ? "TRUSTED_REGULAR"
            : "FAMILIAR";

        const updatedProfiles = visitorProfiles.map((p) => {
          if (p.id !== matchedHit.profile.id) return p;
          const nextLinked = [...(p.linkedStudents || [])];
          if (
            resolvedStudentId &&
            resolvedStudentName &&
            !nextLinked.some((ls) => ls.studentId === resolvedStudentId)
          ) {
            nextLinked.push({
              studentId: resolvedStudentId,
              studentName: resolvedStudentName,
              className: resolvedStudentClass,
              relation: scanRelation,
            });
          }
          return {
            ...p,
            visitorName: scanVisitorName.trim() || p.visitorName,
            phone: scanVisitorPhone.trim() || p.phone,
            relation: scanRelation || p.relation,
            photoUrl: p.photoUrl || capturedPhotoUrl || undefined,
            faceDescriptor: p.faceDescriptor || capturedDescriptor || undefined,
            linkedStudents: nextLinked,
            totalVisitsThisYear: visitCountForPass,
            totalVisitsAllTime: Math.max(existingStats.allTimeVisits + 1, visitCountForPass),
            lastVisitAt: now.toISOString(),
            lastVisitDateYmd: todayYmd,
            updatedAt: now.toISOString(),
          };
        });
        saveVisitorProfiles(updatedProfiles);
      } else {
        // Check if profile with same name+phone already exists without a face descriptor
        const normPhone = normalizePhoneDigits(scanVisitorPhone);
        const normName = scanVisitorName.trim().toLowerCase();
        const existingByContact = visitorProfiles.find(
          (p) =>
            p.visitorName.trim().toLowerCase() === normName &&
            (!normPhone || normalizePhoneDigits(p.phone) === normPhone)
        );

        if (existingByContact) {
          profileId = existingByContact.id;
          const existingStats = computeVisitorStats(existingByContact, visitors, currentYear);
          visitCountForPass = existingStats.yearlyVisits + 1;
          trustTierForPass = visitCountForPass >= 10 ? "TRUSTED_REGULAR" : "FAMILIAR";
          const updatedProfiles = visitorProfiles.map((p) => {
            if (p.id !== existingByContact.id) return p;
            const nextLinked = [...(p.linkedStudents || [])];
            if (
              resolvedStudentId &&
              resolvedStudentName &&
              !nextLinked.some((ls) => ls.studentId === resolvedStudentId)
            ) {
              nextLinked.push({
                studentId: resolvedStudentId,
                studentName: resolvedStudentName,
                className: resolvedStudentClass,
                relation: scanRelation,
              });
            }
            return {
              ...p,
              photoUrl: capturedPhotoUrl || p.photoUrl,
              faceDescriptor: capturedDescriptor || p.faceDescriptor,
              linkedStudents: nextLinked,
              totalVisitsThisYear: visitCountForPass,
              totalVisitsAllTime: Math.max(existingStats.allTimeVisits + 1, visitCountForPass),
              lastVisitAt: now.toISOString(),
              lastVisitDateYmd: todayYmd,
              updatedAt: now.toISOString(),
            };
          });
          saveVisitorProfiles(updatedProfiles);
        } else {
          const newProfile: VisitorFaceProfile = {
            id: profileId,
            schoolId: school.id,
            visitorName: scanVisitorName.trim(),
            phone: scanVisitorPhone.trim(),
            relation: scanRelation,
            visitorType: scanVisitorType,
            photoUrl: capturedPhotoUrl || undefined,
            faceDescriptor: capturedDescriptor || undefined,
            linkedStudents:
              resolvedStudentId && resolvedStudentName
                ? [
                    {
                      studentId: resolvedStudentId,
                      studentName: resolvedStudentName,
                      className: resolvedStudentClass,
                      relation: scanRelation,
                    },
                  ]
                : [],
            trustStatus: "APPROVED",
            totalVisitsThisYear: 1,
            totalVisitsAllTime: 1,
            lastVisitAt: now.toISOString(),
            lastVisitDateYmd: todayYmd,
            createdBy: vGuard.trim() || "Main Gate Guard",
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
          };
          saveVisitorProfiles([newProfile, ...visitorProfiles]);
        }
      }

      const newPass: SecurityVisitorPass = {
        id: `vp_${Date.now()}`,
        passNumber: passNo,
        schoolId: school.id,
        visitorProfileId: profileId,
        visitorName: scanVisitorName.trim(),
        visitorPhone: scanVisitorPhone.trim(),
        visitorPhotoUrl: matchedHit?.profile.photoUrl || capturedPhotoUrl || undefined,
        visitorType: scanVisitorType,
        relation: scanRelation,
        purpose: scanPurpose.trim() || "School Visit",
        personToMeet: scanPersonToMeet.trim() || "Class Teacher",
        studentId: resolvedStudentId,
        studentName: resolvedStudentName,
        studentClass: resolvedStudentClass,
        inTime: `${nowTime}, ${nowDateShort}`,
        visitDateYmd: todayYmd,
        createdAt: now.toISOString(),
        idProofType: scanIdProof,
        status: "CHECKED_IN",
        guardName: vGuard.trim() || "Main Gate Guard",
        faceVerified: Boolean(matchedHit || capturedDescriptor),
        faceMatchScore: matchedHit?.matchPercent,
        visitCountAtCheckIn: visitCountForPass,
        trustTierAtCheckIn: trustTierForPass,
      };

      saveVisitors([newPass, ...visitors]);

      if (scanNotifyParent && resolvedStudentId) {
        const studentObj =
          selectedScanStudent ||
          (resolvedStudentName
            ? {
                id: resolvedStudentId,
                name: resolvedStudentName,
                className: resolvedStudentClass || "",
                classId: "",
              }
            : null);
        if (studentObj) {
          void dispatchParentVisitorAlert({
            school,
            student: studentObj,
            visitorName: newPass.visitorName,
            relation: scanRelation,
            visitorPhone: newPass.visitorPhone,
            purpose: newPass.purpose,
            passNumber: newPass.passNumber,
            visitCountForStudent: visitCountForPass,
            faceVerified: Boolean(newPass.faceVerified),
            isNewProfile: !matchedHit,
          });
        }
      }

      closeFaceScanDesk();
      setPrintPass(newPass);
      toast.success(
        matchedHit
          ? `${newPass.visitorName} checked in (Visit #${visitCountForPass} in ${currentYear})`
          : `New visitor profile saved & Visit #1 logged for ${newPass.visitorName}`
      );
    } finally {
      setIsSubmittingScan(false);
    }
  };

  const handleQuickCheckInKnownProfile = (prof: VisitorFaceProfile) => {
    resetFaceScanModalState();
    setShowFaceScanModal(true);
    setScanPhase("MATCHED");
    setMatchedHit({ profile: prof, cosSim: 1, matchPercent: 100 });
    setCapturedPhotoUrl(prof.photoUrl || "");
    setCapturedDescriptor(prof.faceDescriptor || null);
    setScanVisitorName(prof.visitorName);
    setScanVisitorPhone(prof.phone);
    setScanRelation(prof.relation || "Father (पिता)");
    setScanVisitorType(prof.visitorType || "PARENT");
    setScanSelectedStudentId(prof.linkedStudents?.[0]?.studentId || "");
  };

  const handleUpdateProfileTrust = (
    profileId: string,
    nextStatus: VisitorFaceProfile["trustStatus"]
  ) => {
    const updated = visitorProfiles.map((p) =>
      p.id === profileId
        ? { ...p, trustStatus: nextStatus, updatedAt: new Date().toISOString() }
        : p
    );
    saveVisitorProfiles(updated);
    toast.success(
      nextStatus === "BLOCKED"
        ? "Visitor marked as BLOCKED — red warning active at gate."
        : nextStatus === "CAUTION"
        ? "Visitor marked for Caution verification."
        : "Visitor marked as Approved."
    );
  };

  const handleCreateVisitor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vName.trim()) return;

    const now = new Date();
    const todayYmd = getLocalYmd(now);
    const passNo = `VP-${currentYear}-${Math.floor(100 + Math.random() * 900)}`;
    const nowTime = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const nowDate = now.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

    const matchedStudent = (students || []).find((s) => s.id === vStudentId) || null;
    const resolvedStudentName = matchedStudent?.name || (vType === "PARENT" ? vStudentName.trim() : undefined);
    const resolvedStudentClass = matchedStudent?.className || (vType === "PARENT" ? vStudentClass : undefined);

    const newPass: SecurityVisitorPass = {
      id: `vp_${Date.now()}`,
      passNumber: passNo,
      schoolId: school.id,
      visitorName: vName.trim(),
      visitorPhone: vPhone.trim(),
      visitorType: vType,
      relation: vType === "PARENT" ? vRelation : undefined,
      purpose: vPurpose.trim(),
      personToMeet: vPersonToMeet.trim(),
      studentId: matchedStudent?.id,
      studentName: resolvedStudentName,
      studentClass: resolvedStudentClass,
      inTime: `${nowTime}, ${nowDate}`,
      visitDateYmd: todayYmd,
      createdAt: now.toISOString(),
      idProofType: vIdProof,
      status: "CHECKED_IN",
      guardName: vGuard.trim(),
      faceVerified: false,
    };

    const updated = [newPass, ...visitors];
    saveVisitors(updated);

    if (matchedStudent?.id) {
      void dispatchParentVisitorAlert({
        school,
        student: matchedStudent,
        visitorName: newPass.visitorName,
        relation: vRelation,
        visitorPhone: newPass.visitorPhone,
        purpose: newPass.purpose,
        passNumber: newPass.passNumber,
        visitCountForStudent:
          updated.filter((v) => v.studentId === matchedStudent.id).length || 1,
        faceVerified: false,
        isNewProfile: false,
      });
    }

    setShowAddVisitorModal(false);
    setVName("");
    setVPhone("");
    setVStudentId("");
    setVStudentSearch("");
    setVStudentName("");
    setVStudentClass("");
    setPrintPass(newPass);
    toast.success(`Visitor Pass ${newPass.passNumber} issued.`);
  };

  const handleCheckoutVisitor = (id: string) => {
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const updated = visitors.map((v) => {
      if (v.id === id) {
        return {
          ...v,
          status: "CHECKED_OUT" as const,
          outTime: `${nowTime}, ${getLocalYmd()}`,
        };
      }
      return v;
    });
    saveVisitors(updated);
    toast.success("Visitor checked out.");
  };

  const handleCreateEarlyPass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eStudentName.trim()) {
      toast.error("Please enter student name.");
      return;
    }

    const passNo = `EGP-${currentYear}-${Math.floor(100 + Math.random() * 900)}`;
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    const newEarly: StudentEarlyGatePass = {
      id: `egp_${Date.now()}`,
      passNumber: passNo,
      schoolId: school.id,
      studentId: `std_${Date.now().toString().slice(-4)}`,
      studentName: eStudentName.trim(),
      className: eClassName,
      parentName: eParentName.trim(),
      parentPhone: eParentPhone.trim(),
      reason: eReason.trim(),
      approvedBy: eApprover.trim(),
      approvalStatus: "APPROVED",
      requestTime: `${nowTime}, Today`,
      gateSecurityConfirmed: false,
    };

    saveEarlyPasses([newEarly, ...earlyPasses]);
    setShowAddEarlyModal(false);
    setEStudentName("");
    setPrintPass(newEarly);
    toast.success(`Early Exit Pass ${newEarly.passNumber} authorized.`);
  };

  const handleConfirmExit = (id: string) => {
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const updated = earlyPasses.map((p) => {
      if (p.id === id) {
        return { ...p, gateSecurityConfirmed: true, exitTime: nowTime };
      }
      return p;
    });
    saveEarlyPasses(updated);
    toast.success("Gate exit confirmed.");
  };

  const checkedInCount = visitors.filter((v) => v.status === "CHECKED_IN").length;
  const earlyExitCount = earlyPasses.filter((p) => p.approvalStatus === "APPROVED").length;
  const trustedProfilesCount = useMemo(
    () =>
      visitorProfiles.filter(
        (p) => computeVisitorStats(p, visitors, currentYear).trustTier === "TRUSTED_REGULAR"
      ).length,
    [visitorProfiles, visitors, currentYear]
  );

  const filteredVisitors = useMemo(() => {
    const q = registerSearch.trim().toLowerCase();
    return visitors.filter((v) => {
      if (registerDateFilter) {
        const ymd = resolveVisitorDateYmd(v);
        if (ymd !== registerDateFilter) return false;
      }
      if (!q) return true;
      return (
        v.visitorName.toLowerCase().includes(q) ||
        String(v.visitorPhone || "").toLowerCase().includes(q) ||
        String(v.studentName || "").toLowerCase().includes(q) ||
        String(v.passNumber || "").toLowerCase().includes(q) ||
        String(v.purpose || "").toLowerCase().includes(q)
      );
    });
  }, [visitors, registerSearch, registerDateFilter]);

  const enrichedProfiles = useMemo(() => {
    const q = profileSearch.trim().toLowerCase();
    return visitorProfiles
      .map((profile) => ({
        profile,
        stats: computeVisitorStats(profile, visitors, currentYear),
      }))
      .filter(({ profile, stats }) => {
        if (profileTierFilter !== "ALL" && stats.trustTier !== profileTierFilter) return false;
        if (!q) return true;
        return (
          profile.visitorName.toLowerCase().includes(q) ||
          String(profile.phone || "").toLowerCase().includes(q) ||
          String(profile.relation || "").toLowerCase().includes(q) ||
          (profile.linkedStudents || []).some((ls) => ls.studentName.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.stats.yearlyVisits - a.stats.yearlyVisits);
  }, [visitorProfiles, visitors, currentYear, profileSearch, profileTierFilter]);

  const profileById = useMemo(() => {
    const map = new Map<string, VisitorFaceProfile>();
    visitorProfiles.forEach((p) => map.set(p.id, p));
    return map;
  }, [visitorProfiles]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 text-white space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Main Gate &amp; Face-Verified Visitor Desk
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              <span>Live camera face check-in</span>
              <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
              <span>Yearly visit trust counter</span>
              <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
              <span>Early exit &amp; pickup verification</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(activeTab === "visitors" || activeTab === "face_profiles") && (
            <>
              <button
                type="button"
                onClick={openFaceScanDesk}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition cursor-pointer whitespace-nowrap"
              >
                <ScanFace className="w-4 h-4" />
                <span>Face Scan Check-In</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddVisitorModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Manual Pass</span>
              </button>
            </>
          )}

          {activeTab === "early_exit" && (
            <button
              type="button"
              onClick={() => setShowAddEarlyModal(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition cursor-pointer whitespace-nowrap"
            >
              <UserX className="w-4 h-4" />
              <span>Early Exit Pass</span>
            </button>
          )}

          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
              title="Back"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Single-Elevation KPI Strip with Tabular Numerals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
          <span className="text-[11px] text-slate-400 font-medium block">Total Gate Entries</span>
          <span className="text-2xl font-bold text-white tabular-nums mt-0.5 block">{visitors.length}</span>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
          <span className="text-[11px] text-emerald-400 font-medium block">Inside Campus Now</span>
          <span className="text-2xl font-bold text-emerald-400 tabular-nums mt-0.5 block">{checkedInCount}</span>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
          <span className="text-[11px] text-sky-400 font-medium block">Saved Face Profiles</span>
          <span className="text-2xl font-bold text-white tabular-nums mt-0.5 block">
            {visitorProfiles.length}
            <span className="text-xs font-normal text-slate-400 ml-2">
              ({trustedProfilesCount} trusted)
            </span>
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
          <span className="text-[11px] text-amber-400 font-medium block">Early Exit Passes</span>
          <span className="text-2xl font-bold text-amber-300 tabular-nums mt-0.5 block">{earlyExitCount}</span>
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 pb-2.5">
        <button
          type="button"
          onClick={() => setActiveTab("visitors")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            activeTab === "visitors"
              ? "bg-emerald-600 text-white"
              : "bg-slate-800/70 text-slate-400 hover:text-white"
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span className="tabular-nums">Visitor Log ({visitors.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("face_profiles")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            activeTab === "face_profiles"
              ? "bg-sky-600 text-white"
              : "bg-slate-800/70 text-slate-400 hover:text-white"
          }`}
        >
          <Users className="w-4 h-4" />
          <span className="tabular-nums">
            Registered Faces &amp; Yearly Count ({visitorProfiles.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("early_exit")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            activeTab === "early_exit"
              ? "bg-amber-500 text-slate-950"
              : "bg-slate-800/70 text-slate-400 hover:text-white"
          }`}
        >
          <UserX className="w-4 h-4" />
          <span className="tabular-nums">Student Early Exit ({earlyPasses.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("authorized_pickup")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            activeTab === "authorized_pickup"
              ? "bg-indigo-600 text-white"
              : "bg-slate-800/70 text-slate-400 hover:text-white"
          }`}
        >
          <BadgeCheck className="w-4 h-4" />
          <span className="tabular-nums">Authorized Pickup ({pickupPersons.length})</span>
        </button>
      </div>

      {/* TAB 1: VISITOR REGISTER */}
      {activeTab === "visitors" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-slate-950 border border-slate-800 rounded-xl p-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={registerSearch}
                onChange={(e) => setRegisterSearch(e.target.value)}
                placeholder="Search visitor name, student, phone, pass no..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={registerDateFilter}
                onChange={(e) => setRegisterDateFilter(e.target.value)}
                className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 tabular-nums"
              />
              {registerDateFilter && (
                <button
                  type="button"
                  onClick={() => setRegisterDateFilter("")}
                  className="px-2.5 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs hover:text-white cursor-pointer"
                >
                  Clear Date
                </button>
              )}
            </div>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 sm:p-4 overflow-x-auto">
            {filteredVisitors.length === 0 ? (
              <div className="py-10 text-center space-y-2 text-xs text-slate-400">
                <p className="font-semibold text-slate-200">No visitor entries found for this filter.</p>
                <p>Click "Face Scan Check-In" above to verify a visitor's face and log their entry.</p>
              </div>
            ) : (
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-900 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">Visitor</th>
                    <th className="py-2.5 px-3">Student / Purpose</th>
                    <th className="py-2.5 px-3">Trust &amp; Visits ({currentYear})</th>
                    <th className="py-2.5 px-3">In-Time</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredVisitors.map((v) => {
                    const prof = v.visitorProfileId ? profileById.get(v.visitorProfileId) : undefined;
                    const yearlyCount = prof
                      ? computeVisitorStats(prof, visitors, currentYear).yearlyVisits
                      : v.visitCountAtCheckIn || 1;
                    const trustState = prof?.trustStatus;

                    return (
                      <tr key={v.id} className="hover:bg-slate-900/50">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            {v.visitorPhotoUrl || prof?.photoUrl ? (
                              <img
                                src={v.visitorPhotoUrl || prof?.photoUrl}
                                alt={v.visitorName}
                                className="w-9 h-9 rounded-lg object-cover border border-slate-700 shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                                <User className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-semibold text-white truncate">{v.visitorName}</p>
                              <p className="text-[11px] text-slate-400 tabular-nums">
                                <span className="font-mono text-amber-400">{v.passNumber}</span>
                                <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                                <span>{v.relation || v.visitorType}</span>
                                {v.visitorPhone && (
                                  <>
                                    <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                                    <span>{v.visitorPhone}</span>
                                  </>
                                )}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          {v.studentName ? (
                            <p className="font-semibold text-emerald-300">
                              {v.studentName}
                              {v.studentClass ? ` (${v.studentClass})` : ""}
                            </p>
                          ) : (
                            <p className="font-semibold text-white">{v.personToMeet}</p>
                          )}
                          <p className="text-[11px] text-slate-400">{v.purpose}</p>
                        </td>
                        <td className="py-3 px-3 tabular-nums">
                          <p
                            className={`font-semibold ${
                              trustState === "BLOCKED"
                                ? "text-rose-400"
                                : yearlyCount >= 10
                                ? "text-emerald-400"
                                : yearlyCount >= 3
                                ? "text-sky-300"
                                : "text-amber-300"
                            }`}
                          >
                            {trustState === "BLOCKED"
                              ? "Blocked Visitor"
                              : yearlyCount >= 10
                              ? `Trusted Regular · ${yearlyCount} visits`
                              : yearlyCount >= 2
                              ? `Familiar · ${yearlyCount} visits`
                              : "First Visit (1)"}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {v.faceVerified
                              ? `Face AI Verified${v.faceMatchScore ? ` (${v.faceMatchScore}%)` : ""}`
                              : "Manual Entry"}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-slate-300 tabular-nums whitespace-nowrap">
                          {v.inTime}
                          {v.outTime && (
                            <span className="block text-[10px] text-slate-500">Out: {v.outTime}</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`text-xs font-semibold ${
                              v.status === "CHECKED_IN" ? "text-emerald-400" : "text-slate-400"
                            }`}
                          >
                            {v.status === "CHECKED_IN" ? "Inside Campus" : "Checked Out"}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {v.status === "CHECKED_IN" && (
                              <button
                                type="button"
                                onClick={() => handleCheckoutVisitor(v.id)}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-[11px] cursor-pointer"
                              >
                                Check-Out
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPrintPass(v)}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-semibold text-[11px] cursor-pointer inline-flex items-center gap-1"
                            >
                              <Printer className="w-3 h-3" />
                              <span>Slip</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: REGISTERED FACES & YEARLY VISITOR AUDIT */}
      {activeTab === "face_profiles" && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between bg-slate-950 border border-slate-800 rounded-xl p-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={profileSearch}
                onChange={(e) => setProfileSearch(e.target.value)}
                placeholder="Search known visitor name, phone, or linked student..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={profileTierFilter}
                onChange={(e) => setProfileTierFilter(e.target.value as any)}
                className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 font-semibold"
              >
                <option value="ALL">All Profiles ({visitorProfiles.length})</option>
                <option value="TRUSTED_REGULAR">Trusted Regular (10+ visits)</option>
                <option value="FAMILIAR">Familiar (1-9 visits)</option>
                <option value="CAUTION">Caution</option>
                <option value="BLOCKED">Blocked</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  if (auditPrintRef.current) {
                    printElementInIframe(
                      auditPrintRef.current,
                      `Yearly Visitor Audit ${currentYear}`,
                      `body { font-family: sans-serif; }`
                    );
                  }
                }}
                className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print {currentYear} Audit</span>
              </button>
            </div>
          </div>

          {enrichedProfiles.length === 0 ? (
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-10 text-center space-y-3">
              <ScanFace className="w-9 h-9 mx-auto text-sky-400" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-white">No saved visitor face profiles yet</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Start a live camera check-in using Face Scan Check-In. New visitors get verified once, saved with their face profile, and automatically recognized on every future visit.
                </p>
              </div>
              <button
                type="button"
                onClick={openFaceScanDesk}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
              >
                <Camera className="w-4 h-4" />
                <span>Scan First Visitor</span>
              </button>
            </div>
          ) : (
            <div ref={auditPrintRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {enrichedProfiles.map(({ profile, stats }) => (
                <div
                  key={profile.id}
                  className={`bg-slate-950 border rounded-xl p-4 space-y-3 ${
                    profile.trustStatus === "BLOCKED"
                      ? "border-rose-500/50"
                      : stats.trustTier === "TRUSTED_REGULAR"
                      ? "border-emerald-500/40"
                      : "border-slate-800"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {profile.photoUrl ? (
                      <img
                        src={profile.photoUrl}
                        alt={profile.visitorName}
                        className="w-14 h-14 rounded-xl object-cover border border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                        <User className="w-6 h-6" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <h4 className="text-sm font-bold text-white truncate">{profile.visitorName}</h4>
                      <p className="text-[11px] text-slate-400 truncate">
                        <span>{profile.relation || profile.visitorType}</span>
                        {profile.phone && (
                          <>
                            <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                            <span className="tabular-nums">{profile.phone}</span>
                          </>
                        )}
                      </p>
                      <p
                        className={`text-xs font-semibold tabular-nums ${
                          profile.trustStatus === "BLOCKED"
                            ? "text-rose-400"
                            : profile.trustStatus === "CAUTION"
                            ? "text-amber-300"
                            : stats.yearlyVisits >= 10
                            ? "text-emerald-400"
                            : "text-sky-300"
                        }`}
                      >
                        {stats.trustLabel}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-300 space-y-1 border-t border-slate-800 pt-2.5">
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-slate-400">Visits ({currentYear}) / All-Time:</span>
                      <span className="font-bold text-white">
                        {stats.yearlyVisits} / {stats.allTimeVisits}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-slate-400">Last Visit Date:</span>
                      <span className="text-slate-200">{stats.lastVisitDateYmd || "--"}</span>
                    </div>
                    {profile.linkedStudents && profile.linkedStudents.length > 0 && (
                      <p className="text-[11px] text-emerald-300 pt-0.5">
                        Linked:{" "}
                        {profile.linkedStudents
                          .map((ls) => `${ls.studentName}${ls.className ? ` (${ls.className})` : ""}`)
                          .join(", ")}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 pt-1 print:hidden">
                    <button
                      type="button"
                      onClick={() => handleQuickCheckInKnownProfile(profile)}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold cursor-pointer"
                    >
                      Quick Check-In
                    </button>
                    <select
                      value={profile.trustStatus}
                      onChange={(e) =>
                        handleUpdateProfileTrust(
                          profile.id,
                          e.target.value as VisitorFaceProfile["trustStatus"]
                        )
                      }
                      aria-label={`Trust status for ${profile.visitorName}`}
                      className="py-1.5 px-2 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-200 font-semibold cursor-pointer"
                    >
                      <option value="APPROVED">Approved</option>
                      <option value="CAUTION">Caution</option>
                      <option value="BLOCKED">Blocked</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STUDENT EARLY EXIT PASS DESK */}
      {activeTab === "early_exit" && (
        <div className="space-y-4">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-900 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">Pass No</th>
                  <th className="py-2.5 px-3">Student Name</th>
                  <th className="py-2.5 px-3">Class</th>
                  <th className="py-2.5 px-3">Parent / Guardian</th>
                  <th className="py-2.5 px-3">Reason for Early Leave</th>
                  <th className="py-2.5 px-3">Approved By</th>
                  <th className="py-2.5 px-3 text-center">Gate Status</th>
                  <th className="py-2.5 px-3 text-center">Gate Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 font-medium">
                {earlyPasses.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-900/40">
                    <td className="py-3 px-3 font-mono font-bold text-amber-400">{p.passNumber}</td>
                    <td className="py-3 px-3 font-bold text-white">{p.studentName}</td>
                    <td className="py-3 px-3 text-indigo-300 font-semibold">{p.className}</td>
                    <td className="py-3 px-3">
                      <span className="font-bold text-white block">{p.parentName}</span>
                      <span className="text-[11px] text-slate-400 tabular-nums">{p.parentPhone}</span>
                    </td>
                    <td className="py-3 px-3 text-slate-300 max-w-xs">{p.reason}</td>
                    <td className="py-3 px-3 font-semibold text-emerald-400">{p.approvedBy}</td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`text-[11px] font-semibold ${
                          p.gateSecurityConfirmed ? "text-slate-400" : "text-emerald-300"
                        }`}
                      >
                        {p.gateSecurityConfirmed
                          ? `Left Gate (${p.exitTime || "Done"})`
                          : "Approved · Awaiting Gate Exit"}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      {!p.gateSecurityConfirmed ? (
                        <button
                          type="button"
                          onClick={() => handleConfirmExit(p.id)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] transition cursor-pointer"
                        >
                          Let Student Exit
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPrintPass(p)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-semibold cursor-pointer"
                        >
                          Print Pass
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: AUTHORIZED PICKUP VERIFICATION DESK */}
      {activeTab === "authorized_pickup" && (
        <div className="space-y-4">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickupSearch}
                onChange={(e) => setPickupSearch(e.target.value)}
                placeholder="Search student, guardian name, phone, or Pickup Code (PKP-...)..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={verifyCodeInput}
                onChange={(e) => setVerifyCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter PKP-XXXX"
                className="px-3 py-2 rounded-lg bg-slate-900 border border-indigo-500/40 text-xs font-mono font-bold text-white w-36"
              />
              <button
                type="button"
                onClick={() => {
                  const found = pickupPersons.find(
                    (p) => p.pickupCode.toUpperCase() === verifyCodeInput.trim().toUpperCase() && p.active !== false
                  );
                  if (!found) {
                    toast.error("Invalid or inactive Pickup Verification Code!");
                    return;
                  }
                  const st = students.find((s) => s.id === found.studentId);
                  toast.success(
                    `VERIFIED: ${found.name} (${found.relation}) authorized to pick up ${st?.name || "Student"}!`
                  );
                }}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
              >
                Verify Code
              </button>
            </div>
          </div>

          {pickupPersons.length === 0 ? (
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-8 text-center text-xs text-slate-400">
              No parent-approved pickup guardians registered yet. Parents can add authorized guardians and generate QR Pickup Codes from their Student Safety Portal.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {pickupPersons
                .filter((p) => {
                  const q = pickupSearch.trim().toLowerCase();
                  if (!q) return true;
                  const st = students.find((s) => s.id === p.studentId);
                  return (
                    p.name.toLowerCase().includes(q) ||
                    p.pickupCode.toLowerCase().includes(q) ||
                    p.phone.toLowerCase().includes(q) ||
                    (st?.name || "").toLowerCase().includes(q)
                  );
                })
                .map((p) => {
                  const st = students.find((s) => s.id === p.studentId);
                  return (
                    <div key={p.id} className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2.5">
                      <div className="flex items-start gap-3">
                        <div className="w-12 h-14 rounded-xl bg-slate-900 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                          {p.photoUrl ? (
                            <img src={p.photoUrl} alt={p.name} className="w-full h-full object-cover" />
                          ) : (
                            <User className="w-5 h-5 text-indigo-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-sm font-bold text-white truncate">{p.name}</h4>
                            <span className="font-mono text-[11px] font-bold text-indigo-300">{p.pickupCode}</span>
                          </div>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {p.relation} · Aadhaar ****{p.aadhaarLast4} · {p.phone}
                          </p>
                          <p className="text-xs font-semibold text-emerald-400 mt-1">
                            Student: {st?.name || "Student"} {st?.className ? `(${st.className})` : ""}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const passNo = `PK-${Math.floor(1000 + Math.random() * 9000)}`;
                          const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                          const newEntry: SecurityVisitorPass = {
                            id: `vp_pk_${Date.now()}`,
                            passNumber: passNo,
                            schoolId: school.id,
                            visitorName: `${p.name} (${p.relation})`,
                            visitorPhone: p.phone,
                            visitorType: "PARENT",
                            relation: p.relation,
                            purpose: `Verified Guardian Pickup (Code ${p.pickupCode})`,
                            personToMeet: st?.name || "Student Pickup",
                            studentId: st?.id,
                            studentName: st?.name,
                            studentClass: st?.className,
                            inTime: `${nowTime}, ${getLocalYmd()}`,
                            outTime: `${nowTime}, ${getLocalYmd()}`,
                            visitDateYmd: getLocalYmd(),
                            createdAt: new Date().toISOString(),
                            idProofType: `Aadhaar ****${p.aadhaarLast4}`,
                            status: "CHECKED_OUT",
                            guardName: vGuard.trim() || "Main Gate Guard",
                          };
                          saveVisitors([newEntry, ...visitors]);
                          toast.success(`Safe Pickup Logged for ${st?.name || "Student"} by ${p.name}`);
                        }}
                        className="w-full py-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer"
                      >
                        Confirm Identity &amp; Log Safe Pickup
                      </button>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* LIVE FACE SCAN GATE CHECK-IN MODAL */}
      {showFaceScanModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-2xl text-white space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <ScanFace className="w-5 h-5 text-emerald-400" />
                <span>
                  {scanPhase === "SCANNING"
                    ? "Gate Face Scan & Recognition"
                    : scanPhase === "MATCHED"
                    ? "Known Visitor Recognized"
                    : "Register New Visitor Face"}
                </span>
              </h3>
              <button
                type="button"
                onClick={closeFaceScanDesk}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {scanPhase === "SCANNING" && (
              <div className="space-y-3">
                <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-black border border-slate-700 flex items-center justify-center">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className={`w-full h-full object-cover ${cameraFacing === "user" ? "scale-x-[-1]" : ""}`}
                  />
                  {cameraActive && !cameraError && (
                    <div className="pointer-events-none absolute inset-6 rounded-xl border-2 border-emerald-400/70" />
                  )}
                  <button
                    type="button"
                    onClick={() => setCameraFacing((prev) => (prev === "user" ? "environment" : "user"))}
                    className="absolute top-2.5 right-2.5 px-2.5 py-1.5 rounded-lg bg-black/75 text-white text-[11px] font-semibold flex items-center gap-1 border border-white/15 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{cameraFacing === "user" ? "Back Cam" : "Front Cam"}</span>
                  </button>

                  {(isAiPreparing || cameraError) && (
                    <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-4 text-center space-y-2.5">
                      {cameraError ? (
                        <>
                          <AlertTriangle className="w-8 h-8 text-amber-400" />
                          <p className="text-xs text-amber-200">{cameraError}</p>
                        </>
                      ) : (
                        <>
                          <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
                          <p className="text-xs text-slate-200">{liveStatusText}</p>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {!cameraError && (
                  <p className="text-xs text-center text-slate-300 bg-slate-950 border border-slate-800 rounded-lg py-2 px-3">
                    {liveStatusText}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!cameraActive || isAiPreparing}
                    onClick={() => void handleManualVideoCapture()}
                    className="py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Capture &amp; Identify</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>Upload / Camera Photo</span>
                  </button>
                </div>

                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleUploadedPhotoScan}
                  className="hidden"
                />
              </div>
            )}

            {(scanPhase === "MATCHED" || scanPhase === "NEW_FACE") && (
              <form onSubmit={handleConfirmFaceScanCheckIn} className="space-y-4 text-xs">
                {/* Identity & Trust Summary Banner */}
                {scanPhase === "MATCHED" && matchedHit ? (
                  (() => {
                    const stats = computeVisitorStats(matchedHit.profile, visitors, currentYear);
                    const isBlocked = matchedHit.profile.trustStatus === "BLOCKED";
                    const isCaution = matchedHit.profile.trustStatus === "CAUTION";
                    const nextVisitNo = stats.yearlyVisits + 1;

                    return (
                      <div
                        className={`p-3.5 rounded-xl border space-y-2.5 ${
                          isBlocked
                            ? "bg-rose-950/60 border-rose-500/60"
                            : isCaution
                            ? "bg-amber-950/50 border-amber-500/50"
                            : "bg-emerald-950/40 border-emerald-500/40"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          {(matchedHit.profile.photoUrl || capturedPhotoUrl) && (
                            <img
                              src={matchedHit.profile.photoUrl || capturedPhotoUrl}
                              alt={matchedHit.profile.visitorName}
                              className="w-16 h-16 rounded-xl object-cover border border-slate-600 shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-bold text-white truncate">
                                {matchedHit.profile.visitorName}
                              </p>
                              <span className="text-[11px] font-mono text-emerald-300 tabular-nums shrink-0">
                                {matchedHit.matchPercent}% match
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-300 tabular-nums">
                              <span>{matchedHit.profile.relation || matchedHit.profile.visitorType}</span>
                              {matchedHit.profile.phone && (
                                <>
                                  <span className="mx-1.5 text-slate-500" aria-hidden="true">·</span>
                                  <span>{matchedHit.profile.phone}</span>
                                </>
                              )}
                            </p>
                            <p
                              className={`text-xs font-bold tabular-nums pt-0.5 ${
                                isBlocked
                                  ? "text-rose-300"
                                  : isCaution
                                  ? "text-amber-300"
                                  : "text-emerald-300"
                              }`}
                            >
                              {stats.yearlyVisits} visits in {currentYear} (This will be #{nextVisitNo})
                              {stats.lastVisitDateYmd ? ` · Last: ${stats.lastVisitDateYmd}` : ""}
                            </p>
                          </div>
                        </div>

                        {isBlocked && (
                          <div className="p-2.5 rounded-lg bg-rose-950 border border-rose-500/60 space-y-2">
                            <p className="text-xs font-bold text-rose-200 flex items-center gap-1.5">
                              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                              <span>BLOCKED VISITOR: Parent ya Admin ne inhe restrict kiya hua hai!</span>
                            </p>
                            <label className="flex items-center gap-2 text-[11px] text-rose-100 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={allowBlockedOverride}
                                onChange={(e) => setAllowBlockedOverride(e.target.checked)}
                              />
                              <span>Principal permission ke baad hi entry allow kar raha hoon</span>
                            </label>
                          </div>
                        )}
                      </div>
                    );
                  })()
                ) : (
                  <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/40 flex items-center gap-3">
                    {capturedPhotoUrl ? (
                      <img
                        src={capturedPhotoUrl}
                        alt="Captured visitor"
                        className="w-16 h-16 rounded-xl object-cover border border-amber-400/50 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-slate-950 border border-slate-700 flex items-center justify-center shrink-0">
                        <User className="w-7 h-7 text-amber-300" />
                      </div>
                    )}
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-amber-200">
                        Naya Chehra (0 Visits in {currentYear})
                      </p>
                      <p className="text-[11px] text-slate-300">
                        Pehli baar aaye hain. Naam aur student confirm karke register karein — agli baar camera turant pehchan lega.
                      </p>
                      <p className="text-[11px] font-semibold text-emerald-300">
                        {capturedDescriptor
                          ? "512-D AI Face Vector captured — ready to save"
                          : "Photo captured — manual name entry required"}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      resetFaceScanModalState();
                    }}
                    className="text-[11px] text-sky-400 hover:underline cursor-pointer"
                  >
                    Rescan camera
                  </button>
                  {scanPhase === "MATCHED" && (
                    <button
                      type="button"
                      onClick={() => {
                        setMatchedHit(null);
                        setScanPhase("NEW_FACE");
                        setScanVisitorName("");
                        setScanVisitorPhone("");
                      }}
                      className="text-[11px] text-amber-400 hover:underline cursor-pointer"
                    >
                      Not this person? Register as New Visitor
                    </button>
                  )}
                </div>

                {/* Visitor Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Visitor Full Name *</label>
                    <input
                      type="text"
                      required
                      value={scanVisitorName}
                      onChange={(e) => setScanVisitorName(e.target.value)}
                      placeholder="e.g. Ramesh Yadav"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Mobile Number</label>
                    <input
                      type="tel"
                      value={scanVisitorPhone}
                      onChange={(e) => setScanVisitorPhone(e.target.value)}
                      placeholder="10-digit mobile"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Relation</label>
                    <select
                      value={scanRelation}
                      onChange={(e) => setScanRelation(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    >
                      {RELATION_CHOICES.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Category</label>
                    <select
                      value={scanVisitorType}
                      onChange={(e) => setScanVisitorType(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    >
                      <option value="PARENT">Parent / Relative</option>
                      <option value="GUEST">Guest</option>
                      <option value="OFFICIAL">Official</option>
                      <option value="VENDOR">Vendor / Delivery</option>
                      <option value="ALUMNI">Alumni</option>
                    </select>
                  </div>
                </div>

                {/* Linked Student Picker */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <label className="block text-slate-300 font-semibold">
                    Kis Student Se Milne Aaye Hain? (Student App Sync)
                  </label>

                  {matchedHit?.profile.linkedStudents && matchedHit.profile.linkedStudents.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {matchedHit.profile.linkedStudents.map((ls) => (
                        <button
                          key={ls.studentId}
                          type="button"
                          onClick={() => setScanSelectedStudentId(ls.studentId)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            scanSelectedStudentId === ls.studentId
                              ? "bg-emerald-600/25 border-emerald-400 text-emerald-200"
                              : "bg-slate-900 border-slate-700 text-slate-300"
                          }`}
                        >
                          {ls.studentName} {ls.className ? `(${ls.className})` : ""}
                        </button>
                      ))}
                    </div>
                  )}

                  {students.length > 0 && (
                    <>
                      <input
                        type="text"
                        value={scanStudentSearch}
                        onChange={(e) => setScanStudentSearch(e.target.value)}
                        placeholder="Search student name, class, or roll no..."
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white"
                      />
                      {selectedScanStudent && (
                        <div className="flex items-center justify-between text-[11px] text-emerald-300 bg-emerald-950/40 border border-emerald-500/30 rounded-lg px-2.5 py-1.5">
                          <span>
                            Selected: <strong>{selectedScanStudent.name}</strong> ({selectedScanStudent.className})
                          </span>
                          <button
                            type="button"
                            onClick={() => setScanSelectedStudentId("")}
                            className="text-slate-300 hover:text-white cursor-pointer"
                          >
                            Change
                          </button>
                        </div>
                      )}
                      {(!selectedScanStudent || scanStudentSearch.trim()) && (
                        <div className="max-h-36 overflow-y-auto divide-y divide-slate-800 border border-slate-800 rounded-lg bg-slate-900">
                          {filteredScanStudents.length === 0 ? (
                            <p className="p-2 text-[11px] text-slate-400">No matching student found.</p>
                          ) : (
                            filteredScanStudents.map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => {
                                  setScanSelectedStudentId(s.id);
                                  setScanStudentSearch("");
                                }}
                                className="w-full text-left px-3 py-2 hover:bg-slate-800 flex items-center justify-between text-[11px] cursor-pointer"
                              >
                                <span className="font-semibold text-white">{s.name}</span>
                                <span className="text-slate-400">
                                  {s.className} {s.rollNo ? `· Roll ${s.rollNo}` : ""}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Purpose of Visit</label>
                    <input
                      type="text"
                      value={scanPurpose}
                      onChange={(e) => setScanPurpose(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Person to Meet</label>
                    <input
                      type="text"
                      value={scanPersonToMeet}
                      onChange={(e) => setScanPersonToMeet(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scanNotifyParent}
                    onChange={(e) => setScanNotifyParent(e.target.checked)}
                  />
                  <span>Parent ke Student App me turant alert bhejein</span>
                </label>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeFaceScanDesk}
                    className="px-4 py-2 bg-slate-800 rounded-xl text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingScan}
                    className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {matchedHit
                        ? "Confirm Check-In & Print Slip"
                        : "Save Visitor Face & Check-In"}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MANUAL NEW VISITOR MODAL */}
      {showAddVisitorModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl text-white space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Shield className="w-5 h-5 text-emerald-400" />
                <span>Issue Manual Visitor Gate Pass</span>
              </h3>
              <button onClick={() => setShowAddVisitorModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateVisitor} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Visitor Full Name *</label>
                <input
                  type="text"
                  required
                  value={vName}
                  onChange={(e) => setVName(e.target.value)}
                  placeholder="e.g. Ramesh Kumar"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Mobile Phone</label>
                  <input
                    type="text"
                    value={vPhone}
                    onChange={(e) => setVPhone(e.target.value)}
                    placeholder="+91 XXXXX XXXXX"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Visitor Type</label>
                  <select
                    value={vType}
                    onChange={(e) => setVType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="PARENT">Parent / Guardian</option>
                    <option value="VENDOR">Vendor / Delivery</option>
                    <option value="OFFICIAL">Official Inspector</option>
                    <option value="GUEST">General Guest</option>
                    <option value="ALUMNI">Alumni</option>
                  </select>
                </div>
              </div>

              {vType === "PARENT" && (
                <div className="space-y-2 p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Relation</label>
                    <select
                      value={vRelation}
                      onChange={(e) => setVRelation(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                    >
                      {RELATION_CHOICES.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>

                  {students.length > 0 ? (
                    <>
                      <label className="block text-slate-400 font-semibold">Select Student</label>
                      <input
                        type="text"
                        value={vStudentSearch}
                        onChange={(e) => setVStudentSearch(e.target.value)}
                        placeholder="Search student name or class..."
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                      />
                      <div className="max-h-28 overflow-y-auto divide-y divide-slate-800 rounded-lg border border-slate-800 bg-slate-900">
                        {filteredManualStudents.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setVStudentId(s.id);
                              setVStudentName(s.name);
                              setVStudentClass(s.className || "");
                              setVStudentSearch(s.name);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between cursor-pointer ${
                              vStudentId === s.id ? "bg-emerald-600/20 text-emerald-200" : "hover:bg-slate-800"
                            }`}
                          >
                            <span className="font-semibold">{s.name}</span>
                            <span className="text-slate-400">{s.className}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-400 mb-1 font-semibold">Student Name</label>
                        <input
                          type="text"
                          value={vStudentName}
                          onChange={(e) => setVStudentName(e.target.value)}
                          placeholder="e.g. Rahul Sharma"
                          className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1 font-semibold">Student Class</label>
                        <input
                          type="text"
                          value={vStudentClass}
                          onChange={(e) => setVStudentClass(e.target.value)}
                          placeholder="e.g. Class 10-A"
                          className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Person to Meet</label>
                <input
                  type="text"
                  value={vPersonToMeet}
                  onChange={(e) => setVPersonToMeet(e.target.value)}
                  placeholder="e.g. Class Teacher, Principal, Accountant"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Purpose of Visit</label>
                <input
                  type="text"
                  value={vPurpose}
                  onChange={(e) => setVPurpose(e.target.value)}
                  placeholder="e.g. Fee enquiry, book collection, PTM"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">ID Proof Verified</label>
                  <select
                    value={vIdProof}
                    onChange={(e) => setVIdProof(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="Aadhaar Card">Aadhaar Card</option>
                    <option value="Driving License">Driving License</option>
                    <option value="Voter ID">Voter ID</option>
                    <option value="PAN Card">PAN Card</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Gate Guard</label>
                  <input
                    type="text"
                    value={vGuard}
                    onChange={(e) => setVGuard(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddVisitorModal(false)}
                  className="px-4 py-2 bg-slate-800 rounded-xl text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl cursor-pointer"
                >
                  Issue &amp; Print Pass
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NEW EARLY EXIT PASS MODAL */}
      {showAddEarlyModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <UserX className="w-5 h-5 text-amber-400" />
                <span>Issue Student Early Exit Pass</span>
              </h3>
              <button onClick={() => setShowAddEarlyModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEarlyPass} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Student Name *</label>
                <input
                  type="text"
                  required
                  value={eStudentName}
                  onChange={(e) => setEStudentName(e.target.value)}
                  placeholder="e.g. Rohit Kumar"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Class</label>
                <input
                  type="text"
                  value={eClassName}
                  onChange={(e) => setEClassName(e.target.value)}
                  placeholder="Class 10-A"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Parent / Guardian Name</label>
                  <input
                    type="text"
                    required
                    value={eParentName}
                    onChange={(e) => setEParentName(e.target.value)}
                    placeholder="Father / Mother Name"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Guardian Contact</label>
                  <input
                    type="text"
                    required
                    value={eParentPhone}
                    onChange={(e) => setEParentPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Reason for Early Leave</label>
                <input
                  type="text"
                  required
                  value={eReason}
                  onChange={(e) => setEReason(e.target.value)}
                  placeholder="e.g. Fever, Doctor Appointment"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Approved By</label>
                <input
                  type="text"
                  value={eApprover}
                  onChange={(e) => setEApprover(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddEarlyModal(false)}
                  className="px-4 py-2 bg-slate-800 rounded-xl text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl cursor-pointer"
                >
                  Authorize Exit Pass
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINTABLE GATE PASS SLIP MODAL */}
      {printPass && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div
            ref={gateSlipRef}
            className="w-full max-w-sm bg-white text-slate-900 rounded-2xl p-6 shadow-2xl space-y-4 text-center border-4 border-slate-900"
          >
            <div className="border-b-2 border-slate-900 pb-3">
              <h3 className="font-bold text-lg text-slate-950 uppercase">{school?.name || "School"}</h3>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                OFFICIAL SECURITY GATE PASS
              </p>
              <span className="inline-block mt-1 font-mono text-xs font-bold text-slate-900">
                {printPass.passNumber}
              </span>
            </div>

            <div className="space-y-2 text-left text-xs font-medium">
              <div>
                <span className="text-slate-500 font-bold block text-[10px]">Name:</span>
                <span className="text-sm font-bold text-slate-950">
                  {"visitorName" in printPass ? printPass.visitorName : printPass.studentName}
                </span>
              </div>

              {"visitorPhone" in printPass && (
                <div>
                  <span className="text-slate-500 font-bold block text-[10px]">Mobile:</span>
                  <span className="font-bold text-slate-800 tabular-nums">{printPass.visitorPhone}</span>
                </div>
              )}

              {"purpose" in printPass && (
                <div>
                  <span className="text-slate-500 font-bold block text-[10px]">Purpose &amp; Meeting:</span>
                  <span className="text-indigo-950 font-bold">
                    {printPass.personToMeet} ({printPass.purpose})
                  </span>
                </div>
              )}

              {"visitCountAtCheckIn" in printPass && printPass.visitCountAtCheckIn && (
                <div>
                  <span className="text-slate-500 font-bold block text-[10px]">Verification &amp; Count:</span>
                  <span className="font-bold text-emerald-800 tabular-nums">
                    Visit #{printPass.visitCountAtCheckIn} ({currentYear})
                    {printPass.faceVerified ? " · AI Face Verified" : ""}
                  </span>
                </div>
              )}

              {"reason" in printPass && (
                <div>
                  <span className="text-slate-500 font-bold block text-[10px]">Exit Reason:</span>
                  <span className="text-rose-900 font-bold">{printPass.reason}</span>
                </div>
              )}

              <div>
                <span className="text-slate-500 font-bold block text-[10px]">Time Stamp:</span>
                <span className="font-bold text-slate-800 tabular-nums">
                  {"inTime" in printPass ? printPass.inTime : printPass.requestTime}
                </span>
              </div>
            </div>

            <div className="p-2 bg-slate-100 rounded-xl inline-block border border-slate-300">
              <QRCode
                value={buildGatePassQrUrl({
                  schoolId: school?.id || "",
                  schoolName: school?.name || "",
                  passNumber: printPass.passNumber,
                  name: "visitorName" in printPass ? printPass.visitorName : printPass.studentName,
                  phone: "visitorPhone" in printPass ? printPass.visitorPhone : "",
                  purpose: "purpose" in printPass ? printPass.purpose : "",
                  personToMeet: "personToMeet" in printPass ? printPass.personToMeet : "",
                  reason: "reason" in printPass ? printPass.reason : "",
                  timeStamp: "inTime" in printPass ? printPass.inTime : printPass.requestTime,
                  passKind: "visitorName" in printPass ? "visitor" : "student_exit",
                })}
                size={84}
                level="L"
              />
            </div>

            <div className="pt-2 border-t border-slate-300 flex items-center justify-between text-[10px] font-bold text-slate-600">
              <span>Main Security Gate</span>
              <span>Guard Stamp Verified</span>
            </div>

            <div className="flex items-center justify-center gap-2 pt-2 no-print print:hidden">
              <button
                type="button"
                onClick={() => {
                  if (gateSlipRef.current) {
                    printElementInIframe(
                      gateSlipRef.current,
                      `Gate Pass - ${printPass.passNumber}`,
                      `.no-print { display: none !important; }`
                    );
                  }
                }}
                className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-bold text-xs shadow cursor-pointer flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Print Gate Slip
              </button>
              <button
                type="button"
                onClick={() => setPrintPass(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
