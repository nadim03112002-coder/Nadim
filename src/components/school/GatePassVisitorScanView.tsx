import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  ImagePlus,
  KeyRound,
  Loader2,
  MessageSquare,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  Volume2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

interface Props {
  schoolId: string;
  onBack?: () => void;
}

interface SchoolGateInfo {
  schoolId: string;
  schoolName: string;
  logoUrl?: string;
  classes: string[];
}

interface SubmittedPassState {
  passId: string;
  passNumber: string;
  callId: string;
  studentName: string;
  className: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "HANDED_OVER";
  parentReachable: boolean;
  parentCallStatus: string;
  escalated: boolean;
  otpCode?: string;
  approvedBy?: string;
  rejectedReason?: string;
}

const RELATION_OPTIONS = [
  "Father (पिता)",
  "Mother (माता)",
  "Grandparent (दादा/दादी)",
  "Uncle / Aunt (चाचा/मामा/बुआ)",
  "Brother / Sister (भाई/बहन)",
  "Authorized Guardian (अभिभावक)",
];

const REASON_PRESETS = [
  "बच्चे को घर ले जाना है (Early Pickup)",
  "डॉक्टर / स्वास्थ्य कारण (Medical / Health)",
  "जरूरी पारिवारिक कार्य (Family Urgent)",
  "छात्र से मिलना / फीस-दस्तावेज़ कार्य (School Visit)",
];

function speakHindiPrompt(text: string) {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "hi-IN";
    u.rate = 0.96;
    window.speechSynthesis.speak(u);
  } catch {}
}

async function compressVisitorSelfie(source: HTMLVideoElement | File): Promise<string> {
  return new Promise((resolve, reject) => {
    const drawToCanvas = (imgEl: HTMLImageElement | HTMLVideoElement, srcW: number, srcH: number) => {
      const maxDim = 420;
      let w = srcW || 420;
      let h = srcH || 420;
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
        reject(new Error("Canvas unavailable"));
        return;
      }
      ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
      resolve(dataUrl);
    };

    if (source instanceof HTMLVideoElement) {
      if (!source.videoWidth || !source.videoHeight) {
        reject(new Error("Camera frame ready nahi hai"));
        return;
      }
      drawToCanvas(source, source.videoWidth, source.videoHeight);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || "");
      const img = new Image();
      img.onload = () => drawToCanvas(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
      img.onerror = () => reject(new Error("फोटो लोड नहीं हो सकी।"));
      img.src = rawUrl;
    };
    reader.onerror = () => reject(new Error("फोटो पढ़ने में समस्या आई।"));
    reader.readAsDataURL(source);
  });
}

export const GatePassVisitorScanView: React.FC<Props> = ({ schoolId, onBack }) => {
  const [schoolInfo, setSchoolInfo] = useState<SchoolGateInfo | null>(null);
  const [loadingSchool, setLoadingSchool] = useState(true);
  const [schoolLoadError, setSchoolLoadError] = useState("");

  // Form inputs (Strict 3-match + Visitor identity)
  const [studentName, setStudentName] = useState("");
  const [className, setClassName] = useState("");
  const [fatherName, setFatherName] = useState("");
  const [visitorName, setVisitorName] = useState("");
  const [visitorPhone, setVisitorPhone] = useState("");
  const [visitorRelation, setVisitorRelation] = useState(RELATION_OPTIONS[0]);
  const [visitorReason, setVisitorReason] = useState(REASON_PRESETS[0]);
  const [visitorPhotoUrl, setVisitorPhotoUrl] = useState("");

  // Camera state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Submission & Live Parent Call / Escalation state
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [ticket, setTicket] = useState<SubmittedPassState | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(25);
  const escalatedRef = useRef(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  useEffect(() => {
    if (!schoolId) {
      setSchoolLoadError("QR Code me School ID nahi mili.");
      setLoadingSchool(false);
      return;
    }
    let active = true;
    setLoadingSchool(true);
    fetch(`/api/gate-pass/school-info?schoolId=${encodeURIComponent(schoolId)}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json?.ok) {
          throw new Error(json?.error || "School details nahi mili");
        }
        if (active) {
          setSchoolInfo(json);
          setSchoolLoadError("");
        }
      })
      .catch((err: any) => {
        if (active) setSchoolLoadError(err?.message || "School info load nahi hui");
      })
      .finally(() => {
        if (active) setLoadingSchool(false);
      });
    return () => {
      active = false;
    };
  }, [schoolId]);

  const startLiveCamera = async () => {
    setCameraError("");
    setCameraBusy(true);
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError("Camera permission nahi mili. Niche Gallery/Camera upload button use karein.");
    } finally {
      setCameraBusy(false);
    }
  };

  const handleCaptureSelfie = async () => {
    if (!videoRef.current) return;
    try {
      const dataUrl = await compressVisitorSelfie(videoRef.current);
      setVisitorPhotoUrl(dataUrl);
      stopCamera();
      toast.success("फोटो कैप्चर हो गई!");
    } catch (err: any) {
      toast.error(err?.message || "फोटो कैप्चर नहीं हो सकी");
    }
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressVisitorSelfie(file);
      setVisitorPhotoUrl(dataUrl);
      stopCamera();
      toast.success("विज़िटर फोटो तैयार है!");
    } catch (err: any) {
      toast.error(err?.message || "फोटो प्रोसेस नहीं हो सकी");
    }
  };

  const triggerEscalation = useCallback(
    async (targetPassId: string) => {
      if (escalatedRef.current) return;
      escalatedRef.current = true;
      try {
        const res = await fetch("/api/gate-pass/escalate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ schoolId, passId: targetPassId }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json?.ok) {
          setTicket((prev) =>
            prev && prev.passId === targetPassId
              ? { ...prev, escalated: true, parentCallStatus: "ESCALATED" }
              : prev
          );
          speakHindiPrompt(
            "Parents ne NSTA call nahi uthaya. School Admin, Accountant aur selected teachers ko bolne wala alert bhej diya gaya hai."
          );
        }
      } catch {}
    },
    [schoolId]
  );

  // Countdown + Polling while PENDING
  useEffect(() => {
    if (!ticket || ticket.status !== "PENDING") return;

    const countdownId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (!escalatedRef.current) {
            void triggerEscalation(ticket.passId);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const pollId = window.setInterval(async () => {
      try {
        const res = await fetch(
          `/api/gate-pass/status?schoolId=${encodeURIComponent(schoolId)}&passId=${encodeURIComponent(ticket.passId)}`,
          { cache: "no-store" }
        );
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.ok) return;
        setTicket((prev) =>
          prev && prev.passId === ticket.passId
            ? {
                ...prev,
                status: json.status,
                parentCallStatus: json.parentCallStatus || prev.parentCallStatus,
                escalated: prev.escalated || json.parentCallStatus === "ESCALATED",
                otpCode: json.otpCode || prev.otpCode,
                approvedBy: json.approvedBy || prev.approvedBy,
                rejectedReason: json.rejectedReason || prev.rejectedReason,
              }
            : prev
        );
        if (json.status === "APPROVED") {
          speakHindiPrompt(
            `Badhai ho! Gate Pass approve ho gaya hai. Aapka OTP hai ${(json.otpCode || "").split("").join(" ")}.`
          );
        } else if (json.status === "REJECTED") {
          speakHindiPrompt("Gate Pass request reject kar di gayi hai.");
        }
      } catch {}
    }, 3000);

    return () => {
      window.clearInterval(countdownId);
      window.clearInterval(pollId);
    };
  }, [ticket?.passId, ticket?.status, schoolId, triggerEscalation]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!studentName.trim() || !className.trim() || !fatherName.trim()) {
      setFormError("कृपया Student Name, Class और Father Name तीनों सही-सही भरें।");
      return;
    }
    if (!visitorName.trim() || visitorPhone.replace(/[^0-9]/g, "").length < 10) {
      setFormError("कृपया मिलने आए व्यक्ति का नाम और 10-अंकीय मोबाइल नंबर दर्ज करें।");
      return;
    }
    if (!visitorPhotoUrl) {
      setFormError("कृपया विज़िटर की लाइव फोटो / सेल्फी ज़रूर खींचें या अपलोड करें।");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/gate-pass/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId,
          studentName: studentName.trim(),
          className: className.trim(),
          fatherName: fatherName.trim(),
          visitorName: visitorName.trim(),
          visitorPhone: visitorPhone.trim(),
          visitorRelation,
          visitorReason: visitorReason.trim() || REASON_PRESETS[0],
          visitorPhotoUrl,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        const msg = json?.error || "डिटेल्स वेरिफाई नहीं हो सकी। कृपया दोबारा जांचें।";
        setFormError(msg);
        speakHindiPrompt(msg);
        return;
      }

      escalatedRef.current = Boolean(json.escalated);
      setSecondsLeft(json.parentReachable ? 25 : 0);
      setTicket({
        passId: json.passId,
        passNumber: json.passNumber,
        callId: json.callId,
        studentName: json.studentName || studentName.trim(),
        className: json.className || className.trim(),
        status: json.status || "PENDING",
        parentReachable: Boolean(json.parentReachable),
        parentCallStatus: json.escalated ? "ESCALATED" : "RINGING",
        escalated: Boolean(json.escalated),
      });

      if (json.parentReachable) {
        speakHindiPrompt(
          `${json.studentName} ke parents ke NSTA Messenger par aapki photo ke saath verification call bhej di gayi hai. Kripya 25 second wait karein.`
        );
      } else {
        speakHindiPrompt(
          "Parents ka app offline hai. School Admin, Accountant aur selected teachers ko turant Gate Pass alert bhej diya gaya hai."
        );
      }
    } catch {
      setFormError("नेटवर्क एरर: गेट पास रिक्वेस्ट नहीं भेजी जा सकी।");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setTicket(null);
    escalatedRef.current = false;
    setSecondsLeft(25);
    setFormError("");
    setVisitorPhotoUrl("");
    setStudentName("");
    setFatherName("");
  };

  if (loadingSchool) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
        <p className="text-sm font-bold text-slate-300">NSTA Messenger Gate Pass Kiosk Load ho raha hai...</p>
      </div>
    );
  }

  if (schoolLoadError) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-5">
        <div className="max-w-md w-full rounded-3xl bg-slate-900 border border-rose-500/40 p-6 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto" />
          <h1 className="text-lg font-black text-white">Gate Pass QR Invalid</h1>
          <p className="text-xs text-slate-300">{schoolLoadError}</p>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer"
            >
              Back to Home
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen min-h-[100dvh] bg-slate-950 text-white flex flex-col">
      {/* NSTA Messenger Branded Header */}
      <header className="sticky top-0 z-20 bg-slate-900/95 backdrop-blur-md border-b border-emerald-500/25 px-4 py-3">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer shrink-0"
                title="Back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            {schoolInfo?.logoUrl ? (
              <img
                src={schoolInfo.logoUrl}
                alt={schoolInfo.schoolName}
                className="w-10 h-10 rounded-xl object-cover border border-emerald-500/40 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300 shrink-0">
                <MessageSquare className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
                NSTA Messenger · Gate Pass Desk
              </p>
              <h1 className="text-sm sm:text-base font-black text-white truncate">
                {schoolInfo?.schoolName || "School Gate Pass"}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              speakHindiPrompt(
                "Namaste! NSTA Messenger Gate Pass desk me aapka swagat hai. Kripya student ka naam, class, father name aur apni photo submit karein."
              )
            }
            className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">सहायता सुनें</span>
          </button>
        </div>
      </header>

      <main className="flex-1 px-4 py-5 max-w-xl w-full mx-auto space-y-4">
        {/* NSTA AI Bubble */}
        <div className="rounded-2xl bg-gradient-to-br from-emerald-950/70 to-slate-900 border border-emerald-500/30 p-4 flex items-start gap-3">
          <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 shrink-0 mt-0.5">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="space-y-1 text-xs">
            <p className="font-black text-emerald-300">NSTA Messenger Smart Gate Verification</p>
            <p className="text-slate-300 leading-relaxed">
              बच्चे का नाम, क्लास और पिता का नाम डालकर अपनी लाइव फोटो अपलोड करें। सिस्टम तुरंत अभिभावक को आपकी फोटो के साथ NSTA Call भेजेगा।
            </p>
          </div>
        </div>

        {/* LIVE TICKET VIEW */}
        {ticket ? (
          <div
            className={`rounded-3xl border p-5 sm:p-6 space-y-5 shadow-2xl ${
              ticket.status === "APPROVED"
                ? "bg-emerald-950/40 border-emerald-500/60"
                : ticket.status === "REJECTED"
                ? "bg-rose-950/40 border-rose-500/60"
                : "bg-slate-900 border-amber-500/50"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="px-3 py-1 rounded-lg bg-slate-950 border border-slate-700 font-mono text-xs font-black text-amber-300">
                {ticket.passNumber}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-black inline-flex items-center gap-1.5 ${
                  ticket.status === "APPROVED"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : ticket.status === "REJECTED"
                    ? "bg-rose-500/20 text-rose-300"
                    : "bg-amber-500/20 text-amber-300"
                }`}
              >
                {ticket.status === "APPROVED" ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>APPROVED</span>
                  </>
                ) : ticket.status === "REJECTED" ? (
                  <>
                    <XCircle className="w-4 h-4" />
                    <span>REJECTED</span>
                  </>
                ) : (
                  <>
                    <Clock className="w-4 h-4 animate-pulse" />
                    <span>PENDING VERIFICATION</span>
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center gap-4">
              {visitorPhotoUrl && (
                <img
                  src={visitorPhotoUrl}
                  alt={visitorName}
                  className="w-20 h-20 rounded-2xl object-cover border-2 border-emerald-400/50 shrink-0"
                />
              )}
              <div className="min-w-0 space-y-1">
                <p className="text-base font-black text-white truncate">{ticket.studentName}</p>
                <p className="text-xs font-semibold text-emerald-300">{ticket.className}</p>
                <p className="text-xs text-slate-300 truncate">
                  Visitor: <strong>{visitorName}</strong> ({visitorRelation})
                </p>
              </div>
            </div>

            {ticket.status === "PENDING" && (
              <div className="space-y-3">
                {!ticket.escalated ? (
                  <div className="rounded-2xl bg-slate-950/90 border border-amber-500/40 p-4 space-y-2 text-center">
                    <div className="flex items-center justify-center gap-2 text-amber-300 font-black text-sm">
                      <PhoneCall className="w-5 h-5 animate-bounce" />
                      <span>Parents ke NSTA Messenger par Call lag rahi hai...</span>
                    </div>
                    <p className="text-xs text-slate-300">
                      Aapki photo Parent ke mobile par bheji gayi hai. Agar <strong>{secondsLeft}s</strong> me call nahi uthi to Admin &amp; Office ko Alert jayega.
                    </p>
                    <button
                      type="button"
                      onClick={() => void triggerEscalation(ticket.passId)}
                      className="mt-1 px-4 py-2 rounded-xl bg-amber-600/25 hover:bg-amber-600/40 border border-amber-500/50 text-amber-200 text-xs font-bold cursor-pointer"
                    >
                      Call nahi uth rahi? Abhi Office / Admin Alert Bhejein
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-orange-950/50 border border-orange-500/50 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-orange-300 font-black text-sm">
                      <ShieldAlert className="w-5 h-5 shrink-0" />
                      <span>Admin, Accountant &amp; Selected Teachers Alerted!</span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      Parents ke paas NSTA call nahi laga (data off ya no answer). School Admin, Accountant aur chune hue Teachers ke NSTA Messenger par bolne wala alert aur Parent ka phone number bhej diya gaya hai — woh offline call karke abhi approve kar denge.
                    </p>
                  </div>
                )}
              </div>
            )}

            {ticket.status === "APPROVED" && (
              <div className="rounded-2xl bg-emerald-950/80 border border-emerald-400/50 p-5 text-center space-y-3">
                <ShieldCheck className="w-10 h-10 text-emerald-400 mx-auto" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                    Gate Pass Verified &amp; Approved
                  </p>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Approved by: {ticket.approvedBy || "Parent / School Admin"}
                  </p>
                </div>
                {ticket.otpCode && (
                  <div className="inline-block px-6 py-3 rounded-2xl bg-slate-950 border border-emerald-400/60">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 flex items-center justify-center gap-1">
                      <KeyRound className="w-3 h-3" />
                      <span>Gate Handover OTP</span>
                    </span>
                    <span className="text-3xl font-black tracking-[0.3em] text-white font-mono block mt-1">
                      {ticket.otpCode}
                    </span>
                  </div>
                )}
                <p className="text-xs text-emerald-200">
                  कृपया यह स्क्रीन या OTP स्कूल गेट गार्ड / ऑफिस स्टाफ को दिखाएं।
                </p>
              </div>
            )}

            {ticket.status === "REJECTED" && (
              <div className="rounded-2xl bg-rose-950/70 border border-rose-500/50 p-4 text-center space-y-2">
                <XCircle className="w-8 h-8 text-rose-400 mx-auto" />
                <p className="text-sm font-black text-rose-200">Gate Pass Request अस्वीकृत (Rejected)</p>
                <p className="text-xs text-slate-300">
                  {ticket.rejectedReason || "Parent ya School Office ne gate pass allow nahi kiya."}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={handleReset}
              className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>नया Gate Pass बनाएं</span>
            </button>
          </div>
        ) : (
          /* VISITOR INTAKE FORM */
          <form
            onSubmit={handleSubmitRequest}
            className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="space-y-3">
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>1. छात्र की पहचान (3-Step Verification)</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">
                    Student Name * (छात्र का पूरा नाम)
                  </label>
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="e.g. Samma Parveen"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">
                    Class * (कक्षा)
                  </label>
                  <input
                    type="text"
                    required
                    list="nsta-gate-classes"
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    placeholder="e.g. Class 3"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                  {schoolInfo?.classes && schoolInfo.classes.length > 0 && (
                    <datalist id="nsta-gate-classes">
                      {schoolInfo.classes.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  )}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">
                  Father&apos;s Name * (पिता का नाम)
                </label>
                <input
                  type="text"
                  required
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder="e.g. Ekbal Ansari"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800 space-y-3">
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                <User className="w-4 h-4 text-sky-400" />
                <span>2. मिलने आने वाले की जानकारी (Visitor Details)</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">
                    Visitor Name * (आपका नाम)
                  </label>
                  <input
                    type="text"
                    required
                    value={visitorName}
                    onChange={(e) => setVisitorName(e.target.value)}
                    placeholder="e.g. Ekbal Ansari"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">
                    Mobile Number * (मोबाइल नंबर)
                  </label>
                  <input
                    type="tel"
                    required
                    value={visitorPhone}
                    onChange={(e) => setVisitorPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white font-mono focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">
                    Relation (छात्र से संबंध)
                  </label>
                  <select
                    value={visitorRelation}
                    onChange={(e) => setVisitorRelation(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  >
                    {RELATION_OPTIONS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">
                    Visit Reason (आने का कारण)
                  </label>
                  <input
                    type="text"
                    list="nsta-gate-reasons"
                    value={visitorReason}
                    onChange={(e) => setVisitorReason(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                  <datalist id="nsta-gate-reasons">
                    {REASON_PRESETS.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>
              </div>
            </div>

            {/* Live Selfie / Photo Capture */}
            <div className="pt-2 border-t border-slate-800 space-y-3">
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                <Camera className="w-4 h-4 text-amber-400" />
                <span>3. विज़िटर की लाइव फोटो / सेल्फी * (Call me dikhegi)</span>
              </h2>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="user"
                onChange={handleFilePicked}
                className="hidden"
              />

              {cameraOpen ? (
                <div className="space-y-2.5">
                  <div className="relative rounded-2xl overflow-hidden border-2 border-emerald-500/60 bg-black aspect-[4/3]">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCaptureSelfie()}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>फोटो खींचें (Snap Photo)</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : visitorPhotoUrl ? (
                <div className="flex items-center gap-4 p-3 rounded-2xl bg-slate-950 border border-emerald-500/40">
                  <img
                    src={visitorPhotoUrl}
                    alt="Visitor Selfie"
                    className="w-20 h-20 rounded-xl object-cover border border-emerald-400/50 shrink-0"
                  />
                  <div className="flex-1 space-y-2">
                    <p className="text-xs font-bold text-emerald-300">फोटो तैयार है — Call पर यही फोटो दिखेगी</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void startLiveCamera()}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        दोबारा लें
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        गैलरी से चुनें
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={cameraBusy}
                    onClick={() => void startLiveCamera()}
                    className="py-3 px-4 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/50 text-amber-200 text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{cameraBusy ? "Camera khul raha hai..." : "Live Selfie Camera खोलें"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>Camera / Photo Upload करें</span>
                  </button>
                </div>
              )}

              {cameraError && (
                <p className="text-[11px] text-amber-300 font-semibold">{cameraError}</p>
              )}
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/50 text-xs font-semibold text-rose-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{formError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-black text-sm shadow-xl shadow-emerald-900/30 flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.99]"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Verifying &amp; Calling Parents...</span>
                </>
              ) : (
                <>
                  <PhoneCall className="w-5 h-5" />
                  <span>Photo के साथ Parent को NSTA Call करें</span>
                </>
              )}
            </button>
          </form>
        )}
      </main>
    </div>
  );
};

export default GatePassVisitorScanView;
