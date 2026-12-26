import type {
  School,
  SchoolStudent,
  SecurityVisitorPass,
  VisitorFaceProfile,
  VisitorTrustTier,
} from "../school-types";
import { saveNstaMessage } from "../school-firebase";
import { sendSchoolPushNotification } from "./schoolPushClient";

export function getLocalYmd(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function extractVisitYear(v: SecurityVisitorPass): number | null {
  if (v.visitDateYmd && /^\d{4}-\d{2}-\d{2}/.test(v.visitDateYmd)) {
    return Number(v.visitDateYmd.slice(0, 4));
  }
  if (v.createdAt) {
    const dt = new Date(v.createdAt);
    if (!Number.isNaN(dt.getTime())) return dt.getFullYear();
  }
  const match = String(v.inTime || "").match(/\b(20\d{2})\b/);
  if (match) return Number(match[1]);
  return null;
}

export function resolveVisitorDateYmd(v: SecurityVisitorPass): string {
  if (v.visitDateYmd && /^\d{4}-\d{2}-\d{2}/.test(v.visitDateYmd)) {
    return v.visitDateYmd.slice(0, 10);
  }
  if (v.createdAt) {
    const dt = new Date(v.createdAt);
    if (!Number.isNaN(dt.getTime())) return getLocalYmd(dt);
  }
  return getLocalYmd();
}

export function normalizePhoneDigits(raw?: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function doesPassBelongToStudent(
  pass: SecurityVisitorPass,
  student: Pick<SchoolStudent, "id" | "name" | "phone"> | null | undefined
): boolean {
  if (!student?.id) return false;
  if (pass.studentId && pass.studentId === student.id) return true;
  if (!pass.studentId && pass.studentName && student.name) {
    const pName = pass.studentName.trim().toLowerCase();
    const sName = student.name.trim().toLowerCase();
    if (pName === sName) {
      const sPhone = normalizePhoneDigits(student.phone);
      const vPhone = normalizePhoneDigits(pass.visitorPhone);
      if (!sPhone || !vPhone || sPhone === vPhone) return true;
    }
  }
  return false;
}

export interface ComputedVisitorStats {
  yearlyVisits: number;
  allTimeVisits: number;
  lastVisitDateYmd: string;
  trustTier: VisitorTrustTier;
  trustLabel: string;
}

export function computeVisitorStats(
  profile: VisitorFaceProfile,
  allPasses: SecurityVisitorPass[],
  currentYear: number = new Date().getFullYear(),
  studentId?: string
): ComputedVisitorStats {
  const pPhone = normalizePhoneDigits(profile.phone);
  const pName = profile.visitorName.trim().toLowerCase();

  const matchingPasses = allPasses.filter((pass) => {
    if (studentId && pass.studentId && pass.studentId !== studentId) return false;
    if (pass.visitorProfileId && pass.visitorProfileId === profile.id) return true;
    const passName = String(pass.visitorName || "").trim().toLowerCase();
    const passPhone = normalizePhoneDigits(pass.visitorPhone);
    if (pName && passName === pName) {
      if (!pPhone || !passPhone || pPhone === passPhone) return true;
    }
    return false;
  });

  const passesThisYear = matchingPasses.filter((p) => {
    const yr = extractVisitYear(p);
    return yr === null ? true : yr === currentYear;
  });

  const yearlyVisits = Math.max(
    passesThisYear.length,
    !studentId ? Number(profile.totalVisitsThisYear || 0) : 0
  );
  const allTimeVisits = Math.max(
    matchingPasses.length,
    !studentId ? Number(profile.totalVisitsAllTime || 0) : 0,
    yearlyVisits
  );

  let lastVisitDateYmd = profile.lastVisitDateYmd || "";
  if (matchingPasses.length > 0) {
    const sortedDates = matchingPasses.map(resolveVisitorDateYmd).sort().reverse();
    if (sortedDates[0] && (!lastVisitDateYmd || sortedDates[0] > lastVisitDateYmd)) {
      lastVisitDateYmd = sortedDates[0];
    }
  }

  let trustTier: VisitorTrustTier = "FIRST_TIME";
  let trustLabel = "Naya Chehra · 0 Visits";

  if (profile.trustStatus === "BLOCKED") {
    trustTier = "BLOCKED";
    trustLabel = "Restricted / Blocked";
  } else if (profile.trustStatus === "CAUTION") {
    trustTier = "CAUTION";
    trustLabel = `Verify Carefully · ${yearlyVisits} visits`;
  } else if (yearlyVisits >= 10 || allTimeVisits >= 10) {
    trustTier = "TRUSTED_REGULAR";
    trustLabel = `Trusted Regular · ${yearlyVisits} visits (${currentYear})`;
  } else if (yearlyVisits >= 3 || allTimeVisits >= 3) {
    trustTier = "FAMILIAR";
    trustLabel = `Familiar Visitor · ${yearlyVisits} visits (${currentYear})`;
  } else if (yearlyVisits >= 1 || allTimeVisits >= 1) {
    trustTier = "FAMILIAR";
    trustLabel = `Visited ${yearlyVisits} time${yearlyVisits > 1 ? "s" : ""} (${currentYear})`;
  }

  return {
    yearlyVisits,
    allTimeVisits,
    lastVisitDateYmd,
    trustTier,
    trustLabel,
  };
}

export async function compressSnapshotToDataUrl(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | File,
  maxDim = 320,
  quality = 0.8
): Promise<string> {
  if (source instanceof File) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          void compressSnapshotToDataUrl(img, maxDim, quality).then(resolve, reject);
        };
        img.onerror = () => reject(new Error("Photo load failed"));
        img.src = String(reader.result || "");
      };
      reader.onerror = () => reject(new Error("Photo read failed"));
      reader.readAsDataURL(source);
    });
  }

  const rawW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
      ? source.naturalWidth || source.width
      : source.width;
  const rawH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
      ? source.naturalHeight || source.height
      : source.height;

  let w = Math.max(1, rawW || 320);
  let h = Math.max(1, rawH || 240);
  if (w > maxDim || h > maxDim) {
    if (w >= h) {
      h = Math.max(1, Math.round((h * maxDim) / w));
      w = maxDim;
    } else {
      w = Math.max(1, Math.round((w * maxDim) / h));
      h = maxDim;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(source, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}

export async function dispatchParentVisitorAlert(params: {
  school: School | null | undefined;
  student?: Pick<SchoolStudent, "id" | "name" | "classId" | "className"> | null;
  visitorName: string;
  relation?: string;
  visitorPhone?: string;
  purpose: string;
  passNumber: string;
  visitCountForStudent: number;
  faceVerified: boolean;
  isNewProfile?: boolean;
}): Promise<void> {
  const schoolId = params.school?.id;
  if (!schoolId || !params.student?.id) return;

  const schoolName = params.school?.name || "School Security Desk";
  const relationLabel = params.relation ? ` (${params.relation})` : "";
  const verifyLabel = params.faceVerified
    ? "AI Face Scan Verified"
    : params.isNewProfile
    ? "First-Time Visitor Registered"
    : "Gate Security Entry";
  const timeText = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  const dateText = getLocalYmd();

  await saveNstaMessage({
    id: `gate_visit_${Date.now()}_${params.student.id}_${Math.random().toString(36).slice(2, 6)}`,
    schoolId,
    threadType: "SCHOOL_DESK",
    studentId: params.student.id,
    studentName: params.student.name,
    classId: params.student.classId,
    className: params.student.className,
    senderId: "admin",
    senderName: `${schoolName} · Main Gate`,
    senderRole: "ADMIN",
    text:
      `🛡️ **Gate Visitor Alert (${timeText}, ${dateText})**\n\n` +
      `👤 **Milne Aaye**: ${params.visitorName}${relationLabel}\n` +
      `🎓 **Student**: ${params.student.name}${params.student.className ? ` (${params.student.className})` : ""}\n` +
      `📋 **Kaam / Purpose**: ${params.purpose || "Meeting"}\n` +
      `🔢 **Is Saal Ki Visit**: #${params.visitCountForStudent} · ${verifyLabel}\n` +
      `🎫 **Pass No**: ${params.passNumber}\n\n` +
      `Agar aap is vyakti ko nahi pehchante ya block karna chahte hain, to apne app ke Gate Pass → Visitor Log section me "Block" daba dein.`,
    createdAt: new Date().toISOString(),
    status: "delivered",
  }).catch(() => {});

  await sendSchoolPushNotification({
    schoolId,
    studentIds: [params.student.id],
    senderId: "STAFF_ADMIN",
    title: `🛡️ Gate Visit #${params.visitCountForStudent}: ${params.visitorName}${relationLabel}`,
    body: `${params.student.name} se milne ${params.visitorName} gate par aaye hain (${verifyLabel} · ${timeText}).`,
    type: "SCHOOL_NOTICE",
    urgent: Boolean(params.isNewProfile),
    extraData: { schoolTab: "gate_pass" },
  }).catch(() => {});
}
