import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ImagePlus,
  KeyRound,
  Loader2,
  Phone,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ScanFace,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  User,
  UserCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import QRCode from "react-qr-code";
import { toast } from "sonner";
import type {
  School,
  SchoolStudent,
  SecurityVisitorPass,
  VisitorFaceProfile,
} from "../../school-types";
import { loadSchoolSubcollection, syncSchoolSubcollection } from "../../utils/schoolCloudSync";
import { shouldUseDemoForSchool } from "../../school-firebase";
import { sendSchoolPushNotification } from "../../utils/schoolPushClient";
import { authFetch } from "../../utils/authFetch";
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
  computeVisitorStats,
  doesPassBelongToStudent,
  extractVisitYear,
  resolveVisitorDateYmd,
} from "../../utils/visitorTrustUtils";

export interface DigitalGatePassRequest {
  id: string;
  passNumber: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  className: string;
  rollNo?: string;
  parentMobile?: string;
  reasonCategory: "SICKNESS" | "DOCTOR" | "FAMILY_URGENT" | "OTHER";
  reasonText: string;
  pickupPersonName: string;
  pickupPersonPhone: string;
  pickupRelation: string;
  pickupPhotoUrl?: string;
  pickupFaceDescriptor?: number[];
  requestedDate: string; // YYYY-MM-DD
  requestedTime: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "HANDED_OVER";
  otpCode?: string;
  verificationMethod?: "FACE_AI" | "OTP" | "FACE_AND_OTP";
  faceMatchScore?: number;
  appliedAt: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectedReason?: string;
  handedOverAt?: string;
  handedOverBy?: string;
  source?: "PARENT_APP" | "NSTA_GATE_QR";
  parentCallId?: string;
  parentReachable?: boolean;
  parentCallStatus?: "RINGING" | "PARENT_APPROVED" | "NO_ANSWER" | "ESCALATED" | "REJECTED";
  escalatedAt?: string;
}

const REASON_CATEGORY_LABELS: Record<DigitalGatePassRequest["reasonCategory"], string> = {
  SICKNESS: "तबीयत खराब / बुखार (Health / Fever)",
  DOCTOR: "डॉक्टर अपॉइंटमेंट (Doctor Visit)",
  FAMILY_URGENT: "अति आवश्यक घरेलू कार्य (Family Urgent)",
  OTHER: "अन्य कारण (Other Reason)",
};

const RELATION_OPTIONS = [
  "Father (पिता)",
  "Mother (माता)",
  "Grandparent (दादा/दादी)",
  "Uncle / Aunt (चाचा/मामा/बुआ)",
  "Brother / Sister (भाई/बहन)",
  "Authorized Guardian (अभिभावक)",
];

/**
 * Compresses an uploaded pickup person photo to <= 380px JPEG (~18KB)
 * so it syncs reliably in Firestore / localStorage while preserving face clarity.
 */
async function compressPickupImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || "");
      const img = new Image();
      img.onload = () => {
        const maxDim = 380;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, w);
        canvas.height = Math.max(1, h);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => reject(new Error("फोटो लोड नहीं हो सकी।"));
      img.src = rawUrl;
    };
    reader.onerror = () => reject(new Error("फोटो पढ़ने में समस्या आई।"));
    reader.readAsDataURL(file);
  });
}

async function extractFaceVectorFromDataUrl(photoUrl: string): Promise<number[] | null> {
  if (!photoUrl) return null;
  return new Promise((resolve) => {
    const img = new Image();
    if (!photoUrl.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = async () => {
      try {
        const res = await extractNeuralDescriptor(img);
        const vec = res?.arcfaceDescriptor || res?.descriptor;
        if (Array.isArray(vec) && vec.length === 512) {
          resolve(vec);
          return;
        }
      } catch {}
      resolve(null);
    };
    img.onerror = () => resolve(null);
    img.src = photoUrl;
  });
}

interface Props {
  school: School | null;
  mode: "TEACHER_ADMIN" | "PARENT_STUDENT";
  currentStudent?: SchoolStudent | null;
  actorName?: string;
  students?: SchoolStudent[];
  onUpdated?: () => void;
}

export const ParentGatePassManager: React.FC<Props> = ({
  school,
  mode = "TEACHER_ADMIN",
  currentStudent,
  actorName = "Principal / Class Teacher",
  onUpdated,
}) => {
  const schoolId = school?.id || "SCH-001";
  const isDemo = shouldUseDemoForSchool(schoolId);
  const storageKey = `school_gate_passes_${schoolId}`;

  const [passes, setPasses] = useState<DigitalGatePassRequest[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    if (!isDemo) return [];
    const today = new Date().toISOString().slice(0, 10);
    return [
      {
        id: "gp_demo_1",
        passNumber: "GP-4821",
        schoolId,
        studentId: currentStudent?.id || "STU-101",
        studentName: currentStudent?.name || "Aarav Kumar",
        className: currentStudent?.className || "Class 8-A",
        rollNo: currentStudent?.rollNo || "12",
        parentMobile: currentStudent?.phone || "9876543210",
        reasonCategory: "DOCTOR",
        reasonText: "दांत के डॉक्टर के पास 1:30 PM पर चेकअप है",
        pickupPersonName: currentStudent?.fatherName || "Rajesh Kumar",
        pickupPersonPhone: currentStudent?.phone || "9876543210",
        pickupRelation: "Father (पिता)",
        requestedDate: today,
        requestedTime: "12:45",
        status: "APPROVED",
        otpCode: "4829",
        appliedAt: new Date().toISOString(),
        approvedBy: "Class Teacher",
        approvedAt: new Date().toISOString(),
      },
    ];
  });

  // Parent Request Form State
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [reasonCategory, setReasonCategory] = useState<DigitalGatePassRequest["reasonCategory"]>("FAMILY_URGENT");
  const [reasonText, setReasonText] = useState("");
  const [pickupPersonName, setPickupPersonName] = useState(() => currentStudent?.fatherName || "");
  const [pickupPersonPhone, setPickupPersonPhone] = useState(
    () => currentStudent?.phone || (currentStudent as any)?.parentPhone || (currentStudent as any)?.mobile || ""
  );
  const [pickupRelation, setPickupRelation] = useState(RELATION_OPTIONS[0]);
  const [requestedDate, setRequestedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [requestedTime, setRequestedTime] = useState(() => {
    const d = new Date(Date.now() + 30 * 60000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  });
  const [pickupPhotoUrl, setPickupPhotoUrl] = useState<string>("");
  const [pickupFaceDescriptor, setPickupFaceDescriptor] = useState<number[] | null>(null);
  const [isExtractingFace, setIsExtractingFace] = useState(false);
  const [facePhotoNote, setFacePhotoNote] = useState<"NONE" | "READY" | "NO_FACE">("NONE");
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement | null>(null);

  // Filters & Preview State
  const [filterStatus, setFilterStatus] = useState<"ALL" | DigitalGatePassRequest["status"]>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [previewPhotoPass, setPreviewPhotoPass] = useState<DigitalGatePassRequest | null>(null);
  const [showQrCardModal, setShowQrCardModal] = useState(false);

  const gatePassQrUrl = useMemo(() => {
    const origin =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "https://lmps27.vercel.app";
    return `${origin}/?schoolPortal=1&schoolId=${encodeURIComponent(schoolId)}&gatePassScan=1`;
  }, [schoolId]);

  // Verify Modal State (Hybrid AI Face Match + Free 4-Digit OTP Backup)
  const [verifyPassTarget, setVerifyPassTarget] = useState<DigitalGatePassRequest | null>(null);
  const [verifyMode, setVerifyMode] = useState<"FACE" | "OTP">("OTP");
  const [otpInput, setOtpInput] = useState("");
  const [cameraFacing, setCameraFacing] = useState<"user" | "environment">("user");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isAiPreparing, setIsAiPreparing] = useState(false);
  const [liveScanStatus, setLiveScanStatus] = useState<string>("कैमरा शुरू हो रहा है...");
  const [liveSimilarityPct, setLiveSimilarityPct] = useState<number | null>(null);
  const [faceVerifiedMatch, setFaceVerifiedMatch] = useState<{
    similarityPercent: number;
    cosSim: number;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const targetDescriptorRef = useRef<number[] | null>(null);
  const consecutiveHitsRef = useRef<number>(0);

  // Reject Modal State
  const [rejectPassTarget, setRejectPassTarget] = useState<DigitalGatePassRequest | null>(null);
  const [rejectNote, setRejectNote] = useState("");

  // Parent View Tab Switcher (Early Gate Pass vs Gate Visitor Log)
  const [parentViewTab, setParentViewTab] = useState<"EARLY_PASS" | "VISITOR_LOG">("EARLY_PASS");
  const [gateVisitors, setGateVisitors] = useState<SecurityVisitorPass[]>(() => {
    try {
      const raw = localStorage.getItem(`gate_visitors_${school?.id || "demo"}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [visitorProfiles, setVisitorProfiles] = useState<VisitorFaceProfile[]>(() => {
    try {
      const raw = localStorage.getItem(`visitor_face_profiles_${school?.id || "demo"}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [visitorLogSearch, setVisitorLogSearch] = useState("");
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    if (currentStudent?.fatherName && !pickupPersonName) {
      setPickupPersonName(currentStudent.fatherName);
    }
    const phone = currentStudent?.phone || (currentStudent as any)?.parentPhone || (currentStudent as any)?.mobile;
    if (phone && !pickupPersonPhone) {
      setPickupPersonPhone(phone);
    }
  }, [currentStudent?.id]);

  useEffect(() => {
    if (!school?.id) return;
    let active = true;
    loadSchoolSubcollection<DigitalGatePassRequest>(school.id, "gate_passes", storageKey)
      .then((cloud) => {
        if (active && Array.isArray(cloud) && cloud.length > 0) {
          setPasses(cloud);
        }
      })
      .catch(() => {});

    if (mode === "PARENT_STUDENT") {
      loadSchoolSubcollection<SecurityVisitorPass>(
        school.id,
        "gate_visitors",
        `gate_visitors_${school.id}`,
        true
      )
        .then((cloud) => {
          if (active && Array.isArray(cloud)) setGateVisitors(cloud);
        })
        .catch(() => {});

      loadSchoolSubcollection<VisitorFaceProfile>(
        school.id,
        "visitor_face_profiles",
        `visitor_face_profiles_${school.id}`,
        true
      )
        .then((cloud) => {
          if (active && Array.isArray(cloud)) setVisitorProfiles(cloud);
        })
        .catch(() => {});
    }

    const refreshPassesFromCloud = () => {
      if (!school?.id) return;
      loadSchoolSubcollection<DigitalGatePassRequest>(school.id, "gate_passes", storageKey)
        .then((cloud) => {
          if (active && Array.isArray(cloud) && cloud.length > 0) {
            setPasses(cloud);
          }
        })
        .catch(() => {});
    };

    const onGatePassEvent = () => refreshPassesFromCloud();
    const onForegroundAlert = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      const t = String(detail?.type || "").toUpperCase();
      if (t === "GATE_PASS_ESCALATION" || t === "SCHOOL_NOTICE") {
        refreshPassesFromCloud();
      }
    };
    window.addEventListener("nst-gate-pass-updated", onGatePassEvent);
    window.addEventListener("nst_foreground_notification", onForegroundAlert);

    return () => {
      active = false;
      window.removeEventListener("nst-gate-pass-updated", onGatePassEvent);
      window.removeEventListener("nst_foreground_notification", onForegroundAlert);
    };
  }, [school?.id, storageKey, mode]);

  const studentVisitorPasses = useMemo(() => {
    if (mode !== "PARENT_STUDENT" || !currentStudent?.id) return [];
    return gateVisitors
      .filter((v) => doesPassBelongToStudent(v, currentStudent))
      .sort((a, b) => resolveVisitorDateYmd(b).localeCompare(resolveVisitorDateYmd(a)));
  }, [gateVisitors, mode, currentStudent]);

  const studentVisitorPassesThisYear = useMemo(
    () =>
      studentVisitorPasses.filter((v) => {
        const yr = extractVisitYear(v);
        return yr === null ? true : yr === currentYear;
      }),
    [studentVisitorPasses, currentYear]
  );

  const studentLinkedProfiles = useMemo(() => {
    if (mode !== "PARENT_STUDENT" || !currentStudent?.id) return [];
    const referencedProfileIds = new Set(
      studentVisitorPasses.map((v) => v.visitorProfileId).filter(Boolean) as string[]
    );
    return visitorProfiles.filter(
      (p) =>
        (p.linkedStudents || []).some((ls) => ls.studentId === currentStudent.id) ||
        referencedProfileIds.has(p.id)
    );
  }, [visitorProfiles, studentVisitorPasses, mode, currentStudent?.id]);

  const handleParentToggleVisitorTrust = useCallback(
    (profileId: string, nextStatus: VisitorFaceProfile["trustStatus"]) => {
      const updated = visitorProfiles.map((p) =>
        p.id === profileId ? { ...p, trustStatus: nextStatus, updatedAt: new Date().toISOString() } : p
      );
      setVisitorProfiles(updated);
      try {
        localStorage.setItem(`visitor_face_profiles_${school?.id || "demo"}`, JSON.stringify(updated));
      } catch {}
      void syncSchoolSubcollection(school?.id, "visitor_face_profiles", updated);
      toast.success(
        nextStatus === "BLOCKED"
          ? "Visitor ko BLOCK kar diya gaya — Gate Guard ko turant laal alert dikhega."
          : "Visitor ko Trusted / Approved kar diya gaya."
      );
    },
    [visitorProfiles, school?.id]
  );

  const filteredStudentVisitorTimeline = useMemo(() => {
    const q = visitorLogSearch.trim().toLowerCase();
    if (!q) return studentVisitorPasses;
    return studentVisitorPasses.filter(
      (v) =>
        v.visitorName.toLowerCase().includes(q) ||
        String(v.relation || "").toLowerCase().includes(q) ||
        String(v.purpose || "").toLowerCase().includes(q) ||
        resolveVisitorDateYmd(v).includes(q)
    );
  }, [studentVisitorPasses, visitorLogSearch]);

  const savePasses = useCallback(
    (updated: DigitalGatePassRequest[]) => {
      setPasses(updated);
      try {
        localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch {}
      void syncSchoolSubcollection(school?.id, "gate_passes", updated);
      try {
        window.dispatchEvent(new CustomEvent("school-gate-passes-updated", { detail: { schoolId } }));
      } catch {}
      onUpdated?.();
    },
    [storageKey, school?.id, schoolId, onUpdated]
  );

  // Stop gate verification camera cleanly
  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {}
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  // Manage camera lifecycle & live ArcFace matching when Verify Modal is in FACE mode
  useEffect(() => {
    if (!verifyPassTarget || verifyMode !== "FACE") {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    let scanTimer: ReturnType<typeof setTimeout> | null = null;
    consecutiveHitsRef.current = 0;

    const startAndLoop = async () => {
      setCameraError(null);
      setLiveSimilarityPct(null);
      setFaceVerifiedMatch(null);
      setIsAiPreparing(true);
      setLiveScanStatus("AI Face Engine लोड हो रहा है...");

      // 1. Pre-warm neural models + ensure target photo descriptor is ready
      await Promise.all([loadFaceApiModels(), initArcFaceEngine().catch(() => false)]);
      if (cancelled) return;

      let targetVec: number[] | null =
        Array.isArray(verifyPassTarget.pickupFaceDescriptor) && verifyPassTarget.pickupFaceDescriptor.length === 512
          ? verifyPassTarget.pickupFaceDescriptor
          : null;

      if (!targetVec && verifyPassTarget.pickupPhotoUrl) {
        setLiveScanStatus("अपलोड फोटो से चेहरा विश्लेषण हो रहा है...");
        targetVec = await extractFaceVectorFromDataUrl(verifyPassTarget.pickupPhotoUrl);
        if (targetVec && !cancelled) {
          setPasses((prev) => {
            const updated = prev.map((p) =>
              p.id === verifyPassTarget.id ? { ...p, pickupFaceDescriptor: targetVec! } : p
            );
            try {
              localStorage.setItem(storageKey, JSON.stringify(updated));
            } catch {}
            void syncSchoolSubcollection(school?.id, "gate_passes", updated);
            return updated;
          });
        }
      }

      if (cancelled) return;
      targetDescriptorRef.current = targetVec;
      setIsAiPreparing(false);

      if (!targetVec) {
        setCameraError("अपलोड की गई फोटो में चेहरा स्पष्ट नहीं मिला। कृपया 'OTP Backup' से सत्यापित करें।");
        return;
      }

      // 2. Start webcam / mobile camera
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError("इस ब्राउज़र में कैमरा उपलब्ध नहीं है। कृपया OTP Backup का उपयोग करें।");
          return;
        }
        let mediaStream: MediaStream;
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: cameraFacing, width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false,
          });
        } catch {
          mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        if (cancelled) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = mediaStream;
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraActive(true);
        setLiveScanStatus("लेने आए व्यक्ति का चेहरा कैमरे के सामने रखें...");
      } catch (err: any) {
        setCameraError(
          err?.name === "NotAllowedError"
            ? "कैमरा अनुमति नहीं मिली। कृपया ब्राउज़र Permission दें या OTP Backup चुनें।"
            : "कैमरा चालू नहीं हो सका। कृपया OTP Backup का उपयोग करें।"
        );
        return;
      }

      // 3. Sequential live ArcFace 1:1 comparison loop
      const runScanStep = async () => {
        if (cancelled || !videoRef.current || !targetDescriptorRef.current) return;
        const vid = videoRef.current;
        if (vid.readyState >= 2 && vid.videoWidth > 0) {
          try {
            const det = await extractNeuralDescriptor(vid);
            if (cancelled) return;
            const liveVec = det?.arcfaceDescriptor || det?.descriptor;
            if (Array.isArray(liveVec) && liveVec.length === 512) {
              const cosSim = calculateArcFaceCosineSimilarity(liveVec, targetDescriptorRef.current);
              const eucDist = calculateArcFaceEuclideanDistance(liveVec, targetDescriptorRef.current);
              const pct = Math.max(0, Math.min(100, Math.round(cosSim * 100)));
              setLiveSimilarityPct(pct);

              if (cosSim >= ARCFACE_MATCH_THRESHOLD && eucDist <= ARCFACE_MAX_DISTANCE) {
                consecutiveHitsRef.current += 1;
                if (cosSim >= 0.58 || consecutiveHitsRef.current >= 2) {
                  setFaceVerifiedMatch({ similarityPercent: pct, cosSim });
                  setLiveScanStatus(`✅ चेहरा मैच हो गया! (${pct}% Match)`);
                  toast.success(`✅ AI Face Verified (${pct}% Match) — अब Hand Over करें!`);
                  return; // Stop scanning once confidently verified
                }
                setLiveScanStatus(`चेहरा मिल रहा है (${pct}%)... कृपया स्थिर रहें`);
              } else {
                consecutiveHitsRef.current = 0;
                setLiveScanStatus(`चेहरा मैच नहीं हुआ (${pct}%) — सही व्यक्ति या स्पष्ट रोशनी रखें`);
              }
            } else {
              consecutiveHitsRef.current = 0;
              setLiveScanStatus("कैमरे के फ्रेम में चेहरा स्पष्ट दिखाएं...");
            }
          } catch {}
        }
        if (!cancelled) {
          scanTimer = setTimeout(runScanStep, 450);
        }
      };

      scanTimer = setTimeout(runScanStep, 500);
    };

    void startAndLoop();

    return () => {
      cancelled = true;
      if (scanTimer) clearTimeout(scanTimer);
      stopCameraStream();
    };
  }, [verifyPassTarget?.id, verifyMode, cameraFacing, stopCameraStream]);

  const displayedPasses = useMemo(() => {
    return passes
      .filter((p) => {
        if (mode === "PARENT_STUDENT" && currentStudent?.id && p.studentId !== currentStudent.id) {
          return false;
        }
        if (filterStatus !== "ALL" && p.status !== filterStatus) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            p.studentName.toLowerCase().includes(q) ||
            p.className.toLowerCase().includes(q) ||
            p.passNumber.toLowerCase().includes(q) ||
            p.pickupPersonName.toLowerCase().includes(q) ||
            p.reasonText.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => String(b.appliedAt || "").localeCompare(String(a.appliedAt || "")));
  }, [passes, mode, currentStudent?.id, filterStatus, searchQuery]);

  const handlePickupPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("कृपया केवल फोटो (JPG/PNG) चुनें।");
      return;
    }

    setIsExtractingFace(true);
    setFacePhotoNote("NONE");
    setPickupFaceDescriptor(null);

    try {
      const compressedDataUrl = await compressPickupImage(file);
      setPickupPhotoUrl(compressedDataUrl);

      const vec = await extractFaceVectorFromDataUrl(compressedDataUrl);
      if (vec) {
        setPickupFaceDescriptor(vec);
        setFacePhotoNote("READY");
        toast.success("✓ AI Face स्कैन सफल! गेट पर लाइव कैमरा इस चेहरे को पहचान लेगा।");
      } else {
        setFacePhotoNote("NO_FACE");
        toast.info("फोटो सेव हो गई। यदि AI चेहरा साफ न पढ़ पाए तो फ्री 4-अंकीय OTP काम करेगा।");
      }
    } catch (err: any) {
      toast.error(err?.message || "फोटो प्रोसेस नहीं हो सकी।");
    } finally {
      setIsExtractingFace(false);
    }
  };

  const handleSubmitRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickupPersonName.trim() || !pickupPersonPhone.trim() || !reasonText.trim()) {
      toast.error("कृपया लेने आने वाले व्यक्ति का नाम, मोबाइल और कारण लिखें।");
      return;
    }

    const passNo = `GP-${Math.floor(1000 + Math.random() * 9000)}`;
    const newReq: DigitalGatePassRequest = {
      id: `gp_${Date.now()}`,
      passNumber: passNo,
      schoolId,
      studentId: currentStudent?.id || "STU-PARENT",
      studentName: currentStudent?.name || "Student",
      className: currentStudent?.className || "Class",
      rollNo: currentStudent?.rollNo || "",
      parentMobile:
        currentStudent?.phone ||
        (currentStudent as any)?.parentPhone ||
        (currentStudent as any)?.mobile ||
        pickupPersonPhone.trim(),
      reasonCategory,
      reasonText: reasonText.trim(),
      pickupPersonName: pickupPersonName.trim(),
      pickupPersonPhone: pickupPersonPhone.trim(),
      pickupRelation,
      ...(pickupPhotoUrl ? { pickupPhotoUrl } : {}),
      ...(pickupFaceDescriptor ? { pickupFaceDescriptor } : {}),
      requestedDate,
      requestedTime,
      status: "PENDING",
      appliedAt: new Date().toISOString(),
    };

    savePasses([newReq, ...passes]);
    setShowRequestModal(false);
    setReasonText("");
    setPickupPhotoUrl("");
    setPickupFaceDescriptor(null);
    setFacePhotoNote("NONE");
    toast.success(
      `Gate Pass अनुरोध (${passNo}) भेज दिया गया है! स्वीकृत होते ही ऐप में फ्री 4-अंकीय OTP${
        pickupFaceDescriptor ? " + Face AI" : ""
      } सक्रिय हो जाएगा।`
    );

    if (school?.id) {
      void sendSchoolPushNotification({
        schoolId: school.id,
        schoolBroadcast: true,
        title: `🪪 Early Gate Pass Request: ${newReq.studentName}`,
        body: `${newReq.className} • Pickup by ${newReq.pickupPersonName} (${newReq.requestedTime})`,
        type: "SCHOOL_NOTICE",
        extraData: { schoolTab: "gate_pass_desk" },
      }).catch(() => {});
    }
  };

  const handleApprovePass = async (pass: DigitalGatePassRequest) => {
    let otp = String(Math.floor(1000 + Math.random() * 9000));
    if (school?.id && pass.source === "NSTA_GATE_QR") {
      try {
        const res = await authFetch("/api/gate-pass/respond", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            schoolId: school.id,
            passId: pass.id,
            callId: pass.parentCallId,
            decision: "APPROVED",
            actorName,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json?.otpCode) {
          otp = String(json.otpCode);
        }
      } catch {}
    }
    const updated = passes.map((p) =>
      p.id === pass.id
        ? {
            ...p,
            status: "APPROVED" as const,
            otpCode: otp,
            approvedBy: actorName,
            approvedAt: new Date().toISOString(),
            parentCallStatus: "PARENT_APPROVED" as const,
          }
        : p
    );
    savePasses(updated);
    toast.success(`Gate Pass स्वीकृत! फ्री OTP कोड ${otp} अभिभावक व गेट स्क्रीन पर भेज दिया गया है।`);

    if (school?.id && pass.source !== "NSTA_GATE_QR") {
      void sendSchoolPushNotification({
        schoolId: school.id,
        studentIds: [pass.studentId],
        title: `✅ Gate Pass Approved · OTP: ${otp}`,
        body: `${pass.studentName} का Early Pickup पास मंजूर हो गया है। गेट पर Face Match या OTP ${otp} दिखाएं।`,
        type: "SCHOOL_NOTICE",
        urgent: true,
        extraData: { schoolTab: "gate_pass" },
      }).catch(() => {});
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectPassTarget) return;
    const reason = rejectNote.trim() || "School Admin/Teacher द्वारा अस्वीकृत";
    if (school?.id && rejectPassTarget.source === "NSTA_GATE_QR") {
      try {
        await authFetch("/api/gate-pass/respond", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            schoolId: school.id,
            passId: rejectPassTarget.id,
            callId: rejectPassTarget.parentCallId,
            decision: "REJECTED",
            rejectedReason: reason,
            actorName,
          }),
        });
      } catch {}
    }
    const updated = passes.map((p) =>
      p.id === rejectPassTarget.id
        ? {
            ...p,
            status: "REJECTED" as const,
            approvedBy: actorName,
            approvedAt: new Date().toISOString(),
            rejectedReason: reason,
          }
        : p
    );
    savePasses(updated);
    setRejectPassTarget(null);
    setRejectNote("");
    toast.info("Gate Pass अनुरोध अस्वीकृत कर दिया गया।");
  };

  const openVerifyModal = (pass: DigitalGatePassRequest) => {
    setVerifyPassTarget(pass);
    setOtpInput("");
    setFaceVerifiedMatch(null);
    setLiveSimilarityPct(null);
    setCameraError(null);
    setVerifyMode(pass.pickupPhotoUrl ? "FACE" : "OTP");
  };

  const closeVerifyModal = () => {
    stopCameraStream();
    setVerifyPassTarget(null);
    setOtpInput("");
    setFaceVerifiedMatch(null);
  };

  const completeHandover = (
    pass: DigitalGatePassRequest,
    method: "FACE_AI" | "OTP" | "FACE_AND_OTP",
    matchScore?: number
  ) => {
    const updated = passes.map((p) =>
      p.id === pass.id
        ? {
            ...p,
            status: "HANDED_OVER" as const,
            verificationMethod: method,
            ...(typeof matchScore === "number" ? { faceMatchScore: matchScore } : {}),
            handedOverAt: new Date().toISOString(),
            handedOverBy: actorName,
          }
        : p
    );
    savePasses(updated);
    closeVerifyModal();
    const label =
      method === "FACE_AND_OTP"
        ? `AI Face (${matchScore}%) + OTP Verified`
        : method === "FACE_AI"
        ? `AI Face Verified (${matchScore}%)`
        : "OTP Verified";
    toast.success(`✅ ${label}! ${pass.studentName} को सुरक्षित सुपुर्द दर्ज किया गया।`);
  };

  const handleVerifyOtpAndHandover = (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyPassTarget) return;
    const cleaned = otpInput.trim();
    if (cleaned !== String(verifyPassTarget.otpCode || "").trim()) {
      toast.error("गलत 4-अंकीय OTP! कृपया अभिभावक के ऐप में दिख रहा सही OTP दर्ज करें।");
      return;
    }
    if (faceVerifiedMatch) {
      completeHandover(verifyPassTarget, "FACE_AND_OTP", faceVerifiedMatch.similarityPercent);
    } else {
      completeHandover(verifyPassTarget, "OTP");
    }
  };

  const pendingCount = passes.filter((p) => p.status === "PENDING").length;
  const approvedCount = passes.filter((p) => p.status === "APPROVED").length;

  return (
    <div className="space-y-4">
      {/* Top Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-white flex items-center gap-2 flex-wrap">
              <span>डिजिटल गेट पास · AI फेस मैच + फ्री OTP</span>
              {mode === "TEACHER_ADMIN" && pendingCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  {pendingCount} Pending
                </span>
              )}
              {mode === "TEACHER_ADMIN" && approvedCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  {approvedCount} Ready at Gate
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {mode === "PARENT_STUDENT"
                ? "लेने आने वाले की फोटो अपलोड करें — गेट पर लाइव AI Face Match होगा और ऐप में 100% फ्री 4-अंकीय OTP भी बैकअप रहेगा"
                : "अभिभावक के Early Pickup पास को Approve करें और गेट पर लाइव AI Face Match या 4-अंकीय OTP से सत्यापित करें"}
            </p>
          </div>
        </div>

        {mode === "PARENT_STUDENT" && parentViewTab === "VISITOR_LOG" ? (
          <div className="text-xs text-slate-400 tabular-nums shrink-0">
            <span>{currentYear} Total Visits: </span>
            <strong className="text-emerald-300">{studentVisitorPassesThisYear.length}</strong>
          </div>
        ) : mode === "PARENT_STUDENT" ? (
          <button
            type="button"
            onClick={() => setShowRequestModal(true)}
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs shadow-lg shadow-amber-600/20 flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>नया गेट पास मांगें</span>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setShowQrCardModal(true)}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center gap-1.5 shadow cursor-pointer shrink-0"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Permanent Gate QR Card</span>
            </button>
            <div className="relative flex-1 sm:w-44">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="छात्र या पास खोजें..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none"
              />
            </div>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200 font-semibold focus:outline-none"
            >
              <option value="ALL">सभी ({passes.length})</option>
              <option value="PENDING">लंबित ({pendingCount})</option>
              <option value="APPROVED">Gate Ready ({approvedCount})</option>
              <option value="HANDED_OVER">सुपुर्द (Handed Over)</option>
              <option value="REJECTED">अस्वीकृत (Rejected)</option>
            </select>
          </div>
        )}
      </div>

      {/* Parent App Segmented Switcher: Early Gate Pass vs Visitor History */}
      {mode === "PARENT_STUDENT" && (
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800 w-full sm:w-fit">
          <button
            type="button"
            onClick={() => setParentViewTab("EARLY_PASS")}
            className={`flex-1 sm:flex-initial px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 ${
              parentViewTab === "EARLY_PASS"
                ? "bg-amber-600 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Early Gate Pass</span>
          </button>
          <button
            type="button"
            onClick={() => setParentViewTab("VISITOR_LOG")}
            className={`flex-1 sm:flex-initial px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 tabular-nums ${
              parentViewTab === "VISITOR_LOG"
                ? "bg-emerald-600 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Visitor History ({studentVisitorPassesThisYear.length})</span>
          </button>
        </div>
      )}

      {/* Parent Visitor History & Trust Log */}
      {mode === "PARENT_STUDENT" && parentViewTab === "VISITOR_LOG" ? (
        <div className="space-y-4">
          {/* Summary Strip */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[11px] text-slate-400 block">Visits in {currentYear}</span>
              <span className="text-xl font-bold text-white tabular-nums mt-0.5 block">
                {studentVisitorPassesThisYear.length}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[11px] text-slate-400 block">Known Faces</span>
              <span className="text-xl font-bold text-emerald-400 tabular-nums mt-0.5 block">
                {studentLinkedProfiles.length}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[11px] text-slate-400 block">Latest Visit</span>
              <span className="text-sm font-bold text-sky-300 tabular-nums mt-1 block truncate">
                {studentVisitorPasses[0] ? resolveVisitorDateYmd(studentVisitorPasses[0]) : "--"}
              </span>
            </div>
          </div>

          {/* Yearly Visitor Breakdown & Trust Controls */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <div>
              <h4 className="text-sm font-bold text-white">
                साल {currentYear} में कौन कितनी बार मिलने आया (Registered Visitors)
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                स्कूल गेट पर स्कैन हुए सभी चेहरे — अगर कोई अनजान दिखे तो यहीं से Block कर सकते हैं
              </p>
            </div>

            {studentLinkedProfiles.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">
                अभी तक इस छात्र के लिए कोई Face-Verified विज़िटर प्रोफ़ाइल दर्ज नहीं हुई है।
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {studentLinkedProfiles.map((prof) => {
                  const stats = computeVisitorStats(
                    prof,
                    studentVisitorPasses,
                    currentYear,
                    currentStudent?.id
                  );
                  const isBlocked = prof.trustStatus === "BLOCKED";
                  return (
                    <div
                      key={prof.id}
                      className={`p-3.5 rounded-xl bg-slate-950 border flex items-center justify-between gap-3 ${
                        isBlocked ? "border-rose-500/50" : "border-slate-800"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {prof.photoUrl ? (
                          <img
                            src={prof.photoUrl}
                            alt={prof.visitorName}
                            className="w-12 h-12 rounded-lg object-cover border border-slate-700 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                            <User className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-bold text-white truncate">{prof.visitorName}</p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {prof.relation || prof.visitorType}
                            {prof.phone ? ` · ${prof.phone}` : ""}
                          </p>
                          <p
                            className={`text-xs font-semibold tabular-nums ${
                              isBlocked
                                ? "text-rose-400"
                                : stats.yearlyVisits >= 10
                                ? "text-emerald-400"
                                : "text-sky-300"
                            }`}
                          >
                            {isBlocked
                              ? "Blocked by Parent / Admin"
                              : `${stats.yearlyVisits} visits in ${currentYear}`}
                            {stats.lastVisitDateYmd ? ` · Last: ${stats.lastVisitDateYmd}` : ""}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleParentToggleVisitorTrust(prof.id, isBlocked ? "APPROVED" : "BLOCKED")
                        }
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                          isBlocked
                            ? "bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30"
                            : "bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30"
                        }`}
                      >
                        {isBlocked ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Allow</span>
                          </>
                        ) : (
                          <>
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Block</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Date-Wise Meeting Timeline */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-white">किस दिन कौन मिलने आया (Date-Wise Log)</h4>
              <div className="relative sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={visitorLogSearch}
                  onChange={(e) => setVisitorLogSearch(e.target.value)}
                  placeholder="नाम या तारीख खोजें..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none"
                />
              </div>
            </div>

            {filteredStudentVisitorTimeline.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 space-y-1">
                <p className="font-semibold text-slate-300">अभी कोई गेट विज़िट लॉग उपलब्ध नहीं है।</p>
                <p>जब भी स्कूल गेट पर कोई छात्र से मिलने आएगा, तो फोटो और समय के साथ यहाँ दिखेगा।</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800">
                {filteredStudentVisitorTimeline.map((v) => (
                  <div key={v.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {v.visitorPhotoUrl ? (
                        <img
                          src={v.visitorPhotoUrl}
                          alt={v.visitorName}
                          className="w-11 h-11 rounded-lg object-cover border border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                          <User className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0 space-y-0.5 text-xs">
                        <p className="font-bold text-white truncate">
                          {v.visitorName}
                          {v.relation ? ` · ${v.relation}` : ""}
                        </p>
                        <p className="text-slate-300">{v.purpose}</p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          <span>{v.inTime}</span>
                          {v.outTime && (
                            <>
                              <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                              <span>Out: {v.outTime}</span>
                            </>
                          )}
                          <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                          <span>{v.faceVerified ? "Face AI Verified" : "Gate Manual Entry"}</span>
                          {v.visitCountAtCheckIn && (
                            <>
                              <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                              <span className="text-emerald-300 font-semibold">
                                Visit #{v.visitCountAtCheckIn}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                      {v.passNumber}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
      <>
      {/* Gate Passes List */}
      <div className="space-y-3">
        {displayedPasses.length === 0 ? (
          <div className="p-10 text-center rounded-2xl bg-slate-900/60 border border-slate-800 text-slate-400 text-xs space-y-2">
            <ShieldCheck className="w-8 h-8 mx-auto text-slate-500" />
            <p className="font-bold text-slate-300">अभी कोई डिजिटल गेट पास रिकॉर्ड नहीं है।</p>
            {mode === "PARENT_STUDENT" && (
              <p className="text-[11px] text-slate-500">
                यदि बच्चे को जल्दी स्कूल से ले जाना हो तो ऊपर "नया गेट पास मांगें" बटन दबाएँ।
              </p>
            )}
          </div>
        ) : (
          displayedPasses.map((pass) => (
            <div
              key={pass.id}
              className={`p-4 rounded-2xl border transition space-y-3 ${
                pass.status === "APPROVED"
                  ? "bg-emerald-950/20 border-emerald-500/45"
                  : pass.status === "PENDING"
                  ? "bg-amber-950/20 border-amber-500/40"
                  : pass.status === "HANDED_OVER"
                  ? "bg-slate-900/90 border-sky-500/35"
                  : "bg-slate-900/90 border-rose-500/35"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  {pass.pickupPhotoUrl ? (
                    <button
                      type="button"
                      onClick={() => setPreviewPhotoPass(pass)}
                      title="फोटो बड़ा देखें"
                      className="relative shrink-0 group cursor-pointer"
                    >
                      <img
                        src={pass.pickupPhotoUrl}
                        alt={pass.pickupPersonName}
                        className="w-14 h-14 rounded-xl object-cover border-2 border-indigo-500/50 group-hover:border-indigo-400 transition"
                      />
                      {pass.pickupFaceDescriptor?.length === 512 && (
                        <span className="absolute -bottom-1.5 -right-1.5 px-1.5 py-0.5 rounded-md bg-emerald-600 text-[9px] font-black text-white shadow flex items-center gap-0.5">
                          <ScanFace className="w-2.5 h-2.5" />
                          <span>AI</span>
                        </span>
                      )}
                    </button>
                  ) : null}

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 text-amber-300 font-mono text-[10px] font-black">
                        {pass.passNumber}
                      </span>
                      <span className="font-black text-sm text-white">{pass.studentName}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        {pass.className} {pass.rollNo ? `• Roll #${pass.rollNo}` : ""}
                      </span>
                      <span className="text-[11px] font-semibold text-indigo-300">
                        {REASON_CATEGORY_LABELS[pass.reasonCategory] || pass.reasonCategory}
                      </span>
                    </div>

                    <p className="text-xs text-slate-200">{pass.reasonText}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5 text-sky-400" />
                        लेने आएंगे: <strong className="text-slate-200">{pass.pickupPersonName}</strong> ({pass.pickupRelation})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-emerald-400" />
                        {pass.pickupPersonPhone}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-amber-400" />
                        {pass.requestedDate} · {pass.requestedTime}
                      </span>
                    </div>

                    {mode === "TEACHER_ADMIN" &&
                      pass.status === "PENDING" &&
                      (pass.parentCallStatus === "ESCALATED" || pass.parentCallStatus === "NO_ANSWER") && (
                        <div className="mt-2 p-2.5 rounded-xl bg-orange-950/50 border border-orange-500/45 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-orange-200 inline-flex items-center gap-1.5">
                            <ShieldAlert className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                            <span>Parent ne NSTA call nahi uthaya — Offline Call karke verify karein</span>
                          </span>
                          {pass.parentMobile && (
                            <a
                              href={`tel:${String(pass.parentMobile).replace(/[^0-9+]/g, "")}`}
                              className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-black inline-flex items-center gap-1 shadow"
                            >
                              <Phone className="w-3 h-3" />
                              <span>Call Parent: {pass.parentMobile}</span>
                            </a>
                          )}
                        </div>
                      )}
                  </div>
                </div>

                {/* Status Badge & Teacher/Admin Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {pass.status === "PENDING" ? (
                    mode === "TEACHER_ADMIN" ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleApprovePass(pass)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 shadow cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve &amp; OTP दें</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectPassTarget(pass);
                            setRejectNote("");
                          }}
                          className="px-3 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>अस्वीकार</span>
                        </button>
                      </>
                    ) : (
                      <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Approval प्रतीक्षारत</span>
                      </span>
                    )
                  ) : pass.status === "APPROVED" ? (
                    mode === "TEACHER_ADMIN" ? (
                      <button
                        type="button"
                        onClick={() => openVerifyModal(pass)}
                        className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs flex items-center gap-1.5 shadow cursor-pointer"
                      >
                        {pass.pickupPhotoUrl ? <ScanFace className="w-4 h-4" /> : <KeyRound className="w-3.5 h-3.5" />}
                        <span>{pass.pickupPhotoUrl ? "Face AI / OTP Verify" : "OTP Verify & Hand Over"}</span>
                      </button>
                    ) : (
                      <span className="px-3 py-1.5 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{pass.pickupPhotoUrl ? "Approved · Face AI + OTP Ready" : "Approved · OTP Ready"}</span>
                      </span>
                    )
                  ) : pass.status === "HANDED_OVER" ? (
                    <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-500/35 flex items-center gap-1.5">
                      <BadgeCheck className="w-3.5 h-3.5" />
                      <span>सुपुर्द (Handed Over)</span>
                    </span>
                  ) : (
                    <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/35 flex items-center gap-1.5">
                      <XCircle className="w-3.5 h-3.5" />
                      <span>अस्वीकृत (Rejected)</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Parent Big 4-Digit Free OTP + Face AI Card when APPROVED */}
              {pass.status === "APPROVED" && pass.otpCode && (
                <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-black text-emerald-200 flex items-center gap-1.5 flex-wrap">
                      <KeyRound className="w-4 h-4 text-emerald-400" />
                      <span>
                        {mode === "PARENT_STUDENT"
                          ? "फ्री ऐप सुरक्षा OTP (Gmail/SMS नहीं)"
                          : `जारी OTP (अभिभावक ऐप में): ${pass.otpCode}`}
                      </span>
                      {pass.pickupPhotoUrl && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-500/25 border border-indigo-400/40 text-indigo-200 text-[10px] font-bold inline-flex items-center gap-1">
                          <ScanFace className="w-3 h-3" />
                          <span>Face Match Ready</span>
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-emerald-300/80">
                      {mode === "PARENT_STUDENT"
                        ? pass.pickupPhotoUrl
                          ? `गेट पर कैमरा से Face Match कराएं या यह फ्री OTP बताएं। Approved by: ${pass.approvedBy || "School Staff"}`
                          : `यह फ्री OTP स्कूल गेट / शिक्षक को बताएं। Approved by: ${pass.approvedBy || "School Staff"}`
                        : `Approved by ${pass.approvedBy || "School Staff"} • गेट पर AI Face Match या 4-अंकीय OTP से Verify करें`}
                    </p>
                  </div>
                  {mode === "PARENT_STUDENT" && (
                    <div className="px-4 py-2 rounded-xl bg-slate-950 border border-emerald-400/50 text-center shrink-0">
                      <span className="text-[9px] uppercase tracking-widest text-emerald-400 block font-bold">
                        Free App OTP
                      </span>
                      <span className="text-2xl font-black tracking-[0.28em] text-white font-mono">
                        {pass.otpCode}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {pass.status === "HANDED_OVER" && pass.handedOverAt && (
                <div className="text-[11px] text-sky-300 font-semibold flex flex-wrap items-center gap-2">
                  <span>
                    ✓{" "}
                    {new Date(pass.handedOverAt).toLocaleString("en-IN", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    को {pass.pickupPersonName} को सुरक्षित सुपुर्द किया गया ({pass.handedOverBy || "Staff"})
                  </span>
                  {pass.verificationMethod && (
                    <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-[10px] font-black text-sky-200">
                      {pass.verificationMethod === "FACE_AND_OTP"
                        ? `AI Face (${pass.faceMatchScore || "--"}%) + OTP`
                        : pass.verificationMethod === "FACE_AI"
                        ? `AI Face Verified (${pass.faceMatchScore || "--"}%)`
                        : "OTP Verified"}
                    </span>
                  )}
                </div>
              )}

              {pass.status === "REJECTED" && pass.rejectedReason && (
                <div className="text-[11px] text-rose-300 font-semibold">कारण: {pass.rejectedReason}</div>
              )}
            </div>
          ))
        )}
      </div>
      </>
      )}

      {/* Parent Request Gate Pass Modal */}
      {showRequestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl p-5 sm:p-6 w-full max-w-md shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-amber-400" />
                <span>डिजिटल गेट पास अनुरोध</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                className="text-slate-400 hover:text-white font-bold text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitRequest} className="space-y-3 text-xs">
              {/* Pickup Person Photo Upload for AI Face Verification */}
              <div className="p-3 rounded-2xl bg-indigo-950/35 border border-indigo-500/35 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-indigo-200 flex items-center gap-1.5">
                    <ScanFace className="w-4 h-4 text-indigo-400" />
                    <span>लेने आने वाले की फोटो (AI Face Match)</span>
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold">
                    + Free OTP बैकअप
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  {pickupPhotoUrl ? (
                    <div className="relative shrink-0">
                      <img
                        src={pickupPhotoUrl}
                        alt="Pickup Preview"
                        className="w-16 h-16 rounded-xl object-cover border-2 border-indigo-400"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setPickupPhotoUrl("");
                          setPickupFaceDescriptor(null);
                          setFacePhotoNote("NONE");
                        }}
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center cursor-pointer"
                        title="फोटो हटाएं"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-slate-950 border border-dashed border-slate-600 flex items-center justify-center text-slate-500 shrink-0">
                      <ScanFace className="w-7 h-7" />
                    </div>
                  )}

                  <div className="flex-1 space-y-1.5">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => cameraCaptureInputRef.current?.click()}
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>कैमरा से फोटो लें</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>गैलरी से चुनें</span>
                      </button>
                    </div>

                    {isExtractingFace ? (
                      <p className="text-[10px] text-amber-300 flex items-center gap-1 font-semibold">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>AI चेहरा स्कैन कर रहा है...</span>
                      </p>
                    ) : facePhotoNote === "READY" ? (
                      <p className="text-[10px] text-emerald-300 font-bold">
                        ✓ AI चेहरा सेट! गेट पर कैमरा देखते ही पहचान हो जाएगी।
                      </p>
                    ) : facePhotoNote === "NO_FACE" ? (
                      <p className="text-[10px] text-amber-300">
                        फोटो सेव है। चेहरा कम स्पष्ट है — गेट पर OTP से भी Verify होगा।
                      </p>
                    ) : (
                      <p className="text-[10px] text-slate-400">
                        सीधा चेहरा दिखने वाली साफ फोटो अपलोड करें (वैकल्पिक — OTP हमेशा साथ रहेगा)।
                      </p>
                    )}
                  </div>
                </div>

                <input
                  ref={cameraCaptureInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  onChange={handlePickupPhotoChange}
                  className="hidden"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePickupPhotoChange}
                  className="hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">जल्दी ले जाने का कारण *</label>
                <select
                  value={reasonCategory}
                  onChange={(e) => setReasonCategory(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  {Object.entries(REASON_CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">तारीख *</label>
                  <input
                    type="date"
                    required
                    value={requestedDate}
                    onChange={(e) => setRequestedDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">लेने का समय *</label>
                  <input
                    type="time"
                    required
                    value={requestedTime}
                    onChange={(e) => setRequestedTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">बच्चे को लेने कौन आ रहे हैं? *</label>
                <input
                  type="text"
                  required
                  value={pickupPersonName}
                  onChange={(e) => setPickupPersonName(e.target.value)}
                  placeholder="पूरा नाम लिखें (जैसे: Rajesh Kumar)"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">रिश्ता (Relation) *</label>
                  <select
                    value={pickupRelation}
                    onChange={(e) => setPickupRelation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                  >
                    {RELATION_OPTIONS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">मोबाइल नंबर *</label>
                  <input
                    type="tel"
                    required
                    value={pickupPersonPhone}
                    onChange={(e) => setPickupPersonPhone(e.target.value)}
                    placeholder="10-अंकीय नंबर"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">विस्तृत विवरण *</label>
                <textarea
                  rows={2}
                  required
                  value={reasonText}
                  onChange={(e) => setReasonText(e.target.value)}
                  placeholder="कृपया कारण संक्षेप में लिखें..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white resize-none"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRequestModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  disabled={isExtractingFace}
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white font-black shadow-lg flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>अनुरोध भेजें</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Teacher/Admin Hybrid Gate Verification Modal (AI Face Match + Free 4-Digit OTP Backup) */}
      {verifyPassTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl p-5 sm:p-6 w-full max-w-md shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-800">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <span>गेट सुरक्षा सत्यापन (Gate Verify)</span>
              </h3>
              <button
                type="button"
                onClick={closeVerifyModal}
                className="text-slate-400 hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Pickup Person & Student Summary */}
            <div className="p-3 rounded-2xl bg-slate-950/90 border border-slate-800 flex items-center gap-3">
              {verifyPassTarget.pickupPhotoUrl ? (
                <img
                  src={verifyPassTarget.pickupPhotoUrl}
                  alt={verifyPassTarget.pickupPersonName}
                  className="w-16 h-16 rounded-xl object-cover border-2 border-indigo-500/60 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-500 shrink-0">
                  <UserCheck className="w-7 h-7" />
                </div>
              )}
              <div className="min-w-0 text-xs space-y-0.5">
                <p className="font-black text-white truncate">
                  {verifyPassTarget.pickupPersonName}{" "}
                  <span className="text-indigo-300 font-semibold">({verifyPassTarget.pickupRelation})</span>
                </p>
                <p className="text-slate-400">
                  छात्र: <strong className="text-slate-200">{verifyPassTarget.studentName}</strong> ({verifyPassTarget.className})
                </p>
                <p className="text-[11px] text-slate-400">मोबाइल: {verifyPassTarget.pickupPersonPhone}</p>
              </div>
            </div>

            {/* Verification Mode Switcher */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => setVerifyMode("FACE")}
                disabled={!verifyPassTarget.pickupPhotoUrl}
                className={`py-2 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  verifyMode === "FACE"
                    ? "bg-indigo-600 text-white shadow"
                    : "text-slate-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
                }`}
              >
                <ScanFace className="w-4 h-4" />
                <span>AI Face Match</span>
              </button>
              <button
                type="button"
                onClick={() => setVerifyMode("OTP")}
                className={`py-2 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  verifyMode === "OTP" ? "bg-emerald-600 text-white shadow" : "text-slate-400 hover:text-white"
                }`}
              >
                <KeyRound className="w-4 h-4" />
                <span>फ्री OTP Backup</span>
              </button>
            </div>

            {verifyMode === "FACE" ? (
              <div className="space-y-3">
                <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-black border border-slate-700 flex items-center justify-center">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className={`w-full h-full object-cover ${cameraFacing === "user" ? "scale-x-[-1]" : ""}`}
                  />

                  {/* Scan Frame Overlay */}
                  {cameraActive && !cameraError && (
                    <div
                      className={`pointer-events-none absolute inset-6 rounded-2xl border-2 transition-colors ${
                        faceVerifiedMatch
                          ? "border-emerald-400 shadow-[0_0_25px_rgba(16,185,129,0.45)]"
                          : "border-indigo-400/70"
                      }`}
                    />
                  )}

                  {/* Camera flip button */}
                  <button
                    type="button"
                    onClick={() => setCameraFacing((prev) => (prev === "user" ? "environment" : "user"))}
                    className="absolute top-2.5 right-2.5 px-2.5 py-1.5 rounded-lg bg-black/70 hover:bg-black/90 text-white text-[10px] font-bold flex items-center gap-1 border border-white/15 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{cameraFacing === "user" ? "Back Cam" : "Front Cam"}</span>
                  </button>

                  {/* Similarity meter badge */}
                  {liveSimilarityPct !== null && !cameraError && (
                    <div
                      className={`absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-lg text-[11px] font-black border backdrop-blur-xs ${
                        faceVerifiedMatch
                          ? "bg-emerald-600/90 text-white border-emerald-300"
                          : liveSimilarityPct >= 45
                          ? "bg-amber-600/90 text-white border-amber-300"
                          : "bg-slate-900/85 text-slate-200 border-slate-600"
                      }`}
                    >
                      Face Match: {liveSimilarityPct}%
                    </div>
                  )}

                  {(isAiPreparing || cameraError) && (
                    <div className="absolute inset-0 bg-slate-950/85 flex flex-col items-center justify-center p-4 text-center space-y-2">
                      {cameraError ? (
                        <>
                          <AlertTriangle className="w-8 h-8 text-amber-400" />
                          <p className="text-xs text-amber-200 font-semibold">{cameraError}</p>
                          <button
                            type="button"
                            onClick={() => setVerifyMode("OTP")}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer"
                          >
                            OTP Backup खोलें
                          </button>
                        </>
                      ) : (
                        <>
                          <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
                          <p className="text-xs text-slate-200 font-semibold">{liveScanStatus}</p>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {!cameraError && (
                  <p
                    className={`text-xs text-center font-bold px-3 py-2 rounded-xl border ${
                      faceVerifiedMatch
                        ? "bg-emerald-950/60 border-emerald-500/50 text-emerald-300"
                        : "bg-slate-950 border-slate-800 text-slate-300"
                    }`}
                  >
                    {liveScanStatus}
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={closeVerifyModal}
                    className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    रद्द करें
                  </button>
                  {faceVerifiedMatch ? (
                    <button
                      type="button"
                      onClick={() =>
                        completeHandover(verifyPassTarget, "FACE_AI", faceVerifiedMatch.similarityPercent)
                      }
                      className="flex-[1.5] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-lg flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Face Verified · Hand Over करें</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setVerifyMode("OTP")}
                      className="flex-[1.4] py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>OTP से Verify करें</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleVerifyOtpAndHandover} className="space-y-3">
                {!verifyPassTarget.pickupPhotoUrl && (
                  <p className="text-[11px] text-amber-300 bg-amber-950/40 border border-amber-500/30 rounded-xl p-2.5">
                    इस पास में पिकअप फोटो नहीं जुड़ी है — कृपया अभिभावक के ऐप में दिख रहा 4-अंकीय फ्री OTP दर्ज करें।
                  </p>
                )}
                <p className="text-xs text-slate-300">
                  <strong>{verifyPassTarget.studentName}</strong> को{" "}
                  <strong>{verifyPassTarget.pickupPersonName}</strong> के साथ भेजने से पहले 4-अंकीय OTP दर्ज करें:
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  autoFocus
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="4-अंकीय OTP लिखें"
                  className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-center text-2xl font-black tracking-[0.4em] text-white font-mono focus:outline-none focus:border-emerald-400"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={closeVerifyModal}
                    className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    रद्द करें
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer"
                  >
                    Verify &amp; Hand Over
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Enlarged Photo Preview Modal */}
      {previewPhotoPass?.pickupPhotoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs"
          onClick={() => setPreviewPhotoPass(null)}
        >
          <div
            className="bg-slate-900 border border-slate-700 rounded-3xl p-4 max-w-sm w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-black text-white">{previewPhotoPass.pickupPersonName}</p>
              <button
                type="button"
                onClick={() => setPreviewPhotoPass(null)}
                className="text-slate-400 hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <img
              src={previewPhotoPass.pickupPhotoUrl}
              alt={previewPhotoPass.pickupPersonName}
              className="w-full rounded-2xl object-cover border border-slate-700 max-h-80"
            />
            <p className="text-xs text-slate-300 text-center">
              {previewPhotoPass.pickupRelation} • {previewPhotoPass.pickupPersonPhone}
            </p>
          </div>
        </div>
      )}

      {/* Teacher/Admin Reject Modal */}
      {rejectPassTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-4">
            <h3 className="text-base font-black text-white">अनुरोध अस्वीकार करें</h3>
            <form onSubmit={handleConfirmReject} className="space-y-3 text-xs">
              <textarea
                rows={3}
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="अस्वीकार करने का कारण लिखें (वैकल्पिक)..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setRejectPassTarget(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
                >
                  वापस
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black cursor-pointer"
                >
                  Confirm Reject
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable / Shareable Gate Pass QR Card Modal (School Gate Standee) */}
      {showQrCardModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          onClick={() => setShowQrCardModal(false)}
        >
          <div
            className="bg-slate-900 border border-emerald-500/40 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
                  NSTA Messenger · Permanent School Gate QR
                </p>
                <h3 className="text-base font-black text-white">Permanent Gate Pass QR Card</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowQrCardModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-white text-slate-950 p-5 text-center space-y-3 border-4 border-emerald-600 shadow-lg">
              <p className="text-xs font-black uppercase tracking-wider text-emerald-700">
                {school?.name || "School Gate Pass Desk"}
              </p>
              <div className="inline-block px-2.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-wider">
                Permanent School QR · Lifetime Valid
              </div>
              <h4 className="text-lg font-black text-slate-900 leading-tight">
                SCAN FOR DIGITAL GATE PASS
              </h4>
              <div className="inline-block p-3 rounded-2xl bg-white border-2 border-slate-200">
                <QRCode value={gatePassQrUrl} size={184} />
              </div>
              <p className="text-xs font-bold text-slate-700">
                स्कैन करें → छात्र का नाम, कक्षा व पिता का नाम भरें → लाइव फोटो खींचें
              </p>
              <p className="text-[11px] font-semibold text-emerald-700">
                फोटो के साथ सीधे माता-पिता को NSTA Call जाएगी!
              </p>
              <p className="text-[10px] font-semibold text-slate-500 pt-1 border-t border-slate-200">
                यह एक ही परमानेंट स्कूल QR है — रोज़ नया QR बनाने की ज़रूरत नहीं।
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  try {
                    void navigator.clipboard.writeText(gatePassQrUrl);
                    toast.success("Gate Pass QR link copy ho gaya!");
                  } catch {
                    toast.info(gatePassQrUrl);
                  }
                }}
                className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-4 h-4 text-sky-400" />
                <span>Copy Link</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    window.print();
                  } catch {}
                }}
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print QR Card</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
