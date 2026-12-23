import type {
  MonthlyFee,
  SchoolClass,
  SchoolSession,
  SchoolStudent,
} from "../school-types";
import { currentMonthStr, getLocalSessions, isDemoRecord } from "../school-firebase";
import { getMonthlyFeeFromStructure } from "./feeStructureUtils";

export interface BackMonthAuditItem {
  monthCode: string;
  label: string;
  expectedAmount: number;
  paidAmount: number;
  dueAmount: number;
  status: "paid" | "partial" | "unpaid_saved" | "ungenerated_unpaid" | "exempt";
  receiptNo?: string;
}

export interface BackLedgerSummary {
  totalBilled: number;
  totalPaid: number;
  savedUnpaidDue: number;
  ungeneratedMonthsDue: number;
  monthlyUnpaidDue: number;
  admissionDue: number;
  prevCarriedDue: number;
  totalBackDue: number;
  unpaidItems: { label: string; amount: number; sourceType: "saved" | "ungenerated" | "admission" | "carryover" }[];
  monthTimeline: BackMonthAuditItem[];
  paidReceiptsCount: number;
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatMonthCodeLabel(code: string): string {
  if (!/^\d{4}-\d{2}$/.test(code)) return code;
  const [y, m] = code.split("-").map(Number);
  const name = MONTH_SHORT[Math.max(0, Math.min(11, m - 1))] || code;
  return `${name} ${y}`;
}

export function computeTwelveMonthEndDate(startDateStr: string): string {
  const m = String(startDateStr || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  const y = Number(m[1]);
  const mon = Number(m[2]);
  const d = Number(m[3]);
  if (!y || mon < 1 || mon > 12 || d < 1 || d > 31) return "";
  // Exact 12-month cycle minus 1 day (e.g. 2026-02-01 -> 2027-01-31, 2026-04-01 -> 2027-03-31)
  const dt = new Date(Date.UTC(y + 1, mon - 1, d - 1));
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toISOString().slice(0, 10);
}

export function inferSessionStartYear(session?: Pick<SchoolSession, "startDate" | "name"> | null): number {
  if (session?.startDate && /^\d{4}-\d{2}/.test(session.startDate)) {
    const y = parseInt(session.startDate.slice(0, 4), 10);
    if (y >= 2000 && y <= 2100) return y;
  }
  const m = String(session?.name || "").match(/(20\d{2})/);
  if (m?.[1]) return parseInt(m[1], 10);
  const now = new Date();
  return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
}

export function getSessionStartMonthNum(session?: Pick<SchoolSession, "startDate"> | null): number {
  if (session?.startDate && /^\d{4}-\d{2}/.test(session.startDate)) {
    const m = parseInt(session.startDate.slice(5, 7), 10);
    if (m >= 1 && m <= 12) return m;
  }
  return 4;
}

export function getSessionStartDateDefault(session?: Pick<SchoolSession, "startDate" | "name"> | null): string {
  if (session?.startDate && /^\d{4}-\d{2}-\d{2}/.test(session.startDate)) {
    return session.startDate.slice(0, 10);
  }
  if (session?.startDate && /^\d{4}-\d{2}$/.test(session.startDate)) {
    return `${session.startDate}-01`;
  }
  const sy = inferSessionStartYear(session);
  return `${sy}-04-01`;
}

export function getSessionEndMonthCode(session?: Pick<SchoolSession, "startDate" | "endDate" | "name"> | null): string {
  if (session?.endDate && /^\d{4}-\d{2}/.test(session.endDate)) {
    return session.endDate.slice(0, 7);
  }
  if (session?.startDate && /^\d{4}-\d{2}/.test(session.startDate)) {
    const fullStart = session.startDate.length >= 10 ? session.startDate.slice(0, 10) : `${session.startDate.slice(0, 7)}-01`;
    const derivedEnd = computeTwelveMonthEndDate(fullStart);
    if (/^\d{4}-\d{2}/.test(derivedEnd)) return derivedEnd.slice(0, 7);
  }
  return `${inferSessionStartYear(session) + 1}-03`;
}

export function getSessionMonthCodes(session?: Pick<SchoolSession, "startDate" | "endDate" | "name"> | null): { code: string; label: string }[] {
  const startStr =
    session?.startDate && /^\d{4}-\d{2}/.test(session.startDate)
      ? session.startDate.slice(0, 7)
      : `${inferSessionStartYear(session)}-04`;
  const endStr = getSessionEndMonthCode(session);

  const [sy, sm] = startStr.split("-").map(Number);
  const [ey, em] = endStr.split("-").map(Number);
  if (!sy || !sm || !ey || !em) return [];

  const result: { code: string; label: string }[] = [];
  let y = sy;
  let m = sm;
  for (let i = 0; i < 18; i++) {
    const code = `${y}-${String(m).padStart(2, "0")}`;
    result.push({ code, label: formatMonthCodeLabel(code) });
    if (y > ey || (y === ey && m >= em)) break;
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return result;
}

export function getSessionMonthOffsetCode(
  session?: Pick<SchoolSession, "startDate" | "endDate" | "name"> | null,
  offsetMonths = 0,
  fallbackStartYear?: number
): string {
  const effective: Pick<SchoolSession, "startDate" | "endDate" | "name"> =
    session && (session.startDate || session.endDate)
      ? session
      : {
          startDate: `${fallbackStartYear ?? inferSessionStartYear(session)}-04-01`,
          endDate: `${(fallbackStartYear ?? inferSessionStartYear(session)) + 1}-03-31`,
          name: session?.name || "",
        };
  const codes = getSessionMonthCodes(effective);
  if (codes.length === 0) {
    const sy = fallbackStartYear ?? inferSessionStartYear(session);
    return `${sy}-04`;
  }
  const idx = Math.max(0, Math.min(codes.length - 1, offsetMonths));
  return codes[idx].code;
}

export function getSessionMonthByCalendarNum(
  session?: Pick<SchoolSession, "startDate" | "endDate" | "name"> | null,
  calMonthNum = 4,
  fallbackStartYear?: number
): string {
  const sy = session?.startDate ? inferSessionStartYear(session) : (fallbackStartYear ?? inferSessionStartYear(session));
  const sm = getSessionStartMonthNum(session);
  const codes = getSessionMonthCodes(
    session && (session.startDate || session.endDate)
      ? session
      : { startDate: `${sy}-04-01`, endDate: `${sy + 1}-03-31`, name: session?.name || "" }
  );
  const hit = codes.find((c) => Number(c.code.slice(5, 7)) === calMonthNum);
  if (hit) return hit.code;
  const yr = sm === 1 ? sy : calMonthNum >= sm ? sy : sy + 1;
  return `${yr}-${String(Math.max(1, Math.min(12, calMonthNum))).padStart(2, "0")}`;
}

export function formatSessionDateRangeLabel(session?: Pick<SchoolSession, "startDate" | "endDate" | "name"> | null): string {
  const codes = getSessionMonthCodes(session);
  if (codes.length === 0) return "";
  if (codes.length === 1) return codes[0].label;
  return `${codes[0].label} – ${codes[codes.length - 1].label} (${codes.length} Months)`;
}

export function resolveActiveSchoolSession(
  schoolId: string,
  sessionId?: string,
  explicitSession?: SchoolSession | null
): SchoolSession | null {
  if (explicitSession && explicitSession.startDate && (!sessionId || explicitSession.id === sessionId)) {
    return explicitSession;
  }
  if (schoolId) {
    try {
      const localList = getLocalSessions(schoolId) || [];
      if (sessionId) {
        const byId = localList.find((s) => s?.id === sessionId);
        if (byId) return byId;
      }
      const activeOne = localList.find((s) => s?.active && !String(s.id || "").includes("demo"));
      if (activeOne) return activeOne;
      if (localList[0]) return localList[0];
    } catch {}
  }
  return explicitSession || null;
}

export function resolveTargetClassRates(
  targetClass?: SchoolClass | null,
  section?: string,
  fallbackStudent?: SchoolStudent | null
): { monthlyTuition: number; busFee: number; defaultReAdmissionFee: number } {
  const struct = targetClass?.feeStructure;
  const monthlyTuition = getMonthlyFeeFromStructure(
    struct,
    Number(targetClass?.defaultFee ?? fallbackStudent?.monthlyFee ?? 1500),
    section || fallbackStudent?.section
  );
  const busFee = Number(
    fallbackStudent?.usesBus && Number(fallbackStudent?.busFee || 0) > 0
      ? fallbackStudent.busFee
      : struct?.busFee ?? fallbackStudent?.busFee ?? 0
  );
  const defaultReAdmissionFee = Number(struct?.annualCharges ?? 0);
  return {
    monthlyTuition: Math.max(0, monthlyTuition),
    busFee: Math.max(0, busFee),
    defaultReAdmissionFee: Math.max(0, defaultReAdmissionFee),
  };
}

export function computeCompleteBackLedger(
  student: SchoolStudent,
  feesForStudent: MonthlyFee[],
  sourceSession?: SchoolSession | null,
  sourceClasses?: SchoolClass[]
): BackLedgerSummary {
  const sessionFees = (feesForStudent || []).filter(
    (f) =>
      f &&
      f.studentId === student.id &&
      !isDemoRecord(f) &&
      (!f.sessionId || !sourceSession?.id || f.sessionId === sourceSession.id)
  );

  const byMonth = new Map<string, MonthlyFee>();
  const extraNonMonthFees: MonthlyFee[] = [];
  sessionFees.forEach((f) => {
    if (f.month && /^\d{4}-\d{2}$/.test(f.month) && f.feeType !== "admission" && f.receiptCategory !== "admission") {
      const prev = byMonth.get(f.month);
      if (
        !prev ||
        Number(f.paidAmount || 0) > Number(prev.paidAmount || 0) ||
        (Boolean(f.paid) && !prev.paid)
      ) {
        byMonth.set(f.month, f);
      }
    } else {
      extraNonMonthFees.push(f);
    }
  });

  // Determine student's monthly billing expectation in source session
  const srcClass = (sourceClasses || []).find((c) => c.id === student.classId);
  const baseTuition = Math.max(
    0,
    Number(
      student.monthlyFee && student.monthlyFee > 0
        ? student.monthlyFee
        : getMonthlyFeeFromStructure(srcClass?.feeStructure, srcClass?.defaultFee ?? 0, student.section)
    )
  );
  const pctDisc =
    Number(student.siblingDiscountPct || 0) > 0
      ? Math.round((baseTuition * Number(student.siblingDiscountPct)) / 100)
      : 0;
  const permanentConcession = student.isFreeEducation
    ? baseTuition
    : Math.max(Number(student.siblingDiscountAmount || 0), pctDisc);
  const expectedMonthlyNet =
    Math.max(0, baseTuition - permanentConcession) +
    (student.usesBus ? Math.max(0, Number(student.busFee ?? srcClass?.feeStructure?.busFee ?? 0)) : 0);

  const sessionMonths = getSessionMonthCodes(sourceSession);
  const sessionStartCode = sessionMonths[0]?.code || `${inferSessionStartYear(sourceSession)}-04`;
  const sessionEndCode =
    sessionMonths[sessionMonths.length - 1]?.code || `${inferSessionStartYear(sourceSession) + 1}-03`;

  const rawJoin =
    student.joinDate && /^\d{4}-\d{2}/.test(student.joinDate)
      ? student.joinDate.slice(0, 7)
      : sessionStartCode;
  const studentStartMonth = rawJoin > sessionStartCode && rawJoin <= sessionEndCode ? rawJoin : sessionStartCode;

  const activeCalMonth = currentMonthStr();
  const cutoffMonth = sessionEndCode < activeCalMonth ? sessionEndCode : activeCalMonth;

  const unpaidItems: BackLedgerSummary["unpaidItems"] = [];
  const monthTimeline: BackMonthAuditItem[] = [];
  let totalBilled = 0;
  let totalPaid = 0;
  let savedUnpaidDue = 0;
  let ungeneratedMonthsDue = 0;
  let paidReceiptsCount = 0;

  // Iterate through every month of the source session up to cutoffMonth
  for (const m of sessionMonths) {
    const saved = byMonth.get(m.code);

    if (m.code < studentStartMonth && !saved) {
      monthTimeline.push({
        monthCode: m.code,
        label: m.label,
        expectedAmount: 0,
        paidAmount: 0,
        dueAmount: 0,
        status: "exempt",
      });
      continue;
    }

    if (saved) {
      const amt = Math.max(0, Number(saved.amount ?? saved.monthlyAmount ?? expectedMonthlyNet));
      const paidAmt = Math.max(0, Number(saved.paidAmount ?? (saved.paid ? amt : 0)));
      const balance =
        saved.balanceDue !== undefined
          ? Math.max(0, Number(saved.balanceDue))
          : saved.paid
          ? 0
          : Math.max(0, amt - paidAmt);

      totalBilled += amt;
      totalPaid += paidAmt;
      if (paidAmt > 0) paidReceiptsCount++;

      const status: BackMonthAuditItem["status"] =
        balance === 0 ? "paid" : paidAmt > 0 ? "partial" : "unpaid_saved";

      monthTimeline.push({
        monthCode: m.code,
        label: m.label,
        expectedAmount: amt,
        paidAmount: paidAmt,
        dueAmount: balance,
        status,
        receiptNo: saved.receiptNo,
      });

      if (balance > 0) {
        savedUnpaidDue += balance;
        unpaidItems.push({
          label: `${m.label} बकाया`,
          amount: balance,
          sourceType: "saved",
        });
      }
    } else if (m.code <= cutoffMonth) {
      // Elapsed month with NO saved fee record
      if (expectedMonthlyNet > 0 && !student.isFreeEducation) {
        totalBilled += expectedMonthlyNet;
        ungeneratedMonthsDue += expectedMonthlyNet;
        monthTimeline.push({
          monthCode: m.code,
          label: m.label,
          expectedAmount: expectedMonthlyNet,
          paidAmount: 0,
          dueAmount: expectedMonthlyNet,
          status: "ungenerated_unpaid",
        });
        unpaidItems.push({
          label: `${m.label} (असंकलित माह)`,
          amount: expectedMonthlyNet,
          sourceType: "ungenerated",
        });
      } else {
        monthTimeline.push({
          monthCode: m.code,
          label: m.label,
          expectedAmount: 0,
          paidAmount: 0,
          dueAmount: 0,
          status: "exempt",
        });
      }
    }
  }

  // Include any saved extra / admission / custom fees
  extraNonMonthFees.forEach((f) => {
    const amt = Math.max(0, Number(f.amount ?? f.monthlyAmount ?? 0));
    const paidAmt = Math.max(0, Number(f.paidAmount ?? (f.paid ? amt : 0)));
    const bal =
      f.balanceDue !== undefined
        ? Math.max(0, Number(f.balanceDue))
        : f.paid
        ? 0
        : Math.max(0, amt - paidAmt);
    totalBilled += amt;
    totalPaid += paidAmt;
    if (paidAmt > 0) paidReceiptsCount++;
    // Admission due balance is handled separately via student.admissionDueBalance to avoid double count
    const isAdmRec = f.feeType === "admission" || f.receiptCategory === "admission";
    if (!isAdmRec && bal > 0) {
      savedUnpaidDue += bal;
      unpaidItems.push({
        label: f.month ? `${f.month} बकाया` : "अतिरिक्त शुल्क बकाया",
        amount: bal,
        sourceType: "saved",
      });
    }
  });

  const admissionDue = Math.max(0, Number(student.admissionDueBalance || 0));
  if (admissionDue > 0) {
    unpaidItems.push({
      label: "पिछला एडमिशन बकाया",
      amount: admissionDue,
      sourceType: "admission",
    });
  }

  const prevCarriedDue = Math.max(0, Number(student.previousSessionDue || 0));
  if (prevCarriedDue > 0) {
    unpaidItems.push({
      label: "पूर्व सत्र का शेष बकाया",
      amount: prevCarriedDue,
      sourceType: "carryover",
    });
  }

  const monthlyUnpaidDue = savedUnpaidDue + ungeneratedMonthsDue;
  const totalBackDue = monthlyUnpaidDue + admissionDue + prevCarriedDue;

  return {
    totalBilled,
    totalPaid,
    savedUnpaidDue,
    ungeneratedMonthsDue,
    monthlyUnpaidDue,
    admissionDue,
    prevCarriedDue,
    totalBackDue,
    unpaidItems,
    monthTimeline,
    paidReceiptsCount,
  };
}

export function suggestNextAvailableRollNo(
  targetStudents: SchoolStudent[],
  targetClassId: string,
  section?: string
): string {
  const normSec = (section || "").trim().toLowerCase();
  const peers = (targetStudents || []).filter((s) => {
    if (!s || s.active === false || s.classId !== targetClassId) return false;
    if (!normSec) return true;
    const sSec = (s.section || "").trim().toLowerCase();
    return !sSec || sSec === normSec;
  });

  let maxNum = 0;
  for (const p of peers) {
    const n = parseInt(String(p.rollNo || "").replace(/\D/g, ""), 10);
    if (!isNaN(n) && n > maxNum) maxNum = n;
  }
  return String(maxNum + 1);
}

export function isRollCollision(
  rollNo: string,
  targetStudents: SchoolStudent[],
  targetClassId: string,
  section?: string,
  excludeStudentId?: string
): SchoolStudent | undefined {
  const cleanRoll = (rollNo || "").trim().toLowerCase();
  if (!cleanRoll || !targetClassId) return undefined;
  const normSec = (section || "").trim().toLowerCase();
  return (targetStudents || []).find((s) => {
    if (!s || s.active === false || s.classId !== targetClassId) return false;
    if (excludeStudentId && s.id === excludeStudentId) return false;
    if (normSec) {
      const sSec = (s.section || "").trim().toLowerCase();
      if (sSec && sSec !== normSec) return false;
    }
    return String(s.rollNo || "").trim().toLowerCase() === cleanRoll;
  });
}
