import type {
  AppliedTermFeeItem,
  DeferredScheduledFeeHead,
  FeeTermCampaign,
  FeeTypeSchedulePlan,
  MonthlyFee,
  School,
  SchoolClass,
  SchoolSession,
  SchoolStudent,
  SettledFeeHeadRecord,
  WaivedFeeHeadRecord,
} from "../school-types";
import {
  getDevelopmentFeeBreakup,
  getExamDiscountMeta,
  getPosterFeeRowForClass,
  getRegistrationDiscountMeta,
  resolveEffectiveClassForAdmission,
  type DevelopmentBreakupItem,
} from "./schoolFeeChart2027";
import { computeClassAdmissionOfferBreakdown } from "./admissionOfferUtils";
import { getGroupNetItems, inferLegacyKeyFromFeeHeadName } from "./feeStructureUtils";
import {
  formatMonthCodeLabel,
  getSessionMonthByCalendarNum,
  getSessionMonthOffsetCode,
  getSessionStartMonthNum,
  inferSessionStartYear,
} from "./reAdmissionUtils";

export const stripUndefinedDeep = <T,>(value: T): T => {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, any> = {};
    Object.entries(value as Record<string, any>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    });
    return out as T;
  }
  return value;
};

export const FEE_HEAD_OPTIONS: Array<{
  key: string;
  label: string;
  hindiLabel: string;
  defaultTitle: string;
}> = [
  {
    key: "exam",
    label: "Examination Fee",
    hindiLabel: "परीक्षा शुल्क (Exam Fee)",
    defaultTitle: "Exam Fee (Term Charge)",
  },
  {
    key: "admission",
    label: "Admission Fee",
    hindiLabel: "प्रवेश शुल्क (Admission Fee)",
    defaultTitle: "Admission Fee (Deferred / Term)",
  },
  {
    key: "registration",
    label: "Registration / Form Fee",
    hindiLabel: "पंजीकरण / फॉर्म शुल्क",
    defaultTitle: "Registration Fee Balance",
  },
  {
    key: "smart_id_card",
    label: "Smart QR ID Card",
    hindiLabel: "स्मार्ट QR आई-कार्ड",
    defaultTitle: "Smart QR ID Card Fee",
  },
  {
    key: "school_diary",
    label: "School Diary",
    hindiLabel: "स्कूल डायरी",
    defaultTitle: "School Diary Charge",
  },
  {
    key: "tie_belt_set",
    label: "Tie & Belt Set",
    hindiLabel: "टाई व बेल्ट सेट",
    defaultTitle: "Tie & Belt Set Charge",
  },
  {
    key: "progress_folder",
    label: "Report Card, Badge & Folder",
    hindiLabel: "रिपोर्ट कार्ड, बैज व फोल्डर",
    defaultTitle: "Report Card, Badge & Folder",
  },
  {
    key: "campus_smart",
    label: "Campus Maintenance & Smart Facility",
    hindiLabel: "कैंपस रखरखाव, पेयजल व स्मार्ट सुविधा",
    defaultTitle: "Campus Maintenance, Drinking Water & Smart Facility",
  },
  {
    key: "sports_cultural",
    label: "Annual Sports & Cultural Events",
    hindiLabel: "वार्षिक खेलकूद व सांस्कृतिक कार्यक्रम",
    defaultTitle: "Annual Sports, Cultural & Activity Events",
  },
  {
    key: "independence_day",
    label: "Independence Day (15 Aug)",
    hindiLabel: "15 अगस्त स्वतंत्रता दिवस समारोह",
    defaultTitle: "Independence Day (15 Aug) Celebration",
  },
  {
    key: "republic_day",
    label: "Republic Day (26 Jan)",
    hindiLabel: "26 जनवरी गणतंत्र दिवस समारोह",
    defaultTitle: "Republic Day (26 Jan) Celebration",
  },
  {
    key: "development",
    label: "Development Fee (Combined)",
    hindiLabel: "विकास शुल्क (संयुक्त Development)",
    defaultTitle: "Development Fee (Term)",
  },
  {
    key: "tuition_first_month",
    label: "1st Month Tuition Fee",
    hindiLabel: "प्रथम माह ट्यूशन शुल्क",
    defaultTitle: "1st Month Tuition Fee",
  },
  {
    key: "annual",
    label: "Annual Charges",
    hindiLabel: "वार्षिक शुल्क (Annual Charges)",
    defaultTitle: "Annual Charges",
  },
  {
    key: "caution",
    label: "Caution Money",
    hindiLabel: "कॉशन मनी (Security Deposit)",
    defaultTitle: "Caution Money",
  },
  {
    key: "kit",
    label: "Combined Kit (Legacy All-in-One)",
    hindiLabel: "संयुक्त किट (पुराना पैक)",
    defaultTitle: "Student Kit & Diary Charge",
  },
  {
    key: "custom",
    label: "Custom Fee Term",
    hindiLabel: "अन्य / कस्टम शुल्क (Custom)",
    defaultTitle: "Special Term Fee",
  },
];

export const canonicalizeFeeHeadKey = (idOrName?: string | null): string => {
  const raw = String(idOrName || "").trim().toLowerCase();
  if (!raw) return "custom";

  // Direct ID prefixes from DirectAdmissionModal / FeeManager / OnlineAdmission / Store
  if (raw === "fs_adm" || raw === "def_1" || raw === "adm_1" || raw === "admission" || raw === "admissionfee") {
    return "admission";
  }
  if (raw === "fs_reg" || raw === "def_2" || raw === "adm_2" || raw === "registration" || raw === "registrationfee") {
    return "registration";
  }
  if (raw === "fs_exam" || raw === "def_5" || raw === "examination" || raw === "examinationfee" || raw === "exam" || raw === "examfund") {
    return "exam";
  }
  if (raw === "fs_idcard" || raw === "def_idcard" || raw === "smart_id_card" || raw === "idcardcharge" || raw === "id_card") {
    return "smart_id_card";
  }
  if (raw === "fs_diary" || raw === "def_diary" || raw === "school_diary" || raw === "diarycharge" || raw === "diary") {
    return "school_diary";
  }
  if (raw === "fs_tiebelt" || raw === "def_tiebelt" || raw === "tie_belt_set" || raw === "tiebeltcharge" || raw === "tie_belt") {
    return "tie_belt_set";
  }
  if (raw === "fs_folder" || raw === "def_folder" || raw === "progress_folder" || raw === "progressfoldercharge") {
    return "progress_folder";
  }
  if (raw === "campus_smart" || raw === "campus_maintenance" || raw === "campussmart") {
    return "campus_smart";
  }
  if (raw === "sports_cultural" || raw === "annual_sports" || raw === "sportscultural") {
    return "sports_cultural";
  }
  if (raw === "independence_day" || raw === "independencedaycharge" || raw === "ind_day" || raw === "15_aug") {
    return "independence_day";
  }
  if (raw === "republic_day" || raw === "republicdaycharge" || raw === "rep_day" || raw === "26_jan") {
    return "republic_day";
  }
  if (raw === "fs_kit" || raw === "def_3" || raw === "kit" || raw === "idkitfee") {
    return "kit";
  }
  if (raw === "fs_dev" || raw === "def_6" || raw === "development" || raw === "developmentcharge" || raw === "developmentfee") {
    return "development";
  }
  if (raw === "fs_ann" || raw === "annual" || raw === "annualcharges") {
    return "annual";
  }
  if (raw === "fs_cau" || raw === "caution" || raw === "cautionmoney") {
    return "caution";
  }
  if (raw === "fs_tui" || raw === "def_4" || raw === "def_tui" || raw === "tuition" || raw === "tuitionfee" || raw === "tuition_first_month" || raw === "1st_month_tuition") {
    return "tuition_first_month";
  }
  if (raw === "fs_bus" || raw === "def_bus" || raw === "adm_bus" || raw === "bus" || raw === "busfee") {
    return "bus";
  }
  if (raw === "readm_back_due" || raw === "back_due") {
    return "back_due";
  }

  // Fuzzy label matching — check specific split kit & event items before legacy combined heads!
  if (/registration|पंजीकरण|फॉर्म\s*शुल्क|form\s*fee/i.test(raw)) return "registration";
  if (/exam|परीक्षा/i.test(raw)) return "exam";
  if (/smart\s*qr|qr\s*id|i-?card|id\s*card|आई-?कार्ड|पहचान\s*पत्र/i.test(raw)) return "smart_id_card";
  if (/school\s*diary|diary|डायरी/i.test(raw)) return "school_diary";
  if (/tie\s*[&+]?\s*belt|belt\s*[&+]?\s*tie|टाई|बेल्ट/i.test(raw)) return "tie_belt_set";
  if (/progress\s*folder|report\s*card|badge|रिपोर्ट\s*कार्ड|प्रोग्रेस\s*फोल्डर|बैज/i.test(raw)) return "progress_folder";
  if (/campus|drinking\s*water|smart\s*facility|कैंपस|पेयजल/i.test(raw)) return "campus_smart";
  if (/sports|cultural|activity\s*events|खेलकूद|सांस्कृतिक/i.test(raw)) return "sports_cultural";
  if (/independence\s*day|15\s*aug|स्वतंत्रता\s*दिवस/i.test(raw)) return "independence_day";
  if (/republic\s*day|26\s*jan|गणतंत्र\s*दिवस/i.test(raw)) return "republic_day";
  if (/किट|kit/i.test(raw)) return "kit";
  if (/development|विकास/i.test(raw)) return "development";
  if (/annual|वार्षिक/i.test(raw)) return "annual";
  if (/caution|कॉशन|security/i.test(raw)) return "caution";
  if (/1st\s*month\s*tuition|tuition\s*fee|मासिक\s*शिक्षण|प्रथम\s*माह/i.test(raw)) return "tuition_first_month";
  if (/transport|bus\s*fee|वाहन/i.test(raw)) return "bus";
  if (/admission\s*fee|प्रवेश\s*शुल्क|नामांकन/i.test(raw)) return "admission";
  if (/back\s*session|पिछला\s*सत्र|arrears/i.test(raw)) return "back_due";

  const slug = raw
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  return slug ? `custom_${slug}` : "custom";
};

const legacyKeyToCanonicalHeadKey = (legacyKey?: string): string | null => {
  switch (legacyKey) {
    case "admissionFee":
      return "admission";
    case "registrationFee":
      return "registration";
    case "examinationFee":
      return "exam";
    case "developmentCharge":
      return "development";
    case "annualCharges":
      return "annual";
    case "cautionMoney":
      return "caution";
    case "idCardCharge":
      return "smart_id_card";
    case "diaryCharge":
      return "school_diary";
    case "tieBeltCharge":
      return "tie_belt_set";
    case "progressFolderCharge":
      return "progress_folder";
    case "independenceDayCharge":
      return "independence_day";
    case "republicDayCharge":
      return "republic_day";
    case "tuitionFee":
      return "tuition_first_month";
    case "busFee":
      return "bus";
    default:
      return null;
  }
};

export const getConfiguredHeadAmountForClass = (
  rawCls: Pick<SchoolClass, "name" | "defaultFee" | "feeStructure"> | undefined | null,
  headKey: string,
  school?: Partial<Pick<School, "id" | "name" | "code">> | null
): number => {
  const cls = rawCls
    ? resolveEffectiveClassForAdmission(rawCls as SchoolClass, school as any)
    : rawCls;
  const fs = cls?.feeStructure;
  const poster = getPosterFeeRowForClass(cls?.name);

  if (headKey === "kit") {
    const kitSum =
      getConfiguredHeadAmountForClass(cls, "smart_id_card", school) +
      getConfiguredHeadAmountForClass(cls, "school_diary", school) +
      getConfiguredHeadAmountForClass(cls, "tie_belt_set", school) +
      getConfiguredHeadAmountForClass(cls, "progress_folder", school);
    if (kitSum > 0) return kitSum;
    return Number(poster?.diaryKitTotal ?? 0);
  }

  // 1. Check modern feeGroups first (supports group discounts & items without legacyKey)
  if (fs?.feeGroups && Array.isArray(fs.feeGroups) && fs.feeGroups.length > 0) {
    let foundInGroups = false;
    let anyEnabledInGroups = false;
    let groupAmountSum = 0;

    for (const grp of fs.feeGroups) {
      const { itemsWithNet } = getGroupNetItems(grp);
      const isDevGroup = /development|विकास/i.test(grp.title || "");
      for (const { item: it, netAmount } of itemsWithNet) {
        const inferredLegacy = inferLegacyKeyFromFeeHeadName(it.name, it.legacyKey);
        let itemHeadKey =
          legacyKeyToCanonicalHeadKey(inferredLegacy) || canonicalizeFeeHeadKey(it.id || it.name);
        if (itemHeadKey.startsWith("custom_") && isDevGroup) {
          itemHeadKey = "development";
        }
        if (itemHeadKey === headKey) {
          foundInGroups = true;
          if (grp.enabled !== false && it.enabled !== false) {
            anyEnabledInGroups = true;
            groupAmountSum += Math.max(0, Number(netAmount || 0));
          }
        }
      }
    }

    if (foundInGroups) {
      if (!anyEnabledInGroups) return 0;
      if (groupAmountSum > 0) return groupAmountSum;
    }
  }

  // 2. Check legacy customHeads
  if (Array.isArray(fs?.customHeads) && fs.customHeads.length > 0) {
    let customSum = 0;
    for (const h of fs.customHeads) {
      if (h && h.enabled !== false) {
        const hKey = canonicalizeFeeHeadKey(h.id || h.name);
        if (hKey === headKey) {
          customSum += Math.max(0, Number(h.amount || 0));
        }
      }
    }
    if (customSum > 0) return customSum;
  }

  // 3. Legacy scalar fields with enabledHeads & 2027-28 Poster fallback
  const toggles = fs?.enabledHeads;
  const resolveScalarWithFallback = (
    toggleKey: keyof NonNullable<typeof toggles>,
    scalarVal: number | undefined | null,
    posterVal: number | undefined | null,
    hardDefault = 0
  ): number => {
    const toggleVal = toggles?.[toggleKey];
    const hasScalar = scalarVal !== undefined && scalarVal !== null;
    const numScalar = hasScalar ? Math.max(0, Number(scalarVal) || 0) : 0;

    // If explicitly disabled in toggles with positive scalar (or explicitly off without poster rescue needed)
    if (toggleVal === false) {
      return 0;
    }
    if (numScalar > 0) return numScalar;
    // If scalar is undefined/null OR scalar was accidentally saved as 0 while toggle is NOT false
    if (!hasScalar || toggleVal === true || toggleVal === undefined) {
      return Math.max(0, Number(posterVal ?? hardDefault) || 0);
    }
    return 0;
  };

  switch (headKey) {
    case "admission":
      return resolveScalarWithFallback("admissionFee", fs?.admissionFee, poster?.admissionFee, 0);
    case "registration":
      return resolveScalarWithFallback("registrationFee", fs?.registrationFee, poster?.registrationFee, 0);
    case "exam":
      return resolveScalarWithFallback("examinationFee", fs?.examinationFee, poster?.examinationFee, 0);
    case "development": {
      const rawDev = fs?.developmentCharge ?? fs?.developmentFee;
      return resolveScalarWithFallback("developmentCharge", rawDev, poster?.developmentCharge, 0);
    }
    case "annual":
      return resolveScalarWithFallback("annualCharges", fs?.annualCharges, 0, 0);
    case "caution":
      return resolveScalarWithFallback("cautionMoney", fs?.cautionMoney, 0, 0);
    case "smart_id_card":
      return resolveScalarWithFallback("idCardCharge", fs?.idCardCharge, poster?.idCardCharge, 100);
    case "school_diary":
      return resolveScalarWithFallback("diaryCharge", fs?.diaryCharge, poster?.diaryCharge, 100);
    case "tie_belt_set":
      return resolveScalarWithFallback("tieBeltCharge", fs?.tieBeltCharge, poster?.tieBeltCharge, 150);
    case "progress_folder":
      return resolveScalarWithFallback("progressFolderCharge", fs?.progressFolderCharge, poster?.progressFolderCharge, 150);
    case "campus_smart": {
      const devTotal = resolveScalarWithFallback("developmentCharge", fs?.developmentCharge ?? fs?.developmentFee, poster?.developmentCharge, 500);
      const item = getDevelopmentFeeBreakup(cls?.name, devTotal).find((b) => b.id === "campus_smart" || b.id === "board_smart");
      return item ? item.amount : 150;
    }
    case "sports_cultural": {
      const devTotal = resolveScalarWithFallback("developmentCharge", fs?.developmentCharge ?? fs?.developmentFee, poster?.developmentCharge, 500);
      const item = getDevelopmentFeeBreakup(cls?.name, devTotal).find((b) => b.id === "sports_cultural" || b.id === "sports_lib");
      return item ? item.amount : 150;
    }
    case "independence_day": {
      const scalar = fs?.independenceDayCharge;
      if (scalar && scalar > 0) return scalar;
      const devTotal = resolveScalarWithFallback("developmentCharge", fs?.developmentCharge ?? fs?.developmentFee, poster?.developmentCharge, 500);
      const item = getDevelopmentFeeBreakup(cls?.name, devTotal).find((b) => b.id === "ind_day");
      return item ? item.amount : 100;
    }
    case "republic_day": {
      const scalar = fs?.republicDayCharge;
      if (scalar && scalar > 0) return scalar;
      const devTotal = resolveScalarWithFallback("developmentCharge", fs?.developmentCharge ?? fs?.developmentFee, poster?.developmentCharge, 500);
      const item = getDevelopmentFeeBreakup(cls?.name, devTotal).find((b) => b.id === "rep_day");
      return item ? item.amount : 100;
    }
    case "tuition_first_month": {
      const rawTui = fs?.tuitionFee ?? cls?.defaultFee;
      return resolveScalarWithFallback("tuitionFee", rawTui, poster?.tuitionFee, 0);
    }
    default:
      return 0;
  }
};

export interface StudentHeadSettlementSummary {
  isFullAdmissionPackagePaid: boolean;
  settledByHead: Record<string, SettledFeeHeadRecord>;
  paidCampaignIds: Set<string>;
}

const SPLIT_KIT_HEAD_KEYS = ["smart_id_card", "school_diary", "tie_belt_set", "progress_folder"] as const;

export const computeStudentHeadSettlement = (params: {
  student: SchoolStudent;
  classObj?: Pick<SchoolClass, "name" | "defaultFee" | "feeStructure"> | null;
  feeHistory: MonthlyFee[];
}): StudentHeadSettlementSummary => {
  const { student, classObj: rawClassObj, feeHistory } = params;
  const classObj = rawClassObj
    ? resolveEffectiveClassForAdmission(rawClassObj as SchoolClass)
    : rawClassObj;

  // Gather ALL cancelled / refunded receipt numbers for this student (including legacy refunds)
  const cancelledReceiptNos = new Set<string>();
  let hasAnyAdmissionCancellation = Boolean((student as any).admissionReceiptCancelled);
  if ((student as any).admissionReceiptCancelled && student.admissionReceiptNo) {
    cancelledReceiptNos.add(String(student.admissionReceiptNo).trim());
  }
  (feeHistory || []).forEach((f) => {
    if (!f || f.studentId !== student.id) return;
    const isCancelled = Boolean(f.cancelled || String((f as any).status || "").toUpperCase() === "CANCELLED");
    if (!isCancelled) return;
    [f.receiptNo, (f as any).receiptNumber, f.payModeInfo?.number]
      .map((x) => String(x || "").trim())
      .filter(Boolean)
      .forEach((n) => cancelledReceiptNos.add(n));
    if (
      f.feeType === "admission" ||
      f.receiptCategory === "admission" ||
      String(f.receiptNo || "").toUpperCase().startsWith("ADM-")
    ) {
      hasAnyAdmissionCancellation = true;
    }
  });
  if (typeof window !== "undefined" && student.schoolId) {
    try {
      const rawVouchers = localStorage.getItem(`school_refund_vouchers_${student.schoolId}`);
      if (rawVouchers) {
        const parsedV = JSON.parse(rawVouchers);
        if (Array.isArray(parsedV)) {
          parsedV.forEach((v: any) => {
            if (v && v.studentId === student.id && v.originalReceiptNo) {
              const orig = String(v.originalReceiptNo).trim();
              cancelledReceiptNos.add(orig);
              if (orig.toUpperCase().startsWith("ADM-") || orig === student.admissionReceiptNo) {
                hasAnyAdmissionCancellation = true;
              }
            }
          });
        }
      }
    } catch {}
  }
  (student.admissionBalanceHistory || []).forEach((h: any) => {
    if (h?.cancelled && h.receiptNo) {
      cancelledReceiptNos.add(String(h.receiptNo).trim());
    }
  });
  (student.postAdmissionPurchases || []).forEach((p: any) => {
    if (p?.cancelled) {
      [p.receiptNo, p.linkedFeeReceiptNo]
        .map((x) => String(x || "").trim())
        .filter(Boolean)
        .forEach((n) => cancelledReceiptNos.add(n));
    }
  });

  const studentFees = (feeHistory || []).filter((f) => {
    if (!f || f.studentId !== student.id) return false;
    if (f.cancelled || String((f as any).status || "").toUpperCase() === "CANCELLED") return false;
    const rcpts = [f.receiptNo, (f as any).receiptNumber, f.payModeInfo?.number]
      .map((x) => String(x || "").trim())
      .filter(Boolean);
    if (rcpts.some((r) => cancelledReceiptNos.has(r))) return false;
    return true;
  });

  // Determine whether student completed full admission package with 0 due
  const admRecords = studentFees.filter(
    (f) => f.feeType === "admission" || f.receiptCategory === "admission"
  );
  const admDueBalance = Math.max(0, Number(student.admissionDueBalance || 0));

  const explicitFullPlan =
    student.admissionPaymentPlan === "full_payment" &&
    admDueBalance === 0 &&
    !(hasAnyAdmissionCancellation && admRecords.length === 0);

  const admRecordFullPaid = admRecords.some((f) => {
    if (
      f.paymentPlan === "unpaid" ||
      f.paymentPlan === "registration_only" ||
      f.paymentPlan === "half_payment"
    ) {
      return false;
    }
    const dueRem = f.balanceDue !== undefined ? Number(f.balanceDue) : (f.paid ? 0 : Number(f.amount || 0));
    const amt = Number(f.amount || 0);
    const paid = Number(f.paidAmount || 0);
    return Boolean(f.paid) && dueRem <= 0 && paid >= amt && amt > 0;
  });

  const isFullAdmissionPackagePaid = Boolean(
    (explicitFullPlan || admRecordFullPaid) && admDueBalance <= 0
  );

  const paidByHistoryHead = new Map<string, number>();
  const latestPaidMetaByHead = new Map<string, { paidDate?: string; receiptNo?: string }>();
  const waivedByRecordHead = new Map<string, number>();
  const fullWaivedHeads = new Set<string>();
  const paidCampaignIds = new Set<string>(student.paidCampaignIds || []);

  if (student.waivedFeeHeads) {
    Object.entries(student.waivedFeeHeads).forEach(([k, w]) => {
      if (!w) return;
      const wAmt = Math.max(0, Number(w.waivedAmount || 0));
      if (wAmt > 0) {
        waivedByRecordHead.set(k, (waivedByRecordHead.get(k) || 0) + wAmt);
      }
      if (w.fullWaived) {
        fullWaivedHeads.add(k);
      }
    });
  }

  studentFees.forEach((f) => {
    const isFeePaid = Boolean(f.paid && Number(f.balanceDue || 0) === 0);
    const recDate = (f.paidDate || f.payModeInfo?.date || "").slice(0, 10) || undefined;
    const recReceipt = f.receiptNo || undefined;

    if (Array.isArray(f.appliedTermFees) && (isFeePaid || Number(f.paidAmount || 0) > 0)) {
      f.appliedTermFees.forEach((tf) => {
        if (isFeePaid) {
          paidCampaignIds.add(tf.campaignId);
          paidByHistoryHead.set(
            tf.headKey,
            (paidByHistoryHead.get(tf.headKey) || 0) + Number(tf.amount || 0)
          );
          if (recDate || recReceipt) {
            latestPaidMetaByHead.set(tf.headKey, { paidDate: recDate, receiptNo: recReceipt });
          }
        }
      });
    }

    if (Array.isArray(f.items) && f.items.length > 0) {
      f.items.forEach((it) => {
        const key = it.headKey || canonicalizeFeeHeadKey(it.id || it.description);
        if (key === "back_due") return;
        const effectiveSettledAmt = isFeePaid
          ? Math.max(Number(it.paid || 0) + Number(it.con || 0), Number(it.due || 0))
          : Number(it.paid || 0) + Number(it.con || 0);
        if (effectiveSettledAmt > 0) {
          paidByHistoryHead.set(key, (paidByHistoryHead.get(key) || 0) + effectiveSettledAmt);
          const itemDate = (it.paidDate || recDate || "").slice(0, 10) || undefined;
          const itemRcpt = it.receiptNo || recReceipt;
          if (itemDate || itemRcpt) {
            latestPaidMetaByHead.set(key, { paidDate: itemDate, receiptNo: itemRcpt });
          }
        }
      });
    } else if (isFeePaid) {
      if (f.includeAdmissionFee) {
        const adm = getConfiguredHeadAmountForClass(classObj, "admission");
        if (adm > 0) paidByHistoryHead.set("admission", (paidByHistoryHead.get("admission") || 0) + adm);
      }
      if (f.includeAnnualCharges) {
        const ann = getConfiguredHeadAmountForClass(classObj, "annual");
        if (ann > 0) paidByHistoryHead.set("annual", (paidByHistoryHead.get("annual") || 0) + ann);
      }
      if (f.includeCautionMoney) {
        const cau = getConfiguredHeadAmountForClass(classObj, "caution");
        if (cau > 0) paidByHistoryHead.set("caution", (paidByHistoryHead.get("caution") || 0) + cau);
      }
    }
  });

  // Populate settledByHead AFTER computing non-cancelled studentFees so refunded / cancelled entries are stripped cleanly
  const settledByHead: Record<string, SettledFeeHeadRecord> = {};
  if (student.settledFeeHeads) {
    Object.entries(student.settledFeeHeads).forEach(([k, v]) => {
      if (!v) return;
      const recRcpt = String(v.receiptNo || "").trim();
      const isCancelledRcpt = Boolean(recRcpt && cancelledReceiptNos.has(recRcpt));
      const isOrphanedAfterAdmCancel =
        hasAnyAdmissionCancellation &&
        !recRcpt &&
        admRecords.length === 0 &&
        (paidByHistoryHead.get(k) || 0) === 0;
      if (isCancelledRcpt || isOrphanedAfterAdmCancel) {
        const histVal = paidByHistoryHead.get(k) || 0;
        const wVal = Number(v.waivedAmount || 0);
        const capVal = v.targetCap;
        settledByHead[k] = {
          fullPaid: Boolean(
            fullWaivedHeads.has(k) ||
              (capVal && capVal > 0 && histVal + wVal >= capVal)
          ),
          totalPaid: histVal,
          ...(wVal > 0 ? { waivedAmount: wVal } : {}),
          ...(capVal !== undefined ? { targetCap: capVal } : {}),
        };
      } else {
        settledByHead[k] = { ...v };
      }
    });
  }

  // Backfill registration head settlement for registration_only admissions where admissionPaidAmount >= registrationFee
  const regConfigAmt = getConfiguredHeadAmountForClass(classObj, "registration");
  if (
    regConfigAmt > 0 &&
    !settledByHead["registration"]?.fullPaid &&
    (paidByHistoryHead.get("registration") || 0) < regConfigAmt &&
    Number(student.admissionPaidAmount || 0) >= regConfigAmt &&
    !(hasAnyAdmissionCancellation && admRecords.length === 0) &&
    (student.admissionPaymentPlan === "registration_only" || admRecords.length > 0)
  ) {
    paidByHistoryHead.set("registration", regConfigAmt);
    const admRec = admRecords[0];
    latestPaidMetaByHead.set("registration", {
      paidDate: (admRec?.paidDate || student.createdAt || student.reAdmissionDate || "").slice(0, 10) || undefined,
      receiptNo: admRec?.receiptNo || undefined,
    });
  }

  // Merge history & waivers into settledByHead
  const allHeadKeys = new Set<string>([
    ...Object.keys(settledByHead),
    ...Array.from(paidByHistoryHead.keys()),
    ...Array.from(waivedByRecordHead.keys()),
    ...Array.from(fullWaivedHeads),
    "admission",
    "registration",
    "exam",
    "smart_id_card",
    "school_diary",
    "tie_belt_set",
    "progress_folder",
    "kit",
    "development",
    "tuition_first_month",
    "annual",
    "caution",
  ]);

  allHeadKeys.forEach((key) => {
    const explicit = settledByHead[key];
    const histPaid = paidByHistoryHead.get(key) || 0;
    const recWaived = waivedByRecordHead.get(key) || 0;
    const waivedAmount = Math.max(Number(explicit?.waivedAmount || 0), recWaived);
    const configuredCap = getConfiguredHeadAmountForClass(classObj, key);
    const totalPaid = Math.max(Number(explicit?.totalPaid || 0), histPaid);
    const targetCap = explicit?.targetCap ?? (configuredCap > 0 ? configuredCap : undefined);

    let fullPaid = false;
    if (fullWaivedHeads.has(key)) {
      fullPaid = true;
    } else if (explicit) {
      fullPaid =
        explicit.fullPaid ||
        Boolean(targetCap && targetCap > 0 && totalPaid + waivedAmount >= targetCap);
    } else {
      fullPaid =
        isFullAdmissionPackagePaid ||
        Boolean(targetCap && targetCap > 0 && totalPaid + waivedAmount >= targetCap);
    }

    if (
      key === "tuition_first_month" &&
      student.advanceMonthlyFeePaid &&
      admDueBalance === 0 &&
      !(hasAnyAdmissionCancellation && admRecords.length === 0 && histPaid === 0)
    ) {
      if (!explicit || explicit.fullPaid !== false) {
        fullPaid = true;
      }
    }

    const meta = latestPaidMetaByHead.get(key);
    const finalPaidDate =
      explicit?.paidDate ||
      meta?.paidDate ||
      (fullPaid && (student.createdAt || student.reAdmissionDate)
        ? String(student.createdAt || student.reAdmissionDate).slice(0, 10)
        : undefined);
    const finalReceiptNo = explicit?.receiptNo || meta?.receiptNo;

    settledByHead[key] = {
      fullPaid,
      totalPaid,
      ...(waivedAmount > 0 ? { waivedAmount } : {}),
      ...(targetCap !== undefined ? { targetCap } : {}),
      ...(explicit?.source ? { source: explicit.source } : {}),
      ...(explicit?.updatedAt ? { updatedAt: explicit.updatedAt } : {}),
      ...(finalPaidDate ? { paidDate: finalPaidDate } : {}),
      ...(finalReceiptNo ? { receiptNo: finalReceiptNo } : {}),
    };
  });

  // Backward compatibility: if legacy combined "kit" was fullPaid, cover split kit items unless explicitly marked false
  if (settledByHead["kit"]?.fullPaid) {
    SPLIT_KIT_HEAD_KEYS.forEach((subKey) => {
      const explicitSub = student.settledFeeHeads?.[subKey];
      if (!explicitSub || explicitSub.fullPaid !== false) {
        const subCap = getConfiguredHeadAmountForClass(classObj, subKey);
        settledByHead[subKey] = {
          ...(settledByHead[subKey] || { totalPaid: subCap }),
          fullPaid: true,
          totalPaid: Math.max(settledByHead[subKey]?.totalPaid || 0, subCap),
          ...(subCap > 0 ? { targetCap: subCap } : {}),
        };
      }
    });
  }

  return {
    isFullAdmissionPackagePaid,
    settledByHead,
    paidCampaignIds,
  };
};

export interface AdmissionHeadDraftInput {
  id: string;
  description: string;
  due: number;
  included?: boolean;
  deferToMonth?: string;
  headKey?: string;
  conAmount?: number;
}

export const buildSettledHeadsFromAdmission = (params: {
  allDraftLines: AdmissionHeadDraftInput[];
  paidById: Map<string, number>;
  conById: Map<string, number>;
  paymentPlan: "unpaid" | "registration_only" | "half_payment" | "full_payment";
  balanceDue: number;
  classObj?: Pick<SchoolClass, "name" | "defaultFee" | "feeStructure"> | null;
  nowIso?: string;
  actorName?: string;
  receiptNo?: string;
}): {
  settledFeeHeads: Record<string, SettledFeeHeadRecord>;
  deferredScheduledHeads: DeferredScheduledFeeHead[];
  waivedFeeHeads: Record<string, WaivedFeeHeadRecord>;
} => {
  const { allDraftLines, paidById, conById, paymentPlan, balanceDue, classObj, nowIso, actorName, receiptNo } = params;
  const stamp = nowIso || new Date().toISOString();
  const dateOnly = stamp.slice(0, 10);
  const settledFeeHeads: Record<string, SettledFeeHeadRecord> = {};
  const deferredScheduledHeads: DeferredScheduledFeeHead[] = [];
  const waivedFeeHeads: Record<string, WaivedFeeHeadRecord> = {};

  allDraftLines.forEach((line, idx) => {
    const headKey = line.headKey || canonicalizeFeeHeadKey(line.id || line.description);
    if (headKey === "back_due" || headKey === "bus") return;

    const configuredCap = getConfiguredHeadAmountForClass(classObj, headKey);
    const dueVal = Math.max(0, Number(line.due) || 0);
    const targetCap = configuredCap > 0 ? Math.max(configuredCap, dueVal) : dueVal;

    // Deferred to a specific month
    if (line.deferToMonth && /^\d{4}-\d{2}$/.test(line.deferToMonth) && dueVal > 0) {
      deferredScheduledHeads.push({
        id: `def_${headKey}_${line.deferToMonth}_${idx}_${Date.now().toString(36)}`,
        headKey,
        description: line.description.trim() || headKey,
        amount: dueVal,
        targetMonth: line.deferToMonth,
        settled: false,
        paidAmount: 0,
      });
      settledFeeHeads[headKey] = {
        fullPaid: false,
        totalPaid: 0,
        targetCap,
        updatedAt: stamp,
      };
      return;
    }

    // Explicitly unchecked / excluded
    if (line.included === false) {
      settledFeeHeads[headKey] = {
        fullPaid: false,
        totalPaid: 0,
        targetCap,
        updatedAt: stamp,
      };
      return;
    }

    const paidVal = Math.max(0, Number(paidById.get(line.id) || 0));
    const conVal = Math.max(0, Number(conById.get(line.id) ?? line.conAmount ?? 0));
    const prev = settledFeeHeads[headKey];
    const totalPaid = (prev?.totalPaid || 0) + paidVal;
    const totalWaived = (prev?.waivedAmount || 0) + conVal;
    const settledInFull =
      (paymentPlan === "full_payment" && balanceDue <= 0 && (dueVal === 0 || paidVal + conVal >= dueVal)) ||
      (dueVal > 0 && paidVal + conVal >= dueVal);

    settledFeeHeads[headKey] = {
      fullPaid: Boolean(prev?.fullPaid || settledInFull),
      totalPaid,
      ...(totalWaived > 0 ? { waivedAmount: totalWaived } : {}),
      targetCap,
      updatedAt: stamp,
      ...(paidVal > 0 ? { paidDate: dateOnly } : {}),
      ...(paidVal > 0 && receiptNo ? { receiptNo } : {}),
    };

    if (conVal > 0) {
      waivedFeeHeads[headKey] = {
        waivedAmount: totalWaived,
        fullWaived: dueVal > 0 && conVal >= dueVal,
        label: line.description.trim() || headKey,
        reason: conVal >= dueVal ? "100% Waived at Admission" : "Admission Head Discount",
        date: dateOnly,
        ...(actorName ? { by: actorName } : {}),
      };
    }
  });

  return { settledFeeHeads, deferredScheduledHeads, waivedFeeHeads };
};

export interface ScheduledMonthFeesResult {
  items: AppliedTermFeeItem[];
  totalTermCampaignAmount: number;
  totalDeferredAdmissionAmount: number;
  totalExtraHeadsAmount: number;
  exemptedReasons: string[];
}

export const ADMISSION_KIT_AND_ONE_TIME_HEADS = new Set<string>([
  "admission",
  "registration",
  "kit",
  "smart_id_card",
  "school_diary",
  "tie_belt_set",
  "progress_folder",
  "development",
  "annual",
  "caution",
  "campus_smart",
  "sports_cultural",
  "independence_day",
  "republic_day",
  "tuition_first_month",
]);

export const resolveScheduledFeesForStudentMonth = (params: {
  student: SchoolStudent;
  month: string; // "YYYY-MM"
  classObj?: SchoolClass | null;
  campaigns: FeeTermCampaign[];
  feeHistory: MonthlyFee[];
  excludeAdmissionKitFromMonthly?: boolean;
}): ScheduledMonthFeesResult => {
  const { student, month, classObj, campaigns, feeHistory, excludeAdmissionKitFromMonthly = false } = params;
  const items: AppliedTermFeeItem[] = [];
  const exemptedReasons: string[] = [];

  const settlement = computeStudentHeadSettlement({
    student,
    classObj,
    feeHistory,
  });

  // 1. Student-specific Deferred Admission Heads scheduled for this month (excluded when Monthly Tuition stays separate)
  if (!excludeAdmissionKitFromMonthly && Array.isArray(student.deferredScheduledHeads)) {
    student.deferredScheduledHeads.forEach((defHead) => {
      if (!defHead || defHead.settled) return;
      if (defHead.targetMonth !== month) return;
      const rem = Math.max(0, Number(defHead.amount || 0) - Number(defHead.paidAmount || 0));
      if (rem <= 0) return;
      items.push({
        campaignId: defHead.id,
        headKey: defHead.headKey || canonicalizeFeeHeadKey(defHead.description),
        title: `${defHead.description} (Deferred Admission)`,
        amount: rem,
        source: "deferred_admission",
      });
    });
  }

  // 2. School-wide / Class-wide Term Fee Campaigns scheduled for this month
  const activeCampaigns = (campaigns || []).filter((c) => {
    if (!c || c.active === false || c.targetMonth !== month) return false;
    if (excludeAdmissionKitFromMonthly && ADMISSION_KIT_AND_ONE_TIME_HEADS.has(c.headKey)) {
      return false;
    }
    const hasPositiveClassAmt =
      c.classAmounts && Object.values(c.classAmounts).some((v) => Number(v) > 0);
    return Number(c.amount) > 0 || Boolean(hasPositiveClassAmt);
  });

  // Also track running added amounts per head within the same month so respectHeadCap stays exact
  const addedThisMonthByHead = new Map<string, number>();
  items.forEach((it) => {
    addedThisMonthByHead.set(it.headKey, (addedThisMonthByHead.get(it.headKey) || 0) + it.amount);
  });

  activeCampaigns.forEach((camp) => {
    // Check class scope
    const matchesClass =
      camp.classIds === "ALL" ||
      (Array.isArray(camp.classIds) && camp.classIds.includes(student.classId));
    if (!matchesClass) return;

    const hasClassOverride = Boolean(
      camp.classAmounts && Object.prototype.hasOwnProperty.call(camp.classAmounts, student.classId)
    );
    const configuredClassAmount = hasClassOverride
      ? Math.max(0, Math.round(Number(camp.classAmounts![student.classId]) || 0))
      : Math.max(0, Math.round(Number(camp.amount) || 0));
    if (configuredClassAmount <= 0) return;

    // Already paid this exact campaign in another/earlier receipt?
    if (settlement.paidCampaignIds.has(camp.id)) {
      exemptedReasons.push(`${camp.title}: Already paid`);
      return;
    }

    // Filter: only partial / registration_only / unpaid students?
    const hasPartialOrRegPlan =
      student.admissionPaymentPlan === "unpaid" ||
      student.admissionPaymentPlan === "registration_only" ||
      student.admissionPaymentPlan === "half_payment" ||
      Number(student.admissionDueBalance || 0) > 0;

    if (camp.onlyPartialOrRegStudents) {
      const isFullPlan =
        !hasPartialOrRegPlan &&
        (student.admissionPaymentPlan === "full_payment" || settlement.isFullAdmissionPackagePaid);
      if (isFullPlan) {
        exemptedReasons.push(`${camp.title}: Exempt (Full Payment Admission)`);
        return;
      }
    }

    const headSettled = settlement.settledByHead[camp.headKey];
    const hasExplicitHeadRecord = Boolean(student.settledFeeHeads?.[camp.headKey]);

    // Guard 1: Skip students who paid full admission package (unless this specific head was explicitly left unpaid at admission!)
    if (camp.skipFullPaidStudents && settlement.isFullAdmissionPackagePaid && !hasPartialOrRegPlan) {
      if (!hasExplicitHeadRecord || headSettled?.fullPaid !== false) {
        exemptedReasons.push(`${camp.title}: Exempt (Full Admission Paid)`);
        return;
      }
    }

    // Guard 2: Skip students who already settled this specific fee head in full
    if (camp.skipSettledHeadStudents && headSettled?.fullPaid) {
      exemptedReasons.push(`${camp.title}: Exempt (${camp.headKey} 100% Paid)`);
      return;
    }

    // Guard 2B: If Development Fee was paid in full, exempt its breakup heads unless explicitly marked unpaid
    const DEV_SUB_HEADS = new Set(["campus_smart", "sports_cultural", "independence_day", "republic_day"]);
    if (
      DEV_SUB_HEADS.has(camp.headKey) &&
      settlement.settledByHead["development"]?.fullPaid &&
      (!hasExplicitHeadRecord || headSettled?.fullPaid !== false)
    ) {
      exemptedReasons.push(`${camp.title}: Exempt (Included in Development Fee Paid)`);
      return;
    }

    let billable = configuredClassAmount;

    // Guard 3: Respect configured class cap (e.g. Exam Fee ₹600 cap -> if ₹400 already paid, max ₹200 more)
    if (camp.respectHeadCap !== false && camp.headKey !== "custom" && !camp.headKey.startsWith("custom_")) {
      const classCap = getConfiguredHeadAmountForClass(classObj, camp.headKey);
      const effectiveCap = headSettled?.targetCap && headSettled.targetCap > 0
        ? headSettled.targetCap
        : classCap;
      if (effectiveCap > 0) {
        const alreadyPaid =
          Number(headSettled?.totalPaid || 0) +
          Number(headSettled?.waivedAmount || 0) +
          (addedThisMonthByHead.get(camp.headKey) || 0);
        const remainingCap = Math.max(0, effectiveCap - alreadyPaid);
        if (remainingCap <= 0) {
          exemptedReasons.push(`${camp.title}: Exempt (Cap ₹${effectiveCap} reached)`);
          return;
        }
        billable = Math.min(billable, remainingCap);
      }
    }

    if (billable <= 0) return;

    addedThisMonthByHead.set(camp.headKey, (addedThisMonthByHead.get(camp.headKey) || 0) + billable);
    items.push({
      campaignId: camp.id,
      headKey: camp.headKey,
      title: camp.title,
      amount: billable,
      source: "term_campaign",
    });
  });

  const totalTermCampaignAmount = items
    .filter((i) => i.source === "term_campaign")
    .reduce((s, i) => s + i.amount, 0);
  const totalDeferredAdmissionAmount = items
    .filter((i) => i.source === "deferred_admission")
    .reduce((s, i) => s + i.amount, 0);

  return {
    items,
    totalTermCampaignAmount,
    totalDeferredAdmissionAmount,
    totalExtraHeadsAmount: totalTermCampaignAmount + totalDeferredAdmissionAmount,
    exemptedReasons,
  };
};

export const previewCampaignImpact = (params: {
  campaign: FeeTermCampaign;
  students: SchoolStudent[];
  classes: SchoolClass[];
  feeHistory: MonthlyFee[];
}): {
  totalInScope: number;
  billedCount: number;
  exemptedCount: number;
  totalBillableAmount: number;
  billedSamples: Array<{ name: string; rollNo: string; amount: number }>;
  exemptedSamples: Array<{ name: string; rollNo: string; reason: string }>;
} => {
  const { campaign, students, classes, feeHistory } = params;
  const classMap = new Map(classes.map((c) => [c.id, c]));

  let totalInScope = 0;
  let billedCount = 0;
  let exemptedCount = 0;
  let totalBillableAmount = 0;
  const billedSamples: Array<{ name: string; rollNo: string; amount: number }> = [];
  const exemptedSamples: Array<{ name: string; rollNo: string; reason: string }> = [];

  students.forEach((st) => {
    const inClass =
      campaign.classIds === "ALL" ||
      (Array.isArray(campaign.classIds) && campaign.classIds.includes(st.classId));
    if (!inClass) return;

    totalInScope++;
    const res = resolveScheduledFeesForStudentMonth({
      student: st,
      month: campaign.targetMonth,
      classObj: classMap.get(st.classId),
      campaigns: [campaign],
      feeHistory,
    });
    const matched = res.items.find((it) => it.campaignId === campaign.id);
    if (matched && matched.amount > 0) {
      billedCount++;
      totalBillableAmount += matched.amount;
      if (billedSamples.length < 8) {
        billedSamples.push({ name: st.name, rollNo: st.rollNo, amount: matched.amount });
      }
    } else {
      exemptedCount++;
      if (exemptedSamples.length < 8) {
        exemptedSamples.push({
          name: st.name,
          rollNo: st.rollNo,
          reason: res.exemptedReasons[0] || "Already Paid in Full",
        });
      }
    }
  });

  return {
    totalInScope,
    billedCount,
    exemptedCount,
    totalBillableAmount,
    billedSamples,
    exemptedSamples,
  };
};

export const mergeSettlementAfterPayment = (params: {
  student: SchoolStudent;
  appliedItems: AppliedTermFeeItem[];
  isMonthFullyPaid: boolean;
  month: string;
  classObj?: SchoolClass | null;
  paidDate?: string;
  receiptNo?: string;
}): Partial<SchoolStudent> => {
  const { student, appliedItems, isMonthFullyPaid, month, classObj, paidDate, receiptNo } = params;
  if (!isMonthFullyPaid || !appliedItems || appliedItems.length === 0) return {};

  const nowIso = paidDate || new Date().toISOString();
  const nextSettled: Record<string, SettledFeeHeadRecord> = {
    ...(student.settledFeeHeads || {}),
  };

  appliedItems.forEach((it) => {
    const key = it.headKey;
    const prev = nextSettled[key];
    const configuredCap = getConfiguredHeadAmountForClass(classObj, key);
    const targetCap = prev?.targetCap ?? (configuredCap > 0 ? configuredCap : undefined);
    const nextTotal = (prev?.totalPaid || 0) + Number(it.amount || 0);
    const fullPaid =
      Boolean(prev?.fullPaid) ||
      Boolean(targetCap && targetCap > 0 && nextTotal >= targetCap) ||
      it.source === "deferred_admission";

    nextSettled[key] = {
      fullPaid,
      totalPaid: nextTotal,
      ...(targetCap !== undefined ? { targetCap } : {}),
      updatedAt: nowIso,
    };
  });

  let nextDeferred = student.deferredScheduledHeads;
  if (Array.isArray(student.deferredScheduledHeads) && student.deferredScheduledHeads.length > 0) {
    nextDeferred = student.deferredScheduledHeads.map((dh) => {
      if (dh.targetMonth === month && !dh.settled) {
        return {
          ...dh,
          settled: true,
          paidAmount: dh.amount,
          settledDate: nowIso,
          ...(receiptNo ? { receiptNo } : {}),
        };
      }
      return dh;
    });
  }

  const nextPaidCampaignIds = Array.from(
    new Set([
      ...(student.paidCampaignIds || []),
      ...appliedItems.filter((it) => it.source === "term_campaign").map((it) => it.campaignId),
    ])
  );

  return {
    settledFeeHeads: nextSettled,
    ...(nextPaidCampaignIds.length > 0 ? { paidCampaignIds: nextPaidCampaignIds } : {}),
    ...(nextDeferred ? { deferredScheduledHeads: nextDeferred } : {}),
  };
};

export const isStudentRegOnlyOrPending = (params: {
  student: SchoolStudent;
  feeHistory: MonthlyFee[];
  classObj?: Pick<SchoolClass, "id" | "name" | "defaultFee" | "feeStructure"> | null;
}): boolean => {
  const { student, feeHistory, classObj } = params;
  if (
    student.admissionPaymentPlan === "unpaid" ||
    student.admissionPaymentPlan === "registration_only" ||
    student.admissionPaymentPlan === "half_payment" ||
    Number(student.admissionDueBalance || 0) > 0
  ) {
    return true;
  }
  const settlement = computeStudentHeadSettlement({ student, classObj, feeHistory });
  return !settlement.isFullAdmissionPackagePaid && student.admissionPaymentPlan !== "full_payment";
};

export const addMonthsToYYYYMM = (baseMonth: string, offset: number): string => {
  const parts = String(baseMonth || "").split("-").map(Number);
  const year = parts[0] || new Date().getFullYear();
  const mon = parts[1] || (new Date().getMonth() + 1);
  const dt = new Date(year, mon - 1 + offset, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
};

export const buildCampaignsFromSchedulePlan = (params: {
  schoolId: string;
  plan: FeeTypeSchedulePlan;
  sessionId?: string;
  actorName?: string;
}): FeeTermCampaign[] => {
  const { schoolId, plan, sessionId, actorName } = params;
  if (!plan.enabled) return [];
  const planId = `plan_${plan.headKey}`;
  const nowIso = new Date().toISOString();

  return (plan.terms || [])
    .filter((t) => t && t.active !== false && /^\d{4}-\d{2}$/.test(t.targetMonth))
    .map((term, idx, arr) => {
      const positiveClassAmounts: Record<string, number> = {};
      Object.entries(term.classAmounts || {}).forEach(([cid, val]) => {
        const clean = Math.max(0, Math.round(Number(val) || 0));
        positiveClassAmounts[cid] = clean;
      });
      const fallbackAmt = Math.max(
        0,
        Math.round(Number(term.defaultAmount) || 0),
        ...Object.values(positiveClassAmounts).filter((v) => v > 0).slice(0, 1)
      );
      const campaignObj: FeeTermCampaign = {
        id: `${planId}_t${term.termNumber}_${term.targetMonth}`,
        schoolId,
        ...(sessionId ? { sessionId } : {}),
        planId,
        termIndex: idx + 1,
        termTotal: arr.length,
        title: term.title?.trim() || `${plan.headLabel} (Term ${idx + 1}/${arr.length})`,
        headKey: plan.headKey,
        amount: fallbackAmt,
        classAmounts: positiveClassAmounts,
        targetMonth: term.targetMonth,
        classIds: "ALL" as const,
        skipFullPaidStudents: true,
        skipSettledHeadStudents: true,
        respectHeadCap: plan.respectHeadCap,
        onlyPartialOrRegStudents: plan.targetMode === "reg_only_or_unpaid",
        active: true,
        createdAt: nowIso,
        ...(actorName ? { createdBy: actorName } : {}),
      };
      return campaignObj;
    })
    .filter((c) => c.amount > 0 || Object.values(c.classAmounts || {}).some((v) => v > 0));
};

export const syncCampaignsWithPlan = (params: {
  existingCampaigns: FeeTermCampaign[];
  schoolId: string;
  plan: FeeTypeSchedulePlan;
  sessionId?: string;
  actorName?: string;
}): FeeTermCampaign[] => {
  const { existingCampaigns, schoolId, plan, sessionId, actorName } = params;
  const planId = `plan_${plan.headKey}`;
  const kept = (existingCampaigns || []).filter((c) => c.planId !== planId);
  const generated = buildCampaignsFromSchedulePlan({ schoolId, plan, sessionId, actorName });
  return [...generated, ...kept];
};

export const previewSchedulePlanImpact = (params: {
  plan: FeeTypeSchedulePlan;
  schoolId: string;
  students: SchoolStudent[];
  classes: SchoolClass[];
  feeHistory: MonthlyFee[];
  sessionId?: string;
}): {
  campaigns: FeeTermCampaign[];
  billedStudentCount: number;
  exemptStudentCount: number;
  totalExpectedAmount: number;
  termSummaries: Array<{
    termId: string;
    title: string;
    targetMonth: string;
    billedCount: number;
    exemptedCount: number;
    totalAmount: number;
  }>;
  classBreakdown: Array<{
    classId: string;
    className: string;
    totalStudents: number;
    billedStudents: number;
    exemptStudents: number;
    perStudentPlanTotal: number;
    classTotalExpected: number;
  }>;
} => {
  const { plan, schoolId, students, classes, feeHistory, sessionId } = params;
  const campaigns = buildCampaignsFromSchedulePlan({ schoolId, plan, sessionId });
  const classMap = new Map(classes.map((c) => [c.id, c]));

  const termSummaries = campaigns.map((camp, idx) => {
    const res = previewCampaignImpact({
      campaign: camp,
      students,
      classes,
      feeHistory,
    });
    return {
      termId: plan.terms[idx]?.id || camp.id,
      title: camp.title,
      targetMonth: camp.targetMonth,
      billedCount: res.billedCount,
      exemptedCount: res.exemptedCount,
      totalAmount: res.totalBillableAmount,
    };
  });

  const billedStudentIds = new Set<string>();
  const exemptStudentIds = new Set<string>();
  let totalExpectedAmount = 0;

  const classStats = new Map<
    string,
    {
      totalStudents: number;
      billedIds: Set<string>;
      exemptIds: Set<string>;
      classTotalExpected: number;
    }
  >();

  students.forEach((st) => {
    const stClass = classMap.get(st.classId);
    if (!classStats.has(st.classId)) {
      classStats.set(st.classId, {
        totalStudents: 0,
        billedIds: new Set(),
        exemptIds: new Set(),
        classTotalExpected: 0,
      });
    }
    const stat = classStats.get(st.classId)!;
    stat.totalStudents++;

    let studentPlanSum = 0;
    campaigns.forEach((camp) => {
      const res = resolveScheduledFeesForStudentMonth({
        student: st,
        month: camp.targetMonth,
        classObj: stClass,
        campaigns: [camp],
        feeHistory,
      });
      const hit = res.items.find((it) => it.campaignId === camp.id);
      if (hit && hit.amount > 0) {
        studentPlanSum += hit.amount;
      }
    });

    if (studentPlanSum > 0) {
      billedStudentIds.add(st.id);
      stat.billedIds.add(st.id);
      stat.classTotalExpected += studentPlanSum;
      totalExpectedAmount += studentPlanSum;
    } else {
      exemptStudentIds.add(st.id);
      stat.exemptIds.add(st.id);
    }
  });

  const classBreakdown = classes.map((cls) => {
    const stat = classStats.get(cls.id);
    const perStudentPlanTotal = (plan.terms || [])
      .filter((t) => t.active !== false)
      .reduce((sum, t) => sum + Math.max(0, Math.round(Number(t.classAmounts?.[cls.id] ?? t.defaultAmount ?? 0))), 0);
    return {
      classId: cls.id,
      className: cls.name,
      totalStudents: stat?.totalStudents || 0,
      billedStudents: stat?.billedIds.size || 0,
      exemptStudents: stat?.exemptIds.size || 0,
      perStudentPlanTotal,
      classTotalExpected: stat?.classTotalExpected || 0,
    };
  });

  return {
    campaigns,
    billedStudentCount: billedStudentIds.size,
    exemptStudentCount: exemptStudentIds.size,
    totalExpectedAmount,
    termSummaries,
    classBreakdown,
  };
};

export interface StorePendingFeeHead {
  id: string;
  headKey: string;
  label: string;
  hindiLabel: string;
  amount: number;
  paidSoFar: number;
  waivedSoFar: number;
  remainingAmount: number;
  isSettled: boolean;
  categoryType: "fee_head" | "kit_item" | "exam_term";
  campaignId?: string;
  targetMonth?: string;
  sourceLabel?: string;
  orderNumber?: number;
  hint?: string;
  strikeOriginalAmount?: number;
  discountBadge?: string;
  developmentBreakup?: DevelopmentBreakupItem[];
  paidDate?: string;
  receiptNo?: string;
}

export const getStudentStorePendingBreakdown = (params: {
  student: SchoolStudent;
  classObj?: Pick<SchoolClass, "id" | "name" | "defaultFee" | "feeStructure"> | null;
  school?: Pick<School, "id" | "name" | "code" | "feeTermCampaigns" | "feeTypeSchedulePlans" | "admissionKitRates" | "websiteConfig"> | null;
  feeHistory: MonthlyFee[];
}): {
  kitItems: StorePendingFeeHead[];
  feeHeads: StorePendingFeeHead[];
  examTerms: StorePendingFeeHead[];
  packageItems: StorePendingFeeHead[];
  allCollectible: StorePendingFeeHead[];
  packageTotal: number;
  isRegOnly: boolean;
  settlement: StudentHeadSettlementSummary;
} => {
  const { student, classObj: rawClassObj, school, feeHistory } = params;
  const classObj = rawClassObj
    ? resolveEffectiveClassForAdmission(rawClassObj as SchoolClass, school as any)
    : rawClassObj;

  const settlement = computeStudentHeadSettlement({
    student,
    classObj,
    feeHistory,
  });
  const isRegOnly = isStudentRegOnlyOrPending({ student, feeHistory, classObj });

  const makeEntry = (
    headKey: string,
    label: string,
    hindiLabel: string,
    categoryType: "fee_head" | "kit_item" | "exam_term",
    explicitAmount?: number,
    metaExtras?: {
      orderNumber?: number;
      hint?: string;
      strikeOriginalAmount?: number;
      discountBadge?: string;
      developmentBreakup?: DevelopmentBreakupItem[];
    }
  ): StorePendingFeeHead | null => {
    const kitOverride =
      classObj?.id && school && "admissionKitRates" in school && (school as any).admissionKitRates?.[headKey]?.[classObj.id];
    const kitOverridePositive = kitOverride !== undefined && Number(kitOverride) > 0 ? Math.round(Number(kitOverride)) : 0;
    const baseAmt =
      kitOverridePositive > 0 && categoryType === "kit_item"
        ? kitOverridePositive
        : explicitAmount !== undefined
        ? Math.max(0, Math.round(explicitAmount))
        : kitOverridePositive > 0
        ? kitOverridePositive
        : Math.max(0, Math.round(getConfiguredHeadAmountForClass(classObj, headKey, school)));
    if (baseAmt <= 0) return null;
    const rec = settlement.settledByHead[headKey];
    const paidSoFar = Math.max(0, Math.round(Number(rec?.totalPaid || 0)));
    const waivedSoFar = Math.max(0, Math.round(Number(rec?.waivedAmount || 0)));
    const cap = rec?.targetCap && rec.targetCap > 0 ? Math.max(baseAmt, rec.targetCap) : baseAmt;
    const isSettled = Boolean(rec?.fullPaid) || paidSoFar + waivedSoFar >= cap;
    const remainingAmount = isSettled ? 0 : Math.max(0, cap - paidSoFar - waivedSoFar);
    return {
      id: `store_head_${headKey}`,
      headKey,
      label,
      hindiLabel,
      amount: cap,
      paidSoFar,
      waivedSoFar,
      remainingAmount,
      isSettled,
      categoryType,
      sourceLabel: isSettled
        ? waivedSoFar >= cap
          ? "Maaf / Waived"
          : rec?.paidDate
          ? `Paid · ${rec.paidDate}`
          : "Paid"
        : remainingAmount < cap
        ? `Partial (₹${paidSoFar + waivedSoFar} settled)`
        : "Pending",
      ...(rec?.paidDate ? { paidDate: rec.paidDate } : {}),
      ...(rec?.receiptNo ? { receiptNo: rec.receiptNo } : {}),
      ...metaExtras,
    };
  };

  // Build exact Website-ordered Complete Admission Package items (01..08)
  const websitePkg = classObj
    ? computeClassAdmissionOfferBreakdown(classObj as SchoolClass, null, { excludeTuition: false })
    : null;

  const KIT_HEAD_SET = new Set(["smart_id_card", "school_diary", "tie_belt_set", "progress_folder"]);
  const packageItems: StorePendingFeeHead[] = [];
  const seenPackageHeads = new Set<string>();

  if (websitePkg && websitePkg.items.length > 0) {
    websitePkg.items.forEach((wItem, idx) => {
      const hKey = canonicalizeFeeHeadKey(wItem.key === "tuitionFee" ? "tuition_first_month" : wItem.key || wItem.label);
      if (seenPackageHeads.has(hKey) || hKey === "bus" || hKey === "back_due") return;
      seenPackageHeads.add(hKey);

      const categoryType: "fee_head" | "kit_item" | "exam_term" = KIT_HEAD_SET.has(hKey)
        ? "kit_item"
        : "fee_head";

      let explicitAmt = Math.round(Number(wItem.finalAmount || wItem.originalAmount || 0));
      if (hKey === "tuition_first_month" && Number(student.monthlyFee || 0) > 0) {
        explicitAmt = Math.round(Number(student.monthlyFee));
      }

      const discPct = wItem.registrationDiscountPct || wItem.prePrimaryExamDiscountPct || 0;
      const origFee = wItem.registrationOriginalFee || wItem.prePrimaryExamOriginalFee || 0;

      const entry = makeEntry(hKey, wItem.label, wItem.label, categoryType, explicitAmt, {
        orderNumber: idx + 1,
        hint: wItem.hint,
        ...(origFee > explicitAmt ? { strikeOriginalAmount: origFee } : {}),
        ...(discPct > 0 ? { discountBadge: `${discPct}% OFF` } : {}),
        ...(wItem.developmentBreakup && wItem.developmentBreakup.length > 0
          ? { developmentBreakup: wItem.developmentBreakup }
          : {}),
      });
      if (entry) packageItems.push(entry);
    });
  }

  // Ensure standard kit & fee heads are present even if websitePkg omitted any
  const kitItems: StorePendingFeeHead[] = [
    packageItems.find((p) => p.headKey === "school_diary") ||
      makeEntry("school_diary", "School Diary (स्कूल डायरी)", "स्कूल डायरी", "kit_item"),
    packageItems.find((p) => p.headKey === "smart_id_card") ||
      makeEntry("smart_id_card", "Smart QR ID Card (पहचान पत्र)", "स्मार्ट QR आई-कार्ड", "kit_item"),
    packageItems.find((p) => p.headKey === "tie_belt_set") ||
      makeEntry("tie_belt_set", "Tie & Belt Set (टाई व बेल्ट)", "टाई व बेल्ट सेट", "kit_item"),
    packageItems.find((p) => p.headKey === "progress_folder") ||
      makeEntry("progress_folder", "Report Card, Badge & Folder", "रिपोर्ट कार्ड, बैज व फोल्डर", "kit_item"),
  ].filter((x): x is StorePendingFeeHead => Boolean(x));

  const tuitionBase = Math.max(
    0,
    Number(student.monthlyFee || 0) || getConfiguredHeadAmountForClass(classObj, "tuition_first_month", school)
  );
  const regMeta = getRegistrationDiscountMeta(classObj?.name, getConfiguredHeadAmountForClass(classObj, "registration", school));
  const examAmt = getConfiguredHeadAmountForClass(classObj, "exam", school);
  const examMeta = getExamDiscountMeta(classObj?.name, examAmt, classObj?.feeStructure);
  const devAmt = getConfiguredHeadAmountForClass(classObj, "development", school);
  const devBreakup = devAmt > 0 ? getDevelopmentFeeBreakup(classObj?.name, devAmt) : [];

  const fallbackHeads: Array<StorePendingFeeHead | null> = [
    makeEntry("registration", "Registration Fee (पंजीकरण शुल्क)", "पंजीकरण / फॉर्म शुल्क", "fee_head", undefined, {
      ...(regMeta.hasDiscount ? { strikeOriginalAmount: regMeta.originalAmount, discountBadge: `${regMeta.discountPct}% OFF` } : {}),
    }),
    makeEntry("admission", "Admission Fee", "प्रवेश शुल्क (Admission Fee)", "fee_head"),
    makeEntry("exam", "Examination Fee (वार्षिक 6 परीक्षा शुल्क)", "परीक्षा शुल्क", "fee_head", undefined, {
      ...(examMeta.hasDiscount ? { strikeOriginalAmount: examMeta.originalAmount, discountBadge: `${examMeta.discountPct}% OFF` } : {}),
    }),
    makeEntry("development", "Development Fee (विकास एवं गतिविधि कोष)", "विकास शुल्क", "fee_head", undefined, {
      ...(devBreakup.length > 0 ? { developmentBreakup: devBreakup } : {}),
    }),
    makeEntry("tuition_first_month", "1st Month Tuition Fee (प्रथम माह शिक्षण शुल्क)", "प्रथम माह ट्यूशन शुल्क", "fee_head", tuitionBase),
    makeEntry("campus_smart", "Campus Maintenance & Smart Facility", "कैंपस रखरखाव व स्मार्ट सुविधा", "fee_head"),
    makeEntry("sports_cultural", "Annual Sports & Cultural Events", "वार्षिक खेलकूद व सांस्कृतिक कार्यक्रम", "fee_head"),
    makeEntry("independence_day", "Independence Day (15 Aug) Celebration", "15 अगस्त स्वतंत्रता दिवस", "fee_head"),
    makeEntry("republic_day", "Republic Day (26 Jan) Celebration", "26 जनवरी गणतंत्र दिवस", "fee_head"),
    makeEntry("annual", "Annual Charges", "वार्षिक शुल्क", "fee_head"),
    makeEntry("caution", "Caution Money", "कॉशन मनी", "fee_head"),
  ];

  fallbackHeads.forEach((entry) => {
    if (entry && !packageItems.some((p) => p.headKey === entry.headKey)) {
      // Only add campus/sports/ind/rep separately if combined development is NOT already covering them
      if (
        ["campus_smart", "sports_cultural", "independence_day", "republic_day"].includes(entry.headKey) &&
        packageItems.some((p) => p.headKey === "development")
      ) {
        return;
      }
      packageItems.push({ ...entry, orderNumber: packageItems.length + 1 });
    }
  });

  const feeHeads: StorePendingFeeHead[] = packageItems.filter((p) => !KIT_HEAD_SET.has(p.headKey));

  // Include any additional active non-bus, non-exam, non-monthly heads defined in feeGroups/customHeads
  const coveredHeadKeys = new Set<string>([
    "smart_id_card",
    "school_diary",
    "tie_belt_set",
    "progress_folder",
    "kit",
    "development",
    "tuition_first_month",
    "admission",
    "annual",
    "caution",
    "exam",
    "registration",
    "bus",
    "back_due",
  ]);

  const extraCustomTotals = new Map<string, { label: string; amount: number }>();
  const fs = classObj?.feeStructure;
  if (fs?.feeGroups && Array.isArray(fs.feeGroups) && fs.feeGroups.length > 0) {
    fs.feeGroups.forEach((grp) => {
      if (grp.enabled === false) return;
      const { itemsWithNet } = getGroupNetItems(grp);
      const isDevGroup = /development|विकास/i.test(grp.title || "");
      itemsWithNet.forEach(({ item: it, netAmount }) => {
        if (it.enabled === false || netAmount <= 0) return;
        if (it.isUserOptional || it.legacyKey === "busFee") return;
        const sec = it.billingSection || grp.billingSection || "admission";
        if (sec === "monthly" || sec === "exam" || sec === "optional") return;
        const inferred = inferLegacyKeyFromFeeHeadName(it.name, it.legacyKey);
        let hKey = legacyKeyToCanonicalHeadKey(inferred) || canonicalizeFeeHeadKey(it.id || it.name);
        if (hKey.startsWith("custom_") && isDevGroup) hKey = "development";
        if (coveredHeadKeys.has(hKey)) return;
        const prev = extraCustomTotals.get(hKey);
        extraCustomTotals.set(hKey, {
          label: prev?.label || it.name,
          amount: (prev?.amount || 0) + Math.round(netAmount),
        });
      });
    });
  } else if (Array.isArray(fs?.customHeads) && fs.customHeads.length > 0) {
    fs.customHeads.forEach((h) => {
      if (!h || h.enabled === false || Number(h.amount || 0) <= 0) return;
      const hKey = canonicalizeFeeHeadKey(h.id || h.name);
      if (coveredHeadKeys.has(hKey)) return;
      const prev = extraCustomTotals.get(hKey);
      extraCustomTotals.set(hKey, {
        label: prev?.label || h.name,
        amount: (prev?.amount || 0) + Math.round(Number(h.amount || 0)),
      });
    });
  }

  extraCustomTotals.forEach((val, hKey) => {
    if (!packageItems.some((p) => p.headKey === hKey)) {
      const entry = makeEntry(hKey, val.label, val.label, "fee_head", val.amount, {
        orderNumber: packageItems.length + 1,
      });
      if (entry) {
        feeHeads.push(entry);
        packageItems.push(entry);
      }
    }
  });

  // Build Scheduled Examination Fee Terms ONLY if school actually configured exam campaigns
  const examTerms: StorePendingFeeHead[] = [];
  const seenCampaignIds = new Set<string>();
  const rawCampaigns: FeeTermCampaign[] = [...(school?.feeTermCampaigns || [])];
  const examPlan = school?.feeTypeSchedulePlans?.exam;
  if (examPlan?.enabled && Array.isArray(examPlan.terms)) {
    const generated = buildCampaignsFromSchedulePlan({
      schoolId: student.schoolId,
      plan: examPlan,
      sessionId: student.sessionId,
    });
    generated.forEach((gc) => {
      if (!rawCampaigns.some((rc) => rc.id === gc.id)) {
        rawCampaigns.push(gc);
      }
    });
  }

  rawCampaigns
    .filter((c) => c && c.active !== false && c.headKey === "exam")
    .forEach((camp) => {
      if (seenCampaignIds.has(camp.id)) return;
      const inClass =
        camp.classIds === "ALL" ||
        (Array.isArray(camp.classIds) && camp.classIds.includes(student.classId));
      if (!inClass) return;

      const hasClassAmt =
        camp.classAmounts && Object.prototype.hasOwnProperty.call(camp.classAmounts, student.classId);
      const amt = hasClassAmt
        ? Math.max(0, Math.round(Number(camp.classAmounts![student.classId]) || 0))
        : Math.max(0, Math.round(Number(camp.amount) || 0));
      if (amt <= 0) return;

      seenCampaignIds.add(camp.id);
      const examHeadSettled = settlement.settledByHead["exam"];
      const alreadyPaidThisCamp =
        settlement.paidCampaignIds.has(camp.id) || Boolean(examHeadSettled?.fullPaid);

      examTerms.push({
        id: `store_exam_${camp.id}`,
        headKey: "exam",
        campaignId: camp.id,
        targetMonth: camp.targetMonth,
        label: camp.title,
        hindiLabel: `परीक्षा टर्म (${camp.targetMonth})`,
        amount: amt,
        paidSoFar: alreadyPaidThisCamp ? amt : 0,
        waivedSoFar: 0,
        remainingAmount: alreadyPaidThisCamp ? 0 : amt,
        isSettled: alreadyPaidThisCamp,
        categoryType: "exam_term",
        sourceLabel: alreadyPaidThisCamp ? "Paid / Settled" : `Month: ${camp.targetMonth}`,
      });
    });

  // Surface any residual unitemized admissionDueBalance gap if student had extra carried balance
  const itemizedPendingSum = packageItems.reduce(
    (s, it) => s + (it.isSettled ? 0 : Number(it.remainingAmount || 0)),
    0
  );
  const rawAdmDueBal = Math.max(0, Math.round(Number(student.admissionDueBalance || 0)));
  if (rawAdmDueBal > itemizedPendingSum) {
    const gap = rawAdmDueBal - itemizedPendingSum;
    const gapEntry: StorePendingFeeHead = {
      id: "store_head_adm_balance_gap",
      headKey: "admission_balance_remainder",
      label: "Remaining Admission Balance",
      hindiLabel: "शेष प्रवेश शुल्क बकाया",
      amount: gap,
      paidSoFar: 0,
      waivedSoFar: 0,
      remainingAmount: gap,
      isSettled: false,
      categoryType: "fee_head",
      sourceLabel: "Admission Balance",
      orderNumber: packageItems.length + 1,
    };
    feeHeads.push(gapEntry);
    packageItems.push(gapEntry);
  }

  const orderedPackageItems = packageItems.map((it, i) => ({
    ...it,
    orderNumber: i + 1,
  }));
  const packageTotal = orderedPackageItems.reduce((s, it) => s + Number(it.amount || 0), 0);

  return {
    kitItems,
    feeHeads,
    examTerms,
    packageItems: orderedPackageItems,
    allCollectible: [...orderedPackageItems, ...examTerms],
    packageTotal,
    isRegOnly,
    settlement,
  };
};

// ══════════════════════════════════════════════════════════════════════════════
// JSON AUTO-SETUP, 12-MONTH SCHOOL CALENDAR PRESET & ONE-TIME KIT RATES ENGINE
// ══════════════════════════════════════════════════════════════════════════════

export const ADMISSION_KIT_ITEMS: Array<{
  headKey: "smart_id_card" | "school_diary" | "tie_belt_set" | "progress_folder";
  label: string;
  shortLabel: string;
  hindiLabel: string;
  defaultMonthOffset: number; // 0 = April, 1 = May, 2 = June
  defaultFallbackRate: number;
}> = [
  {
    headKey: "smart_id_card",
    label: "Smart QR ID Card (पहचान पत्र)",
    shortLabel: "Smart ID Card",
    hindiLabel: "स्मार्ट QR आई-कार्ड",
    defaultMonthOffset: 1,
    defaultFallbackRate: 100,
  },
  {
    headKey: "school_diary",
    label: "School Diary (स्कूल डायरी)",
    shortLabel: "School Diary",
    hindiLabel: "स्कूल डायरी",
    defaultMonthOffset: 0,
    defaultFallbackRate: 100,
  },
  {
    headKey: "tie_belt_set",
    label: "Tie & Belt Set (टाई व बेल्ट)",
    shortLabel: "Tie & Belt",
    hindiLabel: "टाई व बेल्ट सेट",
    defaultMonthOffset: 0,
    defaultFallbackRate: 150,
  },
  {
    headKey: "progress_folder",
    label: "Report Card, Badge & Folder",
    shortLabel: "Report Card & Folder",
    hindiLabel: "रिपोर्ट कार्ड, बैज व फोल्डर",
    defaultMonthOffset: 2,
    defaultFallbackRate: 150,
  },
];

export const getOneTimeKitRateForClass = (
  rawCls: Pick<SchoolClass, "id" | "name" | "defaultFee" | "feeStructure"> | undefined | null,
  headKey: string,
  school?: Partial<Pick<School, "id" | "name" | "code" | "admissionKitRates">> | null
): number => {
  const effectiveCls = rawCls
    ? resolveEffectiveClassForAdmission(rawCls as SchoolClass, school as any)
    : rawCls;
  if (rawCls?.id && school?.admissionKitRates?.[headKey]?.[rawCls.id] !== undefined) {
    const saved = Math.max(0, Math.round(Number(school.admissionKitRates[headKey][rawCls.id]) || 0));
    if (saved > 0) return saved;
  }
  return Math.max(0, Math.round(getConfiguredHeadAmountForClass(effectiveCls, headKey, school)));
};

const normalizeTokenForClassMatch = (str: string): string => {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/\b(class|std|grade)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
};

const ROMAN_LOOKUP: Record<string, string> = {
  i: "1",
  ii: "2",
  iii: "3",
  iv: "4",
  v: "5",
  vi: "6",
  vii: "7",
  viii: "8",
  ix: "9",
  x: "10",
  xi: "11",
  xii: "12",
};

const resolveClassKeyMatches = (rawKey: string, classes: SchoolClass[]): SchoolClass[] => {
  const clean = String(rawKey || "").trim();
  if (!clean) return [];
  const lower = clean.toLowerCase();
  if (lower === "all" || lower === "*" || lower === "default") {
    return classes;
  }
  const direct = classes.find((c) => c.id === clean || c.name.trim().toLowerCase() === lower);
  if (direct) return [direct];

  const norm = normalizeTokenForClassMatch(clean);
  const romanMapped = ROMAN_LOOKUP[norm] || norm;
  return classes.filter((c) => {
    const cNorm = normalizeTokenForClassMatch(c.name);
    const cRoman = ROMAN_LOOKUP[cNorm] || cNorm;
    return cNorm === norm || cRoman === romanMapped || c.name.toLowerCase().includes(lower);
  });
};

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

export const normalizeJsonMonthToYYYYMM = (
  rawMonth: string | number | undefined,
  sessionStartYear: number,
  sessionStartMonth = 4
): string => {
  const s = String(rawMonth || "").trim();
  if (/^\d{4}-\d{2}$/.test(s)) return s;
  const numVal = Number(s);
  if (!Number.isNaN(numVal) && numVal >= 1 && numVal <= 12) {
    const yr = sessionStartMonth <= 1 ? sessionStartYear : (numVal >= sessionStartMonth ? sessionStartYear : sessionStartYear + 1);
    return `${yr}-${String(numVal).padStart(2, "0")}`;
  }
  const lower = s.toLowerCase();
  const mappedMonth = MONTH_NAME_MAP[lower];
  if (mappedMonth) {
    const yr = sessionStartMonth <= 1 ? sessionStartYear : (mappedMonth >= sessionStartMonth ? sessionStartYear : sessionStartYear + 1);
    return `${yr}-${String(mappedMonth).padStart(2, "0")}`;
  }
  return `${sessionStartYear}-${String(Math.max(1, Math.min(12, sessionStartMonth))).padStart(2, "0")}`;
};

export interface JsonSchoolScheduleDoc {
  sessionStartYear?: number;
  sessionStartMonth?: number;
  oneTimeKitPrices?: Record<string, Record<string, number>>;
  feePlans?: Array<{
    head: string;
    label?: string;
    enabled?: boolean;
    targetMode?: "reg_only_or_unpaid" | "all_except_full_paid";
    respectHeadCap?: boolean;
    terms: Array<{
      title?: string;
      month: string;
      defaultAmount?: number;
      amounts?: Record<string, number>;
      fractionOfClassRate?: number;
    }>;
  }>;
}

export const buildRecommended12MonthSchoolJson = (params: {
  classes: SchoolClass[];
  sessionStartYear?: number;
  sessionStartMonth?: number;
  session?: SchoolSession | null;
  school?: Pick<School, "admissionKitRates"> | null;
}): JsonSchoolScheduleDoc => {
  const { classes, school, session } = params;
  const startMonth =
    params.sessionStartMonth ||
    (session?.startDate ? getSessionStartMonthNum(session) : 4);
  const startYr =
    params.sessionStartYear ||
    (session?.startDate || session?.name
      ? inferSessionStartYear(session)
      : (new Date().getMonth() + 1 >= startMonth ? new Date().getFullYear() : new Date().getFullYear() - 1));

  const mOffset = (offset: number) => getSessionMonthOffsetCode(session, offset, startYr);
  const mCal = (calMonthNum: number) => getSessionMonthByCalendarNum(session, calMonthNum, startYr);
  const mName = (ym: string) => formatMonthCodeLabel(ym).split(" ")[0];

  const m0 = mOffset(0);
  const m1 = mOffset(1);
  const m2 = mOffset(2);
  const m3 = mOffset(3);
  const m5 = mOffset(5);
  const m6 = mOffset(6);
  const m7 = mOffset(7);
  const m8 = mOffset(8);
  const m9 = mOffset(9);
  const m11 = mOffset(11);

  const buildAmountsMap = (headKey: string, fraction = 1): Record<string, number> => {
    const map: Record<string, number> = {};
    if (classes.length === 0) {
      map["ALL"] = headKey === "exam" ? 150 : headKey === "campus_smart" ? 75 : 100;
      return map;
    }
    classes.forEach((cls) => {
      const base =
        headKey === "smart_id_card" ||
        headKey === "school_diary" ||
        headKey === "tie_belt_set" ||
        headKey === "progress_folder"
          ? getOneTimeKitRateForClass(cls, headKey, school)
          : getConfiguredHeadAmountForClass(cls, headKey);
      const val = Math.max(0, Math.round(base * fraction));
      map[cls.name] = val;
    });
    return map;
  };

  // Bi-monthly Exam: split class examinationFee cleanly across 6 terms (or default per-term rate)
  const buildExamTermMap = (termIndex: number, totalTerms: number): Record<string, number> => {
    const map: Record<string, number> = {};
    if (classes.length === 0) {
      map["ALL"] = 100;
      return map;
    }
    classes.forEach((cls) => {
      const fullExam = Math.max(0, Math.round(getConfiguredHeadAmountForClass(cls, "exam")));
      const effectiveExam = fullExam > 0 ? fullExam : 600;
      const perTerm = Math.floor(effectiveExam / totalTerms);
      const rem = effectiveExam - perTerm * totalTerms;
      map[cls.name] = termIndex === totalTerms - 1 ? perTerm + rem : perTerm;
    });
    return map;
  };

  const buildCampusTermMap = (termIndex: number): Record<string, number> => {
    const map: Record<string, number> = {};
    if (classes.length === 0) {
      map["ALL"] = 75;
      return map;
    }
    classes.forEach((cls) => {
      const total = Math.max(0, Math.round(getConfiguredHeadAmountForClass(cls, "campus_smart"))) || 150;
      const half = Math.floor(total / 2);
      map[cls.name] = termIndex === 1 ? total - half : half;
    });
    return map;
  };

  return {
    sessionStartYear: startYr,
    sessionStartMonth: startMonth,
    oneTimeKitPrices: {
      smart_id_card: buildAmountsMap("smart_id_card", 1),
      school_diary: buildAmountsMap("school_diary", 1),
      tie_belt_set: buildAmountsMap("tie_belt_set", 1),
      progress_folder: buildAmountsMap("progress_folder", 1),
    },
    feePlans: [
      {
        head: "exam",
        label: "Examination Fee (Har 2 Month — 6 Terms)",
        enabled: true,
        targetMode: "all_except_full_paid",
        respectHeadCap: true,
        terms: [
          { title: `Exam Fee (Term 1 — ${mName(m1)} Test)`, month: m1, amounts: buildExamTermMap(0, 6) },
          { title: `Exam Fee (Term 2 — ${mName(m3)} Test)`, month: m3, amounts: buildExamTermMap(1, 6) },
          { title: `Exam Fee (Term 3 — ${mName(m5)} Half-Yearly)`, month: m5, amounts: buildExamTermMap(2, 6) },
          { title: `Exam Fee (Term 4 — ${mName(m7)} Test)`, month: m7, amounts: buildExamTermMap(3, 6) },
          { title: `Exam Fee (Term 5 — ${mName(m9)} Pre-Annual)`, month: m9, amounts: buildExamTermMap(4, 6) },
          { title: `Exam Fee (Term 6 — ${mName(m11)} Annual Exam)`, month: m11, amounts: buildExamTermMap(5, 6) },
        ],
      },
      {
        head: "tuition_first_month",
        label: "1st Month Tuition Fee",
        enabled: true,
        targetMode: "reg_only_or_unpaid",
        respectHeadCap: true,
        terms: [
          { title: `1st Month Tuition Fee (${mName(m0)})`, month: m0, amounts: buildAmountsMap("tuition_first_month", 1) },
        ],
      },
      {
        head: "school_diary",
        label: "School Diary",
        enabled: true,
        targetMode: "reg_only_or_unpaid",
        respectHeadCap: true,
        terms: [
          { title: `School Diary (${mName(m0)})`, month: m0, amounts: buildAmountsMap("school_diary", 1) },
        ],
      },
      {
        head: "tie_belt_set",
        label: "Tie & Belt Set",
        enabled: true,
        targetMode: "reg_only_or_unpaid",
        respectHeadCap: true,
        terms: [
          { title: `Tie & Belt Set (${mName(m0)})`, month: m0, amounts: buildAmountsMap("tie_belt_set", 1) },
        ],
      },
      {
        head: "smart_id_card",
        label: "Smart QR ID Card",
        enabled: true,
        targetMode: "reg_only_or_unpaid",
        respectHeadCap: true,
        terms: [
          { title: `Smart QR ID Card (${mName(m1)})`, month: m1, amounts: buildAmountsMap("smart_id_card", 1) },
        ],
      },
      {
        head: "progress_folder",
        label: "Report Card, Badge & Folder",
        enabled: true,
        targetMode: "reg_only_or_unpaid",
        respectHeadCap: true,
        terms: [
          { title: `Report Card, Badge & Folder (${mName(m2)})`, month: m2, amounts: buildAmountsMap("progress_folder", 1) },
        ],
      },
      {
        head: "campus_smart",
        label: "Campus Maintenance, Drinking Water & Smart Facility",
        enabled: true,
        targetMode: "all_except_full_paid",
        respectHeadCap: true,
        terms: [
          { title: `Campus Maintenance & Smart Facility (Term 1 - ${mName(m2)})`, month: m2, amounts: buildCampusTermMap(0) },
          { title: `Campus Maintenance & Smart Facility (Term 2 - ${mName(m6)})`, month: m6, amounts: buildCampusTermMap(1) },
        ],
      },
      {
        head: "independence_day",
        label: "Independence Day (15 Aug) Celebration",
        enabled: true,
        targetMode: "all_except_full_paid",
        respectHeadCap: true,
        terms: [
          { title: "Independence Day (15 Aug) Celebration", month: mCal(8), amounts: buildAmountsMap("independence_day", 1) },
        ],
      },
      {
        head: "sports_cultural",
        label: "Annual Sports, Cultural & Activity Events",
        enabled: true,
        targetMode: "all_except_full_paid",
        respectHeadCap: true,
        terms: [
          { title: `Annual Sports, Cultural & Activity Events (${mName(m8)})`, month: m8, amounts: buildAmountsMap("sports_cultural", 1) },
        ],
      },
      {
        head: "republic_day",
        label: "Republic Day (26 Jan) Celebration",
        enabled: true,
        targetMode: "all_except_full_paid",
        respectHeadCap: true,
        terms: [
          { title: "Republic Day (26 Jan) Celebration", month: mCal(1), amounts: buildAmountsMap("republic_day", 1) },
        ],
      },
    ],
  };
};

export const exportCurrentPlansToJson = (params: {
  plans: Record<string, FeeTypeSchedulePlan>;
  classes: SchoolClass[];
  session?: SchoolSession | null;
  school?: Pick<School, "admissionKitRates"> | null;
}): JsonSchoolScheduleDoc => {
  const { plans, classes, school, session } = params;
  const classNameMap = new Map(classes.map((c) => [c.id, c.name]));

  const oneTimeKitPrices: Record<string, Record<string, number>> = {};
  ADMISSION_KIT_ITEMS.forEach((kit) => {
    const map: Record<string, number> = {};
    classes.forEach((cls) => {
      map[cls.name] = getOneTimeKitRateForClass(cls, kit.headKey, school);
    });
    oneTimeKitPrices[kit.headKey] = map;
  });

  const feePlans = Object.values(plans || {}).map((plan) => ({
    head: plan.headKey,
    label: plan.headLabel,
    enabled: plan.enabled,
    targetMode: plan.targetMode,
    respectHeadCap: plan.respectHeadCap,
    terms: (plan.terms || []).map((t) => {
      const namedAmounts: Record<string, number> = {};
      Object.entries(t.classAmounts || {}).forEach(([cid, amt]) => {
        const cName = classNameMap.get(cid) || cid;
        namedAmounts[cName] = Math.max(0, Math.round(Number(amt) || 0));
      });
      return {
        title: t.title,
        month: t.targetMonth,
        ...(Object.keys(namedAmounts).length > 0 ? { amounts: namedAmounts } : { defaultAmount: t.defaultAmount }),
      };
    }),
  }));

  const startMonth = session?.startDate ? getSessionStartMonthNum(session) : 4;
  const startYr =
    session?.startDate || session?.name
      ? inferSessionStartYear(session)
      : (new Date().getMonth() + 1 >= startMonth ? new Date().getFullYear() : new Date().getFullYear() - 1);

  return {
    sessionStartYear: startYr,
    sessionStartMonth: startMonth,
    oneTimeKitPrices,
    feePlans,
  };
};

export interface ParsedScheduleImportResult {
  ok: boolean;
  error?: string;
  plans: Record<string, FeeTypeSchedulePlan>;
  campaigns: FeeTermCampaign[];
  oneTimeKitRates: Record<string, Record<string, number>>;
  summary: {
    feePagesCount: number;
    totalTermsCount: number;
    kitItemsUpdatedCount: number;
    matchedClassesCount: number;
    warnings: string[];
  };
}

export const parseScheduleJsonInput = (params: {
  rawJson: string;
  schoolId: string;
  classes: SchoolClass[];
  sessionId?: string;
  session?: SchoolSession | null;
  actorName?: string;
  existingPlans?: Record<string, FeeTypeSchedulePlan>;
  existingCampaigns?: FeeTermCampaign[];
  existingKitRates?: Record<string, Record<string, number>>;
  mergeWithExisting?: boolean;
}): ParsedScheduleImportResult => {
  const {
    rawJson,
    schoolId,
    classes,
    sessionId,
    session,
    actorName,
    existingPlans = {},
    existingCampaigns = [],
    existingKitRates = {},
    mergeWithExisting = true,
  } = params;

  const trimmed = String(rawJson || "").trim();
  if (!trimmed) {
    return {
      ok: false,
      error: "JSON खाली है। कृपया 'Load 12-Month School Preset' दबाएं या JSON पेस्ट करें।",
      plans: existingPlans,
      campaigns: existingCampaigns,
      oneTimeKitRates: existingKitRates,
      summary: { feePagesCount: 0, totalTermsCount: 0, kitItemsUpdatedCount: 0, matchedClassesCount: 0, warnings: [] },
    };
  }

  let parsed: any;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err: any) {
    return {
      ok: false,
      error: `JSON format में गलती है (comma/bracket जाँचें): ${err?.message || "Invalid JSON"}`,
      plans: existingPlans,
      campaigns: existingCampaigns,
      oneTimeKitRates: existingKitRates,
      summary: { feePagesCount: 0, totalTermsCount: 0, kitItemsUpdatedCount: 0, matchedClassesCount: 0, warnings: [] },
    };
  }

  const startMonth =
    Number(parsed?.sessionStartMonth) ||
    (session?.startDate ? getSessionStartMonthNum(session) : 4);
  const startYear =
    Number(parsed?.sessionStartYear) ||
    (session?.startDate || session?.name
      ? inferSessionStartYear(session)
      : (new Date().getMonth() + 1 >= startMonth ? new Date().getFullYear() : new Date().getFullYear() - 1));
  const warnings: string[] = [];
  const matchedClassIds = new Set<string>();

  // 1. Parse One-Time Kit Prices if supplied
  const nextKitRates: Record<string, Record<string, number>> = { ...(existingKitRates || {}) };
  let kitItemsUpdatedCount = 0;
  const rawKitSection = parsed?.oneTimeKitPrices || parsed?.kitPrices || parsed?.kitRates;
  if (rawKitSection && typeof rawKitSection === "object" && !Array.isArray(rawKitSection)) {
    Object.entries(rawKitSection).forEach(([rawHead, rawClassMap]) => {
      const hk = canonicalizeFeeHeadKey(rawHead);
      if (!rawClassMap || typeof rawClassMap !== "object") return;
      const clsAmtMap: Record<string, number> = { ...(nextKitRates[hk] || {}) };
      if (typeof rawClassMap === "number") {
        classes.forEach((c) => {
          clsAmtMap[c.id] = Math.max(0, Math.round(rawClassMap));
          matchedClassIds.add(c.id);
        });
      } else {
        Object.entries(rawClassMap as Record<string, any>).forEach(([clsToken, amt]) => {
          const cleanAmt = Math.max(0, Math.round(Number(amt) || 0));
          const hits = resolveClassKeyMatches(clsToken, classes);
          if (hits.length === 0) {
            warnings.push(`Kit rate class "${clsToken}" नहीं मिली।`);
          }
          hits.forEach((c) => {
            clsAmtMap[c.id] = cleanAmt;
            matchedClassIds.add(c.id);
          });
        });
      }
      nextKitRates[hk] = clsAmtMap;
      kitItemsUpdatedCount++;
    });
  }

  // 2. Parse Fee Plans (supports feePlans array OR feePlans object OR root array)
  let rawPlansList: any[] = [];
  if (Array.isArray(parsed)) {
    rawPlansList = parsed;
  } else if (Array.isArray(parsed?.feePlans)) {
    rawPlansList = parsed.feePlans;
  } else if (parsed?.feePlans && typeof parsed.feePlans === "object") {
    rawPlansList = Object.entries(parsed.feePlans).map(([k, v]: [string, any]) => ({
      head: v?.head || k,
      ...v,
    }));
  } else if (Array.isArray(parsed?.plans)) {
    rawPlansList = parsed.plans;
  }

  const nextPlans: Record<string, FeeTypeSchedulePlan> = mergeWithExisting ? { ...existingPlans } : {};
  let nextCampaigns: FeeTermCampaign[] = mergeWithExisting ? [...existingCampaigns] : [];
  let feePagesCount = 0;
  let totalTermsCount = 0;
  const nowIso = new Date().toISOString();

  rawPlansList.forEach((rawPlan) => {
    if (!rawPlan) return;
    const rawHeadRef = rawPlan.headKey || rawPlan.head || rawPlan.feeType || rawPlan.label || rawPlan.name;
    const headKey = canonicalizeFeeHeadKey(rawHeadRef);
    const meta = FEE_HEAD_OPTIONS.find((o) => o.key === headKey);
    const headLabel = String(rawPlan.label || rawPlan.headLabel || meta?.label || rawHeadRef || headKey).trim();
    const rawTerms = Array.isArray(rawPlan.terms) ? rawPlan.terms : [];
    if (rawTerms.length === 0) {
      warnings.push(`"${headLabel}" में कोई term नहीं मिला, इसे छोड़ा गया।`);
      return;
    }

    const builtTerms = rawTerms.map((rt: any, idx: number) => {
      const targetMonth = normalizeJsonMonthToYYYYMM(rt.month || rt.targetMonth, startYear, startMonth);
      const classAmounts: Record<string, number> = {};
      const defaultFallback = Math.max(0, Math.round(Number(rt.defaultAmount ?? rt.amount ?? 0) || 0));

      const rawMap = rt.amounts || rt.classAmounts || rt.classRates;
      if (rawMap && typeof rawMap === "object") {
        Object.entries(rawMap).forEach(([clsToken, amt]) => {
          const cleanAmt = Math.max(0, Math.round(Number(amt) || 0));
          const hits = resolveClassKeyMatches(clsToken, classes);
          hits.forEach((c) => {
            classAmounts[c.id] = cleanAmt;
            matchedClassIds.add(c.id);
          });
        });
      }

      // Fill any remaining class with defaultFallback or fractionOfClassRate if provided
      const fraction = Number(rt.fractionOfClassRate || 0);
      classes.forEach((c) => {
        if (!Object.prototype.hasOwnProperty.call(classAmounts, c.id)) {
          if (fraction > 0) {
            const base = getConfiguredHeadAmountForClass(c, headKey);
            classAmounts[c.id] = Math.max(0, Math.round(base * fraction));
          } else if (defaultFallback > 0) {
            classAmounts[c.id] = defaultFallback;
          } else {
            classAmounts[c.id] = 0;
          }
          matchedClassIds.add(c.id);
        }
      });

      const firstPositive =
        defaultFallback > 0
          ? defaultFallback
          : Object.values(classAmounts).find((v) => v > 0) || 0;

      return {
        id: `term_${headKey}_${idx + 1}_${Date.now().toString(36)}`,
        termNumber: idx + 1,
        title: String(rt.title || `${headLabel} (Term ${idx + 1})`).trim(),
        targetMonth,
        defaultAmount: firstPositive,
        classAmounts,
        active: rt.active !== false,
      };
    });

    const targetMode: "reg_only_or_unpaid" | "all_except_full_paid" =
      rawPlan.targetMode === "all_except_full_paid" || rawPlan.targetMode === "reg_only_or_unpaid"
        ? rawPlan.targetMode
        : headKey === "exam" ||
          headKey === "campus_smart" ||
          headKey === "sports_cultural" ||
          headKey === "independence_day" ||
          headKey === "republic_day"
        ? "all_except_full_paid"
        : "reg_only_or_unpaid";

    const finalPlan: FeeTypeSchedulePlan = stripUndefinedDeep({
      headKey,
      headLabel,
      enabled: rawPlan.enabled !== false,
      targetMode,
      respectHeadCap: rawPlan.respectHeadCap !== false,
      termCount: builtTerms.length,
      terms: builtTerms,
      updatedAt: nowIso,
      ...(actorName ? { updatedBy: actorName } : {}),
    });

    nextPlans[headKey] = finalPlan;
    nextCampaigns = syncCampaignsWithPlan({
      existingCampaigns: nextCampaigns,
      schoolId,
      plan: finalPlan,
      sessionId,
      actorName,
    });
    feePagesCount++;
    totalTermsCount += builtTerms.length;
  });

  if (feePagesCount === 0 && kitItemsUpdatedCount === 0) {
    return {
      ok: false,
      error: "JSON में कोई वैध 'feePlans' या 'oneTimeKitPrices' नहीं मिला।",
      plans: existingPlans,
      campaigns: existingCampaigns,
      oneTimeKitRates: existingKitRates,
      summary: { feePagesCount: 0, totalTermsCount: 0, kitItemsUpdatedCount: 0, matchedClassesCount: 0, warnings },
    };
  }

  return {
    ok: true,
    plans: stripUndefinedDeep(nextPlans),
    campaigns: stripUndefinedDeep(nextCampaigns),
    oneTimeKitRates: stripUndefinedDeep(nextKitRates),
    summary: {
      feePagesCount,
      totalTermsCount,
      kitItemsUpdatedCount,
      matchedClassesCount: matchedClassIds.size,
      warnings,
    },
  };
};



