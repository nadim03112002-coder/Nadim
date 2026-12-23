// @ts-nocheck
import React, { useState, useEffect, useMemo } from "react";
import {
  ChevronLeft,
  Search,
  Download,
  Printer,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
  Clock,
  Table,
  LayoutList,
  CalendarRange,
  Loader2,
  IndianRupee,
  RotateCcw,
} from "lucide-react";
import {
  getStudents,
  getClasses,
  getSessions,
  getSchoolFeeHistory,
  getLocalStudents,
  getLocalClasses,
  getLocalFees,
  isStudentInClass,
  isDemoRecord,
  currentMonthStr,
} from "../../school-firebase";
import {
  sortSchoolClasses,
  type School,
  type SchoolClass,
  type SchoolSession,
  type SchoolStudent,
  type MonthlyFee,
  type FeeTermCampaign,
} from "../../school-types";
import { resolveScheduledFeesForStudentMonth } from "../../utils/feeTermScheduler";
import { getMonthlyFeeFromStructure } from "../../utils/feeStructureUtils";
import { computePermanentSiblingDiscount } from "../../utils/familyFeeEngine";
import { getSessionMonthCodes, inferSessionStartYear, resolveActiveSchoolSession } from "../../utils/reAdmissionUtils";
import { formatAcademicSession, printReceiptHtmlInIframe } from "./feeReceiptUtils";
import { useBackHandler } from "../../utils/backNavigation";
import { toast } from "sonner";

export interface SessionMonthlyFeeRegisterProps {
  schoolId: string;
  sessionId: string;
  sessionName?: string;
  activeSession?: SchoolSession | null;
  school?: School;
  schoolName?: string;
  initialClassId?: string;
  onBack: () => void;
  onCollectStudentFee?: (student: SchoolStudent, targetMonth?: string) => void;
}

type MonthStatus = "paid" | "partial" | "unpaid" | "upcoming" | "pre_join";

interface SessionMonthEntry {
  monthKey: string;
  shortLabel: string;
  fullLabel: string;
  billed: number;
  paid: number;
  unpaid: number;
  status: MonthStatus;
  receiptNo?: string;
  paidDate?: string;
  payMode?: string;
  feeRecord?: MonthlyFee;
}

interface StudentSessionLedgerRow {
  student: SchoolStudent;
  classId: string;
  className: string;
  months: SessionMonthEntry[];
  totalBilled: number;
  totalPaid: number;
  totalUnpaid: number;
  paidMonthsCount: number;
  activeMonthsCount: number;
  unpaidMonthsCount: number;
  prevSessionDue: number;
  admissionBilled: number;
  admissionPaid: number;
  admissionDue: number;
  overallStatus: "paid" | "partial" | "unpaid";
}

const MONTH_SHORT_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const MONTH_FULL_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const formatMonthShortLabel = (ym: string): string => {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return `${MONTH_SHORT_NAMES[m - 1] || m} '${String(y).slice(-2)}`;
};

const formatMonthFullLabel = (ym: string): string => {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return `${MONTH_FULL_NAMES[m - 1] || m} ${y}`;
};

const escapeHtml = (val: unknown): string =>
  String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const SessionMonthlyFeeRegister: React.FC<SessionMonthlyFeeRegisterProps> = ({
  schoolId,
  sessionId,
  sessionName,
  activeSession: activeSessionProp,
  school,
  schoolName,
  initialClassId,
  onBack,
  onCollectStudentFee,
}) => {
  useBackHandler(true, onBack);
  const [resolvedSession, setResolvedSession] = useState<SchoolSession | null>(() =>
    resolveActiveSchoolSession(schoolId, sessionId, activeSessionProp)
  );

  useEffect(() => {
    setResolvedSession(resolveActiveSchoolSession(schoolId, sessionId, activeSessionProp));
    if (!schoolId) return;
    getSessions(schoolId)
      .then((list) => {
        if (!Array.isArray(list) || list.length === 0) return;
        const found =
          (sessionId && list.find((s) => s.id === sessionId)) ||
          list.find((s) => s.active) ||
          list[0];
        if (found) setResolvedSession(found);
      })
      .catch(() => {});
    const onSessionsUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.schoolId && detail.schoolId !== schoolId) return;
      setResolvedSession(resolveActiveSchoolSession(schoolId, sessionId, activeSessionProp));
    };
    window.addEventListener("sessions-updated", onSessionsUpdated);
    return () => window.removeEventListener("sessions-updated", onSessionsUpdated);
  }, [schoolId, sessionId, activeSessionProp]);

  const isDemoSession = Boolean(
    sessionId &&
      (sessionId === "demo_session_2026_27" ||
        sessionId.startsWith("demo_") ||
        sessionId.includes("demo"))
  );

  const matchesSession = (entitySessionId?: string) => {
    if (!sessionId || isDemoSession) return true;
    return entitySessionId === sessionId;
  };

  const [classes, setClasses] = useState<SchoolClass[]>(() => {
    const local = (getLocalClasses(schoolId) || []).filter((c) => matchesSession(c.sessionId));
    return sortSchoolClasses(local);
  });
  const [students, setStudents] = useState<SchoolStudent[]>(() => {
    return (getLocalStudents(schoolId) || []).filter(
      (s) => (isDemoSession || !isDemoRecord(s)) && matchesSession(s.sessionId)
    );
  });
  const [feeHistory, setFeeHistory] = useState<MonthlyFee[]>(() => {
    return (getLocalFees(schoolId) || []).filter((f) => isDemoSession || !isDemoRecord(f));
  });
  const [loading, setLoading] = useState<boolean>(
    () => students.length === 0 && classes.length === 0
  );

  // Default "ALL" (bina filter ke) so every student across all classes is visible immediately
  const [selectedClassId, setSelectedClassId] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"all" | "unpaid" | "partial" | "paid">("all");
  const [scopeMode, setScopeMode] = useState<"till_current" | "full_session">("till_current");
  const [viewMode, setViewMode] = useState<"list" | "matrix">("list");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState<number>(1);
  const PAGE_SIZE = 40;

  useEffect(() => {
    setPage(1);
  }, [selectedClassId, searchQuery, statusFilter, scopeMode, viewMode]);

  useEffect(() => {
    let active = true;
    const fetchAll = async () => {
      if (students.length === 0) setLoading(true);
      try {
        const [allSts, allCls, hist] = await Promise.all([
          getStudents(schoolId, undefined, undefined, sessionId),
          getClasses(schoolId, sessionId),
          getSchoolFeeHistory(schoolId, sessionId),
        ]);
        if (!active) return;
        const cleanCls = sortSchoolClasses(
          (allCls || []).filter((c) => matchesSession(c.sessionId))
        );
        const rawSts = (allSts || []).filter(
          (s) => (isDemoSession || !isDemoRecord(s)) && matchesSession(s.sessionId)
        );
        const stsMap = new Map<string, SchoolStudent>();
        rawSts.forEach((s) => {
          if (!s?.id) return;
          const prev = stsMap.get(s.id);
          if (!prev) {
            stsMap.set(s.id, s);
          } else {
            const pTs = Date.parse((prev as any).updatedAt || prev.createdAt || "") || 0;
            const nTs = Date.parse((s as any).updatedAt || s.createdAt || "") || 0;
            stsMap.set(s.id, nTs >= pTs ? { ...prev, ...s } : { ...s, ...prev });
          }
        });
        const cleanHist = (hist || []).filter((f) => isDemoSession || !isDemoRecord(f));
        setClasses(cleanCls);
        setStudents(Array.from(stsMap.values()));
        setFeeHistory(cleanHist);
      } catch (err) {
        console.error("[SessionMonthlyFeeRegister] Load error:", err);
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchAll();
    return () => {
      active = false;
    };
  }, [schoolId, sessionId]);

  const currentYm = currentMonthStr();

  const sessionInfo = useMemo(() => {
    const sess = resolvedSession || resolveActiveSchoolSession(schoolId, sessionId, activeSessionProp);
    const label = formatAcademicSession(sess?.name || sessionName || school?.session || sessionId);
    let startYear = sess?.startDate ? inferSessionStartYear(sess) : 0;
    if (!startYear) {
      const yrMatch = label.match(/(20\d{2})/);
      startYear = yrMatch ? parseInt(yrMatch[1], 10) : 0;
    }
    if (!startYear) {
      const [cy, cm] = currentYm.split("-").map(Number);
      startYear = cm >= 4 ? cy : cy - 1;
    }
    const effectiveSess: Pick<SchoolSession, "startDate" | "endDate" | "name"> =
      sess?.startDate
        ? sess
        : {
            startDate: `${startYear}-04-01`,
            endDate: `${startYear + 1}-03-31`,
            name: label || `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`,
          };
    const monthCodes = getSessionMonthCodes(effectiveSess);
    const months =
      monthCodes.length > 0
        ? monthCodes.map((m) => m.code)
        : Array.from({ length: 12 }, (_, idx) => {
            const totalM = 4 + idx;
            const y = totalM > 12 ? startYear + 1 : startYear;
            const m = ((totalM - 1) % 12) + 1;
            return `${y}-${String(m).padStart(2, "0")}`;
          });
    const firstCode = months[0] || `${startYear}-04`;
    const lastCode = months[months.length - 1] || `${startYear + 1}-03`;
    const derivedLabel = sess?.name
      ? formatAcademicSession(sess.name)
      : firstCode.slice(5, 7) === "04" && lastCode.slice(5, 7) === "03"
        ? `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`
        : `${formatMonthShortLabel(firstCode)} – ${formatMonthShortLabel(lastCode)}`;
    return {
      label: derivedLabel,
      startYear,
      months,
    };
  }, [resolvedSession, activeSessionProp, schoolId, sessionName, school?.session, sessionId, currentYm]);

  const activeCampaigns: FeeTermCampaign[] = useMemo(
    () => (Array.isArray(school?.feeTermCampaigns) ? school.feeTermCampaigns : []),
    [school?.feeTermCampaigns]
  );

  const allRows: StudentSessionLedgerRow[] = useMemo(() => {
    const classLookup = new Map<string, SchoolClass>();
    classes.forEach((c) => classLookup.set(c.id, c));

    const isAdmOrSyncReceipt = (f: MonthlyFee) =>
      f?.feeType === "admission" ||
      f?.receiptCategory === "admission" ||
      f?.feeType === "store_fee_sync" ||
      f?.receiptCategory === "store_fee_sync";

    const monthlyByStudent = new Map<string, Map<string, MonthlyFee>>();
    const admByStudent = new Map<string, MonthlyFee[]>();
    const allRecsByStudent = new Map<string, MonthlyFee[]>();

    feeHistory.forEach((f) => {
      if (!f?.studentId || f.cancelled) return;
      if (f.sessionId && !matchesSession(f.sessionId)) return;

      const list = allRecsByStudent.get(f.studentId) || [];
      list.push(f);
      allRecsByStudent.set(f.studentId, list);

      if (isAdmOrSyncReceipt(f)) {
        if (f.feeType === "admission" || f.receiptCategory === "admission") {
          const aList = admByStudent.get(f.studentId) || [];
          aList.push(f);
          admByStudent.set(f.studentId, aList);
        }
        return;
      }

      if (f.month && /^\d{4}-\d{2}$/.test(f.month)) {
        let mMap = monthlyByStudent.get(f.studentId);
        if (!mMap) {
          mMap = new Map<string, MonthlyFee>();
          monthlyByStudent.set(f.studentId, mMap);
        }
        mMap.set(f.month, f);
      }
    });

    const rows = students.map((student) => {
      const targetClass =
        classLookup.get(student.classId || "") ||
        classes.find((c) => isStudentInClass(student, c.id, c.name));
      const resolvedClassId = targetClass?.id || student.classId || "unassigned";
      const resolvedClassName = targetClass?.name || (student as any).className || "Unassigned";
      const struct = targetClass?.feeStructure;

      const defaultTuition = Number(
        student.monthlyFee ||
          getMonthlyFeeFromStructure(struct, targetClass?.defaultFee ?? 2000, student.section)
      );
      const studentBusRate = student.usesBus
        ? Number(
            student.busFee !== undefined
              ? student.busFee
              : struct?.busFee !== undefined
              ? struct.busFee
              : 1000
          )
        : 0;
      const monthlyBaseRate = defaultTuition + studentBusRate;
      const pctDisc =
        Number(student.siblingDiscountPct || 0) > 0
          ? Math.round((defaultTuition * Number(student.siblingDiscountPct)) / 100)
          : 0;
      const permanentStudentDiscount = student.isFreeEducation
        ? monthlyBaseRate
        : Math.max(
            Number(student.siblingDiscountAmount || 0),
            pctDisc,
            computePermanentSiblingDiscount(student, monthlyBaseRate)
          );

      let studentStartMonth = sessionInfo.months[0];
      if (student.joinDate && student.joinDate.length >= 7) {
        const jm = student.joinDate.slice(0, 7);
        if (jm > studentStartMonth && jm <= sessionInfo.months[11]) {
          studentStartMonth = jm;
        }
      }

      const stMonthMap = monthlyByStudent.get(student.id);
      const stAllRecs = allRecsByStudent.get(student.id) || [];

      const monthEntries: SessionMonthEntry[] = sessionInfo.months.map((mKey) => {
        const rec = stMonthMap?.get(mKey);
        const isFutureMonth = mKey > currentYm;
        const isBeforeJoin = mKey < studentStartMonth;

        if (!rec && isBeforeJoin) {
          return {
            monthKey: mKey,
            shortLabel: formatMonthShortLabel(mKey),
            fullLabel: formatMonthFullLabel(mKey),
            billed: 0,
            paid: 0,
            unpaid: 0,
            status: "pre_join",
          };
        }

        const paidTuitionAtAdm = Boolean(
          !rec &&
            student.advanceMonthlyFeePaid === true &&
            student.advanceMonthlyFeeMonth === mKey
        );

        const isRecCleanPaid = Boolean(
          rec?.paid && (!rec.balanceDue || Number(rec.balanceDue) === 0)
        );
        const termRes = !isRecCleanPaid
          ? resolveScheduledFeesForStudentMonth({
              student,
              month: mKey,
              classObj: targetClass,
              campaigns: activeCampaigns,
              feeHistory,
              excludeAdmissionKitFromMonthly: true,
            })
          : null;

        const baseMonthly = Number(rec?.monthlyAmount ?? defaultTuition);
        const admF = rec?.includeAdmissionFee ? Number(struct?.admissionFee ?? 0) : 0;
        const cauF = rec?.includeCautionMoney ? Number(struct?.cautionMoney ?? 0) : 0;
        const annF = rec?.includeAnnualCharges ? Number(struct?.annualCharges ?? 0) : 0;
        const incBus = Boolean(rec?.includeBusFee ?? student.usesBus ?? false);
        const busF = incBus
          ? Number(
              student.busFee !== undefined
                ? student.busFee
                : rec?.busFeeAmount !== undefined
                ? rec.busFeeAmount
                : struct?.busFee !== undefined
                ? struct.busFee
                : 1000
            )
          : 0;
        const conc = Number(rec?.concession ?? permanentStudentDiscount);
        const termExtra = isRecCleanPaid
          ? Number(rec?.termCampaignAmount || 0)
          : Number(termRes?.totalTermCampaignAmount || 0);

        const headsTotal = Math.max(
          0,
          baseMonthly + admF + cauF + annF + busF + termExtra - conc
        );

        const billed = isRecCleanPaid
          ? Math.max(
              0,
              Number(
                rec?.amount !== undefined && !Number(rec?.arrearsAmount || 0)
                  ? rec.amount
                  : headsTotal
              )
            )
          : headsTotal;

        let paid = 0;
        let unpaid = 0;

        if (rec) {
          const hasFifoChildren = Boolean(
            rec.receiptNo &&
              !String(rec.receiptNo).startsWith("FIFO-") &&
              stAllRecs.some(
                (h) =>
                  h.month !== mKey &&
                  String(h.receiptNo || "").endsWith(String(rec.receiptNo))
              )
          );
          const rawPaid =
            rec.paidAmount !== undefined
              ? Number(rec.paidAmount)
              : isRecCleanPaid
              ? billed
              : 0;
          const prevTermExtra =
            Number(rec.termCampaignAmount || 0) +
            Number(rec.deferredAdmissionHeadsAmount || 0);

          if (isRecCleanPaid) {
            paid =
              hasFifoChildren && rawPaid > billed
                ? billed
                : Math.min(billed, Math.max(0, rawPaid));
            unpaid = 0;
          } else {
            const explicitBal =
              rec.balanceDue !== undefined
                ? Number(rec.balanceDue) + Math.max(0, termExtra - prevTermExtra)
                : Math.max(0, billed - rawPaid);
            unpaid = Math.min(billed, Math.max(0, explicitBal));
            paid =
              hasFifoChildren && rawPaid > billed
                ? Math.max(0, billed - unpaid)
                : Math.min(billed, Math.max(0, rawPaid));
            if (paid + unpaid > billed && paid > 0) {
              unpaid = Math.max(0, billed - paid);
            }
          }
        } else if (paidTuitionAtAdm) {
          const prepaidAmt = Math.max(0, baseMonthly + busF - conc);
          paid = Math.min(billed, prepaidAmt);
          unpaid = Math.max(0, billed - paid);
        } else {
          paid = 0;
          unpaid = billed;
        }

        let status: MonthStatus = "unpaid";
        if (unpaid <= 0 && (paid > 0 || billed === 0)) {
          status = "paid";
        } else if (isFutureMonth && paid === 0) {
          status = "upcoming";
        } else if (paid > 0 && unpaid > 0) {
          status = "partial";
        } else {
          status = "unpaid";
        }

        return {
          monthKey: mKey,
          shortLabel: formatMonthShortLabel(mKey),
          fullLabel: formatMonthFullLabel(mKey),
          billed,
          paid,
          unpaid,
          status,
          receiptNo: rec?.receiptNo,
          paidDate: rec?.paidDate,
          payMode: rec?.payModeInfo?.mode || (rec as any)?.paymentMode,
          feeRecord: rec,
        };
      });

      const scopedMonths =
        scopeMode === "till_current"
          ? monthEntries.filter((m) => m.monthKey <= currentYm || m.paid > 0)
          : monthEntries;

      const prevSessionDue = Math.max(0, Number(student.previousSessionDue || 0));
      const admRecords = admByStudent.get(student.id) || [];
      const admissionBilled = admRecords.reduce(
        (s, r) => s + Math.max(0, Number(r.amount ?? r.grossTotal ?? 0)),
        0
      );
      const admissionPaid = admRecords.reduce(
        (s, r) => s + Math.max(0, Number(r.paidAmount ?? (r.paid ? r.amount : 0) ?? 0)),
        0
      );
      const admissionDue = Math.max(0, Number(student.admissionDueBalance || 0));

      const totalBilled =
        scopedMonths.reduce((s, m) => s + m.billed, 0) + prevSessionDue;
      const totalPaid = scopedMonths.reduce((s, m) => s + m.paid, 0);
      const totalUnpaid =
        scopedMonths.reduce((s, m) => s + m.unpaid, 0) + prevSessionDue;

      const activeMonthsCount = scopedMonths.filter(
        (m) => m.status !== "pre_join" && m.status !== "upcoming"
      ).length;
      const paidMonthsCount = scopedMonths.filter((m) => m.status === "paid").length;
      const unpaidMonthsCount = scopedMonths.filter(
        (m) => m.status === "unpaid" || m.status === "partial"
      ).length;

      const overallStatus: "paid" | "partial" | "unpaid" =
        totalUnpaid <= 0
          ? "paid"
          : totalPaid > 0
          ? "partial"
          : "unpaid";

      return {
        student,
        classId: resolvedClassId,
        className: resolvedClassName,
        months: monthEntries,
        totalBilled,
        totalPaid,
        totalUnpaid,
        paidMonthsCount,
        activeMonthsCount,
        unpaidMonthsCount,
        prevSessionDue,
        admissionBilled,
        admissionPaid,
        admissionDue,
        overallStatus,
      };
    });

    const classOrder = new Map<string, number>();
    classes.forEach((c, idx) => classOrder.set(c.id, idx));

    return rows.sort((a, b) => {
      const ca = classOrder.get(a.classId) ?? 999;
      const cb = classOrder.get(b.classId) ?? 999;
      if (ca !== cb) return ca - cb;
      const ra = parseInt(String(a.student.rollNo || "999999"), 10);
      const rb = parseInt(String(b.student.rollNo || "999999"), 10);
      if (!isNaN(ra) && !isNaN(rb) && ra !== rb) return ra - rb;
      return String(a.student.name || "").localeCompare(String(b.student.name || ""));
    });
  }, [
    students,
    classes,
    feeHistory,
    sessionInfo,
    currentYm,
    scopeMode,
    activeCampaigns,
    sessionId,
  ]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRows.filter((row) => {
      if (selectedClassId !== "ALL") {
        const clsObj = classes.find((c) => c.id === selectedClassId);
        if (
          row.classId !== selectedClassId &&
          !(clsObj && isStudentInClass(row.student, clsObj.id, clsObj.name))
        ) {
          return false;
        }
      }
      if (statusFilter !== "all" && row.overallStatus !== statusFilter) {
        return false;
      }
      if (q) {
        const st = row.student;
        const hay = [
          st.name,
          st.rollNo,
          st.admissionNo,
          st.fatherName,
          (st as any).parentName,
          st.phone,
          (st as any).parentPhone,
          row.className,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allRows, selectedClassId, statusFilter, searchQuery, classes]);

  const classFilteredCounts = useMemo(() => {
    const base =
      selectedClassId === "ALL"
        ? allRows
        : allRows.filter((r) => {
            const clsObj = classes.find((c) => c.id === selectedClassId);
            return (
              r.classId === selectedClassId ||
              (clsObj ? isStudentInClass(r.student, clsObj.id, clsObj.name) : false)
            );
          });
    return {
      all: base.length,
      unpaid: base.filter((r) => r.overallStatus === "unpaid").length,
      partial: base.filter((r) => r.overallStatus === "partial").length,
      paid: base.filter((r) => r.overallStatus === "paid").length,
    };
  }, [allRows, selectedClassId, classes]);

  const totals = useMemo(() => {
    const billed = filteredRows.reduce((s, r) => s + r.totalBilled, 0);
    const paid = filteredRows.reduce((s, r) => s + r.totalPaid, 0);
    const unpaid = filteredRows.reduce((s, r) => s + r.totalUnpaid, 0);
    const admDue = filteredRows.reduce((s, r) => s + r.admissionDue, 0);
    const pct = billed > 0 ? Math.min(100, Math.round((paid / billed) * 100)) : 0;
    return { billed, paid, unpaid, admDue, pct };
  }, [filteredRows]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pagedRows = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, page, totalPages]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAllVisible = () => {
    const next: Record<string, boolean> = {};
    pagedRows.forEach((r) => {
      next[r.student.id] = true;
    });
    setExpandedIds((prev) => ({ ...prev, ...next }));
  };

  const collapseAll = () => {
    setExpandedIds({});
  };

  const selectedClassName =
    selectedClassId === "ALL"
      ? "All Classes (All Students)"
      : classes.find((c) => c.id === selectedClassId)?.name || "Selected Class";

  const handleExportCsv = () => {
    if (filteredRows.length === 0) {
      toast.info("Export karne ke liye koi student nahi mila.");
      return;
    }
    const headers = [
      "Class",
      "Roll No",
      "Admission No",
      "Student Name",
      "Father Name",
      "Phone",
      ...sessionInfo.months.flatMap((m) => [
        `${formatMonthShortLabel(m)} Bill`,
        `${formatMonthShortLabel(m)} Jama`,
        `${formatMonthShortLabel(m)} Baki`,
      ]),
      "Prev Session Due",
      "Session Total Bill",
      "Session Total Jama",
      "Session Total Baki",
      "Status",
    ];

    const csvEscape = (v: unknown) => {
      const s = String(v ?? "");
      return `"${s.replace(/"/g, '""')}"`;
    };

    const lines = [headers.map(csvEscape).join(",")];
    filteredRows.forEach((row) => {
      const st = row.student;
      const cells: (string | number)[] = [
        row.className,
        st.rollNo || "",
        st.admissionNo || "",
        st.name || "",
        st.fatherName || (st as any).parentName || "",
        st.phone || (st as any).parentPhone || "",
        ...row.months.flatMap((m) => [m.billed, m.paid, m.unpaid]),
        row.prevSessionDue,
        row.totalBilled,
        row.totalPaid,
        row.totalUnpaid,
        row.overallStatus.toUpperCase(),
      ];
      lines.push(cells.map(csvEscape).join(","));
    });

    const blob = new Blob(["\uFEFF" + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safeClassSlug = selectedClassName.replace(/[^A-Za-z0-9_-]+/g, "_");
    a.download = `Session_Monthly_Fees_${sessionInfo.label}_${safeClassSlug}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredRows.length} students session fee register!`);
  };

  const handlePrintRegister = () => {
    if (filteredRows.length === 0) {
      toast.info("Print karne ke liye koi student nahi mila.");
      return;
    }
    const resolvedSchoolName = school?.name || schoolName || "School";
    const monthHeaders = sessionInfo.months
      .map((m) => `<th>${escapeHtml(formatMonthShortLabel(m))}</th>`)
      .join("");

    const rowsHtml = filteredRows
      .map((row, idx) => {
        const st = row.student;
        const mCells = row.months
          .map((m) => {
            if (m.status === "pre_join") {
              return `<td class="muted">—</td>`;
            }
            if (m.status === "upcoming") {
              return `<td class="muted">${m.billed > 0 ? `₹${m.billed}` : "—"}</td>`;
            }
            if (m.status === "paid") {
              return `<td class="paid">✓ ₹${m.paid.toLocaleString("en-IN")}</td>`;
            }
            if (m.status === "partial") {
              return `<td class="part">J:₹${m.paid}<br/>B:₹${m.unpaid}</td>`;
            }
            return `<td class="due">B:₹${m.unpaid.toLocaleString("en-IN")}</td>`;
          })
          .join("");
        return `<tr>
          <td>${idx + 1}</td>
          <td class="left"><strong>${escapeHtml(st.name)}</strong><br/><span class="sub">${escapeHtml(row.className)} · Roll ${escapeHtml(st.rollNo || "—")}</span></td>
          ${mCells}
          <td class="num">₹${row.totalBilled.toLocaleString("en-IN")}</td>
          <td class="num paid">₹${row.totalPaid.toLocaleString("en-IN")}</td>
          <td class="num ${row.totalUnpaid > 0 ? "due" : "paid"}">₹${row.totalUnpaid.toLocaleString("en-IN")}</td>
        </tr>`;
      })
      .join("");

    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Session Monthly Fee Register - ${escapeHtml(resolvedSchoolName)}</title>
<style>
  @page { size: A4 landscape; margin: 8mm; }
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; font-size: 10px; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 6px; margin-bottom: 8px; }
  .head h1 { margin: 0; font-size: 15px; }
  .head p { margin: 2px 0 0; color: #475569; font-size: 10px; }
  .summary { display: flex; gap: 16px; font-size: 11px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 3px; text-align: center; vertical-align: middle; }
  th { background: #f1f5f9; font-size: 9px; font-weight: 700; }
  td.left { text-align: left; min-width: 110px; }
  .sub { font-size: 8.5px; color: #64748b; }
  .paid { color: #047857; font-weight: 700; }
  .due { color: #be123c; font-weight: 700; }
  .part { color: #b45309; font-weight: 700; font-size: 8.5px; }
  .muted { color: #94a3b8; }
  .num { font-weight: 700; white-space: nowrap; }
</style>
</head>
<body>
  <div class="head">
    <div>
      <h1>${escapeHtml(resolvedSchoolName)} — Session ${escapeHtml(sessionInfo.label)} Monthly Fee Register</h1>
      <p>Filter: ${escapeHtml(selectedClassName)} · Scope: ${scopeMode === "till_current" ? "Till Current Month" : "Full 12 Months (Apr–Mar)"} · Students: ${filteredRows.length}</p>
    </div>
    <div class="summary">
      <span>Total Bill: ₹${totals.billed.toLocaleString("en-IN")}</span>
      <span class="paid">Jama (Paid): ₹${totals.paid.toLocaleString("en-IN")}</span>
      <span class="due">Baki (Unpaid): ₹${totals.unpaid.toLocaleString("en-IN")}</span>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th style="text-align:left">Student / Class</th>
        ${monthHeaders}
        <th>Total</th>
        <th>Jama</th>
        <th>Baki</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
</body>
</html>`;

    printReceiptHtmlInIframe(html, `Session Fee Register - ${selectedClassName}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
              aria-label="Go back"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <CalendarRange className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  Session Monthly Fee Register ({sessionInfo.label})
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                {selectedClassName} · {filteredRows.length} of {allRows.length} students
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === "list"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("matrix")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === "matrix"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                }`}
              >
                <Table className="w-3.5 h-3.5" />
                <span>12-Mo Table</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrintRegister}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print A4</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-3 sm:p-5 space-y-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-3.5 sm:p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Students Shown
              </p>
              <p className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {filteredRows.length}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {classFilteredCounts.paid} full paid · {classFilteredCounts.unpaid + classFilteredCounts.partial} pending
              </p>
            </div>

            <div className="p-3.5 sm:p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Session Total (कुल बिल)
              </p>
              <p className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                ₹{totals.billed.toLocaleString("en-IN")}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {scopeMode === "till_current" ? "Till current month" : "Full 12 months (Apr–Mar)"}
              </p>
            </div>

            <div className="p-3.5 sm:p-4">
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                Total Jama (जमा हुआ)
              </p>
              <p className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                ₹{totals.paid.toLocaleString("en-IN")}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {totals.pct}% collected
              </p>
            </div>

            <div className="p-3.5 sm:p-4">
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                Total Baki (जमा नहीं हुआ)
              </p>
              <p className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                ₹{totals.unpaid.toLocaleString("en-IN")}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {totals.admDue > 0 ? `+ ₹${totals.admDue.toLocaleString("en-IN")} Adm/Kit due` : "Monthly + prev due"}
              </p>
            </div>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 px-4 py-2.5 flex items-center justify-between gap-4">
            <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full transition-all duration-300"
                style={{ width: `${totals.pct}%` }}
              />
            </div>
            <span className="text-xs font-mono tabular-nums font-bold text-slate-700 dark:text-slate-300 shrink-0">
              {totals.pct}%
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 space-y-3 shadow-xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Student name, Roll, Adm No, Father, Phone..."
                className="w-full pl-9 pr-3 py-2 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
              />
            </div>

            <div className="md:col-span-4">
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                aria-label="Filter by Class"
                className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/25 cursor-pointer"
              >
                <option value="ALL">All Classes — बिना फ़िल्टर सभी ({allRows.length})</option>
                {classes.map((cls) => {
                  const cnt = allRows.filter(
                    (r) => r.classId === cls.id || isStudentInClass(r.student, cls.id, cls.name)
                  ).length;
                  return (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} ({cnt} students)
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="md:col-span-3 flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setScopeMode("till_current")}
                className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  scopeMode === "till_current"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Till Now
              </button>
              <button
                type="button"
                onClick={() => setScopeMode("full_session")}
                className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  scopeMode === "full_session"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Full 12 Mo
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedClassId("ALL")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                selectedClassId === "ALL"
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              All Classes ({allRows.length})
            </button>
            {classes.map((cls) => {
              const cnt = allRows.filter(
                (r) => r.classId === cls.id || isStudentInClass(r.student, cls.id, cls.name)
              ).length;
              const active = selectedClassId === cls.id;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => setSelectedClassId(cls.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {cls.name} ({cnt})
                </button>
              );
            })}
            {initialClassId && selectedClassId === "ALL" && classes.some((c) => c.id === initialClassId) && (
              <button
                type="button"
                onClick={() => setSelectedClassId(initialClassId)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
              >
                Current Class Only
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All (${classFilteredCounts.all})` },
                  { id: "unpaid", label: `Unpaid (${classFilteredCounts.unpaid})` },
                  { id: "partial", label: `Partial (${classFilteredCounts.partial})` },
                  { id: "paid", label: `Full Paid (${classFilteredCounts.paid})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    statusFilter === tab.id
                      ? tab.id === "unpaid"
                        ? "bg-rose-600 text-white"
                        : tab.id === "partial"
                        ? "bg-amber-600 text-white"
                        : tab.id === "paid"
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              {(selectedClassId !== "ALL" || statusFilter !== "all" || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClassId("ALL");
                    setStatusFilter("all");
                    setSearchQuery("");
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {viewMode === "list" && pagedRows.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={expandAllVisible}
                  className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                >
                  Expand All
                </button>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <button
                  type="button"
                  onClick={collapseAll}
                  className="text-slate-500 dark:text-slate-400 font-semibold hover:underline cursor-pointer"
                >
                  Collapse
                </button>
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-2">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-600 mx-auto" />
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Loading all students session fee register...
            </p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
            <AlertCircle className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Koi student record nahi mila
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Class filter ya search query badal kar dekhein.
            </p>
          </div>
        ) : viewMode === "matrix" ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 min-w-[170px] border-r border-slate-200 dark:border-slate-800">
                      Student · Class
                    </th>
                    {sessionInfo.months.map((m) => (
                      <th
                        key={m}
                        className={`px-2 py-2.5 text-center whitespace-nowrap ${
                          m === currentYm
                            ? "bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300"
                            : ""
                        }`}
                      >
                        {formatMonthShortLabel(m)}
                      </th>
                    ))}
                    <th className="px-2.5 py-2.5 text-right whitespace-nowrap border-l border-slate-200 dark:border-slate-800">
                      Total
                    </th>
                    <th className="px-2.5 py-2.5 text-right whitespace-nowrap text-emerald-700 dark:text-emerald-400">
                      Jama
                    </th>
                    <th className="px-2.5 py-2.5 text-right whitespace-nowrap text-rose-700 dark:text-rose-400">
                      Baki
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pagedRows.map((row) => (
                    <tr
                      key={row.student.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 px-3 py-2.5 border-r border-slate-200 dark:border-slate-800">
                        <p className="font-semibold text-slate-900 dark:text-white truncate max-w-[165px]">
                          {row.student.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {row.className} · Roll {row.student.rollNo || "—"}
                        </p>
                      </td>
                      {row.months.map((m) => (
                        <td
                          key={m.monthKey}
                          className={`px-2 py-2 text-center font-mono tabular-nums whitespace-nowrap ${
                            m.monthKey === currentYm
                              ? "bg-indigo-50/35 dark:bg-indigo-950/20"
                              : ""
                          }`}
                        >
                          {m.status === "pre_join" ? (
                            <span className="text-slate-300 dark:text-slate-700">—</span>
                          ) : m.status === "upcoming" ? (
                            <span className="text-[11px] text-slate-400">
                              ₹{m.billed.toLocaleString("en-IN")}
                            </span>
                          ) : m.status === "paid" ? (
                            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              ✓ ₹{m.paid.toLocaleString("en-IN")}
                            </span>
                          ) : m.status === "partial" ? (
                            <div className="leading-tight text-[10px]">
                              <div className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                J: ₹{m.paid}
                              </div>
                              <div className="text-rose-600 dark:text-rose-400 font-semibold">
                                B: ₹{m.unpaid}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                              ₹{m.unpaid.toLocaleString("en-IN")}
                            </span>
                          )}
                        </td>
                      ))}
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white border-l border-slate-200 dark:border-slate-800 whitespace-nowrap">
                        ₹{row.totalBilled.toLocaleString("en-IN")}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        ₹{row.totalPaid.toLocaleString("en-IN")}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums font-bold whitespace-nowrap">
                        <span
                          className={
                            row.totalUnpaid > 0
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-emerald-600 dark:text-emerald-400"
                          }
                        >
                          ₹{row.totalUnpaid.toLocaleString("en-IN")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {pagedRows.map((row) => {
              const st = row.student;
              const isOpen = Boolean(expandedIds[st.id]);
              return (
                <div
                  key={st.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleExpand(st.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleExpand(st.id);
                      }
                    }}
                    className="p-3.5 sm:p-4 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                            {st.name}
                          </h3>
                          {row.totalUnpaid === 0 ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : row.totalPaid > 0 ? (
                            <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {row.className}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Roll {st.rollNo || "—"}</span>
                          {st.admissionNo && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Adm #{st.admissionNo}</span>
                            </>
                          )}
                          {(st.fatherName || (st as any).parentName) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{st.fatherName || (st as any).parentName}</span>
                            </>
                          )}
                          {(st.phone || (st as any).parentPhone) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {st.phone || (st as any).parentPhone}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {onCollectStudentFee && row.totalUnpaid > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onCollectStudentFee(st);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 cursor-pointer"
                          >
                            <IndianRupee className="w-3 h-3" />
                            <span>Collect</span>
                          </button>
                        )}
                        <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200">
                          <span>{isOpen ? "Hide Months" : "Monthly List"}</span>
                          {isOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Session Total
                        </p>
                        <p className="font-bold font-mono tabular-nums text-slate-900 dark:text-white text-sm">
                          ₹{row.totalBilled.toLocaleString("en-IN")}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                          Jama (Paid)
                        </p>
                        <p className="font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 text-sm">
                          ₹{row.totalPaid.toLocaleString("en-IN")}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-rose-600 dark:text-rose-400">
                          Baki (Unpaid)
                        </p>
                        <p
                          className={`font-bold font-mono tabular-nums text-sm ${
                            row.totalUnpaid > 0
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        >
                          ₹{row.totalUnpaid.toLocaleString("en-IN")}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-6 sm:grid-cols-12 gap-1 pt-1">
                      {row.months.map((m) => {
                        const clsColor =
                          m.status === "paid"
                            ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                            : m.status === "partial"
                            ? "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300"
                            : m.status === "unpaid"
                            ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300"
                            : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600";
                        return (
                          <div
                            key={m.monthKey}
                            className={`rounded-md border px-1 py-1 text-center ${clsColor}`}
                            title={`${m.fullLabel}: Bill ₹${m.billed} | Jama ₹${m.paid} | Baki ₹${m.unpaid}`}
                          >
                            <div className="text-[10px] font-semibold leading-tight">
                              {m.shortLabel.split(" ")[0]}
                            </div>
                            <div className="text-[9px] font-mono tabular-nums leading-tight mt-0.5">
                              {m.status === "pre_join"
                                ? "—"
                                : m.status === "paid"
                                ? "✓"
                                : m.status === "upcoming"
                                ? "Next"
                                : `₹${m.unpaid}`}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 px-3 sm:px-4 py-3 space-y-2.5">
                      {(row.prevSessionDue > 0 || row.admissionBilled > 0 || row.admissionDue > 0) && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300 pb-2 border-b border-slate-200/70 dark:border-slate-800">
                          {row.prevSessionDue > 0 && (
                            <span className="font-semibold text-rose-600 dark:text-rose-400 font-mono tabular-nums">
                              Previous Session Back Due: ₹{row.prevSessionDue.toLocaleString("en-IN")}
                            </span>
                          )}
                          {(row.admissionBilled > 0 || row.admissionDue > 0) && (
                            <span className="font-mono tabular-nums">
                              Admission / Kit: Jama ₹{row.admissionPaid.toLocaleString("en-IN")} · Baki ₹
                              {row.admissionDue.toLocaleString("en-IN")}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              <th className="px-3 py-2">Month</th>
                              <th className="px-3 py-2 text-right">Total Fee</th>
                              <th className="px-3 py-2 text-right text-emerald-700 dark:text-emerald-400">
                                Jama (Paid)
                              </th>
                              <th className="px-3 py-2 text-right text-rose-700 dark:text-rose-400">
                                Baki (Unpaid)
                              </th>
                              <th className="px-3 py-2">Status / Receipt</th>
                              {onCollectStudentFee && <th className="px-3 py-2 text-right">Action</th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {row.months.map((m) => (
                              <tr
                                key={m.monthKey}
                                className={
                                  m.monthKey === currentYm
                                    ? "bg-indigo-50/40 dark:bg-indigo-950/25"
                                    : ""
                                }
                              >
                                <td className="px-3 py-2 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                                  {m.fullLabel}
                                  {m.monthKey === currentYm && (
                                    <span className="ml-1.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                                      (Current)
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                  {m.status === "pre_join" ? "—" : `₹${m.billed.toLocaleString("en-IN")}`}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                                  {m.status === "pre_join" ? "—" : `₹${m.paid.toLocaleString("en-IN")}`}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                                  {m.status === "pre_join" ? (
                                    "—"
                                  ) : (
                                    <span
                                      className={
                                        m.unpaid > 0
                                          ? "text-rose-600 dark:text-rose-400"
                                          : "text-slate-400"
                                      }
                                    >
                                      ₹{m.unpaid.toLocaleString("en-IN")}
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-[11px] whitespace-nowrap">
                                  {m.status === "pre_join" ? (
                                    <span className="text-slate-400">Pre-Admission</span>
                                  ) : m.status === "upcoming" ? (
                                    <span className="text-slate-400">Upcoming</span>
                                  ) : m.status === "paid" ? (
                                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                      Paid
                                      {m.receiptNo ? ` · ${m.receiptNo}` : ""}
                                      {m.paidDate ? ` · ${String(m.paidDate).slice(0, 10)}` : ""}
                                    </span>
                                  ) : m.status === "partial" ? (
                                    <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                      Partial{m.receiptNo ? ` · ${m.receiptNo}` : ""}
                                    </span>
                                  ) : (
                                    <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                      Unpaid
                                    </span>
                                  )}
                                </td>
                                {onCollectStudentFee && (
                                  <td className="px-3 py-2 text-right whitespace-nowrap">
                                    {m.unpaid > 0 && m.status !== "pre_join" && (
                                      <button
                                        type="button"
                                        onClick={() => onCollectStudentFee(st, m.monthKey)}
                                        className="px-2 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold cursor-pointer"
                                      >
                                        Collect
                                      </button>
                                    )}
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2">
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Page {page} of {totalPages} · {filteredRows.length} students
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
