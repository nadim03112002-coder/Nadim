import type {
  AttendanceRecord,
  ExamEntry,
  MonthlyFee,
  School,
  SchoolAdmitCardConfig,
  SchoolClass,
  SchoolHomework,
  SchoolNotice,
  SchoolStudent,
} from "../school-types";
import {
  getAllSchoolAttendance,
  getAdmitCardConfigs,
  getClasses,
  getExams,
  getHomework,
  getLocalAttendance,
  getLocalFees,
  getNotices,
  getSchoolFeeHistory,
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
import { loadSchoolSubcollection, saveSchoolSubdoc } from "./schoolCloudSync";

const normalize10 = (raw?: string | null): string => {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
};

export interface SyncedBotStudentSummary {
  name: string;
  className: string;
  rollNo?: string;
  todayAttendance?: string;
  monthlyAttendanceSummary?: string;
  feeStatus?: string;
  latestReceiptInfo?: string;
  recentReceipts?: string[];
  latestHomework?: string;
  homeworkList?: string[];
  latestExamResult?: string;
  busInfo?: string;
}

export interface SyncedBotDirectoryResult {
  parentCount: number;
  noticeCount: number;
  busRouteCount: number;
  feeChartCount: number;
  examTimetableCount: number;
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
  ] = await Promise.all([
    getAllSchoolAttendance(schoolId).catch(() => getLocalAttendance(schoolId) || []),
    getSchoolFeeHistory(schoolId).catch(() => getLocalFees(schoolId) || []),
    getHomework(schoolId).catch(() => [] as SchoolHomework[]),
    getNotices(schoolId).catch(() => [] as SchoolNotice[]),
    getExams(schoolId).catch(() => [] as ExamEntry[]),
    getAdmitCardConfigs(schoolId).catch(() => [] as SchoolAdmitCardConfig[]),
    getClasses(schoolId).catch(() => [] as SchoolClass[]),
    loadTransportData(schoolId).catch(() => ({ drivers: [], routes: [] })),
  ]);

  const classById = new Map<string, SchoolClass>();
  for (const c of classList || []) {
    if (c?.id) classById.set(c.id, c);
  }

  // 1. Attendance map (today + monthly count per studentId)
  const todayAttMap = new Map<string, string>();
  const monthlyAttCounts = new Map<string, { present: number; absent: number; total: number }>();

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

      if (isToday) {
        let label = entry.present ? "Present ✓" : "Absent ✗";
        if (st === "late") label = `Present (Late${entry.inTime ? ` - ${entry.inTime}` : ""})`;
        else if (st === "half_day") label = "Half Day";
        else if (st === "leave") label = "On Leave";
        else if (entry.present && entry.inTime) label = `Present ✓ (${entry.inTime})`;
        todayAttMap.set(stuId, label);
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
      const rNo = r.receiptNo ? `#${r.receiptNo}` : "Paid";
      return `${rNo}${r.month ? ` (${r.month})` : ""}${amt > 0 ? `: ₹${amt.toLocaleString("en-IN")}` : ""}${
        dt ? ` on ${dt}` : ""
      }`;
    });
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

  const getLatestExamSummary = (stuId: string): string | undefined => {
    const map = examBucketsByStudent.get(stuId);
    if (!map || map.size === 0) return undefined;
    const latest = Array.from(map.values()).sort((a, b) =>
      String(b.latestDate || "").localeCompare(String(a.latestDate || ""))
    )[0];
    if (!latest) return undefined;
    const pct = latest.max > 0 ? Math.round((latest.obtained / latest.max) * 100) : 0;
    const subjText = latest.subjects.slice(0, 6).join(", ");
    return `${latest.examName}: Total ${latest.obtained}/${latest.max} (${pct}%) [${subjText}]`;
  };

  // 5. Build Parent Directory + Staff Summary
  const parentMap: Record<string, { parentName: string; students: SyncedBotStudentSummary[] }> = {};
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
      (stu as any).fatherWhatsapp,
      (stu as any).motherPhone,
      (stu as any).emergencyPhone,
    ];
    for (const rp of rawPhones) {
      const p10 = normalize10(rp);
      if (p10.length === 10) phones.add(p10);
    }

    const recentReceipts = buildRecentReceipts(stu.id);
    const hwItems = hwListByClass.get(stu.classId) || [];
    const mAtt = monthlyAttCounts.get(stu.id);
    const monthlyAttendanceSummary = mAtt
      ? `Is mahine ${mAtt.present}/${mAtt.total} din Present (${mAtt.absent} Absent)`
      : undefined;
    const latestExamResult = getLatestExamSummary(stu.id);

    let busInfo: string | undefined;
    if (stu.usesBus) {
      const stuBusId = (stu as any).busId || (stu as any).busRouteId || (stu as any).routeId;
      const rt = stuBusId ? routesById.get(stuBusId) : undefined;
      if (rt) {
        busInfo = `${rt.routeName || rt.busNumber} (Driver: ${rt.driverName || "Staff"}, ${
          rt.driverPhone || ""
        }${stu.busFee ? `, Bus Fee: ₹${stu.busFee}/mo` : rt.monthlyFee ? `, Bus Fee: ₹${rt.monthlyFee}/mo` : ""})`;
      } else if (stu.busFee) {
        busInfo = `School Bus Active (₹${stu.busFee}/month)`;
      } else {
        busInfo = "School Bus Active";
      }
    }

    const stuSummary: SyncedBotStudentSummary = {
      name: stu.name || "Student",
      className: clsName,
      ...(stu.rollNo ? { rollNo: String(stu.rollNo) } : {}),
      todayAttendance: attStr || "Aaj attendance mark nahi hui hai",
      ...(monthlyAttendanceSummary ? { monthlyAttendanceSummary } : {}),
      feeStatus: buildFeeStatusText(stu.id),
      ...(recentReceipts[0] ? { latestReceiptInfo: recentReceipts[0] } : {}),
      ...(recentReceipts.length > 0 ? { recentReceipts } : {}),
      latestHomework: hwItems[0] || "Aaj ka koi naya homework darj nahi hai",
      ...(hwItems.length > 0 ? { homeworkList: hwItems } : {}),
      ...(latestExamResult ? { latestExamResult } : {}),
      ...(busInfo ? { busInfo } : {}),
    };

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
          const reg = Number((fs as any)?.registrationFee ?? fs?.admissionFee ?? 0);
          const kit = Number((fs as any)?.diaryKitTotal ?? 0);
          const dev = Number(fs?.developmentCharge ?? 0);
          return {
            className: c.name,
            tuitionFee: tuition,
            examFee: exam,
            registrationFee: reg,
            diaryKitTotal: kit,
            developmentCharge: dev,
            totalWithTuition: tuition + exam + reg + kit + dev,
          };
        })
      : LIFE_MAKER_2027_28_FEE_CHART.map((row) => ({
          className: row.displayName,
          tuitionFee: row.tuitionFee,
          examFee: row.examinationFee,
          registrationFee: row.registrationFee,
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

  const count = Object.keys(parentMap).length;
  const noticeCount = topNotices.length;
  const syncedAt = new Date().toISOString();

  await saveSchoolSubdoc(schoolId, "whatsapp_bot_directory", {
    id: "main",
    schoolId,
    parents: parentMap,
    parentCount: count,
    notices: topNotices,
    staffSummary,
    feeChart,
    busRoutes,
    examTimetables,
    schoolMeta: {
      name: school.name || "Life Maker Public School",
      address: school.address || "Affour, Nagra, Saran",
      phone: school.phone || "9525400122, 9835763641",
    },
    syncedAt,
  });

  // Update config metadata counts if config doc exists
  try {
    const cfgList = await loadSchoolSubcollection<any>(
      schoolId,
      "whatsapp_bot_config",
      `school_whatsapp_bot_cfg_${schoolId}`
    );
    const mainCfg = Array.isArray(cfgList) ? cfgList.find((x) => x.id === "main") || cfgList[0] : null;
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
    syncedAt,
  };
}

const AUTO_SYNC_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
let activeAutoSyncPromise: Promise<void> | null = null;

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
