import type {
  AttendanceRecord,
  ExamEntry,
  MonthlyFee,
  School,
  SchoolAdmitCardConfig,
  SchoolClass,
  SchoolHoliday,
  SchoolHomework,
  SchoolNotice,
  SchoolStudent,
  SchoolTeacher,
  TimetablePeriod,
} from "../school-types";
import {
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
  getSchoolFeeHistory,
  getSchoolHolidays,
  getStudentAcknowledgedLeaves,
  getTeachers,
  isDemoSchoolId,
  todayStr,
} from "../school-firebase";
import {
  getFeeCollectedAmount,
  getFeePaidDateStr,
  isFeePaidRecord,
} from "./paymentBreakdown";
import { loadTransportData } from "./schoolTransportStore";
import { LIFE_MAKER_2027_28_FEE_CHART } from "./schoolFeeChart2027";
import { formatSlabsHeadline, getSchoolFeeDiscountSlabs } from "./feeDiscountSlabs";
import { formatSiblingConcessionLabel, hasPaidSiblingConcession, SIBLING_CONCESSION_CUTOFF_DAY } from "./familyFeeEngine";
import {
  loadSchoolSettingBlob,
  loadSchoolSubcollection,
  saveSchoolSubdoc,
} from "./schoolCloudSync";
import { getSavedSchoolLogo } from "./schoolLogoUtils";

const normalize10 = (raw?: string | null): string => {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
};

export interface SyncedBotReceiptDetail {
  receiptNo: string;
  month?: string;
  monthLabel?: string;
  amount: number;
  balanceDue: number;
  paidDate?: string;
  paymentMode?: string;
  receiptCategory?: "admission" | "monthly" | "store_fee_sync";
  feeItems?: Array<{ label: string; amount: number }>;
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
  upcomingExamSchedule?: string;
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
    attRecords,
    feeRecords,
    hwRecords,
    noticeRecords,
    examRecords,
    admitConfigs,
    classList,
    transportData,
    holidayRecords,
    teacherRecords,
    rawTimetables,
    studentLeaveRecords,
    classLectureRecords,
  ] = await Promise.all([
    getAllSchoolAttendance(schoolId).catch(() => getLocalAttendance(schoolId) || []),
    getAllSchoolFeeReceiptsRaw(schoolId).catch(() =>
      getSchoolFeeHistory(schoolId).catch(() => getLocalFees(schoolId) || [])
    ),
    getHomework(schoolId).catch(() => [] as SchoolHomework[]),
    getNotices(schoolId).catch(() => [] as SchoolNotice[]),
    getExams(schoolId).catch(() => [] as ExamEntry[]),
    getAdmitCardConfigs(schoolId).catch(() => [] as SchoolAdmitCardConfig[]),
    getClasses(schoolId).catch(() => [] as SchoolClass[]),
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
  ]);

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

  const buildFeeNumericSummary = (studentId: string) => {
    const list = feesByStudent.get(studentId) || [];
    let totalPaidThisSession = 0;
    for (const f of list) {
      totalPaidThisSession += getFeeCollectedAmount(f);
    }
    const unpaidList = list.filter((f) => !isFeePaidRecord(f) || Number(f.balanceDue || 0) > 0);
    if (unpaidList.length === 0) {
      return {
        pendingDueAmount: 0,
        monthlyAmount: 0,
        oldArrears: 0,
        feeMonth: "",
        pendingMonths: [] as string[],
        totalPaidThisSession,
      };
    }
    let totalDue = 0;
    const pendingMonths: string[] = [];
    for (const f of unpaidList) {
      const bal = Number(f.balanceDue || 0);
      const dueAmt = bal > 0 ? bal : (f.paid ? 0 : Number(f.amount || 0));
      totalDue += dueAmt;
      if (dueAmt > 0) {
        const tag = f.feeType === "admission" || f.receiptCategory === "admission" ? "Admission Due" : f.month || "Due";
        pendingMonths.push(`${tag}: ₹${dueAmt.toLocaleString("en-IN")}`);
      }
    }
    const latestUnpaid = unpaidList[unpaidList.length - 1];
    const monthly = Number(latestUnpaid?.monthlyAmount || latestUnpaid?.amount || 0);
    const arrears = Math.max(0, totalDue - monthly);
    return {
      pendingDueAmount: Math.max(0, totalDue),
      monthlyAmount: monthly,
      oldArrears: arrears,
      feeMonth: String(latestUnpaid?.month || ""),
      pendingMonths: pendingMonths.slice(-6),
      totalPaidThisSession,
    };
  };

  const buildFeeStatusText = (studentId: string): string => {
    const list = feesByStudent.get(studentId) || [];
    if (list.length === 0) return "Koi pending fee record nahi mila";
    const unpaidList = list.filter((f) => !isFeePaidRecord(f) || Number(f.balanceDue || 0) > 0);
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
    const rawItems = Array.isArray(r.items)
      ? r.items
          .map((it: any) => ({
            label: String(it?.description || it?.label || it?.name || "School Fee").trim(),
            amount: Number(it?.paid ?? it?.due ?? it?.amount ?? 0),
          }))
          .filter((it: { label: string; amount: number }) => it.label && it.amount > 0)
          .slice(0, 6)
      : undefined;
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

  // 4. Exam results per studentId (latest exam with subject breakdown)
  const examBucketsByStudent = new Map<
    string,
    Map<string, { examName: string; latestDate: string; subjects: string[]; obtained: number; max: number }>
  >();

  for (const ex of (examRecords || []) as ExamEntry[]) {
    if (!ex?.studentMarks || !ex.examName) continue;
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
        obtained: 0,
        max: 0,
      };
      if (ex.examDate && ex.examDate > cur.latestDate) cur.latestDate = ex.examDate;
      const maxM = Number(ex.maxMarks || 0);
      const gotM = markObj.absent ? 0 : Number(markObj.marks || 0);
      cur.max += maxM;
      cur.obtained += gotM;
      cur.subjects.push(
        `${ex.subjectName || "Subject"}: ${markObj.absent ? "Absent" : `${gotM}/${maxM}`}`
      );
      stuExams.set(key, cur);
    }
  }

  const getAllExamSummaries = (stuId: string): { latest?: string; all: string[] } => {
    const map = examBucketsByStudent.get(stuId);
    if (!map || map.size === 0) return { all: [] };
    const sorted = Array.from(map.values()).sort((a, b) =>
      String(b.latestDate || "").localeCompare(String(a.latestDate || ""))
    );
    const all = sorted.slice(0, 5).map((ex) => {
      const pct = ex.max > 0 ? Math.round((ex.obtained / ex.max) * 100) : 0;
      const subjText = ex.subjects.slice(0, 7).join(", ");
      return `${ex.examName}${ex.latestDate ? ` (${ex.latestDate})` : ""}: Total ${ex.obtained}/${ex.max} (${pct}%) [${subjText}]`;
    });
    return { latest: all[0], all };
  };

  // 4b. Class Lectures, Student Leaves, Exam Schedules & Teacher Maps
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

  const admitScheduleByClass = new Map<string, string>();
  for (const cfg of (admitConfigs || []) as SchoolAdmitCardConfig[]) {
    if (!cfg?.classId || admitScheduleByClass.has(cfg.classId)) continue;
    const subs = (cfg.timetable || []).slice(0, 6).map((t) => `${t.date}: ${t.subject} (${t.time || ""})`).join(" | ");
    admitScheduleByClass.set(cfg.classId, `${cfg.examName} (${cfg.examStartDate || ""} to ${cfg.examEndDate || ""})${subs ? `: ${subs}` : ""}`);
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
  const parentMap: Record<string, { parentName: string; students: SyncedBotStudentSummary[] }> = {};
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
      ...(feeNumeric.monthlyAmount > 0 ? { monthlyAmount: feeNumeric.monthlyAmount } : {}),
      ...(feeNumeric.oldArrears > 0 ? { oldArrears: feeNumeric.oldArrears } : {}),
      ...(feeNumeric.feeMonth ? { feeMonth: feeNumeric.feeMonth } : {}),
      ...(feeNumeric.pendingMonths.length > 0 ? { pendingMonths: feeNumeric.pendingMonths } : {}),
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
      ...(upcomingExamSchedule ? { upcomingExamSchedule } : {}),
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
        (String(stu.photoUrl).startsWith("data:image/") && String(stu.photoUrl).length <= 28000))
        ? { photoUrl: String(stu.photoUrl).trim() }
        : {}),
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

  // 8. Class-wise Fee Chart (prefer live SchoolClass feeStructure, fallback to official 2027-28 poster chart)
  const feeChart =
    classList && classList.length > 0
      ? classList.slice(0, 16).map((c) => {
          const fs = c.feeStructure;
          const tuition = Number(fs?.tuitionFee ?? c.defaultFee ?? 0);
          const exam = Number((fs as any)?.examFee ?? fs?.examinationFee ?? 0);
          const hasSeparateReg = (fs as any)?.registrationFee !== undefined;
          const reg = Number((fs as any)?.registrationFee ?? fs?.admissionFee ?? 0);
          const adm = hasSeparateReg ? Number(fs?.admissionFee ?? 0) : 0;
          const kit = Number((fs as any)?.diaryKitTotal ?? 0);
          const dev = Number(fs?.developmentCharge ?? 0);
          return {
            className: c.name,
            tuitionFee: tuition,
            examFee: exam,
            registrationFee: reg,
            admissionFee: adm,
            diaryKitTotal: kit,
            developmentCharge: dev,
            totalWithTuition: tuition + exam + reg + adm + kit + dev,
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
          totalWithTuition: row.totalWithTuition,
        }));

  // 9. Active Bus Routes & Stops
  const busRoutes = (transportData.routes || [])
    .filter((r) => r && r.active !== false)
    .slice(0, 12)
    .map((r) => ({
      routeName: r.routeName,
      busNumber: r.busNumber,
      driverName: r.driverName,
      driverPhone: r.driverPhone,
      monthlyFee: Number(r.monthlyFee || 0),
      stops: (r.stops || [])
        .map((st) => `${st.stopName}${st.pickupTime ? ` (${st.pickupTime})` : ""}`)
        .slice(0, 10),
    }));

  // 10. Exam Timetables (Admit Card Schedules)
  const examTimetables = (admitConfigs || []).slice(0, 8).map((cfg) => ({
    examName: cfg.examName,
    className: classById.get(cfg.classId)?.name || cfg.classId,
    examStartDate: cfg.examStartDate,
    examEndDate: cfg.examEndDate,
    centerName: cfg.centerName,
    subjects: (cfg.timetable || [])
      .slice(0, 8)
      .map((t) => `${t.date}: ${t.subject} (${t.time || ""})`),
  }));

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

  // Check live config first for schoolOpeningDate / schoolOpeningNote so bot AI & 0-AI always receive it
  let loadedBotConfig: any = null;
  try {
    const cfgList = await loadSchoolSubcollection<any>(
      schoolId,
      "whatsapp_bot_config",
      `school_whatsapp_bot_cfg_${schoolId}`
    );
    loadedBotConfig = Array.isArray(cfgList) ? cfgList.find((x) => x.id === "main") || cfgList[0] : null;
  } catch {}

  const openingDate = String(
    loadedBotConfig?.schoolOpeningDate || (school as any).schoolOpeningDate || ""
  ).trim();
  const openingNote = String(
    loadedBotConfig?.schoolOpeningNote || (school as any).schoolOpeningNote || ""
  ).trim();

  const rawSchoolLogo = getSavedSchoolLogo(school.logoUrl, schoolId);
  const safeSchoolLogoUrl =
    rawSchoolLogo &&
    (rawSchoolLogo.startsWith("https://") ||
      (rawSchoolLogo.startsWith("data:image/") && rawSchoolLogo.length <= 65000))
      ? rawSchoolLogo
      : "";

  const rawPrincipalSig = String(school.principalSignatureUrl || "").trim();
  const safePrincipalSigUrl =
    rawPrincipalSig &&
    (rawPrincipalSig.startsWith("https://") ||
      (rawPrincipalSig.startsWith("data:image/") && rawPrincipalSig.length <= 40000))
      ? rawPrincipalSig
      : "";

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
    timetables,
    schoolUpiInfo,
    discountInfo,
    schoolMeta: {
      name: school.name || "Life Maker Public School",
      address: school.address || "Affour, Nagra, Saran",
      phone: school.phone || "9525400122, 9835763641",
      ...(safeSchoolLogoUrl ? { logoUrl: safeSchoolLogoUrl } : {}),
      ...(safePrincipalSigUrl ? { principalSignatureUrl: safePrincipalSigUrl } : {}),
      ...(school.affiliation ? { affiliation: String(school.affiliation).trim() } : {}),
      ...(school.principalName ? { principalName: String(school.principalName).trim() } : {}),
      schoolOpeningDate: openingDate,
      schoolOpeningNote: openingNote,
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
