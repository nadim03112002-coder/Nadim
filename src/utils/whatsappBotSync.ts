import type {
  AttendanceRecord,
  ExamEntry,
  MonthlyFee,
  PublishedAdmitSchedule,
  School,
  SchoolAdmitCardConfig,
  SchoolClass,
  SchoolHoliday,
  SchoolHomework,
  SchoolNotice,
  SchoolSession,
  SchoolStudent,
  SchoolTeacher,
  TimetablePeriod,
} from "../school-types";
import { sortSchoolClasses } from "../school-types";
import {
  getAllSchoolAdmitSchedules,
  getAllSchoolAttendance,
  getAllSchoolFeeReceiptsRaw,
  getAdmitCardConfigs,
  getClassLectures,
  getClasses,
  getExams,
  getHomework,
  getLocalAttendance,
  getLocalFees,
  getNotices,
  getSchool,
  getSchoolFeeHistory,
  getSchoolHolidays,
  getSessions,
  getStudentAcknowledgedLeaves,
  getTeachers,
  isDemoRecord,
  isDemoSchoolId,
  shouldUseDemoForSchool,
  todayStr,
} from "../school-firebase";
import {
  getFeeCollectedAmount,
  getFeePaidDateStr,
  isFeePaidRecord,
} from "./paymentBreakdown";
import { computeStudentFeeHistorySummary } from "../components/school/feeReceiptUtils";
import { loadTransportData } from "./schoolTransportStore";
import {
  buildDefaultClassesFrom2027Chart,
  getPosterFeeRowForClass,
  hasCorruptedDpsPresetFees,
  isLifeMakerSchool,
  LIFE_MAKER_2027_28_FEE_CHART,
  normalizeClassNameForChart,
  resolveEffectiveClassForAdmission,
} from "./schoolFeeChart2027";
import { extractSimpleFeeValues } from "./feeJsonUtils";
import { normalizeFeeGroups } from "./feeStructureUtils";
import { computeClassAdmissionOfferBreakdown } from "./admissionOfferUtils";
import { formatCleanSessionName, resolveWebsiteAdmissionSessionLabel } from "./safeBrowserActions";
import { isMonthlyBillingActiveForMonth, resolveSchoolBillingSchedule } from "./feeBillingGate";
import { formatSlabsHeadline, getSchoolFeeDiscountSlabs } from "./feeDiscountSlabs";
import { formatSiblingConcessionLabel, hasPaidSiblingConcession, SIBLING_CONCESSION_CUTOFF_DAY } from "./familyFeeEngine";
import {
  loadSchoolSettingBlob,
  loadSchoolSubcollection,
  saveSchoolSubdoc,
} from "./schoolCloudSync";
import { getSavedSchoolLogo } from "./schoolLogoUtils";
import { fetchNstaInstalledStudentIds } from "./whatsappOutbox";
import { syncSchoolBillingConfigForPush } from "./schoolPushClient";

const normalize10 = (raw?: string | null): string => {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
};

const normalizeExamKey = (name?: string | null): string =>
  String(name || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");

const isExamPublishedForClass = (
  cycles: School["publishedExamCycles"] | undefined,
  examName: string,
  classId?: string
): boolean => {
  if (!cycles || typeof cycles !== "object") return false;
  const targetNorm = normalizeExamKey(examName);
  if (!targetNorm) return false;
  return Object.values(cycles).some((entry: any) => {
    if (!entry || entry.published === false) return false;
    const entryNorm = normalizeExamKey(entry.examName);
    const classMatches = !entry.classId || entry.classId === "all" || !classId || entry.classId === classId;
    return entryNorm === targetNorm && classMatches;
  });
};

async function normalizeImageForBotSync(rawUrl?: string | null, maxDim = 220, maxLen = 65000): Promise<string> {
  const clean = String(rawUrl || "").trim();
  if (!clean) return "";
  if (clean.startsWith("https://") || clean.startsWith("http://") || clean.startsWith("/")) {
    return clean;
  }
  if (!clean.startsWith("data:image/")) return "";
  if (clean.length <= maxLen) return clean;
  if (typeof document === "undefined") return "";
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width || maxDim;
          const h = img.naturalHeight || img.height || maxDim;
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const tw = Math.max(24, Math.round(w * scale));
          const th = Math.max(24, Math.round(h * scale));
          const canvas = document.createElement("canvas");
          canvas.width = tw;
          canvas.height = th;
          const ctx = canvas.getContext("2d");
          if (!ctx) return resolve("");
          ctx.drawImage(img, 0, 0, tw, th);
          const png = canvas.toDataURL("image/png");
          if (png.length <= maxLen) return resolve(png);
          for (const q of [0.82, 0.65, 0.5]) {
            const jpg = canvas.toDataURL("image/jpeg", q);
            if (jpg.length <= maxLen) return resolve(jpg);
          }
          resolve("");
        } catch {
          resolve("");
        }
      };
      img.onerror = () => resolve("");
      img.src = clean;
    } catch {
      resolve("");
    }
  });
}

export interface SyncedBotFeeLineItem {
  label: string;
  amount: number;
  due?: number;
  con?: number;
  paid?: number;
}

export interface SyncedBotStructuredExam {
  examName: string;
  examDate: string;
  subjects: Array<{ name: string; marks: number; maxMarks: number; absent?: boolean }>;
  obtained: number;
  max: number;
  pct: number;
}

export interface SyncedBotReceiptDetail {
  receiptNo: string;
  month?: string;
  monthLabel?: string;
  amount: number;
  balanceDue: number;
  paidDate?: string;
  paymentMode?: string;
  receiptCategory?: "admission" | "monthly" | "store_fee_sync";
  collectedByRole?: string;
  collectedByName?: string;
  feeItems?: SyncedBotFeeLineItem[];
}

export interface SyncedBotStudentSummary {
  id: string;
  name: string;
  classId?: string;
  className: string;
  section?: string;
  fatherName?: string;
  motherName?: string;
  dob?: string;
  gender?: string;
  admissionNo?: string;
  rollNo?: string;
  address?: string;
  joinDate?: string;
  bloodGroup?: string;
  category?: string;
  apaarId?: string;
  aadhaarLast4?: string;
  monthlyFeeRate?: number;
  phoneLast4?: string[];
  todayAttendance?: string;
  monthlyAttendanceSummary?: string;
  recentAttendanceDates?: string[];
  feeStatus?: string;
  pendingDueAmount?: number;
  monthlyPendingDue?: number;
  admissionPendingDue?: number;
  monthlyFeeBillingActive?: boolean;
  monthlyAmount?: number;
  oldArrears?: number;
  feeMonth?: string;
  pendingMonths?: string[];
  totalPaidThisSession?: number;
  admissionDueBalance?: number;
  previousSessionDue?: number;
  previousClassName?: string;
  concessionReason?: string;
  isFreeEducation?: boolean;
  latestReceiptInfo?: string;
  recentReceipts?: string[];
  latestPaidReceipt?: SyncedBotReceiptDetail;
  latestAdmissionReceipt?: SyncedBotReceiptDetail;
  latestHomework?: string;
  homeworkList?: string[];
  recentLectures?: string[];
  latestExamResult?: string;
  allExamResults?: string[];
  structuredExamResults?: SyncedBotStructuredExam[];
  marksheetPublished?: boolean;
  publishedExamNames?: string[];
  upcomingExamSchedule?: string;
  admitCardPublished?: boolean;
  admitCardExamName?: string;
  unpaidFeeItems?: SyncedBotFeeLineItem[];
  lastPaidAmount?: number;
  lastPaidDate?: string;
  lastDueAmount?: number;
  lastDueDate?: string;
  recentLeaves?: string[];
  classTeacherName?: string;
  subjectTeachers?: string[];
  busInfo?: string;
  busRoute?: string;
  busStop?: string;
  isSiblingDiscountAccount?: boolean;
  siblingDiscountSummary?: string;
  siblingCutoffDay?: number;
  photoUrl?: string;
  nstaAppLoggedIn?: boolean;
}

export interface SyncedBotDirectoryResult {
  parentCount: number;
  noticeCount: number;
  busRouteCount: number;
  feeChartCount: number;
  examTimetableCount: number;
  holidayCount: number;
  teacherCount: number;
  timetableCount: number;
  syncedAt: string;
}

export async function syncSchoolDataToWhatsAppBot(
  school: School,
  students: SchoolStudent[]
): Promise<SyncedBotDirectoryResult> {
  if (!school?.id) {
    throw new Error("School ID missing");
  }
  const schoolId = school.id;
  const todayDate = todayStr();
  const monthPrefix = todayDate.slice(0, 7);

  const [
    schoolDoc,
    attRecords,
    feeRecords,
    hwRecords,
    noticeRecords,
    examRecords,
    admitConfigs,
    admitSchedules,
    classList,
    sessionsList,
    transportData,
    holidayRecords,
    teacherRecords,
    rawTimetables,
    studentLeaveRecords,
    classLectureRecords,
    nstaInstalledRes,
    loadedBotConfigList,
  ] = await Promise.all([
    getSchool(schoolId).catch(() => null),
    getAllSchoolAttendance(schoolId).catch(() => getLocalAttendance(schoolId) || []),
    getAllSchoolFeeReceiptsRaw(schoolId).catch(() =>
      getSchoolFeeHistory(schoolId).catch(() => getLocalFees(schoolId) || [])
    ),
    getHomework(schoolId).catch(() => [] as SchoolHomework[]),
    getNotices(schoolId).catch(() => [] as SchoolNotice[]),
    getExams(schoolId).catch(() => [] as ExamEntry[]),
    getAdmitCardConfigs(schoolId).catch(() => [] as SchoolAdmitCardConfig[]),
    getAllSchoolAdmitSchedules(schoolId).catch(() => [] as PublishedAdmitSchedule[]),
    getClasses(schoolId).catch(() => [] as SchoolClass[]),
    getSessions(schoolId).catch(() => [] as SchoolSession[]),
    loadTransportData(schoolId).catch(() => ({ drivers: [], routes: [] })),
    getSchoolHolidays(schoolId).catch(() => [] as SchoolHoliday[]),
    getTeachers(schoolId).catch(() => [] as SchoolTeacher[]),
    loadSchoolSettingBlob<Record<string, Record<string, TimetablePeriod[]>>>(
      schoolId,
      "timetable_schedules",
      `nst_school_timetable_${schoolId}`,
      {}
    ).catch(() => ({} as Record<string, Record<string, TimetablePeriod[]>>)),
    getStudentAcknowledgedLeaves(schoolId).catch(() => []),
    getClassLectures(schoolId).catch(() => []),
    fetchNstaInstalledStudentIds(schoolId, true).catch(() => ({ installedIds: new Set<string>(), ok: false })),
    loadSchoolSubcollection<any>(
      schoolId,
      "whatsapp_bot_config",
      `school_whatsapp_bot_cfg_${schoolId}`,
      true
    ).catch(() => []),
  ]);

  const loadedBotConfig: any = Array.isArray(loadedBotConfigList)
    ? loadedBotConfigList.find((x: any) => x?.id === "main") || loadedBotConfigList[0] || null
    : null;
  const nstaLoggedInIds = nstaInstalledRes?.installedIds || new Set<string>();
  const effectiveSchool: School = schoolDoc ? { ...school, ...schoolDoc } : school;
  const publishedExamCycles = effectiveSchool.publishedExamCycles || {};
  const billingSchedule = resolveSchoolBillingSchedule({
    school: effectiveSchool,
    botConfig: loadedBotConfig,
  });
  const isMonthlyBillingOpenNow =
    (!billingSchedule.monthlyFeeSlipStartDate || todayDate >= billingSchedule.monthlyFeeSlipStartDate) &&
    isMonthlyBillingActiveForMonth(billingSchedule, monthPrefix, todayDate);

  const classById = new Map<string, SchoolClass>();
  for (const c of classList || []) {
    if (c?.id) classById.set(c.id, c);
  }

  // 1. Attendance map (today + monthly count + last 10 dates per studentId)
  const todayAttMap = new Map<string, string>();
  const monthlyAttCounts = new Map<string, { present: number; absent: number; total: number }>();
  const recentAttDatesByStudent = new Map<string, Array<{ date: string; line: string }>>();

  for (const rec of (attRecords || []) as AttendanceRecord[]) {
    if (!rec?.students) continue;
    const isToday = rec.date === todayDate;
    const isCurrentMonth = String(rec.date || "").startsWith(monthPrefix);

    for (const [stuId, entry] of Object.entries(rec.students)) {
      if (!entry) continue;
      const st = String(entry.status || "").toLowerCase();
      const isAbsent = !entry.present || st === "absent";

      if (isCurrentMonth) {
        const cur = monthlyAttCounts.get(stuId) || { present: 0, absent: 0, total: 0 };
        cur.total += 1;
        if (isAbsent) cur.absent += 1;
        else cur.present += 1;
        monthlyAttCounts.set(stuId, cur);
      }

      let statusLabel = entry.present ? "Present ✓" : "Absent ✗";
      if (st === "late") statusLabel = `Present (Late${entry.inTime ? ` - ${entry.inTime}` : ""})`;
      else if (st === "half_day") statusLabel = "Half Day";
      else if (st === "leave") statusLabel = "On Leave";
      else if (entry.present && entry.inTime) statusLabel = `Present ✓ (${entry.inTime})`;

      if (rec.date) {
        const dArr = recentAttDatesByStudent.get(stuId) || [];
        dArr.push({ date: rec.date, line: `${rec.date}: ${statusLabel}` });
        recentAttDatesByStudent.set(stuId, dArr);
      }

      if (isToday) {
        todayAttMap.set(stuId, statusLabel);
      }
    }
  }

  // 2. Fees + Receipts per studentId
  const feesByStudent = new Map<string, MonthlyFee[]>();
  for (const f of (feeRecords || []) as MonthlyFee[]) {
    if (!f || f.cancelled || !f.studentId) continue;
    const arr = feesByStudent.get(f.studentId) || [];
    arr.push(f);
    feesByStudent.set(f.studentId, arr);
  }

  const isPreBillingAutoMonthlyRecord = (f: MonthlyFee): boolean => {
    const isAdm =
      f.feeType === "admission" ||
      f.receiptCategory === "admission" ||
      f.feeType === "store_fee_sync" ||
      f.receiptCategory === "store_fee_sync";
    if (isAdm) return false;
    const recMonth = String(f.month || "").trim();
    if (
      /^\d{4}-\d{2}$/.test(recMonth) &&
      !isMonthlyBillingActiveForMonth(billingSchedule, recMonth, todayDate) &&
      getFeeCollectedAmount(f) <= 0
    ) {
      return true;
    }
    return false;
  };

  const buildFeeNumericSummary = (studentId: string) => {
    const list = feesByStudent.get(studentId) || [];
    const history = computeStudentFeeHistorySummary({ studentId, schoolId, feeHistory: list });
    let totalPaidThisSession = 0;
    for (const f of list) {
      totalPaidThisSession += getFeeCollectedAmount(f);
    }
    const unpaidList = list.filter(
      (f) => (!isFeePaidRecord(f) || Number(f.balanceDue || 0) > 0) && !isPreBillingAutoMonthlyRecord(f)
    );
    const unpaidFeeItems: SyncedBotFeeLineItem[] = [];
    for (const uf of unpaidList) {
      if (Array.isArray(uf.items) && uf.items.length > 0) {
        for (const it of uf.items as any[]) {
          const dueVal = Number(it?.due ?? it?.amount ?? 0);
          const conVal = Number(it?.con ?? 0);
          const paidVal = Number(it?.paid ?? 0);
          const netVal = Math.max(0, dueVal - conVal - paidVal);
          const label = String(it?.description || it?.label || it?.name || "School Fee").trim();
          if (label && (dueVal > 0 || netVal > 0)) {
            unpaidFeeItems.push({ label, amount: netVal || dueVal, due: dueVal, con: conVal, paid: paidVal });
          }
        }
      }
    }
    if (unpaidList.length === 0) {
      return {
        pendingDueAmount: 0,
        monthlyPendingDue: 0,
        admissionPendingDue: 0,
        monthlyAmount: 0,
        oldArrears: 0,
        feeMonth: "",
        pendingMonths: [] as string[],
        totalPaidThisSession,
        unpaidFeeItems: [] as SyncedBotFeeLineItem[],
        lastPaidAmount: history.lastPaidAmount,
        lastPaidDate: history.lastPaidDate,
        lastDueAmount: history.lastDueAmount,
        lastDueDate: history.lastDueDate,
      };
    }
    let totalDue = 0;
    let monthlyPendingDue = 0;
    let admissionPendingDue = 0;
    const pendingMonths: string[] = [];
    let latestMonthlyUnpaid: MonthlyFee | null = null;
    for (const f of unpaidList) {
      const bal = Number(f.balanceDue || 0);
      const dueAmt = bal > 0 ? bal : (f.paid ? 0 : Number(f.amount || 0));
      const isAdm =
        f.feeType === "admission" ||
        f.receiptCategory === "admission" ||
        f.feeType === "store_fee_sync" ||
        f.receiptCategory === "store_fee_sync";
      totalDue += dueAmt;
      if (isAdm) {
        admissionPendingDue += dueAmt;
      } else {
        monthlyPendingDue += dueAmt;
        latestMonthlyUnpaid = f;
      }
      if (dueAmt > 0) {
        const tag = isAdm ? "Admission Due" : f.month || "Due";
        pendingMonths.push(`${tag}: ₹${dueAmt.toLocaleString("en-IN")}`);
      }
    }
    const latestUnpaid = latestMonthlyUnpaid || unpaidList[unpaidList.length - 1];
    const monthly = latestMonthlyUnpaid
      ? Number(latestMonthlyUnpaid.monthlyAmount || latestMonthlyUnpaid.amount || 0)
      : 0;
    const arrears = Math.max(0, monthlyPendingDue - monthly);
    return {
      pendingDueAmount: Math.max(0, totalDue),
      monthlyPendingDue: Math.max(0, monthlyPendingDue),
      admissionPendingDue: Math.max(0, admissionPendingDue),
      monthlyAmount: monthly,
      oldArrears: arrears,
      feeMonth: String(latestUnpaid?.month || ""),
      pendingMonths: pendingMonths.slice(-6),
      totalPaidThisSession,
      unpaidFeeItems: unpaidFeeItems.slice(-8),
      lastPaidAmount: history.lastPaidAmount,
      lastPaidDate: history.lastPaidDate,
      lastDueAmount: history.lastDueAmount,
      lastDueDate: history.lastDueDate,
    };
  };

  const buildFeeStatusText = (studentId: string): string => {
    const list = feesByStudent.get(studentId) || [];
    if (list.length === 0) return "Koi pending fee record nahi mila";
    const unpaidList = list.filter(
      (f) => (!isFeePaidRecord(f) || Number(f.balanceDue || 0) > 0) && !isPreBillingAutoMonthlyRecord(f)
    );
    if (unpaidList.length > 0) {
      const totalDue = unpaidList.reduce((sum, f) => {
        const bal = Number(f.balanceDue || 0);
        if (bal > 0) return sum + bal;
        return sum + (f.paid ? 0 : Number(f.amount || 0));
      }, 0);
      const months = Array.from(new Set(unpaidList.map((f) => f.month).filter(Boolean))).slice(-3);
      if (totalDue > 0) {
        return `Pending Dues: ₹${totalDue.toLocaleString("en-IN")}${
          months.length ? ` (${months.join(", ")})` : ""
        }`;
      }
    }
    const paidSorted = [...list]
      .filter((f) => isFeePaidRecord(f))
      .sort((a, b) =>
        String(b.paidDate || b.month || "").localeCompare(String(a.paidDate || a.month || ""))
      );
    const latest = paidSorted[0];
    if (latest) {
      return `All Clear / Paid ✓ (${latest.month || "Latest"}${
        latest.receiptNo ? `, Receipt #${latest.receiptNo}` : ""
      })`;
    }
    return "Fee clear ✓";
  };

  const toStructuredReceipt = (r: MonthlyFee): SyncedBotReceiptDetail | undefined => {
    const amt = getFeeCollectedAmount(r);
    const dt = getFeePaidDateStr(r);
    const isAdm = r.feeType === "admission" || r.receiptCategory === "admission";
    const recNo = String(r.receiptNo || (r as any).receiptNumber || "").trim();
    if (!recNo && amt <= 0) return undefined;
    const rawItems: SyncedBotFeeLineItem[] | undefined = Array.isArray(r.items)
      ? r.items
          .map((it: any) => {
            const dueVal = Number(it?.due ?? it?.amount ?? it?.paid ?? 0);
            const conVal = Number(it?.con ?? 0);
            const paidVal = Number(it?.paid ?? it?.amount ?? dueVal);
            return {
              label: String(it?.description || it?.label || it?.name || "School Fee").trim(),
              amount: paidVal || dueVal,
              due: dueVal,
              con: conVal,
              paid: paidVal,
            };
          })
          .filter((it: SyncedBotFeeLineItem) => it.label && (it.amount > 0 || (it.due || 0) > 0))
          .slice(0, 8)
      : undefined;
    const collectorRole = String((r as any).collectedByRole || "").trim();
    const collectorName = String((r as any).collectedByName || (r as any).receivedBy || "").trim();
    return {
      receiptNo: recNo || (isAdm ? "ADM-PAID" : "PAID"),
      ...(r.month ? { month: String(r.month) } : {}),
      monthLabel: isAdm
        ? String((r as any).paymentPlanLabel || "Admission Fee")
        : String(r.month || "Monthly Fee"),
      amount: amt,
      balanceDue: Math.max(0, Number(r.balanceDue || 0)),
      ...(dt ? { paidDate: dt } : {}),
      paymentMode: String(r.payModeInfo?.payMode || "Paid"),
      ...(collectorRole ? { collectedByRole: collectorRole } : {}),
      ...(collectorName ? { collectedByName: collectorName } : {}),
      ...(isAdm
        ? { receiptCategory: "admission" as const }
        : r.receiptCategory
        ? { receiptCategory: r.receiptCategory }
        : {}),
      ...(rawItems && rawItems.length > 0 ? { feeItems: rawItems } : {}),
    };
  };

  const buildRecentReceipts = (studentId: string): string[] => {
    const list = feesByStudent.get(studentId) || [];
    const paidSorted = [...list]
      .filter((f) => isFeePaidRecord(f))
      .sort((a, b) =>
        String(b.paidDate || b.month || "").localeCompare(String(a.paidDate || a.month || ""))
      )
      .slice(0, 3);

    return paidSorted.map((r) => {
      const amt = getFeeCollectedAmount(r);
      const dt = getFeePaidDateStr(r);
      const isAdm = r.feeType === "admission" || r.receiptCategory === "admission";
      const rNo = r.receiptNo ? `#${r.receiptNo}` : "Paid";
      return `${isAdm ? "Admission " : ""}${rNo}${r.month ? ` (${r.month})` : ""}${amt > 0 ? `: ₹${amt.toLocaleString("en-IN")}` : ""}${
        dt ? ` on ${dt}` : ""
      }`;
    });
  };

  const getLatestReceiptsStructured = (studentId: string) => {
    const list = feesByStudent.get(studentId) || [];
    const paidSorted = [...list]
      .filter((f) => isFeePaidRecord(f) || getFeeCollectedAmount(f) > 0)
      .sort((a, b) =>
        String(b.paidDate || b.month || "").localeCompare(String(a.paidDate || a.month || ""))
      );
    const latestPaidRaw = paidSorted[0];
    const latestAdmRaw = paidSorted.find(
      (f) => f.feeType === "admission" || f.receiptCategory === "admission"
    );
    return {
      latestPaidReceipt: latestPaidRaw ? toStructuredReceipt(latestPaidRaw) : undefined,
      latestAdmissionReceipt: latestAdmRaw ? toStructuredReceipt(latestAdmRaw) : undefined,
    };
  };

  // 3. Homework per classId (up to 3 latest items)
  const hwListByClass = new Map<string, string[]>();
  const sortedHw = [...((hwRecords || []) as SchoolHomework[])].sort((a, b) =>
    String(b.createdAt || b.dueDate || "").localeCompare(String(a.createdAt || a.dueDate || ""))
  );
  for (const hw of sortedHw) {
    if (!hw?.classId) continue;
    const arr = hwListByClass.get(hw.classId) || [];
    if (arr.length >= 3) continue;
    arr.push(
      `${hw.subjectName ? `${hw.subjectName}: ` : ""}${hw.title}${
        hw.description ? ` — ${String(hw.description).slice(0, 70)}` : ""
      }${hw.dueDate ? ` (Due: ${hw.dueDate})` : ""}`
    );
    hwListByClass.set(hw.classId, arr);
  }

  // 4. Exam results per studentId — STRICT PUBLISH GATE: only sync exam cycles explicitly published
  const examBucketsByStudent = new Map<
    string,
    Map<
      string,
      {
        examName: string;
        latestDate: string;
        subjects: string[];
        structuredSubjects: Array<{ name: string; marks: number; maxMarks: number; absent?: boolean }>;
        obtained: number;
        max: number;
      }
    >
  >();

  for (const ex of (examRecords || []) as ExamEntry[]) {
    if (!ex?.studentMarks || !ex.examName) continue;
    if (!isExamPublishedForClass(publishedExamCycles, ex.examName, ex.classId)) continue;
    for (const [stuId, markObj] of Object.entries(ex.studentMarks)) {
      if (!markObj) continue;
      let stuExams = examBucketsByStudent.get(stuId);
      if (!stuExams) {
        stuExams = new Map();
        examBucketsByStudent.set(stuId, stuExams);
      }
      const key = ex.examName.trim();
      const cur = stuExams.get(key) || {
        examName: key,
        latestDate: ex.examDate || "",
        subjects: [],
        structuredSubjects: [],
        obtained: 0,
        max: 0,
      };
      if (ex.examDate && ex.examDate > cur.latestDate) cur.latestDate = ex.examDate;
      const maxM = Number(ex.maxMarks || 0);
      const gotM = markObj.absent ? 0 : Number(markObj.marks || 0);
      cur.max += maxM;
      cur.obtained += gotM;
      const subjLabel = ex.subjectName || "Subject";
      cur.subjects.push(`${subjLabel}: ${markObj.absent ? "Absent" : `${gotM}/${maxM}`}`);
      cur.structuredSubjects.push({
        name: subjLabel,
        marks: gotM,
        maxMarks: maxM,
        ...(markObj.absent ? { absent: true } : {}),
      });
      stuExams.set(key, cur);
    }
  }

  const getAllExamSummaries = (
    stuId: string
  ): {
    latest?: string;
    all: string[];
    structured: SyncedBotStructuredExam[];
    publishedNames: string[];
    hasPublished: boolean;
  } => {
    const map = examBucketsByStudent.get(stuId);
    if (!map || map.size === 0) {
      return { all: [], structured: [], publishedNames: [], hasPublished: false };
    }
    const sorted = Array.from(map.values()).sort((a, b) =>
      String(b.latestDate || "").localeCompare(String(a.latestDate || ""))
    );
    const all = sorted.slice(0, 5).map((ex) => {
      const pct = ex.max > 0 ? Math.round((ex.obtained / ex.max) * 100) : 0;
      const subjText = ex.subjects.slice(0, 9).join(", ");
      return `${ex.examName}${ex.latestDate ? ` (${ex.latestDate})` : ""}: Total ${ex.obtained}/${ex.max} (${pct}%) [${subjText}]`;
    });
    const structured: SyncedBotStructuredExam[] = sorted.slice(0, 4).map((ex) => ({
      examName: ex.examName,
      examDate: ex.latestDate,
      subjects: ex.structuredSubjects.slice(0, 14),
      obtained: ex.obtained,
      max: ex.max,
      pct: ex.max > 0 ? Math.round((ex.obtained / ex.max) * 100) : 0,
    }));
    const publishedNames = sorted.map((ex) => ex.examName);
    return { latest: all[0], all, structured, publishedNames, hasPublished: true };
  };

  // 4b. Class Lectures, Student Leaves, Published Admit Schedules & Teacher Maps
  const lecturesByClass = new Map<string, string[]>();
  const sortedLectures = [...((classLectureRecords || []) as any[])].sort((a, b) =>
    String(b?.date || b?.createdAt || "").localeCompare(String(a?.date || a?.createdAt || ""))
  );
  for (const lec of sortedLectures) {
    if (!lec?.classId) continue;
    const arr = lecturesByClass.get(lec.classId) || [];
    if (arr.length >= 3) continue;
    const topicText = lec.topic || lec.title || lec.summary || lec.content || "";
    if (!topicText) continue;
    arr.push(`${lec.subjectName ? `${lec.subjectName}: ` : ""}${String(topicText).slice(0, 75)}${lec.date ? ` (${lec.date})` : ""}`);
    lecturesByClass.set(lec.classId, arr);
  }

  const leavesByStudent = new Map<string, string[]>();
  const sortedLeaves = [...((studentLeaveRecords || []) as any[])].sort((a, b) =>
    String(b?.appliedAt || b?.fromDate || "").localeCompare(String(a?.appliedAt || a?.fromDate || ""))
  );
  for (const lv of sortedLeaves) {
    if (!lv?.studentId) continue;
    const arr = leavesByStudent.get(lv.studentId) || [];
    if (arr.length >= 3) continue;
    const stTag = String(lv.status || "PENDING").toUpperCase();
    arr.push(`${lv.fromDate || ""}${lv.toDate && lv.toDate !== lv.fromDate ? ` to ${lv.toDate}` : ""}: ${lv.reasonText || lv.reasonType || "Leave"} [${stTag}]`);
    leavesByStudent.set(lv.studentId, arr);
  }

  // Strictly only published Admit Schedules (`sched.published === true`) are exposed for Admit Card delivery
  const publishedAdmitScheduleByClass = new Map<string, PublishedAdmitSchedule>();
  for (const sched of (admitSchedules || []) as PublishedAdmitSchedule[]) {
    if (!sched?.classId) continue;
    if (sched.published === true && Array.isArray(sched.timetable) && sched.timetable.length > 0) {
      publishedAdmitScheduleByClass.set(sched.classId, sched);
    }
  }
  const admitScheduleByClass = new Map<string, string>();
  const admitExamNameByClass = new Map<string, string>();
  for (const [cid, sched] of publishedAdmitScheduleByClass.entries()) {
    const subs = (sched.timetable || [])
      .slice(0, 8)
      .map((t) => `${t.date}: ${t.subject}${t.time ? ` (${t.time})` : ""}`)
      .join(" | ");
    admitScheduleByClass.set(cid, `${sched.examName}${subs ? `: ${subs}` : ""}`);
    admitExamNameByClass.set(cid, sched.examName || "Examination");
  }

  const classTeacherByClassId = new Map<string, string>();
  const subjectTeachersByClassId = new Map<string, string[]>();
  for (const t of (teacherRecords || []) as SchoolTeacher[]) {
    if (!t || t.active === false || !t.name) continue;
    if (t.assignedClassId) {
      classTeacherByClassId.set(t.assignedClassId, t.name);
    }
    if (Array.isArray((t as any).classIds)) {
      for (const cid of (t as any).classIds) {
        const arr = subjectTeachersByClassId.get(cid) || [];
        const label = `${t.name}${Array.isArray(t.subjects) && t.subjects.length ? ` (${t.subjects.slice(0, 3).join(", ")})` : ""}`;
        if (!arr.includes(label) && arr.length < 6) {
          arr.push(label);
          subjectTeachersByClassId.set(cid, arr);
        }
      }
    }
  }

  // 5. Build Parent Directory + Student Lookup Index + Staff Summary
  const parentMap: Record<string, { parentName: string; hasNstaAppLoggedIn?: boolean; students: SyncedBotStudentSummary[] }> = {};
  const studentLookup: SyncedBotStudentSummary[] = [];
  let todayPresentCount = 0;
  let todayAbsentCount = 0;
  let todayNotMarkedCount = 0;
  const classBuckets = new Map<
    string,
    { className: string; total: number; present: number; absent: number }
  >();

  const routesById = new Map((transportData.routes || []).map((r) => [r.id, r]));

  for (const stu of students) {
    const clsName = stu.className || classById.get(stu.classId)?.name || stu.classId || "Other";
    if (!classBuckets.has(clsName)) {
      classBuckets.set(clsName, { className: clsName, total: 0, present: 0, absent: 0 });
    }
    const cb = classBuckets.get(clsName)!;
    cb.total += 1;

    const attStr = todayAttMap.get(stu.id);
    if (!attStr) {
      todayNotMarkedCount += 1;
    } else if (attStr.startsWith("Absent")) {
      todayAbsentCount += 1;
      cb.absent += 1;
    } else {
      todayPresentCount += 1;
      cb.present += 1;
    }

    const phones = new Set<string>();
    const rawPhones = [
      stu.phone,
      (stu as any).whatsappNo,
      (stu as any).parentPhone,
      (stu as any).mobile,
      stu.fatherPhone,
      (stu as any).fatherWhatsapp,
      stu.motherPhone,
      (stu as any).motherWhatsapp,
      (stu as any).emergencyPhone,
      (stu as any).emergencyWhatsapp,
    ];
    for (const rp of rawPhones) {
      const p10 = normalize10(rp);
      if (p10.length === 10) phones.add(p10);
    }

    const recentReceipts = buildRecentReceipts(stu.id);
    const { latestPaidReceipt, latestAdmissionReceipt } = getLatestReceiptsStructured(stu.id);
    const hwItems = hwListByClass.get(stu.classId) || [];
    const lectureItems = lecturesByClass.get(stu.classId) || [];
    const leaveItems = leavesByStudent.get(stu.id) || [];
    const mAtt = monthlyAttCounts.get(stu.id);
    const monthlyAttendanceSummary = mAtt
      ? `Is mahine ${mAtt.present}/${mAtt.total} din Present (${mAtt.absent} Absent)`
      : undefined;
    const recentAttendanceDates = (recentAttDatesByStudent.get(stu.id) || [])
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8)
      .map((x) => x.line);
    const examPack = getAllExamSummaries(stu.id);
    const latestExamResult = examPack.latest;

    let busInfo: string | undefined;
    if (stu.usesBus) {
      const stuBusId = (stu as any).busId || (stu as any).busRouteId || (stu as any).routeId;
      const rt = stuBusId ? routesById.get(stuBusId) : undefined;
      if (rt) {
        busInfo = `${rt.routeName || rt.busNumber}${stu.busStop ? ` | Stop: ${stu.busStop}` : ""} (Driver: ${rt.driverName || "Staff"}, ${
          rt.driverPhone || ""
        }${stu.busFee ? `, Bus Fee: ₹${stu.busFee}/mo` : rt.monthlyFee ? `, Bus Fee: ₹${rt.monthlyFee}/mo` : ""})`;
      } else if (stu.busFee || stu.busRoute || stu.busStop) {
        busInfo = `${stu.busRoute || "School Bus Active"}${stu.busStop ? ` | Stop: ${stu.busStop}` : ""}${stu.busFee ? ` (₹${stu.busFee}/month)` : ""}`;
      } else {
        busInfo = "School Bus Active";
      }
    }

    const phoneLast4List = Array.from(new Set(Array.from(phones).map((p) => p.slice(-4)).filter((x) => x.length === 4)));
    const feeNumeric = buildFeeNumericSummary(stu.id);

    const isPaidSibAccount = hasPaidSiblingConcession(stu);
    const sibDiscountLabel = formatSiblingConcessionLabel(stu);
    const cleanAadhaarLast4 = String(stu.aadhaarNo || "").replace(/\D/g, "").slice(-4);
    const resolvedAddress = [stu.homeAddress || stu.address, stu.city, stu.pincode].filter(Boolean).join(", ");
    const classTeacherName = classTeacherByClassId.get(stu.classId);
    const subjectTeachers = subjectTeachersByClassId.get(stu.classId);
    const upcomingExamSchedule = admitScheduleByClass.get(stu.classId);
    const isAdmitPublished = publishedAdmitScheduleByClass.has(stu.classId);
    const admitCardExamName = admitExamNameByClass.get(stu.classId);

    const stuSummary: SyncedBotStudentSummary = {
      id: stu.id,
      name: stu.name || "Student",
      ...(stu.classId ? { classId: stu.classId } : {}),
      className: clsName,
      ...(stu.section ? { section: stu.section } : {}),
      ...(stu.fatherName ? { fatherName: stu.fatherName } : {}),
      ...(stu.motherName ? { motherName: stu.motherName } : {}),
      ...((stu.dateOfBirth || (stu as any).dob)
        ? { dob: String(stu.dateOfBirth || (stu as any).dob).trim() }
        : {}),
      ...(stu.gender ? { gender: stu.gender } : {}),
      ...((stu.admissionNo || (stu as any).registrationNo || (stu as any).applicationNo)
        ? {
            admissionNo: String(
              stu.admissionNo || (stu as any).registrationNo || (stu as any).applicationNo
            ).trim(),
          }
        : {}),
      ...(stu.rollNo ? { rollNo: String(stu.rollNo) } : {}),
      ...(resolvedAddress ? { address: resolvedAddress } : {}),
      ...(stu.joinDate ? { joinDate: stu.joinDate } : {}),
      ...(stu.bloodGroup ? { bloodGroup: stu.bloodGroup } : {}),
      ...(stu.category ? { category: stu.category } : {}),
      ...(stu.apaarId ? { apaarId: stu.apaarId } : {}),
      ...(cleanAadhaarLast4.length === 4 ? { aadhaarLast4: cleanAadhaarLast4 } : {}),
      ...(Number(stu.monthlyFee || 0) > 0 ? { monthlyFeeRate: Number(stu.monthlyFee) } : {}),
      todayAttendance: attStr || "Aaj attendance mark nahi hui hai",
      ...(monthlyAttendanceSummary ? { monthlyAttendanceSummary } : {}),
      ...(recentAttendanceDates.length > 0 ? { recentAttendanceDates } : {}),
      feeStatus: buildFeeStatusText(stu.id),
      pendingDueAmount: feeNumeric.pendingDueAmount,
      monthlyPendingDue: feeNumeric.monthlyPendingDue,
      admissionPendingDue: feeNumeric.admissionPendingDue,
      monthlyFeeBillingActive: isMonthlyBillingOpenNow,
      ...(feeNumeric.monthlyAmount > 0 ? { monthlyAmount: feeNumeric.monthlyAmount } : {}),
      ...(feeNumeric.oldArrears > 0 ? { oldArrears: feeNumeric.oldArrears } : {}),
      ...(feeNumeric.feeMonth ? { feeMonth: feeNumeric.feeMonth } : {}),
      ...(feeNumeric.pendingMonths.length > 0 ? { pendingMonths: feeNumeric.pendingMonths } : {}),
      ...(feeNumeric.unpaidFeeItems.length > 0 ? { unpaidFeeItems: feeNumeric.unpaidFeeItems } : {}),
      ...(feeNumeric.lastPaidAmount > 0 ? { lastPaidAmount: feeNumeric.lastPaidAmount } : {}),
      ...(feeNumeric.lastPaidDate ? { lastPaidDate: feeNumeric.lastPaidDate } : {}),
      ...(feeNumeric.lastDueAmount > 0 ? { lastDueAmount: feeNumeric.lastDueAmount } : {}),
      ...(feeNumeric.lastDueDate ? { lastDueDate: feeNumeric.lastDueDate } : {}),
      ...(feeNumeric.totalPaidThisSession > 0 ? { totalPaidThisSession: feeNumeric.totalPaidThisSession } : {}),
      ...(Number(stu.admissionDueBalance || 0) > 0 ? { admissionDueBalance: Number(stu.admissionDueBalance) } : {}),
      ...(Number(stu.previousSessionDue || 0) > 0 ? { previousSessionDue: Number(stu.previousSessionDue) } : {}),
      ...(stu.previousClassName ? { previousClassName: stu.previousClassName } : {}),
      ...(stu.concessionReason ? { concessionReason: stu.concessionReason } : {}),
      ...(stu.isFreeEducation ? { isFreeEducation: true } : {}),
      ...(recentReceipts[0] ? { latestReceiptInfo: recentReceipts[0] } : {}),
      ...(recentReceipts.length > 0 ? { recentReceipts } : {}),
      ...(latestPaidReceipt ? { latestPaidReceipt } : {}),
      ...(latestAdmissionReceipt ? { latestAdmissionReceipt } : {}),
      latestHomework: hwItems[0] || "Aaj ka koi naya homework darj nahi hai",
      ...(hwItems.length > 0 ? { homeworkList: hwItems } : {}),
      ...(lectureItems.length > 0 ? { recentLectures: lectureItems } : {}),
      ...(latestExamResult ? { latestExamResult } : {}),
      ...(examPack.all.length > 0 ? { allExamResults: examPack.all } : {}),
      ...(examPack.structured.length > 0 ? { structuredExamResults: examPack.structured } : {}),
      marksheetPublished: examPack.hasPublished,
      ...(examPack.publishedNames.length > 0 ? { publishedExamNames: examPack.publishedNames } : {}),
      ...(upcomingExamSchedule ? { upcomingExamSchedule } : {}),
      admitCardPublished: isAdmitPublished,
      ...(admitCardExamName ? { admitCardExamName } : {}),
      ...(leaveItems.length > 0 ? { recentLeaves: leaveItems } : {}),
      ...(classTeacherName ? { classTeacherName } : {}),
      ...(subjectTeachers && subjectTeachers.length > 0 ? { subjectTeachers } : {}),
      ...(busInfo ? { busInfo } : {}),
      ...(stu.busRoute ? { busRoute: stu.busRoute } : {}),
      ...(stu.busStop ? { busStop: stu.busStop } : {}),
      ...(isPaidSibAccount
        ? {
            isSiblingDiscountAccount: true,
            ...(sibDiscountLabel ? { siblingDiscountSummary: sibDiscountLabel } : {}),
            siblingCutoffDay: SIBLING_CONCESSION_CUTOFF_DAY,
          }
        : {}),
      ...(stu.photoUrl &&
      (String(stu.photoUrl).startsWith("https://") ||
        String(stu.photoUrl).startsWith("http://") ||
        String(stu.photoUrl).startsWith("/") ||
        (String(stu.photoUrl).startsWith("data:image/") && String(stu.photoUrl).length <= 28000))
        ? { photoUrl: String(stu.photoUrl).trim() }
        : {}),
      ...(nstaLoggedInIds.has(stu.id) ? { nstaAppLoggedIn: true } : {}),
    };

    studentLookup.push({
      ...stuSummary,
      ...(phoneLast4List.length > 0 ? { phoneLast4: phoneLast4List } : {}),
    });

    for (const p10 of phones) {
      if (!parentMap[p10]) {
        parentMap[p10] = {
          parentName: stu.fatherName || stu.motherName || "Parent / Guardian",
          students: [],
        };
      }
      if (stuSummary.nstaAppLoggedIn) {
        parentMap[p10].hasNstaAppLoggedIn = true;
      }
      if (
        !parentMap[p10].students.some(
          (x) => x.name === stuSummary.name && x.className === stuSummary.className
        )
      ) {
        parentMap[p10].students.push(stuSummary);
      }
    }
  }

  // 6. Fee totals for Staff Assistant
  let todayFeeCollected = 0;
  let monthFeeCollected = 0;
  let pendingDuesTotal = 0;
  for (const f of (feeRecords || []) as MonthlyFee[]) {
    if (!f || f.cancelled) continue;
    if (isFeePaidRecord(f)) {
      const amt = getFeeCollectedAmount(f);
      const pd = getFeePaidDateStr(f);
      if (pd === todayDate) todayFeeCollected += amt;
      if (pd.startsWith(monthPrefix)) monthFeeCollected += amt;
      if (Number(f.balanceDue || 0) > 0) pendingDuesTotal += Number(f.balanceDue || 0);
    } else {
      pendingDuesTotal += Number(f.balanceDue || f.amount || 0);
    }
  }

  const staffSummary = {
    date: todayDate,
    totalStudents: students.length,
    todayPresent: todayPresentCount,
    todayAbsent: todayAbsentCount,
    todayNotMarked: todayNotMarkedCount,
    classWiseAttendance: Array.from(classBuckets.values()),
    todayFeeCollected,
    monthFeeCollected,
    pendingDuesTotal,
    syncedLabel: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
  };

  // 7. Notices
  const topNotices = [...((noticeRecords || []) as SchoolNotice[])]
    .sort((a, b) =>
      String(b.date || b.createdAt || "").localeCompare(String(a.date || a.createdAt || ""))
    )
    .slice(0, 5)
    .map((n) => ({
      title: n.title || "Notice",
      content: String(n.content || "").slice(0, 220),
      type: n.type || "notice",
      date: n.date || "",
    }));

  // 8. Class-wise Fee Chart (aligned 1:1 with Website /fees: active-session filter, deduplication, DPS lakh-scale sanitization, and Class Nursery–X completeness)
  const allowDemoClasses = shouldUseDemoForSchool(schoolId);
  const rawValidClasses = (Array.isArray(classList) ? classList : []).filter(
    (c) => c && c.name && (allowDemoClasses || !isDemoRecord(c))
  );
  const isLifeMaker =
    isLifeMakerSchool(effectiveSchool) ||
    schoolId === "MySyHGP5AguNdisdPKRu" ||
    String(effectiveSchool?.name || "").toLowerCase().includes("life maker");
  const defaultPosterClasses = isLifeMaker ? buildDefaultClassesFrom2027Chart(schoolId) : [];
  const rawPool = rawValidClasses.length > 0 ? rawValidClasses : defaultPosterClasses;

  const validSessions = (Array.isArray(sessionsList) ? sessionsList : []).filter(
    (s) => allowDemoClasses || (!isDemoRecord(s) && !String(s?.id || "").toLowerCase().startsWith("demo_"))
  );
  const sessionPool = validSessions.length > 0 ? validSessions : sessionsList || [];
  const explicitActiveSession = sessionPool.find((s) => s?.active);
  const activeSessionObj = (() => {
    if (explicitActiveSession) {
      const hasClasses = rawPool.some((c) => c.sessionId === explicitActiveSession.id);
      if (hasClasses || !rawPool.some((c) => Boolean(c.sessionId))) return explicitActiveSession;
    }
    const sortedSess = [...sessionPool].sort((a, b) =>
      String(b?.name || b?.startDate || "").localeCompare(String(a?.name || a?.startDate || ""))
    );
    return (
      sortedSess.find((s) => rawPool.some((c) => c.sessionId === s.id)) ||
      explicitActiveSession ||
      sortedSess[0] ||
      null
    );
  })();

  const cleanTargetSessionName = resolveWebsiteAdmissionSessionLabel({
    school: effectiveSchool,
    activeSession: activeSessionObj,
    sessions: sessionPool,
  });
  const matchingTargetSession = sessionPool.find(
    (s) =>
      formatCleanSessionName(s?.name) === cleanTargetSessionName &&
      rawPool.some((c) => c.sessionId === s.id)
  );
  const activeSid = matchingTargetSession?.id || activeSessionObj?.id;
  const sessionMatched = activeSid ? rawPool.filter((c) => c.sessionId === activeSid) : [];
  const candidatePool: SchoolClass[] = sessionMatched.length > 0 ? [...sessionMatched] : [...rawPool];

  if (isLifeMaker) {
    const existingKeys = new Set(
      candidatePool.map((c) => normalizeClassNameForChart(c.name) || c.name.trim().toLowerCase())
    );
    for (const fallbackCls of rawPool) {
      const k = normalizeClassNameForChart(fallbackCls.name) || fallbackCls.name.trim().toLowerCase();
      if (k && !existingKeys.has(k)) {
        candidatePool.push(fallbackCls);
        existingKeys.add(k);
      }
    }
    for (const posterCls of defaultPosterClasses) {
      const k = normalizeClassNameForChart(posterCls.name);
      if (k && !existingKeys.has(k)) {
        candidatePool.push(posterCls);
        existingKeys.add(k);
      }
    }
  }

  const dedupedFeeClasses = new Map<string, { cls: SchoolClass; score: number }>();
  for (const rawCls of candidatePool) {
    const rawCorrupted = isLifeMaker && hasCorruptedDpsPresetFees(rawCls.feeStructure);
    const cls = resolveEffectiveClassForAdmission(rawCls, effectiveSchool);
    const posterRow = isLifeMaker ? getPosterFeeRowForClass(cls.name) : null;
    const chartKey = normalizeClassNameForChart(cls.name);
    const normName =
      chartKey ||
      String(cls.name || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
    const normStream = String(cls.stream || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
    const dedupKey = `${normName}|${normStream}`;
    if (!normName) continue;

    const normalizedDisplayName = posterRow?.displayName
      ? posterRow.displayName
      : chartKey === "NURSERY" && /^nur\.?$/i.test((cls.name || "").trim())
      ? "Nursery"
      : cls.name;
    const normalizedCls = normalizedDisplayName !== cls.name ? { ...cls, name: normalizedDisplayName } : cls;

    const score =
      (rawCorrupted ? -20 : 10) +
      (activeSid && normalizedCls.sessionId === activeSid ? 8 : 0) +
      (posterRow && normalizedCls.name.trim().toLowerCase() === posterRow.displayName.toLowerCase() ? 3 : 0) +
      (Number(normalizedCls.feeStructure?.tuitionFee ?? normalizedCls.defaultFee ?? 0) > 0 ? 2 : 0) +
      (normalizedCls.feeStructure ? 1 : 0);

    const prev = dedupedFeeClasses.get(dedupKey);
    if (!prev || score > prev.score) {
      dedupedFeeClasses.set(dedupKey, { cls: normalizedCls, score });
    }
  }

  const sortedFeeClasses = sortSchoolClasses(
    Array.from(dedupedFeeClasses.values()).map((entry) => entry.cls)
  ).slice(0, 30);

  const admissionOfferCfg = effectiveSchool.websiteConfig?.admissionOffer;

  const feeChart =
    sortedFeeClasses.length > 0
      ? sortedFeeClasses.map((c) => {
          const fs = c.feeStructure;
          const fallbackRow = isLifeMaker ? getPosterFeeRowForClass(c.name) : undefined;
          const simple = extractSimpleFeeValues(fs);
          const groups = normalizeFeeGroups(fs, Number(fs?.tuitionFee ?? c.defaultFee ?? fallbackRow?.tuitionFee ?? 0));
          const pkg = computeClassAdmissionOfferBreakdown(c, admissionOfferCfg, { excludeTuition: false });

          const hasConfiguredHeads =
            simple.tuitionFee > 0 ||
            simple.registrationFee > 0 ||
            simple.admissionFee > 0 ||
            simple.examinationFee > 0 ||
            simple.diaryKitFee > 0 ||
            simple.developmentCharge > 0 ||
            simple.annualCharges > 0;

          const tuition =
            simple.tuitionFee ||
            Number(fs?.tuitionFee ?? c.defaultFee ?? fallbackRow?.tuitionFee ?? 0);
          const exam =
            simple.examinationFee ||
            Number((fs as any)?.examFee ?? fs?.examinationFee ?? (!hasConfiguredHeads ? fallbackRow?.examinationFee || 0 : 0));
          const reg =
            simple.registrationFee ||
            Number((fs as any)?.registrationFee ?? (!hasConfiguredHeads ? fallbackRow?.registrationFee || 0 : 0));
          const adm =
            simple.admissionFee ||
            Number(fs?.admissionFee ?? (!hasConfiguredHeads ? fallbackRow?.admissionFee || 0 : 0));
          const kit =
            simple.diaryKitFee ||
            Number((fs as any)?.diaryKitTotal ?? 0) ||
            Number(fs?.diaryCharge || 0) +
              Number(fs?.idCardCharge || 0) +
              Number(fs?.tieBeltCharge || 0) +
              Number(fs?.progressFolderCharge || 0) ||
            (!hasConfiguredHeads ? Number(fallbackRow?.diaryKitTotal || 0) : 0);
          const dev =
            simple.developmentCharge ||
            Number(fs?.developmentCharge ?? (!hasConfiguredHeads ? fallbackRow?.developmentCharge || 0 : 0));
          const annualCharges =
            simple.annualCharges ||
            Number(fs?.annualCharges ?? (!hasConfiguredHeads ? Number((fallbackRow as any)?.annualCharges || 0) : 0));

          const handledLegacyKeys = new Set([
            "tuitionFee",
            "registrationFee",
            "admissionFee",
            "examinationFee",
            "diaryCharge",
            "idCardCharge",
            "tieBeltCharge",
            "progressFolderCharge",
            "cautionMoney",
            "developmentCharge",
            "annualCharges",
            "busFee",
          ]);
          const customItems: Array<{ label: string; amount: number; billingSection: string }> = [];
          let extraCharges = 0;
          for (const g of groups) {
            if (g.enabled === false || g.billingSection === "optional" || g.billingSection === "monthly") continue;
            for (const it of g.items || []) {
              if (it.enabled === false || it.isUserOptional) continue;
              if (it.legacyKey && handledLegacyKeys.has(it.legacyKey)) continue;
              const amt = Math.max(0, Number(it.amount || 0));
              if (amt > 0) {
                extraCharges += amt;
                customItems.push({
                  label: String(it.name || g.title || "Other Charge").trim(),
                  amount: amt,
                  billingSection: String(g.billingSection || "annual"),
                });
              }
            }
          }

          // Match Website /fees & Admission Portal ("1st Month Advance Tuition Mandatory" included in Grand Total)
          const includeMonthlyInAdm = true;
          const baseSumWithTuition = tuition + exam + reg + adm + kit + dev + annualCharges + extraCharges;
          const totalWithTuition =
            pkg.offerDiscountTotal > 0 && pkg.discountedTotal > 0
              ? pkg.discountedTotal
              : baseSumWithTuition;

          return {
            className: fallbackRow?.displayName || c.name,
            tuitionFee: tuition,
            examFee: exam,
            registrationFee: reg,
            admissionFee: adm,
            diaryKitTotal: kit,
            developmentCharge: dev,
            annualCharges,
            extraCharges,
            includeMonthlyInAdmission: includeMonthlyInAdm,
            ...(pkg.offerDiscountTotal > 0
              ? {
                  offerDiscountPct: pkg.discountPercent,
                  offerDiscountAmount: pkg.offerDiscountTotal,
                }
              : {}),
            ...(customItems.length > 0 ? { customItems: customItems.slice(0, 10) } : {}),
            totalWithTuition,
          };
        })
      : LIFE_MAKER_2027_28_FEE_CHART.map((row) => ({
          className: row.displayName,
          tuitionFee: row.tuitionFee,
          examFee: row.examinationFee,
          registrationFee: row.registrationFee,
          admissionFee: row.admissionFee || 0,
          diaryKitTotal: row.diaryKitTotal,
          developmentCharge: row.developmentCharge,
          annualCharges: 0,
          extraCharges: 0,
          includeMonthlyInAdmission: true,
          totalWithTuition: row.totalWithTuition,
        }));

  // 9. Active Bus Routes & Stops (including per-village Van fee override)
  const busRoutes = (transportData.routes || [])
    .filter((r) => r && r.active !== false)
    .slice(0, 15)
    .map((r) => ({
      routeName: r.routeName,
      busNumber: r.busNumber,
      driverName: r.driverName,
      driverPhone: r.driverPhone,
      monthlyFee: Number(r.monthlyFee || 0),
      stops: (r.stops || [])
        .map(
          (st) =>
            `${st.stopName}${st.monthlyFeeOverride ? ` [₹${Number(st.monthlyFeeOverride)}/mo]` : ""}${st.pickupTime ? ` (${st.pickupTime})` : ""}`
        )
        .slice(0, 30),
      stopDetails: (r.stops || []).slice(0, 30).map((st) => ({
        stopName: String(st.stopName || "").trim(),
        pickupTime: st.pickupTime || "",
        dropTime: st.dropTime || "",
        monthlyFee: Number(st.monthlyFeeOverride || r.monthlyFee || 0),
        ...(st.distanceKm !== undefined ? { distanceKm: Number(st.distanceKm) } : {}),
      })),
    }));

  // 10. Exam Timetables (Published Admit Card Schedules with Structured Timetable)
  const examTimetablesFromSchedules = Array.from(publishedAdmitScheduleByClass.values()).map((sched) => {
    const dates = (sched.timetable || []).map((t) => t.date).filter(Boolean).sort();
    return {
      classId: sched.classId,
      examName: sched.examName,
      className: sched.className || classById.get(sched.classId)?.name || sched.classId,
      sessionName: sched.sessionName || "2026-27",
      examStartDate: dates[0] || "",
      examEndDate: dates[dates.length - 1] || "",
      centerName: sched.centerName || "",
      published: true,
      publishedAt: sched.publishedAt || sched.updatedAt || "",
      subjects: (sched.timetable || [])
        .slice(0, 12)
        .map((t) => `${t.date}: ${t.subject}${t.time ? ` (${t.time})` : ""}`),
      timetable: (sched.timetable || []).slice(0, 12).map((t) => ({
        subject: t.subject || "",
        date: t.date || "",
        time: t.time || "",
        room: t.room || "",
        sitting: t.sitting || "",
        reportingTime: t.reportingTime || "",
        ...(t.secondSubject ? { secondSubject: t.secondSubject } : {}),
        ...(t.secondTime ? { secondTime: t.secondTime } : {}),
      })),
    };
  });
  const examTimetables = examTimetablesFromSchedules.slice(0, 12);

  // 11. Upcoming & Recent School Holidays
  const holidays = [...((holidayRecords || []) as SchoolHoliday[])]
    .filter((h) => h && (h.endDate >= todayDate || h.startDate >= todayDate))
    .sort((a, b) => String(a.startDate || "").localeCompare(String(b.startDate || "")))
    .slice(0, 12)
    .map((h) => ({
      title: h.title,
      startDate: h.startDate,
      endDate: h.endDate || h.startDate,
      days: Number(h.days || 1),
      type: h.type || "festival",
      ...(h.description ? { description: String(h.description).slice(0, 120) } : {}),
    }));

  // 12. Teachers & Class Teachers (public academic mapping only — no private phone numbers)
  const teachers = [...((teacherRecords || []) as SchoolTeacher[])]
    .filter((t) => t && t.active !== false && t.name)
    .slice(0, 25)
    .map((t) => ({
      name: t.name,
      ...(t.designation ? { designation: t.designation } : {}),
      ...(t.assignedClassName
        ? { classTeacherOf: t.assignedClassName }
        : t.assignedClassId && classById.get(t.assignedClassId)?.name
        ? { classTeacherOf: classById.get(t.assignedClassId)!.name }
        : {}),
      subjects: Array.isArray(t.subjects) ? t.subjects.slice(0, 6) : [],
    }));

  // 12b. Internal Staff & Bus Driver 10-digit phones (strictly for Bot Silent Shield — never exposed publicly)
  const staffIgnorePhoneSet = new Set<string>();
  for (const t of (teacherRecords || []) as SchoolTeacher[]) {
    if (!t || t.active === false) continue;
    const p10 = normalize10(t.phone);
    if (p10) staffIgnorePhoneSet.add(p10);
  }
  for (const r of transportData.routes || []) {
    if (!r || r.active === false) continue;
    const dp10 = normalize10(r.driverPhone);
    if (dp10) staffIgnorePhoneSet.add(dp10);
  }
  const staffIgnorePhones = Array.from(staffIgnorePhoneSet);

  // 13. Weekly Class Timetable Summary
  const timetables: Array<{ className: string; schedule: Record<string, string> }> = [];
  if (rawTimetables && typeof rawTimetables === "object") {
    for (const [rawKey, dayMap] of Object.entries(rawTimetables)) {
      if (!dayMap || typeof dayMap !== "object") continue;
      const baseKey = rawKey.split("__sec_")[0];
      const clsMatch = classById.get(baseKey);
      const secMatch = rawKey.includes("__sec_") ? ` (${rawKey.split("__sec_")[1]})` : "";
      const displayClsName = `${clsMatch?.name || baseKey}${secMatch}`;
      const scheduleSummary: Record<string, string> = {};
      for (const [dayName, periods] of Object.entries(dayMap)) {
        if (!Array.isArray(periods) || periods.length === 0) continue;
        const pLine = periods
          .filter((p) => p && (p.subjectName || p.isBreak))
          .slice(0, 8)
          .map((p) =>
            p.isBreak
              ? `Break (${p.startTime || ""}-${p.endTime || ""})`
              : `P${p.periodNumber}: ${p.subjectName}${p.teacherName ? ` [${p.teacherName}]` : ""} (${p.startTime || ""})`
          )
          .join(", ");
        if (pLine) scheduleSummary[dayName] = pLine;
      }
      if (Object.keys(scheduleSummary).length > 0) {
        timetables.push({ className: displayClsName, schedule: scheduleSummary });
      }
      if (timetables.length >= 16) break;
    }
  }

  // 14. School Official UPI & Payment Info
  const cleanSchoolUpi = String(school.upiId || (school as any).bankUpiId || "").trim();
  const schoolUpiInfo = {
    upiId: cleanSchoolUpi,
    payeeName: school.name || "Life Maker Public School",
    portalUrl: "https://lmps27.vercel.app",
  };

  const count = Object.keys(parentMap).length;
  const noticeCount = topNotices.length;
  const syncedAt = new Date().toISOString();

  const discountSlabs = getSchoolFeeDiscountSlabs(schoolId, school);
  const earlyBirdHeadline = formatSlabsHeadline(discountSlabs);
  const discountInfo = {
    earlyBirdHeadline:
      earlyBirdHeadline ||
      "स्लिप पर पूरा 100% शुल्क रहता है; 10 तारीख तक मासिक फीस जमा करने पर 5% डिस्काउंट मिल जाएगा (10 तारीख के बाद पूरा 100% शुल्क देय होगा)।",
    entranceNote:
      "Registration fee par 40%-50% OFF (2027-28 Admission Offer) aur Free Online Entrance Test me achhe marks par merit scholarship uplabdh hai.",
    siblingNote:
      "नए भाई-बहन (Sibling) खाते में डिफ़ॉल्ट कोई छूट चालू नहीं रहती (OFF)। एडमिन द्वारा स्वीकृत भाई-बहन छूट (10% / 25% / 50% / Custom) केवल महीने की 5 तारीख तक जमा करने पर ही मिलती है — 5 तारीख के बाद कोई छूट नहीं, पूरा 100% शुल्क देय होता है।",
  };

  const openingDate = billingSchedule.schoolOpeningDate;
  const openingNote = billingSchedule.schoolOpeningNote;

  const rawSchoolLogo = getSavedSchoolLogo(effectiveSchool.logoUrl, schoolId);
  const [
    safeSchoolLogoUrl,
    safePrincipalSigUrl,
    safeDirectorSigUrl,
    safeManagerSigUrl,
    safeAccountantSigUrl,
    safeExamControllerSigUrl,
  ] = await Promise.all([
    normalizeImageForBotSync(rawSchoolLogo, 220, 65000),
    normalizeImageForBotSync(effectiveSchool.principalSignatureUrl, 220, 40000),
    normalizeImageForBotSync(effectiveSchool.directorSignatureUrl, 220, 40000),
    normalizeImageForBotSync(effectiveSchool.managerSignatureUrl, 220, 40000),
    normalizeImageForBotSync(effectiveSchool.accountantSignatureUrl, 220, 40000),
    normalizeImageForBotSync(effectiveSchool.examControllerSignatureUrl, 220, 40000),
  ]);

  await saveSchoolSubdoc(schoolId, "whatsapp_bot_directory", {
    id: "main",
    schoolId,
    parents: parentMap,
    studentLookup,
    parentCount: count,
    notices: topNotices,
    staffSummary,
    feeChart,
    busRoutes,
    examTimetables,
    holidays,
    teachers,
    staffIgnorePhones,
    timetables,
    schoolUpiInfo,
    discountInfo,
    schoolMeta: {
      name: effectiveSchool.name || "Life Maker Public School",
      address: effectiveSchool.address || "Affour, Nagra, Saran",
      phone: effectiveSchool.phone || "9525400122, 9835763641",
      ...(effectiveSchool.email ? { email: String(effectiveSchool.email).trim() } : {}),
      ...(effectiveSchool.tagline ? { tagline: String(effectiveSchool.tagline).trim() } : {}),
      ...(safeSchoolLogoUrl ? { logoUrl: safeSchoolLogoUrl } : {}),
      ...(safePrincipalSigUrl ? { principalSignatureUrl: safePrincipalSigUrl } : {}),
      ...(safeDirectorSigUrl ? { directorSignatureUrl: safeDirectorSigUrl } : {}),
      ...(safeManagerSigUrl ? { managerSignatureUrl: safeManagerSigUrl } : {}),
      ...(safeAccountantSigUrl ? { accountantSignatureUrl: safeAccountantSigUrl } : {}),
      ...(safeExamControllerSigUrl ? { examControllerSignatureUrl: safeExamControllerSigUrl } : {}),
      ...(effectiveSchool.affiliation ? { affiliation: String(effectiveSchool.affiliation).trim() } : {}),
      ...(effectiveSchool.principalName ? { principalName: String(effectiveSchool.principalName).trim() } : {}),
      ...(effectiveSchool.directorName ? { directorName: String(effectiveSchool.directorName).trim() } : {}),
      ...(effectiveSchool.managerName ? { managerName: String(effectiveSchool.managerName).trim() } : {}),
      ...(effectiveSchool.accountantName ? { accountantName: String(effectiveSchool.accountantName).trim() } : {}),
      ...(effectiveSchool.examControllerName ? { examControllerName: String(effectiveSchool.examControllerName).trim() } : {}),
      ...(effectiveSchool.signatureRouting ? { signatureRouting: effectiveSchool.signatureRouting } : {}),
      ...(String(loadedBotConfig?.appDownloadUrl || "").trim()
        ? {
            appDownloadUrl: String(loadedBotConfig.appDownloadUrl).trim(),
          }
        : {}),
      strictPublishGate: true,
      discountSlabs,
      schoolOpeningDate: openingDate,
      classesStartDate: billingSchedule.classesStartDate,
      schoolOpeningNote: openingNote,
      openingDateActiveForBot: billingSchedule.openingDateActiveForBot === true,
      classesStartDateActiveForBot: billingSchedule.classesStartDateActiveForBot === true,
      monthlyFeeBillingMode: billingSchedule.monthlyFeeBillingMode,
      monthlyFeeStartMonth: billingSchedule.monthlyFeeStartMonth,
      monthlyFeeSlipStartDate: billingSchedule.monthlyFeeSlipStartDate,
      holdFeeSlipsUntilOpening: billingSchedule.holdFeeSlipsUntilOpening,
    },
    syncedAt,
  });

  // Update config metadata counts if config doc exists
  try {
    const mainCfg = loadedBotConfig;
    if (mainCfg) {
      const nextCfg = {
        ...mainCfg,
        id: "main",
        schoolId,
        lastDirectorySyncAt: syncedAt,
        syncedParentCount: count,
        syncedNoticeCount: noticeCount,
        updatedAt: syncedAt,
      };
      try {
        localStorage.setItem(`school_whatsapp_bot_cfg_${schoolId}`, JSON.stringify([nextCfg]));
      } catch {}
      await saveSchoolSubdoc(schoolId, "whatsapp_bot_config", nextCfg);
    }
  } catch {}

  void syncSchoolBillingConfigForPush({
    schoolId,
    schoolOpeningDate: openingDate,
    classesStartDate: billingSchedule.classesStartDate,
    monthlyFeeBillingMode: billingSchedule.monthlyFeeBillingMode,
    monthlyFeeStartMonth: billingSchedule.monthlyFeeStartMonth,
    monthlyFeeSlipStartDate: billingSchedule.monthlyFeeSlipStartDate,
    holdFeeSlipsUntilOpening: billingSchedule.holdFeeSlipsUntilOpening,
  });

  try {
    localStorage.setItem(`wa_bot_autosync_ts_${schoolId}`, String(Date.now()));
  } catch {}

  return {
    parentCount: count,
    noticeCount,
    busRouteCount: busRoutes.length,
    feeChartCount: feeChart.length,
    examTimetableCount: examTimetables.length,
    holidayCount: holidays.length,
    teacherCount: teachers.length,
    timetableCount: timetables.length,
    syncedAt,
  };
}

const AUTO_SYNC_INTERVAL_MS = 4 * 60 * 1000; // 4 minutes fallback
let activeAutoSyncPromise: Promise<void> | null = null;
const instantBotSyncTimers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Trigger an immediate debounced WhatsApp Bot directory sync whenever
 * students, fees, notices, or settings change in APK or Web.
 */
export function scheduleInstantWhatsAppBotSync(schoolId: string, delayMs = 2500): void {
  if (!schoolId || isDemoSchoolId(schoolId)) return;
  const prev = instantBotSyncTimers.get(schoolId);
  if (prev) clearTimeout(prev);

  const timer = setTimeout(() => {
    instantBotSyncTimers.delete(schoolId);
    void (async () => {
      try {
        const [{ whenSchoolIdbReady }, schoolFb] = await Promise.all([
          import("./schoolIndexedDb"),
          import("../school-firebase"),
        ]);
        await whenSchoolIdbReady();
        const schoolObj =
          schoolFb.getLocalSchools().find((s) => s.id === schoolId) ||
          ({ id: schoolId, name: "Life Maker Public School" } as any);
        const students = schoolFb.getLocalStudents(schoolId).filter((s: any) => s && s.active !== false);
        if (students.length > 0) {
          await syncSchoolDataToWhatsAppBot(schoolObj, students);
        }
      } catch {}
    })();
  }, delayMs);

  instantBotSyncTimers.set(schoolId, timer);
}

export async function maybeAutoSyncWhatsAppBotDirectory(
  school: School | null | undefined,
  students: SchoolStudent[]
): Promise<void> {
  if (!school?.id || isDemoSchoolId(school.id) || !Array.isArray(students) || students.length === 0) {
    return;
  }
  try {
    const lastTs = Number(localStorage.getItem(`wa_bot_autosync_ts_${school.id}`) || 0);
    if (lastTs > 0 && Date.now() - lastTs < AUTO_SYNC_INTERVAL_MS) {
      return;
    }
  } catch {}

  if (activeAutoSyncPromise) return activeAutoSyncPromise;

  activeAutoSyncPromise = syncSchoolDataToWhatsAppBot(school, students)
    .then(() => {})
    .catch(() => {})
    .finally(() => {
      activeAutoSyncPromise = null;
    });

  return activeAutoSyncPromise;
}
