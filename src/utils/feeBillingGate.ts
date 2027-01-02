import type { School } from "../school-types";

export type MonthlyFeeBillingMode =
  | "POST_STUDY_NEXT_MONTH"
  | "SAME_OPENING_MONTH"
  | "CUSTOM_MONTH";

export interface ResolvedSchoolBillingSchedule {
  schoolOpeningDate: string;
  classesStartDate: string;
  effectiveStudyStartDate: string;
  schoolOpeningNote: string;
  openingDateActiveForBot: boolean;
  classesStartDateActiveForBot: boolean;
  monthlyFeeBillingMode: MonthlyFeeBillingMode;
  monthlyFeeStartMonth: string;
  monthlyFeeSlipStartDate: string;
  holdFeeSlipsUntilOpening: boolean;
  isConfigured: boolean;
  summaryLabel: string;
}

export function getDaysInYearMonth(ym: string): number {
  const clean = String(ym || "").trim();
  const match = clean.match(/^(\d{4})-(\d{2})$/);
  if (!match) return 30;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return 30;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Returns the 4-Day Safe Spread start date (last 2 days of month + 1, 2 of next month):
 * - Feb (28 days): 27 Feb (27, 28 Feb + 1, 2 Mar)
 * - Feb leap (29 days): 28 Feb (28, 29 Feb + 1, 2 Mar)
 * - 30-day month: 29th (29, 30 + 1, 2)
 * - 31-day month: 30th (30, 31 + 1, 2)
 */
export function getMonthEnd4DayStartDate(ym: string): string {
  const clean = String(ym || "").trim();
  if (!/^\d{4}-\d{2}$/.test(clean)) return "";
  const days = getDaysInYearMonth(clean);
  const startDay = Math.max(1, days - 1);
  return `${clean}-${String(startDay).padStart(2, "0")}`;
}

export function addMonthsToYearMonth(ym: string, deltaMonths: number): string {
  const clean = String(ym || "").trim();
  const match = clean.match(/^(\d{4})-(\d{2})$/);
  if (!match) return "";
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIdx) || monthIdx < 0 || monthIdx > 11) {
    return "";
  }
  const total = year * 12 + monthIdx + deltaMonths;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12 + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}`;
}

export function formatYearMonthLabel(ym?: string | null): string {
  const clean = String(ym || "").trim();
  if (!/^\d{4}-\d{2}$/.test(clean)) return "";
  try {
    const dt = new Date(`${clean}-01T12:00:00+05:30`);
    return dt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", month: "long", year: "numeric" });
  } catch {
    return clean;
  }
}

export function resolveSchoolBillingSchedule(params: {
  school?: Partial<School> | null;
  botConfig?: {
    schoolOpeningDate?: string;
    classesStartDate?: string;
    schoolOpeningNote?: string;
    openingDateActiveForBot?: boolean;
    classesStartDateActiveForBot?: boolean;
    monthlyFeeBillingMode?: MonthlyFeeBillingMode;
    monthlyFeeStartMonth?: string;
    monthlyFeeSlipStartDate?: string;
    holdFeeSlipsUntilOpening?: boolean;
  } | null;
}): ResolvedSchoolBillingSchedule {
  const school = params.school;
  const botConfig = params.botConfig;

  const rawOpeningDate = String(
    botConfig?.schoolOpeningDate || school?.schoolOpeningDate || ""
  ).trim();
  const schoolOpeningDate = /^\d{4}-\d{2}-\d{2}$/.test(rawOpeningDate)
    ? rawOpeningDate
    : "";

  const rawClassesStartDate = String(
    botConfig?.classesStartDate || school?.classesStartDate || ""
  ).trim();
  const classesStartDate = /^\d{4}-\d{2}-\d{2}$/.test(rawClassesStartDate)
    ? rawClassesStartDate
    : "";

  const effectiveStudyStartDate = classesStartDate || schoolOpeningDate;

  const schoolOpeningNote = String(
    botConfig?.schoolOpeningNote || school?.schoolOpeningNote || ""
  ).trim();

  const rawMode =
    botConfig?.monthlyFeeBillingMode || school?.monthlyFeeBillingMode;
  const monthlyFeeBillingMode: MonthlyFeeBillingMode =
    rawMode === "SAME_OPENING_MONTH" || rawMode === "CUSTOM_MONTH"
      ? rawMode
      : "POST_STUDY_NEXT_MONTH";

  const rawCustomMonth = String(
    botConfig?.monthlyFeeStartMonth || school?.monthlyFeeStartMonth || ""
  ).trim();
  const rawCustomSlipDate = String(
    botConfig?.monthlyFeeSlipStartDate || school?.monthlyFeeSlipStartDate || ""
  ).trim();

  let monthlyFeeStartMonth = "";
  let monthlyFeeSlipStartDate = "";

  if (monthlyFeeBillingMode === "CUSTOM_MONTH") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawCustomSlipDate)) {
      monthlyFeeSlipStartDate = rawCustomSlipDate;
      monthlyFeeStartMonth = /^\d{4}-\d{2}$/.test(rawCustomMonth)
        ? rawCustomMonth
        : rawCustomSlipDate.slice(0, 7);
    } else if (/^\d{4}-\d{2}$/.test(rawCustomMonth)) {
      monthlyFeeStartMonth = rawCustomMonth;
      monthlyFeeSlipStartDate = getMonthEnd4DayStartDate(rawCustomMonth);
    }
  } else if (effectiveStudyStartDate) {
    const studyMonth = effectiveStudyStartDate.slice(0, 7);
    if (monthlyFeeBillingMode === "SAME_OPENING_MONTH") {
      monthlyFeeStartMonth = studyMonth;
      monthlyFeeSlipStartDate = effectiveStudyStartDate;
    } else {
      // Padhai Start ke 1 month baad billing: study month ke month-end 4-day window (e.g. 27/28 Feb -> 1/2 Mar) se chalu
      monthlyFeeStartMonth = studyMonth;
      monthlyFeeSlipStartDate = getMonthEnd4DayStartDate(studyMonth);
    }
  } else {
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawCustomSlipDate)) {
      monthlyFeeSlipStartDate = rawCustomSlipDate;
    }
    if (/^\d{4}-\d{2}$/.test(rawCustomMonth)) {
      monthlyFeeStartMonth = rawCustomMonth;
      if (!monthlyFeeSlipStartDate) {
        monthlyFeeSlipStartDate = getMonthEnd4DayStartDate(rawCustomMonth);
      }
    } else if (monthlyFeeSlipStartDate) {
      monthlyFeeStartMonth = monthlyFeeSlipStartDate.slice(0, 7);
    }
  }

  const holdFeeSlipsUntilOpening =
    botConfig?.holdFeeSlipsUntilOpening !== undefined
      ? botConfig.holdFeeSlipsUntilOpening !== false
      : school?.holdFeeSlipsUntilOpening !== false;

  const openingDateActiveForBot =
    botConfig?.openingDateActiveForBot !== undefined
      ? botConfig.openingDateActiveForBot === true
      : school?.openingDateActiveForBot === true;

  const classesStartDateActiveForBot =
    botConfig?.classesStartDateActiveForBot !== undefined
      ? botConfig.classesStartDateActiveForBot === true
      : school?.classesStartDateActiveForBot === true;

  const isConfigured = Boolean(
    schoolOpeningDate || classesStartDate || monthlyFeeSlipStartDate || monthlyFeeStartMonth
  );

  const monthLabel = formatYearMonthLabel(monthlyFeeStartMonth);
  const summaryParts: string[] = [];
  if (schoolOpeningDate) summaryParts.push(`Opening: ${schoolOpeningDate}`);
  if (classesStartDate) summaryParts.push(`Padhai Start: ${classesStartDate}`);
  const summaryLabel = monthlyFeeSlipStartDate || monthlyFeeStartMonth
    ? `Monthly fee ${monthLabel || monthlyFeeStartMonth} (Auto slip from ${monthlyFeeSlipStartDate || monthlyFeeStartMonth})${
        summaryParts.length ? ` · ${summaryParts.join(" · ")}` : ""
      }`
    : summaryParts.length > 0
    ? summaryParts.join(" · ")
    : "School opening / padhai start date not configured yet";

  return {
    schoolOpeningDate,
    classesStartDate,
    effectiveStudyStartDate,
    schoolOpeningNote,
    openingDateActiveForBot,
    classesStartDateActiveForBot,
    monthlyFeeBillingMode,
    monthlyFeeStartMonth,
    monthlyFeeSlipStartDate,
    holdFeeSlipsUntilOpening,
    isConfigured,
    summaryLabel,
  };
}

export function isMonthlyBillingActiveForMonth(
  schedule: ResolvedSchoolBillingSchedule,
  targetMonthYm: string,
  todayYmd?: string
): boolean {
  const cleanMonth = String(targetMonthYm || "").trim();
  if (!/^\d{4}-\d{2}$/.test(cleanMonth)) return true;
  if (schedule.monthlyFeeStartMonth && cleanMonth < schedule.monthlyFeeStartMonth) {
    return false;
  }
  if (
    todayYmd &&
    /^\d{4}-\d{2}-\d{2}$/.test(todayYmd) &&
    schedule.monthlyFeeSlipStartDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(schedule.monthlyFeeSlipStartDate) &&
    cleanMonth <= schedule.monthlyFeeSlipStartDate.slice(0, 7) &&
    todayYmd < schedule.monthlyFeeSlipStartDate
  ) {
    return false;
  }
  return true;
}
