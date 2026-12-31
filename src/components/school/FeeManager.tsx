// @ts-nocheck
import React, { Suspense, useState, useEffect } from "react";
import {
  getStudents, getMonthlyFees, getClasses, saveFee, markFeePaid, currentMonthStr, getSchoolFeeHistory, isStudentInClass, updateStudent, getLocalFees, getLocalStudents, getLocalClasses, getLocalAccountants, isDemoRecord, getAccountants, autoSendFeeSlipToSchoolDesk, getSchool, getSessions, subscribeToFeeCallFollowUps, autoSettleFeeCallFollowUp, subscribeSchoolUpiProofs
} from "../../school-firebase";
import { toast } from "sonner";
import type { SchoolStudent, SchoolClass, MonthlyFee, School, SchoolSession, SchoolDocumentPrintFields, SchoolAccountant, FeeTermCampaign, AppliedTermFeeItem, FeeCallFollowUpRecord, UpiPaymentProofRecord } from "../../school-types";
import {
  schoolPrintFieldEnabled,
  hasEliteFeeTagadaAccess,
  mapFeeSlipRoutingToSignatoryMode,
  mapFeeReceiptRoutingToSignatoryMode,
} from "../../school-types";
import { CheckCircle, Clock, Download, ChevronLeft, ChevronRight, ChevronDown, IndianRupee, Users, TrendingUp, AlertCircle, Printer, MessageCircle, MessageSquare, ReceiptText, Building2, Sparkles, X, Check, RotateCcw, CheckCircle2, ShieldCheck, ToggleLeft, ToggleRight, Bus, QrCode, Search, Filter, Loader2, Bell, FileSpreadsheet, FileText, Plus, Trash2, CreditCard, Palette, CalendarClock, CalendarRange, PhoneCall, Lock, Package } from "lucide-react";
import { buildFamilyTagadaGroups, getLocalTodayYmd, getPendingActiveTagadaCall, type TagadaStudentFeeRow } from "../../utils/feeTagadaHelpers";
import { lazyWithRetry, LazyPanelBoundary } from "../../utils/lazyWithRetry";
import { PremiumLoadingState } from "./PremiumLoadingState";
import { EliteFeatureLockCard } from "./EliteFeatureLockCard";
import { resolveScheduledFeesForStudentMonth, mergeSettlementAfterPayment } from "../../utils/feeTermScheduler";
import { getSessionMonthCodes, inferSessionStartYear, resolveActiveSchoolSession } from "../../utils/reAdmissionUtils";
import { DOCUMENT_TEMPLATE_EVENT } from "../../utils/schoolDocumentTemplates";
import { downloadFeeDocument, shareFeeReceiptOnWhatsApp, generateFeeDocumentPdfBlob, buildWhatsAppReceiptMessage } from "./feeDocument";
import {
  getMonthlyFeeFromStructure,
  matchesStudentSection,
  getGroupNetItems,
} from "../../utils/feeStructureUtils";
import { loadSchoolSubcollection } from "../../utils/schoolCloudSync";
import {
  resolveSchoolBillingSchedule,
  isMonthlyBillingActiveForMonth,
  formatYearMonthLabel,
  type ResolvedSchoolBillingSchedule,
} from "../../utils/feeBillingGate";

import { sendSchoolPushNotification, triggerMonthlySchoolFeePush } from "../../utils/schoolPushClient";
import type { SchoolHeaderDetails } from "./SchoolHeaderEditorModal";
import type { AdmissionPrintMode } from "./AdmissionFormPrintModal";

const FeeTagadaCallerPage = lazyWithRetry(() => import("./FeeTagadaCallerPage").then(m => ({ default: m.FeeTagadaCallerPage })), "Fee Tagada Caller");
const FeeTermSchedulerModal = lazyWithRetry(() => import("./FeeTermSchedulerModal").then(m => ({ default: m.FeeTermSchedulerModal })), "Fee Term Scheduler");
const AdmissionKitManager = lazyWithRetry(() => import("./AdmissionKitManager").then(m => ({ default: m.AdmissionKitManager })), "Admission Kit");
const DocumentTemplateStudioModal = lazyWithRetry(() => import("./DocumentTemplateStudioModal").then(m => ({ default: m.DocumentTemplateStudioModal })), "Template Studio");
const WhatsAppShareModal = lazyWithRetry(() => import("./WhatsAppShareModal").then(m => ({ default: m.WhatsAppShareModal })), "WhatsApp Share");
const SchoolHeaderEditorModal = lazyWithRetry(() => import("./SchoolHeaderEditorModal").then(m => ({ default: m.SchoolHeaderEditorModal })), "Header Editor");
const StudentQuickActionModal = lazyWithRetry(() => import("./StudentQuickActionModal").then(m => ({ default: m.StudentQuickActionModal })), "Student Quick Action");
const OfficialFeeReceiptModal = lazyWithRetry(() => import("./OfficialFeeReceiptModal").then(m => ({ default: m.OfficialFeeReceiptModal })), "Fee Receipt");
const ClassFeeStructureModal = lazyWithRetry(() => import("./ClassFeeStructureModal").then(m => ({ default: m.ClassFeeStructureModal })), "Class Fee Rates");
const QrFeeScannerModal = lazyWithRetry(() => import("./QrFeeScannerModal").then(m => ({ default: m.QrFeeScannerModal })), "QR Fee Scanner");
const BusTransportModal = lazyWithRetry(() => import("./BusTransportModal").then(m => ({ default: m.BusTransportModal })), "Bus Transport");
const AdmissionFormPrintModal = lazyWithRetry(() => import("./AdmissionFormPrintModal").then(m => ({ default: m.AdmissionFormPrintModal })), "Admission Print");
const ClassFeeAlertBroadcastModal = lazyWithRetry(() => import("./ClassFeeAlertBroadcastModal").then(m => ({ default: m.ClassFeeAlertBroadcastModal })), "Class Fee Alerts");
const ReceiptCancellationModal = lazyWithRetry(() => import("./ReceiptCancellationModal").then(m => ({ default: m.ReceiptCancellationModal })), "Receipt Cancellation");
const RazorpaySettingsModal = lazyWithRetry(() => import("./RazorpaySettingsModal").then(m => ({ default: m.RazorpaySettingsModal })), "Razorpay Settings");
const PendingUpiApprovalsPanel = lazyWithRetry(() => import("./PendingUpiApprovalsPanel").then(m => ({ default: m.PendingUpiApprovalsPanel })), "UPI Approvals");
const SessionMonthlyFeeRegister = lazyWithRetry(() => import("./SessionMonthlyFeeRegister").then(m => ({ default: m.SessionMonthlyFeeRegister })), "Session Monthly Register");
const OfflineFeeRegisterScannerModal = lazyWithRetry(() => import("./OfflineFeeRegisterScannerModal").then(m => ({ default: m.OfflineFeeRegisterScannerModal })), "AI Offline Fee Copy Scanner");
import {
  generateDpsReceiptHtml,
  generateSingleA6SlipHtml,
  generate4in1A4PageHtml,
  printA6SlipDirect,
  printDpsReceipts4in1,
  printDpsReceiptDirect,
  printPosSlipDirect,
  printReceiptHtmlInIframe,
  formatAcademicSession,
  formatConciseArrearsMonths,
  computeStudentFeeHistorySummary,
  DPS_RECEIPT_CSS,
  cleanLogoUrl,
  getSavedSchoolLogo,
  getVisibleSchoolRegNo,
  isAppLogo,
  type DpsReceiptData,
  type FeeReceiptItem
} from "./feeReceiptUtils";
import {
  calculateFifoAllocation,
  formatMonthLabel,
  type MonthDueItem,
  type FifoPaymentResult,
  type FifoMonthAllocation
} from "../../utils/feeFifoAllocation";
import {
  canRoleGiveDiscount,
  clampDiscountAmount,
  buildSplitPayModeInfo,
  recordDiscountEntry,
  DISPLAY_DISCOUNT_LABEL,
  getCombinedDiscountLedger,
  buildMonthlyDiscountSummary,
  buildDiscountLedgerCsv,
  inferDiscountTag,
  DISCOUNT_TAG_LABELS,
} from "../../utils/schoolDiscountAndPayment";
import { computePaymentBreakdown } from "../../utils/paymentBreakdown";
import {
  getSchoolFeeDiscountSlabs,
  resolveSlabForDay,
  formatSlabsHeadline,
} from "../../utils/feeDiscountSlabs";
import type { FeeDiscountSlab } from "../../school-types";
import { groupAllSchoolSiblings } from "../../utils/schoolReferralSiblingEngine";
import {
  computePermanentSiblingDiscount,
  computeSiblingDiscountForDay,
  computeSingleStudentAdvancePlan,
  calculateFamilyHorizontalSettlement,
  formatSiblingConcessionLabel,
  getIstDayOfMonth,
  hasPaidSiblingConcession,
  isFullFreeSiblingStudent,
  resolveAdvanceMetadataForFee,
  mergeBatchReceiptsByFamily,
  formatCoveredMonthsList,
  formatMonthNameOnly,
  formatMonthShort,
  formatCompactDayMonth,
  SIBLING_CONCESSION_CUTOFF_DAY,
  type SingleAdvancePlanResult,
  type FamilySettlementResult,
  type FamilySiblingInput,
} from "../../utils/familyFeeEngine";
import { logAdminAction } from "../../utils/adminAudit";

interface Props {
  schoolId: string;
  classId?: string;
  className?: string;
  schoolName?: string;
  school?: School;
  sessionId: string;
  adminId: string;
  userRole?: string;
  actorName?: string;
  allowDiscountOverride?: boolean;
  maxDiscountLimitPct?: number;
  onBack?: () => void;
  initialTool?: "qr_scanner" | "bus" | "admission_receipt" | "class_rates" | "fee_alert" | "header" | "razorpay" | "cancel_receipt" | "term_scheduler" | "fee_tagada" | "session_register" | "fee_copy_scanner";
  exitOnToolClose?: boolean;
  initialStudentId?: string;
  initialStudentAction?: "collect_fee" | "fee_update";
  onInitialStudentActionHandled?: () => void;
}

export const FeeManager: React.FC<Props> = ({ schoolId, classId, className, schoolName, school, sessionId, adminId, userRole = "SCHOOL_ADMIN", actorName = "Admin / Accountant", allowDiscountOverride, maxDiscountLimitPct, onBack, initialTool, exitOnToolClose = false, initialStudentId, initialStudentAction = "collect_fee", onInitialStudentActionHandled }) => {
  const isAccountantRole = String(userRole || "").toUpperCase().includes("ACCOUNTANT");
  const canGiveDiscount = allowDiscountOverride !== undefined ? allowDiscountOverride : canRoleGiveDiscount(userRole);
  const clampByRoleLimit = (gross: number, requested: number): number => {
    if (!canGiveDiscount) return 0;
    if (maxDiscountLimitPct !== undefined && maxDiscountLimitPct !== null) {
      const pct = Math.max(0, Math.min(100, Number(maxDiscountLimitPct) || 0));
      const cap = Math.round((Math.max(0, Number(gross) || 0) * pct) / 100);
      return Math.min(Math.max(0, Number(requested) || 0), cap);
    }
    return clampDiscountAmount(gross, requested);
  };
  const cachedFeeBootstrap = React.useMemo(() => {
    try {
      const isDemoSess = Boolean(
        sessionId &&
          (sessionId === "demo_session_2026_27" ||
            sessionId.startsWith("demo_") ||
            sessionId.includes("demo"))
      );
      const matchesSess = (entitySessionId?: string) =>
        !sessionId || isDemoSess || entitySessionId === sessionId;
      const clsAll = getLocalClasses(schoolId) || [];
      const stsAll = (getLocalStudents(schoolId) || []).filter(
        (s) => isDemoSess || !isDemoRecord(s)
      );
      const stsFiltered = stsAll.filter((s) => {
        if (!matchesSess(s.sessionId)) return false;
        if (classId && !isStudentInClass(s, classId, className)) return false;
        return true;
      });
      const feeHist = (getLocalFees(schoolId) || []).filter(
        (f) => isDemoSess || !isDemoRecord(f)
      );
      const isNonMonthlyReceipt = (f: MonthlyFee) =>
        Boolean(f?.cancelled) ||
        f?.feeType === "admission" ||
        f?.receiptCategory === "admission" ||
        f?.feeType === "store_fee_sync" ||
        f?.receiptCategory === "store_fee_sync";
      const curMonthFeeMap = new Map<string, MonthlyFee>();
      feeHist.forEach((f) => {
        if (
          !f?.studentId ||
          isNonMonthlyReceipt(f) ||
          f.month !== currentMonthStr() ||
          (f.sessionId && !matchesSess(f.sessionId)) ||
          (classId && !isStudentInClass(f, classId, className))
        ) {
          return;
        }
        curMonthFeeMap.set(f.studentId, f);
      });
      const curMonthFees = Array.from(curMonthFeeMap.values());
      const accs = getLocalAccountants(schoolId) || [];
      return {
        hasCache: stsFiltered.length > 0 || curMonthFees.length > 0 || clsAll.length > 0,
        clsAll,
        classMap: Object.fromEntries(
          clsAll.map((c: SchoolClass) => [c.id, c.name])
        ),
        stsFiltered,
        feeHist,
        curMonthFees,
        accs,
      };
    } catch {
      return {
        hasCache: false,
        clsAll: [] as SchoolClass[],
        classMap: {} as Record<string, string>,
        stsFiltered: [] as SchoolStudent[],
        feeHist: [] as MonthlyFee[],
        curMonthFees: [] as MonthlyFee[],
        accs: [] as SchoolAccountant[],
      };
    }
  }, [schoolId, classId, className, sessionId]);

  const qrSwappedToStudentModalRef = React.useRef(false);
  const [students, setStudents] = useState<SchoolStudent[]>(() => cachedFeeBootstrap.stsFiltered);
  const [fees, setFees] = useState<MonthlyFee[]>(() => cachedFeeBootstrap.curMonthFees);
  const [feeHistory, setFeeHistory] = useState<MonthlyFee[]>(() => cachedFeeBootstrap.feeHist);
  const [classNames, setClassNames] = useState<Record<string, string>>(() => cachedFeeBootstrap.classMap);
  const [rawClasses, setRawClasses] = useState<SchoolClass[]>(() => cachedFeeBootstrap.clsAll);
  const [month, setMonth] = useState(currentMonthStr());
  const [loading, setLoading] = useState(() => !cachedFeeBootstrap.hasCache);
  const [feeError, setFeeError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [selectedReceiptIds, setSelectedReceiptIds] = useState<string[]>([]);
  const [selectedDueSlipIds, setSelectedDueSlipIds] = useState<string[]>([]);
  const [showSchoolHeaderModal, setShowSchoolHeaderModal] = useState(false);
  const [showClassFeeModal, setShowClassFeeModal] = useState(false);
  const [showQrScannerModal, setShowQrScannerModal] = useState(false);
  const [showBusModal, setShowBusModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [duesFilter, setDuesFilter] = useState<string>("all");
  const [recoveryClassFilter, setRecoveryClassFilter] = useState<string>("ALL");
  const [showDiscountReportModal, setShowDiscountReportModal] = useState<boolean>(false);
  const [discountReportMonth, setDiscountReportMonth] = useState<string>(currentMonthStr());
  const [discountReportTagFilter, setDiscountReportTagFilter] = useState<string>("ALL");
  const [feePage, setFeePage] = useState<number>(1);

  React.useEffect(() => {
    setFeePage(1);
  }, [searchQuery, duesFilter, recoveryClassFilter, classId]);

  React.useEffect(() => {
    setRecoveryClassFilter("ALL");
  }, [classId]);
  const [dpsReceiptFee, setDpsReceiptFee] = useState<MonthlyFee | null>(null);
  const [dpsModalFormat, setDpsModalFormat] = useState<"full" | "a6" | "pos">("pos");
  const [selectedStudentForModal, setSelectedStudentForModal] = useState<SchoolStudent | null>(null);
  const [modalInitialTab, setModalInitialTab] = useState<"id_card" | "fees" | "attendance">("id_card");
  const [expandedStudentFeeIds, setExpandedStudentFeeIds] = useState<string[]>([]);
  const [showDuesBreakdownTable, setShowDuesBreakdownTable] = useState<boolean>(false);
  const [sendingWhatsAppId, setSendingWhatsAppId] = useState<string | null>(null);
  const [sendingNstaId, setSendingNstaId] = useState<string | null>(null);
  const [sentNstaIds, setSentNstaIds] = useState<Record<string, boolean>>({});
  const [whatsappModalTarget, setWhatsappModalTarget] = useState<{
    fee: MonthlyFee;
    student?: SchoolStudent;
    isDueDemand: boolean;
  } | null>(null);
  const [showClassFeeAlertModal, setShowClassFeeAlertModal] = useState<boolean>(false);
  const [showRazorpaySettingsModal, setShowRazorpaySettingsModal] = useState<boolean>(false);
  const [showTemplateStudio, setShowTemplateStudio] = useState<boolean>(false);
  const [showTermSchedulerModal, setShowTermSchedulerModal] = useState<boolean>(false);
  const [showAdmissionKitModal, setShowAdmissionKitModal] = useState<boolean>(false);
  const [admissionKitInitialStudentId, setAdmissionKitInitialStudentId] = useState<string>("");
  const [showFeeTagadaModal, setShowFeeTagadaModal] = useState<boolean>(false);
  const [showSessionRegisterModal, setShowSessionRegisterModal] = useState<boolean>(false);
  const [showFeeCopyScannerModal, setShowFeeCopyScannerModal] = useState<boolean>(false);
  const [showUpiApprovals, setShowUpiApprovals] = useState<boolean>(false);
  const [upiProofs, setUpiProofs] = useState<UpiPaymentProofRecord[]>([]);
  const [feeCallFollowUps, setFeeCallFollowUps] = useState<FeeCallFollowUpRecord[]>([]);
  const [liveSchool, setLiveSchool] = useState<School | undefined>(school);
  const [billingSchedule, setBillingSchedule] = useState<ResolvedSchoolBillingSchedule>(() =>
    resolveSchoolBillingSchedule({ school })
  );
  const [activeSessionObj, setActiveSessionObj] = useState<SchoolSession | null>(() =>
    resolveActiveSchoolSession(schoolId, sessionId)
  );
  const canUseFeeTagada = hasEliteFeeTagadaAccess(liveSchool || school);
  const [termCampaigns, setTermCampaigns] = useState<FeeTermCampaign[]>(() => school?.feeTermCampaigns || []);
  const [templateTick, setTemplateTick] = useState<number>(0);

  React.useEffect(() => {
    const syncLocal = () => setActiveSessionObj(resolveActiveSchoolSession(schoolId, sessionId));
    syncLocal();
    if (!schoolId) return;
    getSessions(schoolId)
      .then((list) => {
        if (!Array.isArray(list) || list.length === 0) return;
        const matched =
          (sessionId && list.find((s) => s.id === sessionId)) ||
          list.find((s) => s.active) ||
          list[0];
        if (matched) setActiveSessionObj(matched);
      })
      .catch(() => {});
    const onSessionsUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.schoolId && detail.schoolId !== schoolId) return;
      syncLocal();
    };
    window.addEventListener("sessions-updated", onSessionsUpdated);
    return () => window.removeEventListener("sessions-updated", onSessionsUpdated);
  }, [schoolId, sessionId]);

  React.useEffect(() => {
    if (!schoolId) return;
    return subscribeSchoolUpiProofs(schoolId, setUpiProofs);
  }, [schoolId]);
  const pendingUpiCount = upiProofs.filter((p) => p.status === "PENDING").length;

  React.useEffect(() => {
    if (school) {
      setLiveSchool(school);
      if (Array.isArray(school.feeTermCampaigns)) {
        setTermCampaigns(school.feeTermCampaigns);
      }
    }
  }, [school]);

  React.useEffect(() => {
    const onTplUpdated = () => setTemplateTick((t) => t + 1);
    window.addEventListener(DOCUMENT_TEMPLATE_EVENT, onTplUpdated);
    return () => window.removeEventListener(DOCUMENT_TEMPLATE_EVENT, onTplUpdated);
  }, []);

  const [pushBannerMsg, setPushBannerMsg] = useState<string | null>(null);

  // Custom payment collection modal state (optional custom paid amount / default print rate / fee heads)
  const [collectingFee, setCollectingFee] = useState<MonthlyFee | null>(null);
  const [customIncludeAdmissionFee, setCustomIncludeAdmissionFee] = useState<boolean>(false);
  const [customIncludeCautionMoney, setCustomIncludeCautionMoney] = useState<boolean>(false);
  const [customIncludeAnnualCharges, setCustomIncludeAnnualCharges] = useState<boolean>(false);
  const [customIncludeBusFee, setCustomIncludeBusFee] = useState<boolean>(false);
  const [customBusFeeAmount, setCustomBusFeeAmount] = useState<string>("1000");
  const [customMonthlyAmount, setCustomMonthlyAmount] = useState<string>("");
  const [customPaidAmount, setCustomPaidAmount] = useState<string>("");
  const [customOnlinePaid, setCustomOnlinePaid] = useState<string>("0");
  const [customOfflinePaid, setCustomOfflinePaid] = useState<string>("");
  const [customPayMode, setCustomPayMode] = useState<string>("Cash");
  const [customBankName, setCustomBankName] = useState<string>("");
  const [customChequeNo, setCustomChequeNo] = useState<string>("");
  const [customConcession, setCustomConcession] = useState<string>("");
  const [principalApprovalConfirmed, setPrincipalApprovalConfirmed] = useState<boolean>(false);
  const [principalApproverName, setPrincipalApproverName] = useState<string>("");
  const [discountReasonNote, setDiscountReasonNote] = useState<string>("");
  const [customPaymentDate, setCustomPaymentDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [bulkFamilyMerge, setBulkFamilyMerge] = useState<boolean>(true);
  const [downloadingBulkPdf, setDownloadingBulkPdf] = useState<boolean>(false);
  const [familyModeEnabled, setFamilyModeEnabled] = useState<boolean>(false);
  const [familySelectedIds, setFamilySelectedIds] = useState<string[]>([]);
  const [familyOrderIds, setFamilyOrderIds] = useState<string[]>([]);
  const [familyDisabledDiscountIds, setFamilyDisabledDiscountIds] = useState<string[]>([]);
  const [feeDiscountSlabs, setFeeDiscountSlabs] = useState<FeeDiscountSlab[]>(() =>
    getSchoolFeeDiscountSlabs(schoolId, school)
  );

  React.useEffect(() => {
    setFeeDiscountSlabs(getSchoolFeeDiscountSlabs(schoolId, school));
  }, [schoolId, school?.feeDiscountSlabs]);

  React.useEffect(() => {
    const onSlabsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail?.schoolId || detail.schoolId === schoolId) {
        setFeeDiscountSlabs(getSchoolFeeDiscountSlabs(schoolId, school));
      }
    };
    window.addEventListener("fee-discount-slabs-updated", onSlabsUpdated);
    return () => window.removeEventListener("fee-discount-slabs-updated", onSlabsUpdated);
  }, [schoolId, school]);

  // Admission Fee Collection Modal State
  const [showAdmissionModal, setShowAdmissionModal] = useState<boolean>(false);
  const [showReceiptCancellationModal, setShowReceiptCancellationModal] = useState<boolean>(false);
  const [admSelectedStudentId, setAdmSelectedStudentId] = useState<string>("");
  const [admFeeItems, setAdmFeeItems] = useState<{ id: string; description: string; due: number }[]>([]);
  const [admConcession, setAdmConcession] = useState<number>(0);
  const [admPaidAmount, setAdmPaidAmount] = useState<string>("");
  const [admOnlinePaid, setAdmOnlinePaid] = useState<string>("0");
  const [admOfflinePaid, setAdmOfflinePaid] = useState<string>("");
  const [admPaidManual, setAdmPaidManual] = useState<boolean>(false);
  const [admPayMode, setAdmPayMode] = useState<string>("Cash");
  const [admPayRef, setAdmPayRef] = useState<string>("");
  const [admPaymentDate, setAdmPaymentDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [admSaving, setAdmSaving] = useState<boolean>(false);
  const [accountants, setAccountants] = useState<SchoolAccountant[]>(() => cachedFeeBootstrap.accs);
  const [collectorRole, setCollectorRole] = useState<"accountant" | "manager">("accountant");
  const [selectedAccountantId, setSelectedAccountantId] = useState<string>("");
  const [collectorCustomName, setCollectorCustomName] = useState<string>("");
  const [admPrintStudio, setAdmPrintStudio] = useState<{
    open: boolean;
    student: SchoolStudent | null;
    fee: MonthlyFee | null;
    mode: AdmissionPrintMode;
  }>({ open: false, student: null, fee: null, mode: "receipt_only" });
  const [schoolDetails, setSchoolDetails] = useState<SchoolHeaderDetails>(() => ({
    schoolName: school?.name || schoolName || "School",
    tagline: school?.tagline || "",
    affiliation: school?.affiliation || "",
    address: school?.address || "",
    phone: school?.mobile || school?.phone || "",
    email: school?.email || "",
    logoUrl: getSavedSchoolLogo(school?.logoUrl, school?.id || schoolId),
    upiId: school?.upiId || "",
    principalName: school?.principalName || "",
    principalTitle: "Principal",
    code: getVisibleSchoolRegNo(school),
    principalPhone: school?.principalPhone || "",
    directorName: school?.directorName || "",
    directorPhone: school?.directorPhone || "",
    managerName: school?.managerName || "",
    managerPhone: school?.managerPhone || "",
    accountantName: school?.accountantName || "",
    principalSignatureUrl: school?.principalSignatureUrl || "",
    directorSignatureUrl: school?.directorSignatureUrl || "",
    managerSignatureUrl: school?.managerSignatureUrl || "",
    accountantSignatureUrl: school?.accountantSignatureUrl || "",
    customFields: school?.customFields || [],
    documentPrintFields: school?.documentPrintFields || {},
    signatureRouting: school?.signatureRouting,
  }));

  const resolveActiveCollector = () => {
    if (collectorRole === "manager") {
      const mName = collectorCustomName.trim() || schoolDetails.managerName || school?.managerName || "Manager";
      const mSig = schoolDetails.managerSignatureUrl || school?.managerSignatureUrl || "";
      return {
        collectedBy: mName,
        collectedByRole: "manager" as const,
        collectedByName: mName,
        collectorSignatureUrl: mSig,
      };
    }
    const matchedAcc =
      accountants.find(a => a.id === selectedAccountantId) ||
      accountants.find(a => a.id === adminId || (actorName && a.name?.toLowerCase() === actorName.toLowerCase())) ||
      accountants.find(a => a.active !== false) ||
      accountants[0];
    const defaultAccName =
      matchedAcc?.name ||
      schoolDetails.accountantName ||
      school?.accountantName ||
      (actorName && actorName !== "Admin / Accountant" ? actorName : "Accountant");
    const aName = collectorCustomName.trim() || defaultAccName;
    const aSig = matchedAcc?.signatureUrl || schoolDetails.accountantSignatureUrl || school?.accountantSignatureUrl || "";
    return {
      collectedBy: aName,
      collectedByRole: "accountant" as const,
      collectedByName: aName,
      collectorSignatureUrl: aSig,
    };
  };

  useEffect(() => {
    const handleProfileUpdate = (e?: Event) => {
      const customEvent = e as CustomEvent<{ schoolId?: string; logoUrl?: string; name?: string }>;
      if (customEvent?.detail?.schoolId && customEvent.detail.schoolId !== (school?.id || schoolId)) return;
      const updatedLogo = customEvent?.detail?.logoUrl || getSavedSchoolLogo(undefined, school?.id || schoolId);
      setSchoolDetails(prev => ({
        ...prev,
        logoUrl: updatedLogo || prev.logoUrl,
        schoolName: customEvent?.detail?.name || prev.schoolName,
      }));
    };
    window.addEventListener("school-profile-updated", handleProfileUpdate);
    return () => window.removeEventListener("school-profile-updated", handleProfileUpdate);
  }, [school?.id, schoolId]);

  useEffect(() => {
    return subscribeToFeeCallFollowUps(schoolId, setFeeCallFollowUps);
  }, [schoolId]);

  useEffect(() => {
    if (initialTool === "qr_scanner") setShowQrScannerModal(true);
    else if (initialTool === "bus") setShowBusModal(true);
    else if (initialTool === "admission_receipt") openAdmissionModalForStudent();
    else if (initialTool === "class_rates") setShowClassFeeModal(true);
    else if (initialTool === "fee_alert") setShowClassFeeAlertModal(true);
    else if (initialTool === "header") setShowSchoolHeaderModal(true);
    else if (initialTool === "razorpay") setShowRazorpaySettingsModal(true);
    else if (initialTool === "cancel_receipt") setShowReceiptCancellationModal(true);
    else if (initialTool === "term_scheduler") setShowTermSchedulerModal(true);
    else if (initialTool === "fee_tagada") setShowFeeTagadaModal(true);
    else if (initialTool === "session_register") setShowSessionRegisterModal(true);
    else if (initialTool === "fee_copy_scanner") setShowFeeCopyScannerModal(true);
    else if (getPendingActiveTagadaCall(schoolId)) setShowFeeTagadaModal(true);

    const handleOpenTool = (e: any) => {
      const tool = e?.detail?.tool;
      if (tool === "qr_scanner") setShowQrScannerModal(true);
      else if (tool === "bus") setShowBusModal(true);
      else if (tool === "admission_receipt") openAdmissionModalForStudent();
      else if (tool === "class_rates") setShowClassFeeModal(true);
      else if (tool === "fee_alert") setShowClassFeeAlertModal(true);
      else if (tool === "header") setShowSchoolHeaderModal(true);
      else if (tool === "razorpay") setShowRazorpaySettingsModal(true);
      else if (tool === "cancel_receipt") setShowReceiptCancellationModal(true);
      else if (tool === "term_scheduler") setShowTermSchedulerModal(true);
      else if (tool === "fee_tagada") setShowFeeTagadaModal(true);
      else if (tool === "session_register") setShowSessionRegisterModal(true);
      else if (tool === "fee_copy_scanner") setShowFeeCopyScannerModal(true);
    };
    window.addEventListener("open-fee-tool", handleOpenTool);
    return () => window.removeEventListener("open-fee-tool", handleOpenTool);
  }, [initialTool]);

  useEffect(() => {
    if (!initialStudentId || loading || students.length === 0) return;
    const targetStudent = students.find((s) => s.id === initialStudentId);
    if (!targetStudent) return;

    if (initialStudentAction === "fee_update") {
      setModalInitialTab("fees");
      setSelectedStudentForModal(targetStudent);
    } else {
      const targetFee = fees.find((f) => f.studentId === targetStudent.id);
      if (targetFee) {
        handleOpenPaymentModal(targetFee);
      } else {
        const fallbackFee = {
          schoolId,
          sessionId,
          studentId: targetStudent.id,
          studentName: targetStudent.name,
          rollNo: targetStudent.rollNo,
          classId: targetStudent.classId,
          month,
          monthlyAmount: targetStudent.monthlyFee || 2000,
          amount: targetStudent.monthlyFee || 2000,
          paid: false,
          paidAmount: 0,
          balanceDue: targetStudent.monthlyFee || 2000,
        } as MonthlyFee;
        handleOpenPaymentModal(fallbackFee);
      }
    }
    onInitialStudentActionHandled?.();
  }, [initialStudentId, initialStudentAction, loading, students.length, fees.length]);

  useEffect(() => {
    if (showAdmissionModal && !admSelectedStudentId && students.length > 0) {
      openAdmissionModalForStudent(students[0]);
    }
  }, [showAdmissionModal, admSelectedStudentId, students.length]);

  useEffect(() => {
    if (!school) return;
    setSchoolDetails(previous => ({
      ...previous,
      schoolName: school.name || previous.schoolName || "",
      tagline: school.tagline || previous.tagline || "",
      affiliation: school.affiliation || previous.affiliation || "",
      address: school.address || previous.address || "",
      phone: school.mobile || school.phone || previous.phone || "",
      email: school.email || previous.email || "",
      logoUrl: getSavedSchoolLogo(school.logoUrl, school.id) || previous.logoUrl,
      upiId: school.upiId ?? previous.upiId ?? "",
      principalName: school.principalName || previous.principalName || "",
      code: getVisibleSchoolRegNo(school),
      principalPhone: school.principalPhone || previous.principalPhone || "",
      directorName: school.directorName || previous.directorName || "",
      directorPhone: school.directorPhone || previous.directorPhone || "",
      principalSignatureUrl: school.principalSignatureUrl || previous.principalSignatureUrl || "",
      directorSignatureUrl: school.directorSignatureUrl || previous.directorSignatureUrl || "",
      managerName: school.managerName || previous.managerName || "",
      managerPhone: school.managerPhone || previous.managerPhone || "",
      managerSignatureUrl: school.managerSignatureUrl || previous.managerSignatureUrl || "",
      accountantName: school.accountantName || previous.accountantName || "",
      accountantSignatureUrl: school.accountantSignatureUrl || previous.accountantSignatureUrl || "",
      customFields: school.customFields || previous.customFields || [],
      documentPrintFields: school.documentPrintFields || previous.documentPrintFields || {},
      signatureRouting: school.signatureRouting ?? previous.signatureRouting,
    }));
  }, [school]);

  const loadData = async (isSilent = false, campaignsOverride?: FeeTermCampaign[]) => {
    if (!isSilent && students.length === 0 && fees.length === 0) setLoading(true);
    setFeeError(null);
    const [fetchedStudents, allFeeData, schoolClasses, feeHistory, fetchedAccountants, fetchedSchool, botConfigList] = await Promise.all([
      getStudents(schoolId, classId, className, sessionId),
      getMonthlyFees(schoolId, month, classId, sessionId),
      getClasses(schoolId, sessionId),
      getSchoolFeeHistory(schoolId, sessionId),
      getAccountants(schoolId).catch(() => []),
      campaignsOverride ? Promise.resolve(null) : getSchool(schoolId).catch(() => null),
      loadSchoolSubcollection<any>(schoolId, "whatsapp_bot_config", `school_whatsapp_bot_cfg_${schoolId}`, true).catch(() => []),
    ]);
    if (fetchedSchool) {
      setLiveSchool(fetchedSchool);
      if (Array.isArray(fetchedSchool.feeTermCampaigns)) {
        setTermCampaigns(fetchedSchool.feeTermCampaigns);
      }
    }
    const botCfg = (Array.isArray(botConfigList) ? botConfigList : []).find((c: any) => c?.id === "main") || null;
    const resolvedBilling = resolveSchoolBillingSchedule({
      school: fetchedSchool || liveSchool || school,
      botConfig: botCfg,
    });
    setBillingSchedule(resolvedBilling);
    const todayYmd = getLocalTodayYmd();
    const isPreBillingMonth = !isMonthlyBillingActiveForMonth(resolvedBilling, month, todayYmd);
    const activeCampaigns: FeeTermCampaign[] =
      campaignsOverride ??
      fetchedSchool?.feeTermCampaigns ??
      termCampaigns ??
      school?.feeTermCampaigns ??
      [];
    setAccountants(Array.isArray(fetchedAccountants) ? fetchedAccountants : []);

    const isDemoSession = Boolean(sessionId && (sessionId === "demo_session_2026_27" || sessionId.startsWith("demo_") || sessionId.includes("demo")));

    let allStudents = fetchedStudents || [];
    if (!isDemoSession) {
      allStudents = allStudents.filter(s => !isDemoRecord(s));
    }
    if (allStudents.length === 0 && classId) {
      // Fallback: fetch all school students and filter with isStudentInClass
      const allSchoolStudents = await getStudents(schoolId, undefined, undefined, sessionId);
      const filteredSchoolStudents = !isDemoSession ? allSchoolStudents.filter(s => !isDemoRecord(s)) : allSchoolStudents;
      allStudents = filteredSchoolStudents.filter(s => isStudentInClass(s, classId, className));
    }

    // Strict session matching: students & fees belong strictly to the active session
    const matchesSession = (entitySessionId?: string) => {
      if (!sessionId) return true;
      if (isDemoSession) return true;
      return entitySessionId === sessionId;
    };

    const rawSessionStudents = allStudents.filter(student => matchesSession(student.sessionId));
    const stsMap = new Map<string, SchoolStudent>();
    rawSessionStudents.forEach(student => {
      if (!student?.id) return;
      const existingSt = stsMap.get(student.id);
      if (!existingSt) {
        stsMap.set(student.id, student);
      } else {
        const prevTs = Date.parse((existingSt as any).updatedAt || existingSt.createdAt || "") || 0;
        const nextTs = Date.parse((student as any).updatedAt || student.createdAt || "") || 0;
        stsMap.set(student.id, nextTs >= prevTs ? { ...existingSt, ...student } : { ...student, ...existingSt });
      }
    });
    const sts = Array.from(stsMap.values());

    let cleanAllFeeData = allFeeData || [];
    if (!isDemoSession) {
      cleanAllFeeData = cleanAllFeeData.filter(f => !isDemoRecord(f));
    }

    const feeData = cleanAllFeeData.filter(fee => !fee.sessionId || matchesSession(fee.sessionId));

    // Unpaid fee balances belong to the student and carry across academic sessions.
    const history = feeHistory;
    setFeeHistory(feeHistory);
    setClassNames(Object.fromEntries(schoolClasses.map((schoolClass: SchoolClass) => [schoolClass.id, schoolClass.name])));
    setRawClasses(schoolClasses);
    setStudents(sts);

    const getUnpaidDue = (f: MonthlyFee): number => {
      if (f.balanceDue !== undefined) {
        return Math.max(0, Number(f.balanceDue));
      }
      if (f.paid) {
        return 0;
      }
      const total = Number(f.amount || f.monthlyAmount || 0);
      const paid = Number(f.paidAmount || 0);
      return Math.max(0, total - paid);
    };

    // Pure admission & store-fee-sync receipts belong to feeHistory for head-settlement checks,
    // NOT as the regular monthly tuition receipt in studentHistoryByMonth / feeMap.
    const isAdmissionReceipt = (f: MonthlyFee) =>
      f?.feeType === "admission" ||
      f?.receiptCategory === "admission" ||
      f?.feeType === "store_fee_sync" ||
      f?.receiptCategory === "store_fee_sync";

    const studentHistoryByMonth = new Map<string, Map<string, MonthlyFee>>();
    const studentLegacyMap = new Map<string, MonthlyFee[]>();
    history.forEach(h => {
      if (!h.studentId || h.cancelled || isAdmissionReceipt(h)) return;
      let monthMap = studentHistoryByMonth.get(h.studentId);
      if (!monthMap) {
        monthMap = new Map<string, MonthlyFee>();
        studentHistoryByMonth.set(h.studentId, monthMap);
      }
      if (h.month) {
        monthMap.set(h.month, h);
      }
    });

    const classLookupMap = new Map<string, SchoolClass>();
    schoolClasses.forEach(c => classLookupMap.set(c.id, c));

    // Create fee records for students without one (ignoring admission receipts)
    const feeMap = new Map(feeData.filter(f => !f.cancelled && !isAdmissionReceipt(f)).map(f => [f.studentId, f]));
    const allFees: MonthlyFee[] = sts.map(student => {
      const existing = feeMap.get(student.id);

      const targetClass = classLookupMap.get(student.classId || "") ||
        schoolClasses.find((c: SchoolClass) => isStudentInClass(student, c.id, c.name)) ||
        classLookupMap.get(classId || "") || rawClasses[0];
      const struct = targetClass?.feeStructure;
      const defaultTuition = Number(
        student.monthlyFee ||
          getMonthlyFeeFromStructure(struct, targetClass?.defaultFee ?? 2000, student.section)
      );
      const studentBusRate = student.usesBus ? Number(student.busFee !== undefined ? student.busFee : (struct?.busFee !== undefined ? struct.busFee : 1000)) : 0;
      const monthlyBaseRate = defaultTuition + studentBusRate;

      // ── SESSION-WIDE AUTOMATIC ARREARS ACCUMULATION ──
      // Follow active session's configured startDate / endDate dynamically (e.g. Feb->Jan or Apr->Mar)
      const resolvedSess = activeSessionObj || resolveActiveSchoolSession(schoolId, sessionId);
      let sessionStartYear = inferSessionStartYear(resolvedSess);
      if (!resolvedSess?.startDate) {
        if (sessionId) {
          const ym = sessionId.match(/(20\d{2})/);
          if (ym) sessionStartYear = parseInt(ym[1], 10);
        } else if (month) {
          const ym = month.match(/(20\d{2})/);
          if (ym) sessionStartYear = parseInt(ym[1], 10);
        }
      }
      const sessionMonthCodes = getSessionMonthCodes(
        resolvedSess?.startDate
          ? resolvedSess
          : ({
              id: sessionId || "session",
              schoolId,
              name: `${sessionStartYear}-${String((sessionStartYear + 1) % 100).padStart(2, "0")}`,
              startDate: `${sessionStartYear}-04-01`,
              endDate: `${sessionStartYear + 1}-03-31`,
              active: true,
            } as SchoolSession)
      );
      let studentStartMonth = sessionMonthCodes[0]?.code || `${sessionStartYear}-04`;
      if (resolvedBilling.monthlyFeeStartMonth && resolvedBilling.monthlyFeeStartMonth > studentStartMonth) {
        studentStartMonth = resolvedBilling.monthlyFeeStartMonth;
      }
      if (student.joinDate && student.joinDate.length >= 7) {
        const jm = student.joinDate.slice(0, 7);
        if (jm > studentStartMonth && jm <= month) {
          studentStartMonth = jm;
        }
      }

      // Generate all prior session months before the currently viewed month
      const priorSessionMonths: string[] = [];
      let [curY, curM] = studentStartMonth.split("-").map(Number);
      const [targetY, targetM] = month.split("-").map(Number);
      while (curY < targetY || (curY === targetY && curM < targetM)) {
        priorSessionMonths.push(`${curY}-${String(curM).padStart(2, "0")}`);
        curM++;
        if (curM > 12) {
          curM = 1;
          curY++;
        }
        if (priorSessionMonths.length > 24) break;
      }

      // Check each prior month in running session using O(1) map
      let calculatedArrears = 0;
      const unpaidMonthsSet = new Set<string>();
      const studentMonthMap = studentHistoryByMonth.get(student.id);

      priorSessionMonths.forEach(pMonth => {
        const histFee = studentMonthMap?.get(pMonth);
        if (histFee) {
          if (histFee.paid && (!histFee.balanceDue || histFee.balanceDue === 0)) {
            // Paid, no arrears
          } else if (histFee.balanceDue !== undefined && histFee.balanceDue > 0) {
            calculatedArrears += Number(histFee.balanceDue);
            unpaidMonthsSet.add(pMonth);
          } else if (!histFee.paid) {
            const due = Number(histFee.balanceDue ?? histFee.monthlyAmount ?? histFee.amount ?? monthlyBaseRate);
            calculatedArrears += due;
            unpaidMonthsSet.add(pMonth);
          }
        } else {
          // If student already paid this exact admission month's optional tuition at admission, do not count as unpaid arrears!
          const paidAtAdmissionMonth =
            student.advanceMonthlyFeePaid === true &&
            student.advanceMonthlyFeeMonth === pMonth;
          const priorTermRes = resolveScheduledFeesForStudentMonth({
            student,
            month: pMonth,
            classObj: targetClass,
            campaigns: activeCampaigns,
            feeHistory: history,
            excludeAdmissionKitFromMonthly: true,
          });
          // Unpaid demand arrears stay at 100% full fee (only 100% Free Education students are ₹0)
          const basePriorDue = paidAtAdmissionMonth
            ? 0
            : (isFullFreeSiblingStudent(student) ? 0 : monthlyBaseRate);
          const extraPriorDue = priorTermRes.totalExtraHeadsAmount;
          if (basePriorDue + extraPriorDue > 0) {
            calculatedArrears += basePriorDue + extraPriorDue;
            unpaidMonthsSet.add(pMonth);
          }
        }
      });

      // Also include any legacy unpaid fees strictly prior to both studentStartMonth and current viewing month
      if (studentMonthMap) {
        studentMonthMap.forEach((lf, mKey) => {
          if (mKey < studentStartMonth && mKey < month && !unpaidMonthsSet.has(mKey) && getUnpaidDue(lf) > 0) {
            calculatedArrears += getUnpaidDue(lf);
            unpaidMonthsSet.add(lf.month);
          }
        });
      }

      // Carry forward unpaid Previous Session Back-Due & Deferred Optional 1st-Month Tuition
      // (Unpaid Admission & Kit balances remain strictly in the Admission Kit Desk, never mixed into Monthly Tuition!)
      const prevSessionDue = Math.max(0, Number(student.previousSessionDue || 0));
      if (prevSessionDue > 0) {
        calculatedArrears += prevSessionDue;
        unpaidMonthsSet.add("0000-BACK-DUE");
      }
      // If optional 1st month tuition was skipped at admission and its month isn't already the current billed month or already counted in unpaidMonthsSet, carry it forward once!
      const deferredAdmTuition =
        student.advanceMonthlyFeePaid === false
          ? Math.max(0, Number(student.advanceMonthlyFeeDue || 0))
          : 0;
      const deferredAdmMonth = student.advanceMonthlyFeeMonth || "";
      if (
        deferredAdmTuition > 0 &&
        (!deferredAdmMonth || deferredAdmMonth < month) &&
        (!deferredAdmMonth || !unpaidMonthsSet.has(deferredAdmMonth))
      ) {
        calculatedArrears += deferredAdmTuition;
        unpaidMonthsSet.add("0002-DEFERRED-TUITION");
      }

      const arrearsAmount = calculatedArrears;
      const arrearsMonths = Array.from(unpaidMonthsSet).sort();

      const suppressPreBillingCharge = Boolean(
        isPreBillingMonth && (!existing || (!existing.paid && Number(existing.paidAmount || 0) === 0))
      );
      const monthlyAmount = suppressPreBillingCharge
        ? 0
        : Number(existing?.monthlyAmount ?? defaultTuition);

      // By default: Admission Fee, Caution Money, Annual Charges are FALSE (disabled)
      // Bus Fee: automatically TRUE if student avails bus (student.usesBus) or previously enabled
      const includeAdmissionFee = suppressPreBillingCharge ? false : Boolean(existing?.includeAdmissionFee ?? false);
      const includeCautionMoney = suppressPreBillingCharge ? false : Boolean(existing?.includeCautionMoney ?? false);
      const includeAnnualCharges = suppressPreBillingCharge ? false : Boolean(existing?.includeAnnualCharges ?? false);
      const includeBusFee = suppressPreBillingCharge ? false : Boolean(existing?.includeBusFee ?? student.usesBus ?? false);

      const admFee = includeAdmissionFee ? Number(struct?.admissionFee ?? 65000) : 0;
      const cauFee = includeCautionMoney ? Number(struct?.cautionMoney ?? 60000) : 0;
      const annFee = includeAnnualCharges ? Number(struct?.annualCharges ?? 23320) : 0;
      const busRate = suppressPreBillingCharge
        ? 0
        : Number(student.busFee !== undefined ? student.busFee : (existing?.busFeeAmount !== undefined ? existing.busFeeAmount : (struct?.busFee !== undefined ? struct.busFee : 1000)));
      const busFee = includeBusFee ? busRate : 0;
      const isFullFreeStudent = isFullFreeSiblingStudent(student);
      const isExistingPaidClean = Boolean(existing?.paid && (!existing.balanceDue || existing.balanceDue === 0));
      const isExistingUnpaidPure = Boolean(!existing?.paid && Number(existing?.paidAmount || 0) === 0);
      // Demand slips & unpaid months ALWAYS carry 100% full fee (discount applies only on actual collection within cutoff)
      const concession = suppressPreBillingCharge
        ? 0
        : isFullFreeStudent
        ? monthlyAmount
        : isExistingUnpaidPure
        ? 0
        : Number(existing?.concession ?? 0);
      const termResolution = !isExistingPaidClean && !suppressPreBillingCharge
        ? resolveScheduledFeesForStudentMonth({
            student,
            month,
            classObj: targetClass,
            campaigns: activeCampaigns,
            feeHistory: history,
            excludeAdmissionKitFromMonthly: true,
          })
        : null;
      const appliedTermFees: AppliedTermFeeItem[] = suppressPreBillingCharge
        ? []
        : isExistingPaidClean
        ? (existing?.appliedTermFees || [])
        : (termResolution?.items || []);
      const termCampaignAmount = suppressPreBillingCharge
        ? 0
        : isExistingPaidClean
        ? Number(existing?.termCampaignAmount || 0)
        : Number(termResolution?.totalTermCampaignAmount || 0);
      const deferredAdmissionHeadsAmount = 0;
      const termExtraTotal = termCampaignAmount;

      const currentMonthHeadsTotal = suppressPreBillingCharge
        ? 0
        : Math.max(0, monthlyAmount + admFee + cauFee + annFee + busFee + termExtraTotal - concession);

      const paidTuitionAtAdmThisMonth = Boolean(
        !existing &&
        student.advanceMonthlyFeePaid === true &&
        student.advanceMonthlyFeeMonth === month
      );
      const admPrepaidTuitionCredit = paidTuitionAtAdmThisMonth
        ? Math.max(0, monthlyAmount + busFee - concession)
        : 0;

      const hasPersistentCarryDue =
        prevSessionDue > 0 ||
        unpaidMonthsSet.has("0002-DEFERRED-TUITION");
      const totalAmount = existing?.paid && (!existing.balanceDue || existing.balanceDue === 0) && !hasPersistentCarryDue
        ? Number(existing.amount ?? currentMonthHeadsTotal)
        : currentMonthHeadsTotal + arrearsAmount;

      const isPaid =
        (Boolean(existing?.paid) || (paidTuitionAtAdmThisMonth && termExtraTotal === 0)) &&
        !hasPersistentCarryDue;
      // Normalize legacy FIFO records where full lump-sum payment was saved onto an unpaid/partial current month
      const hasFifoSplitChildren = Boolean(
        existing?.receiptNo &&
        !String(existing.receiptNo).startsWith("FIFO-") &&
        history.some(h => h.studentId === student.id && h.month !== month && String(h.receiptNo || "").endsWith(String(existing.receiptNo)))
      );
      const rawExistingPaid = existing?.paidAmount !== undefined
        ? Number(existing.paidAmount)
        : (paidTuitionAtAdmThisMonth ? admPrepaidTuitionCredit : (isPaid ? totalAmount : 0));
      const paidAmount = hasFifoSplitChildren && !isPaid && rawExistingPaid > currentMonthHeadsTotal
        ? Math.max(0, currentMonthHeadsTotal - Number(existing?.balanceDue ?? currentMonthHeadsTotal))
        : rawExistingPaid;

      const prevExistingTermExtra =
        Number(existing?.termCampaignAmount || 0) +
        Number(existing?.deferredAdmissionHeadsAmount || 0);
      const baseBalanceDue = isExistingUnpaidPure
        ? currentMonthHeadsTotal
        : existing?.balanceDue !== undefined
        ? Number(existing.balanceDue) + Math.max(0, termExtraTotal - prevExistingTermExtra)
        : (isPaid ? 0 : Math.max(0, currentMonthHeadsTotal - paidAmount));
      const balanceDue = isExistingPaidClean
        ? Number(existing?.balanceDue || 0)
        : Math.min(currentMonthHeadsTotal, Math.max(0, baseBalanceDue));

      const lastReceiptPaidAmount = (existing as any)?.lastReceiptPaidAmount ?? (hasFifoSplitChildren ? rawExistingPaid : undefined);

      const effectiveArrears = isPaid && balanceDue === 0 && !hasPersistentCarryDue ? Number(existing?.arrearsAmount || 0) : arrearsAmount;
      const effectiveArrearsMonths = isPaid && balanceDue === 0 && !hasPersistentCarryDue
        ? (existing?.arrearsMonths || []).filter((m) => m !== month)
        : arrearsMonths;
      const histSummary = computeStudentFeeHistorySummary({
        studentId: student.id,
        schoolId,
        currentMonth: month,
        currentFee: {
          ...(existing || {}),
          studentId: student.id,
          month,
          paid: isPaid && balanceDue === 0,
          paidAmount,
          balanceDue,
          lastReceiptPaidAmount,
          arrearsAmount: effectiveArrears,
          arrearsMonths: effectiveArrearsMonths,
        },
        feeHistory: history,
      });

      const advMeta = resolveAdvanceMetadataForFee({
        currentFee: {
          ...(existing || {}),
          studentId: student.id,
          month,
          paid: isPaid && balanceDue === 0,
          paidAmount,
          balanceDue,
          arrearsAmount: effectiveArrears,
          arrearsMonths: effectiveArrearsMonths,
        },
        feeHistory: history,
      });

      return {
        ...(existing || {}),
        lastReceiptPaidAmount,
        lastPaidAmount: histSummary.lastPaidAmount,
        lastPaidDate: histSummary.lastPaidDate,
        lastDueAmount: histSummary.lastDueAmount,
        lastDueDate: histSummary.lastDueDate,
        ...advMeta,
        schoolId,
        sessionId: student.sessionId || sessionId,
        studentId: student.id,
        studentName: student.name,
        rollNo: student.rollNo,
        classId: student.classId,
        month,
        monthlyAmount,
        includeAdmissionFee,
        includeCautionMoney,
        includeAnnualCharges,
        includeBusFee,
        busFeeAmount: busFee,
        busRoute: student.busRoute || existing?.busRoute || "Route 1",
        arrearsAmount: effectiveArrears,
        arrearsMonths: effectiveArrearsMonths,
        amount: totalAmount,
        paid: isPaid && balanceDue === 0,
        paidAmount,
        balanceDue,
        concession,
        appliedTermFees,
        termCampaignAmount,
        deferredAdmissionHeadsAmount,
      } as MonthlyFee;
    });
    const uniqueFeesMap = new Map<string, MonthlyFee>();
    allFees.forEach(feeItem => {
      if (feeItem?.studentId) uniqueFeesMap.set(feeItem.studentId, feeItem);
    });
    const dedupedAllFees = Array.from(uniqueFeesMap.values());
    setFees(dedupedAllFees);
    setLoading(false);
    if (!isSilent) {
      setSelectedReceiptIds([]);
      setSelectedDueSlipIds([]);
    }
    const currentMonth = currentMonthStr();
    if (month <= currentMonth && !isPreBillingMonth) {
      const newBills = dedupedAllFees.filter(fee => {
        if (fee.paid) return false;
        const stored = feeMap.get(fee.studentId);
        if (!stored) return true;
        if (month !== currentMonth) return false;

        const storedMonths = [...(stored.arrearsMonths || [])].sort();
        const calculatedMonths = [...(fee.arrearsMonths || [])].sort();
        return (
          Number(stored.amount || 0) !== Number(fee.amount || 0) ||
          Number(stored.monthlyAmount ?? 0) !== Number(fee.monthlyAmount ?? 0) ||
          Number(stored.arrearsAmount ?? 0) !== Number(fee.arrearsAmount ?? 0) ||
          Number(stored.balanceDue ?? 0) !== Number(fee.balanceDue ?? 0) ||
          Number(stored.termCampaignAmount ?? 0) !== Number(fee.termCampaignAmount ?? 0) ||
          Number(stored.deferredAdmissionHeadsAmount ?? 0) !== Number(fee.deferredAdmissionHeadsAmount ?? 0) ||
          Boolean(stored.includeAdmissionFee) !== Boolean(fee.includeAdmissionFee) ||
          JSON.stringify(storedMonths) !== JSON.stringify(calculatedMonths)
        );
      });
      if (newBills.length > 0) {
        Promise.all(newBills.map(fee => saveFee(fee))).catch((error) => {
          console.error("Could not persist monthly fee dues:", error);
          setFeeError("Monthly dues were calculated, but could not be saved. Please retry before moving to another month.");
        });
      }
    }
  };

  useEffect(() => { loadData(); }, [month, classId, className, sessionId, schoolId]);

  const setFeeStatus = async (fee: MonthlyFee, paid: boolean) => {
    setSaving(fee.studentId);
    setFeeError(null);

    const total = Number(fee.amount || fee.monthlyAmount || 0);
    const paidAmount = paid ? total : 0;
    const balanceDue = paid ? 0 : total;
    const receiptNo = paid ? (fee.receiptNo || `RCP-${Date.now()}`) : undefined;
    const paidDate = paid ? new Date().toISOString() : undefined;
    const paidBy = paid ? adminId : undefined;

    const collectorInfo = paid ? resolveActiveCollector() : undefined;
    const updatedFee: MonthlyFee = {
      ...fee,
      month,
      paid,
      paidAmount,
      balanceDue,
      receiptNo,
      paidDate,
      paidBy,
      collectedBy: paid ? collectorInfo?.collectedBy : undefined,
      collectedByRole: paid ? collectorInfo?.collectedByRole : undefined,
      collectedByName: paid ? collectorInfo?.collectedByName : undefined,
      collectorSignatureUrl: paid ? collectorInfo?.collectorSignatureUrl : undefined,
      lastReceiptPaidAmount: paid ? total : undefined,
      payModeInfo: paid ? fee.payModeInfo : undefined,
      note: paid ? "Full Paid" : "Unpaid Due",
      items: paid ? fee.items : [],
    };

    setFees(prev =>
      prev.map(f => f.studentId === fee.studentId ? updatedFee : f)
    );

    try {
      if (paid) {
        await saveFee(updatedFee);
        await markFeePaid(schoolId, fee.studentId, month, adminId, collectorInfo);
        const targetStudent = students.find((s) => s.id === fee.studentId);
        const targetClassObj = rawClasses.find((c) => c.id === fee.classId);
        if (targetStudent && Array.isArray(fee.appliedTermFees) && fee.appliedTermFees.length > 0) {
          const settlePatch = mergeSettlementAfterPayment({
            student: targetStudent,
            appliedItems: fee.appliedTermFees,
            isMonthFullyPaid: true,
            month,
            classObj: targetClassObj,
            paidDate,
            receiptNo,
          });
          if (Object.keys(settlePatch).length > 0) {
            await updateStudent(schoolId, targetStudent.id, settlePatch).catch(() => {});
          }
        }
        void autoSettleFeeCallFollowUp(schoolId, fee.studentId, {
          receiptNo,
          amountPaid: total,
          remainingDue: 0,
          actorName: collectorInfo?.collectedByName || actorName,
          studentName: targetStudent?.name || fee.studentName,
          fatherName: targetStudent?.fatherName,
          classId: fee.classId,
          className: classNames[fee.classId] || targetStudent?.className || "",
          rollNo: targetStudent?.rollNo || fee.rollNo,
          phone: targetStudent?.phone || targetStudent?.whatsappNo || "",
        });
      } else {
        await saveFee(updatedFee);
        void autoSettleFeeCallFollowUp(schoolId, fee.studentId, {
          remainingDue: total,
        });
      }
      await loadData(true);
    } catch (error) {
      console.error(`Could not mark fee ${paid ? "paid" : "unpaid"}:`, error);
      setFeeError(`Could not mark ${fee.studentName}'s fee ${paid ? "paid" : "unpaid"}. Please retry.`);
      await loadData(true);
    } finally {
      setSaving(null);
    }
  };

  const handleToggleStudentBus = async (studentId: string) => {
    const student = students.find(s => s.id === studentId);
    if (!student) return;
    const newBusState = !student.usesBus;
    setSaving(studentId);
    try {
      await updateStudent(schoolId, studentId, { usesBus: newBusState });
      const targetClass = rawClasses.find(c => c.id === student.classId);
      const struct = targetClass?.feeStructure;
      const busRate = Number(student.busFee || struct?.busFee || 1000);
      const fee = fees.find(f => f.studentId === studentId);
      if (fee) {
        const updatedFee: MonthlyFee = {
          ...fee,
          includeBusFee: newBusState,
          busFeeAmount: newBusState ? busRate : 0,
          busRoute: student.busRoute || "Route 1",
        };
        await saveFee(updatedFee);
      }
      await loadData(true);
    } catch (err) {
      console.error("Error toggling bus service:", err);
    } finally {
      setSaving(null);
    }
  };

  const handleOpenPaymentModal = (fee: MonthlyFee, options?: { startFamilyMode?: boolean; selectedSiblingIds?: string[]; studentOverride?: SchoolStudent }) => {
    const targetClass = rawClasses.find(c => c.id === fee.classId);
    const struct = targetClass?.feeStructure;
    const student = students.find(s => s.id === fee.studentId) || options?.studentOverride;

    // Initialize sibling family selection state
    setFamilyDisabledDiscountIds([]);
    const { families: sibGroups } = groupAllSchoolSiblings(students);
    const matchedFam = sibGroups.find((g) => g.students.some((m) => m.id === fee.studentId));
    if (matchedFam && matchedFam.students.length > 1) {
      const ordered = [
        fee.studentId,
        ...matchedFam.students.map((m) => m.id).filter((id) => id !== fee.studentId),
      ];
      setFamilyOrderIds(ordered);
      if (options?.selectedSiblingIds && options.selectedSiblingIds.length > 0) {
        setFamilySelectedIds(ordered.filter((id) => options.selectedSiblingIds!.includes(id)));
      } else {
        const unpaidIds = ordered.filter((id) => {
          const mf = fees.find((x) => x.studentId === id);
          if (!mf) return true;
          return !mf.paid || Number(mf.balanceDue || 0) > 0;
        });
        setFamilySelectedIds(unpaidIds.length > 0 ? unpaidIds : ordered);
      }
      setFamilyModeEnabled(Boolean(options?.startFamilyMode));
    } else {
      setFamilyOrderIds([fee.studentId]);
      setFamilySelectedIds([fee.studentId]);
      setFamilyModeEnabled(false);
    }

    setCollectingFee(fee);
    setCustomIncludeAdmissionFee(Boolean(fee.includeAdmissionFee ?? false));
    setCustomIncludeCautionMoney(Boolean(fee.includeCautionMoney ?? false));
    setCustomIncludeAnnualCharges(Boolean(fee.includeAnnualCharges ?? false));
    setCustomIncludeBusFee(Boolean(fee.includeBusFee ?? student?.usesBus ?? false));
    const initialBusFee = fee.busFeeAmount !== undefined && fee.busFeeAmount > 0
      ? fee.busFeeAmount
      : (student?.busFee !== undefined && student.busFee > 0
        ? student.busFee
        : (struct?.busFee !== undefined ? struct.busFee : 1000));
    setCustomBusFeeAmount(String(initialBusFee));
    const baseMonthly = Number(
      fee.monthlyAmount ??
        getMonthlyFeeFromStructure(struct, targetClass?.defaultFee ?? 2000, student?.section)
    );
    setCustomMonthlyAmount(String(baseMonthly));

    const isAdmRecord =
      fee.feeType === "admission" ||
      fee.receiptCategory === "admission" ||
      String(fee.receiptNo || "").toUpperCase().startsWith("ADM-");
    const todayDateStr = fee.paidDate ? fee.paidDate.slice(0, 10) : new Date().toISOString().slice(0, 10);
    setCustomPaymentDate(todayDateStr);

    // Parse day cleanly without timezone shifts (e.g. 2026-11-09 -> 9)
    // Sibling discounted accounts: STRICTLY valid up to 5th of month (no fallback after 5th).
    // Regular students: configurable early-bird slabs (default 10th = 5% OFF).
    const dayParts = todayDateStr.split("-");
    const paymentDay = dayParts.length >= 3 ? parseInt(dayParts[2], 10) : new Date().getDate();
    const isFullFree = isFullFreeSiblingStudent(student);
    const isPaidSib = hasPaidSiblingConcession(student);
    const sibDayDisc = isAdmRecord ? 0 : computeSiblingDiscountForDay(student, baseMonthly, paymentDay);
    const slabMatch = (isAdmRecord || isFullFree || isPaidSib)
      ? { matchedSlab: null, discountAmount: 0, label: "" }
      : resolveSlabForDay(feeDiscountSlabs, paymentDay, baseMonthly);
    const earlyDisc = (isAdmRecord || isFullFree || isPaidSib)
      ? 0
      : (fee.paid ? Number(fee.earlyDiscount || 0) : slabMatch.discountAmount);
    const permanentDisc = isAdmRecord
      ? 0
      : isFullFree
      ? baseMonthly
      : isPaidSib
      ? sibDayDisc
      : 0;
    const baseConcession = fee.paid ? Number(fee.concession ?? permanentDisc) : permanentDisc;
    const effectiveConcession = fee.paid
      ? Math.max(baseConcession, Number(fee.earlyDiscount || 0) + permanentDisc)
      : (earlyDisc > 0 ? earlyDisc : baseConcession);
    setCustomConcession(effectiveConcession > 0 ? String(effectiveConcession) : "");
    setPrincipalApprovalConfirmed(false);
    setPrincipalApproverName("");
    setDiscountReasonNote("");

    // Auto calculate net payable: Old Arrears (no discount) + Discounted Current Tuition + Term/Deferred Heads
    const arrears = Number(fee.arrearsAmount || 0);
    const termExtra = Number(fee.termCampaignAmount || 0) + Number(fee.deferredAdmissionHeadsAmount || 0);
    const autoNetPayable = arrears + Math.max(0, baseMonthly + termExtra - effectiveConcession);

    // If launched directly in Family Mode, prefill with combined unpaid due of selected siblings
    let finalInitialPaid = fee.paid && Number(fee.paidAmount || 0) > 0
      ? String(fee.paidAmount)
      : String(autoNetPayable);
    if (options?.startFamilyMode && matchedFam && matchedFam.students.length > 1) {
      const targetIds = options.selectedSiblingIds?.length
        ? options.selectedSiblingIds
        : matchedFam.students.map((m) => m.id);
      const sumFamily = matchedFam.students
        .filter((m) => targetIds.includes(m.id))
        .reduce((sum, m) => {
          const mf = fees.find((x) => x.studentId === m.id);
          if (!mf) return sum;
          if (mf.paid && (!mf.balanceDue || mf.balanceDue <= 0)) return sum;
          const mfDue = Math.max(0, Number(mf.balanceDue ?? mf.amount ?? 0) + Number(mf.arrearsAmount || 0));
          const clsSib = rawClasses.find((c) => c.id === m.classId);
          const baseMSib = Number(mf.monthlyAmount ?? clsSib?.feeStructure?.tuitionFee ?? clsSib?.defaultFee ?? 2000);
          const sibDayD = (!mf.paid && Number(mf.paidAmount || 0) === 0 && hasPaidSiblingConcession(m))
            ? computeSiblingDiscountForDay(m, baseMSib, paymentDay)
            : 0;
          return sum + Math.max(0, mfDue - sibDayD);
        }, 0);
      if (sumFamily > 0) finalInitialPaid = String(sumFamily);
    }
    setCustomPaidAmount(finalInitialPaid);

    setCustomPayMode(fee.payModeInfo?.payMode || "Cash");
    setCustomBankName(fee.payModeInfo?.bank || "");
    setCustomChequeNo(fee.payModeInfo?.number || "");
    setCollectorRole(fee.collectedByRole === "manager" ? "manager" : "accountant");
    setCollectorCustomName(fee.collectedByName || "");
  };

  const buildAdmissionItemsForStudent = (targetStudent: SchoolStudent | null) => {
    if (!targetStudent) return [];
    const cls = rawClasses.find(c => c.id === targetStudent.classId);
    const fs = cls?.feeStructure;
    const items: { id: string; description: string; due: number }[] = [];
    if (fs?.feeGroups && Array.isArray(fs.feeGroups) && fs.feeGroups.length > 0) {
      fs.feeGroups.forEach((grp) => {
        if (grp.enabled === false) return;
        if (!matchesStudentSection(grp.targetSection, targetStudent.section)) return;
        const { summary: grpSummary, itemsWithNet } = getGroupNetItems(grp);
        const offSuffix =
          grpSummary.discount > 0
            ? `${grp.discountLabel ? `${grp.discountLabel} • ` : ""}${grpSummary.badgeText}`
            : "";
        itemsWithNet.forEach(({ item: it, netAmount, itemDiscount }) => {
          if (it.enabled === false) return;
          if (!matchesStudentSection(it.targetSection, targetStudent.section)) return;
          const isBus = Boolean(it.isUserOptional || it.legacyKey === "busFee");
          if (isBus) {
            if (targetStudent.usesBus) {
              const bAmt = Number(targetStudent.busFee || netAmount || 0);
              if (bAmt > 0) {
                items.push({
                  id: `adm_bus_${it.id}`,
                  description: `${it.name} (${targetStudent.busRoute || "Bus"}${itemDiscount > 0 ? ` • ${grpSummary.badgeText}` : ""})`,
                  due: bAmt,
                });
              }
            }
            return;
          }
          if (netAmount > 0 || (Number(it.amount || 0) > 0 && itemDiscount > 0)) {
            const grpName = grp.title ? grp.title.split("(")[0].trim() : "";
            const metaText = [grpName, itemDiscount > 0 ? offSuffix : ""].filter(Boolean).join(" • ");
            items.push({
              id: `adm_fg_${it.id}`,
              description: metaText ? `${it.name} — ${metaText}` : it.name,
              due: netAmount,
            });
          }
        });
      });
      if (items.length > 0) return items;
    }
    if (fs) {
      if (Number(fs.admissionFee) > 0) items.push({ id: "adm_1", description: "Admission Fee (प्रवेश शुल्क)", due: Number(fs.admissionFee) });
      if (Number(fs.cautionMoney) > 0) items.push({ id: "adm_2", description: "Registration / Form Fee", due: Number(fs.cautionMoney) });
      if (Number(fs.annualCharges) > 0) items.push({ id: "adm_3", description: "Annual / Development Fund", due: Number(fs.annualCharges) });
      if (Number(fs.tuitionFee) > 0) items.push({ id: "adm_4", description: "1st Month Tuition Fee", due: Number(fs.tuitionFee) });
      if (Array.isArray(fs.customHeads)) {
        fs.customHeads.forEach((h, i) => {
          if (h.enabled !== false && Number(h.amount) > 0) items.push({ id: `adm_c_${i}`, description: h.name, due: Number(h.amount) });
        });
      }
      if (targetStudent.usesBus && Number(fs.busFee || targetStudent.busFee || 0) > 0) {
        items.push({ id: "adm_bus", description: `Transport / Bus Fee (${targetStudent.busRoute || "Bus"})`, due: Number(targetStudent.busFee || fs.busFee) });
      }
    }
    if (items.length === 0) {
      const defTuition = Number(cls?.defaultFee || targetStudent.monthlyFee || 0);
      items.push(
        { id: "adm_1", description: "Admission Fee (नामांकन / प्रवेश शुल्क)", due: 1500 },
        { id: "adm_2", description: "Registration & Form Fee (पंजीकरण शुल्क)", due: 250 },
        { id: "adm_3", description: "Annual / Development Fund (वार्षिक विकास कोष)", due: 800 },
        { id: "adm_4", description: "Student Kit, ID Card & Diary (किट व डायरी)", due: 350 }
      );
      if (defTuition > 0) items.push({ id: "adm_tui", description: "1st Month Tuition Fee (प्रथम माह शुल्क)", due: defTuition });
      if (targetStudent.usesBus && Number(targetStudent.busFee || 0) > 0) {
        items.push({ id: "adm_bus", description: `Transport / Bus Fee (${targetStudent.busRoute || "Bus"})`, due: Number(targetStudent.busFee) });
      }
    }
    return items;
  };

  const openAdmissionModalForStudent = (targetStudent?: SchoolStudent | null) => {
    const s = targetStudent || students[0] || null;
    setAdmSelectedStudentId(s ? s.id : "");
    const items = buildAdmissionItemsForStudent(s);
    setAdmFeeItems(items);
    setAdmConcession(0);
    setPrincipalApprovalConfirmed(false);
    setPrincipalApproverName("");
    setDiscountReasonNote("");
    const gross = items.reduce((sum, it) => sum + (Number(it.due) || 0), 0);
    setAdmPaidAmount(String(gross));
    setAdmPaidManual(false);
    setAdmPayMode("Cash");
    setAdmPayRef("");
    setAdmPaymentDate(new Date().toISOString().slice(0, 10));
    setShowAdmissionModal(true);
  };

  const openStudentAdmissionStudio = (
    targetStudent?: Partial<SchoolStudent> | null,
    fallbackFee?: MonthlyFee | null,
    studioMode: AdmissionPrintMode = "form_only"
  ) => {
    const stId = targetStudent?.id || fallbackFee?.studentId;
    const resolvedStudent =
      (stId ? students.find((s) => s.id === stId) : null) ||
      (targetStudent as SchoolStudent) ||
      (fallbackFee
        ? ({
            id: fallbackFee.studentId,
            schoolId,
            sessionId: sessionId || "2026-27",
            classId: fallbackFee.classId,
            name: fallbackFee.studentName || "Student",
            rollNo: fallbackFee.rollNo || "1",
            monthlyFee: fallbackFee.monthlyAmount || fallbackFee.amount || 0,
            active: true,
            createdAt: new Date().toISOString(),
          } as SchoolStudent)
        : students[0] || null);

    if (!resolvedStudent) {
      setFeeError("कृपया पहले एक छात्र चुनें!");
      return;
    }

    const localFees = getLocalFees(schoolId);
    const allSources = [...feeHistory, ...fees, ...localFees];
    const matchedAdmFee =
      allSources.find(
        (f) =>
          (f.feeType === "admission" || f.receiptCategory === "admission") &&
          ((resolvedStudent.admissionReceiptNo && f.receiptNo === resolvedStudent.admissionReceiptNo) ||
            f.studentId === resolvedStudent.id)
      ) ||
      (fallbackFee && (fallbackFee.feeType === "admission" || fallbackFee.receiptCategory === "admission")
        ? fallbackFee
        : null);

    setAdmPrintStudio({
      open: true,
      student: resolvedStudent,
      fee: matchedAdmFee,
      mode: studioMode,
    });
  };

  const handleSelectAdmStudent = (sId: string) => {
    setAdmSelectedStudentId(sId);
    const s = students.find(item => item.id === sId) || null;
    const items = buildAdmissionItemsForStudent(s);
    setAdmFeeItems(items);
    setAdmConcession(0);
    setPrincipalApprovalConfirmed(false);
    setPrincipalApproverName("");
    setDiscountReasonNote("");
    const gross = items.reduce((sum, it) => sum + (Number(it.due) || 0), 0);
    setAdmPaidAmount(String(gross));
    setAdmPaidManual(false);
  };

  const admGross = admFeeItems.reduce((sum, it) => sum + (Number(it.due) || 0), 0);
  const effectiveAdmConcession = canGiveDiscount ? clampByRoleLimit(admGross, admConcession) : 0;
  const admNet = Math.max(0, admGross - effectiveAdmConcession);

  const handleSaveAdmissionFee = async (mode: AdmissionPrintMode = "receipt_only") => {
    const student = students.find(s => s.id === admSelectedStudentId);
    if (!student) {
      setFeeError("कृपया पहले एक छात्र चुनें!");
      return;
    }
    if (
      effectiveAdmConcession > 0 &&
      isAccountantRole &&
      (!principalApprovalConfirmed || principalApproverName.trim().length < 2 || discountReasonNote.trim().length < 3)
    ) {
      setFeeError("Accountant dwara Admission Discount dene ke liye Principal Approval & Reason darj karna anivarya hai!");
      return;
    }
    setFeeError(null);
    setAdmSaving(true);
    try {
      const onlAmt = Math.max(0, Number(admOnlinePaid) || 0);
      const offAmt = Math.max(0, Number(admOfflinePaid) || 0);
      const paidAmt = onlAmt + offAmt > 0 ? onlAmt + offAmt : Math.max(0, Number(admPaidAmount) || 0);
      const balanceAmt = Math.max(0, admNet - paidAmt);
      const receiptNo = `ADM-${Math.floor(10000 + Math.random() * 90000)}`;
      const paidIso = new Date().toISOString();

      const finalItems = admFeeItems
        .filter(it => it.description.trim() && Number(it.due) >= 0)
        .map((it, idx) => ({
          id: it.id,
          slNo: idx + 1,
          description: it.description.trim(),
          due: Number(it.due) || 0,
          con: idx === 0 ? Math.min(Number(it.due) || 0, effectiveAdmConcession) : 0,
          paid: Number(it.due) || 0,
        }));

      const splitAdmPayInfo = buildSplitPayModeInfo({
        onlineAmount: onlAmt,
        offlineAmount: offAmt > 0 || onlAmt > 0 ? offAmt : paidAmt,
        date: new Date(admPaymentDate || Date.now()).toLocaleDateString("en-IN"),
        number: admPayRef.trim() || "-",
        fallbackMode: admPayMode,
      });

      const admCollectorInfo = resolveActiveCollector();
      const admissionFeeRecord: MonthlyFee = {
        schoolId,
        sessionId: student.sessionId || sessionId || "2026-27",
        studentId: student.id,
        studentName: student.name,
        rollNo: student.rollNo,
        classId: student.classId,
        month: paidIso.slice(0, 7),
        amount: admNet,
        monthlyAmount: Number(student.monthlyFee) || 0,
        paid: paidAmt >= admNet && admNet > 0,
        paidDate: paidIso,
        paidBy: adminId,
        collectedBy: admCollectorInfo.collectedBy,
        collectedByRole: admCollectorInfo.collectedByRole,
        collectedByName: admCollectorInfo.collectedByName,
        collectorSignatureUrl: admCollectorInfo.collectorSignatureUrl,
        receiptNo,
        paidAmount: paidAmt,
        balanceDue: balanceAmt,
        concession: effectiveAdmConcession,
        note: effectiveAdmConcession > 0 ? "Admission Fee Concession • Waived (Not carried forward)" : undefined,
        feeType: "admission",
        receiptCategory: "admission",
        includeBusFee: Boolean(student.usesBus),
        busFeeAmount: student.usesBus ? Number(student.busFee) || 0 : 0,
        busRoute: student.busRoute,
        payModeInfo: splitAdmPayInfo,
        items: finalItems,
      };

      await saveFee(admissionFeeRecord);

      if (effectiveAdmConcession > 0) {
        const approverTag = principalApproverName.trim() ? `Approved by ${principalApproverName.trim()}` : userRole;
        const admDiscountNote = `${approverTag}${discountReasonNote.trim() ? ` (${discountReasonNote.trim()})` : ""} • Online ₹${splitAdmPayInfo.onlineAmount || 0} + Offline ₹${splitAdmPayInfo.offlineAmount || 0}`;
        recordDiscountEntry(schoolId, {
          studentId: student.id,
          studentName: student.name,
          className: classNames[student.classId] || student.className || "",
          section: student.section || "",
          rollNo: student.rollNo,
          category: "admission",
          whereLabel: "Admission Fee",
          grossAmount: admGross,
          discountAmount: effectiveAdmConcession,
          discountPct: admGross > 0 ? Math.round((effectiveAdmConcession / admGross) * 1000) / 10 : 5,
          givenByName: actorName,
          givenByRole: userRole,
          note: admDiscountNote,
        });
        void logAdminAction(
          "FEE_DISCOUNT_APPLIED",
          `Admission fee discount ₹${effectiveAdmConcession} for ${student.name} (${receiptNo}) • ${admDiscountNote}`,
          { id: adminId, name: actorName },
          { targetId: student.id, targetName: student.name }
        );
      }
      if (paidAmt > 0) {
        void logAdminAction(
          "FEE_PAYMENT_RECORDED",
          `Admission fee ₹${paidAmt} recorded (${receiptNo}) for ${student.name} • Balance ₹${balanceAmt}`,
          { id: adminId, name: actorName },
          { targetId: student.id, targetName: student.name }
        );
      }

      if (!student.admissionReceiptNo) {
        await updateStudent(schoolId, student.id, { admissionReceiptNo: receiptNo }).catch(() => {});
      }

      setShowAdmissionModal(false);
      loadData(true);

      setAdmPrintStudio({
        open: true,
        student,
        fee: admissionFeeRecord,
        mode,
      });
    } catch (err: any) {
      console.error("Admission fee error:", err);
      setFeeError("Admission fee save करने में समस्या आई: " + (err?.message || "कृपया दोबारा कोशिश करें।"));
    } finally {
      setAdmSaving(false);
    }
  };

  const handleConfirmPayment = async (openDpsReceipt: boolean, markUnpaidDirectly = false) => {
    if (!collectingFee) return;
    const fee = collectingFee;
    setSaving(fee.studentId);
    setFeeError(null);

    const targetClass = rawClasses.find(c => c.id === fee.classId);
    const struct = targetClass?.feeStructure;
    const student = students.find(s => s.id === fee.studentId);

    const isAdmRecord =
      fee.feeType === "admission" ||
      fee.receiptCategory === "admission" ||
      String(fee.receiptNo || "").toUpperCase().startsWith("ADM-");
    const monthlyAmount = customMonthlyAmount.trim() !== ""
      ? Math.max(0, Number(customMonthlyAmount) || 0)
      : Number(struct?.tuitionFee || 2000);
    const admAmount = customIncludeAdmissionFee ? Number(struct?.admissionFee ?? 65000) : 0;
    const cauAmount = customIncludeCautionMoney ? Number(struct?.cautionMoney ?? 60000) : 0;
    const annAmount = customIncludeAnnualCharges ? Number(struct?.annualCharges ?? 23320) : 0;
    const busRate = Number(customBusFeeAmount) || 0;
    const busAmount = customIncludeBusFee ? busRate : 0;
    const arrearsAmount = Number(fee.arrearsAmount || 0);

    // Calculate date-limited discount strictly on monthly tuition fee — NEVER on Admission Fee
    // Discounted Sibling Accounts follow strict 5-tarikh cutoff (no early-bird fallback after 5th).
    const dateStr = customPaymentDate || new Date().toISOString().slice(0, 10);
    const dayParts = dateStr.split("-");
    const paymentDay = dayParts.length >= 3 ? parseInt(dayParts[2], 10) : new Date().getDate();
    const isFullFreeStudent = isFullFreeSiblingStudent(student);
    const isPaidSibStudent = hasPaidSiblingConcession(student);
    const slabResolution = (isAdmRecord || isFullFreeStudent || isPaidSibStudent)
      ? { matchedSlab: null, discountAmount: 0, label: "" }
      : resolveSlabForDay(feeDiscountSlabs, paymentDay, monthlyAmount);
    const earlyDiscount = canGiveDiscount && !isAdmRecord && !isFullFreeStudent && !isPaidSibStudent
      ? slabResolution.discountAmount
      : 0;

    const termExtraItems = Array.isArray(fee.appliedTermFees) ? fee.appliedTermFees : [];
    const termExtraAmount =
      termExtraItems.reduce((sum, it) => sum + Number(it.amount || 0), 0) ||
      (Number(fee.termCampaignAmount || 0) + Number(fee.deferredAdmissionHeadsAmount || 0));

    const currentHeadsGross = monthlyAmount + admAmount + cauAmount + annAmount + busAmount + termExtraAmount;
    const rawManualConcession = canGiveDiscount ? Math.max(0, Number(customConcession) || 0) : 0;
    const manualConcession = clampByRoleLimit(currentHeadsGross, rawManualConcession);
    const totalConcession = Math.max(manualConcession, earlyDiscount);
    const hasManualOverrideDiscount = manualConcession > earlyDiscount;
    if (
      !markUnpaidDirectly &&
      hasManualOverrideDiscount &&
      isAccountantRole &&
      (!principalApprovalConfirmed || principalApproverName.trim().length < 2 || discountReasonNote.trim().length < 3)
    ) {
      setFeeError("Accountant dwara manual fee discount dene ke liye Principal Approval & Reason darj karna anivarya hai!");
      setSaving(null);
      return;
    }

    // Discount is permanently waived on current month heads and NEVER added to next month's due/arrears
    const currentMonthTuition = Math.max(0, monthlyAmount - earlyDiscount);
    const currentMonthHeadDue = Math.max(0, currentMonthTuition + admAmount + cauAmount + annAmount + busAmount + termExtraAmount - (manualConcession > earlyDiscount ? manualConcession - earlyDiscount : 0));
    const totalBill = currentMonthHeadDue + arrearsAmount;

    if (markUnpaidDirectly || customPaidAmount.trim() === "0") {
      // Clean reset to Unpaid: 0 paid, 100% full balance due (no discount pre-cut on demand slips)
      const resetTuitionDue = isFullFreeStudent ? 0 : currentHeadsGross;
      const resetFee: MonthlyFee = {
        ...fee,
        month: fee.month,
        monthlyAmount,
        includeAdmissionFee: customIncludeAdmissionFee,
        includeCautionMoney: customIncludeCautionMoney,
        includeAnnualCharges: customIncludeAnnualCharges,
        includeBusFee: customIncludeBusFee,
        busFeeAmount: busAmount,
        busRoute: student?.busRoute || fee.busRoute || "Route 1",
        appliedTermFees: fee.appliedTermFees || [],
        termCampaignAmount: Number(fee.termCampaignAmount || 0),
        deferredAdmissionHeadsAmount: Number(fee.deferredAdmissionHeadsAmount || 0),
        amount: resetTuitionDue + arrearsAmount,
        paid: false,
        paidAmount: 0,
        balanceDue: resetTuitionDue,
        arrearsAmount,
        arrearsMonths: fee.arrearsMonths || [],
        concession: isFullFreeStudent ? monthlyAmount : 0,
        earlyDiscount: 0,
        paidDate: undefined,
        paidBy: undefined,
        receiptNo: undefined,
        payModeInfo: undefined,
        lastReceiptPaidAmount: undefined,
        items: [],
        note: "Unpaid Due",
      };
      await saveFee(resetFee);
      setCollectingFee(null);
      await loadData(true);
      setSaving(null);
      return;
    }

    if (customPaidAmount.trim() === "") {
      setFeeError("कृपया जमा की गई राशि (₹) दर्ज करें! यदि छात्र ने कोई राशि नहीं दी है, तो 'Unpaid (₹0)' चुनें।");
      setSaving(null);
      return;
    }

    const splitOnline = Math.max(0, Number(customOnlinePaid) || 0);
    const splitOffline = Math.max(0, Number(customOfflinePaid) || 0);
    const combinedSplit = splitOnline + splitOffline;
    const effectivePaid = combinedSplit > 0 ? combinedSplit : Math.max(0, Number(customPaidAmount) || 0);
    const isPaid = effectivePaid >= totalBill && totalBill > 0;

    const receiptNo = fee.receiptNo || `DPS-RCP-${Math.floor(10000 + Math.random() * 90000)}`;
    const now = new Date();
    let paidDate: string;
    if (customPaymentDate) {
      const selected = new Date(customPaymentDate);
      if (selected.toDateString() === now.toDateString()) {
        paidDate = now.toISOString();
      } else {
        selected.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
        paidDate = selected.toISOString();
      }
    } else {
      paidDate = now.toISOString();
    }
    const payModeInfo = buildSplitPayModeInfo({
      onlineAmount: splitOnline,
      offlineAmount: splitOffline > 0 || splitOnline > 0 ? splitOffline : (customPayMode === "Cash" ? effectivePaid : 0),
      date: new Date(paidDate).toLocaleDateString("en-IN"),
      bank: customBankName,
      number: customChequeNo,
      fallbackMode: customPayMode,
    });

    const singleDiscTag = totalConcession > 0
      ? inferDiscountTag({
          id: "tmp",
          schoolId,
          studentId: fee.studentId,
          studentName: student?.name || fee.studentName || "Student",
          className: classNames[fee.classId] || student?.className || "",
          category: isPaidSibStudent ? "sibling" : isAdmRecord ? "admission" : "monthly_fee",
          whereLabel: "",
          grossAmount: currentHeadsGross,
          discountAmount: totalConcession,
          discountPct: 5,
          givenByName: actorName,
          givenByRole: userRole,
          createdAt: paidDate,
          paymentDay,
          graceOverride: Boolean(
            (isPaidSibStudent && paymentDay > SIBLING_CONCESSION_CUTOFF_DAY) ||
            (hasManualOverrideDiscount && !isPaidSibStudent && slabResolution.discountAmount === 0 && !isAdmRecord)
          ),
          note: discountReasonNote,
        })
      : undefined;

    const singleDiscountType: MonthlyFee["discountType"] =
      totalConcession <= 0
        ? "none"
        : singleDiscTag === "sibling_5th"
        ? "sibling_5th"
        : singleDiscTag === "early_10th"
        ? "early_10th"
        : "grace_approved";

    if (totalConcession > 0) {
      const approverTag = hasManualOverrideDiscount && principalApproverName.trim()
        ? `Approved by ${principalApproverName.trim()}`
        : userRole;
      const monthlyDiscNote = `${approverTag}${singleDiscTag === "grace_override" ? " [GRACE OVERRIDE]" : ""}${discountReasonNote.trim() ? ` (${discountReasonNote.trim()})` : ""} • Online ₹${payModeInfo.onlineAmount || 0} + Offline ₹${payModeInfo.offlineAmount || 0}`;
      recordDiscountEntry(schoolId, {
        studentId: fee.studentId,
        studentName: student?.name || fee.studentName || "Student",
        className: classNames[fee.classId] || student?.className || "",
        section: student?.section || "",
        rollNo: student?.rollNo || fee.rollNo,
        category: isPaidSibStudent ? "sibling" : "monthly_fee",
        whereLabel: `Monthly Fee (${formatMonthLabel(fee.month)})`,
        grossAmount: currentHeadsGross,
        discountAmount: totalConcession,
        discountPct: currentHeadsGross > 0 ? Math.round((totalConcession / currentHeadsGross) * 1000) / 10 : 5,
        givenByName: actorName,
        givenByRole: userRole,
        discountTag: singleDiscTag,
        paymentDay,
        month: fee.month,
        graceOverride: singleDiscTag === "grace_override",
        note: monthlyDiscNote,
      });
      void logAdminAction(
        "FEE_DISCOUNT_APPLIED",
        `Monthly fee discount ₹${totalConcession} [${DISCOUNT_TAG_LABELS[singleDiscTag || "manual"]}] (${formatMonthLabel(fee.month)}) for ${student?.name || fee.studentName || "Student"} • ${monthlyDiscNote}`,
        { id: adminId, name: actorName },
        { targetId: fee.studentId, targetName: student?.name || fee.studentName }
      );
    }

    // ── FIFO MULTI-MONTH ALLOCATION EXECUTION ──
    // Build complete chronological unpaid months array for this student
    const allMonthsSet = new Set<string>();
    if (fee.arrearsMonths && Array.isArray(fee.arrearsMonths)) {
      fee.arrearsMonths.forEach(m => allMonthsSet.add(m));
    }
    allMonthsSet.add(fee.month);
    const sortedMonths = Array.from(allMonthsSet).sort();

    const localFeeList = getLocalFees(schoolId);
    const dueItems: MonthDueItem[] = sortedMonths
      .map(m => {
        const isCur = m === fee.month;
        if (isCur) {
          return {
            month: m,
            label: formatMonthLabel(m),
            monthlyAmount,
            totalDue: currentMonthHeadDue,
            alreadyPaid: 0,
            totalBill: currentMonthHeadDue,
          };
        }
        if (m === "0000-BACK-DUE") {
          const backDueVal = Math.max(0, Number(student?.previousSessionDue || 0));
          return {
            month: m,
            label: formatMonthLabel(m),
            monthlyAmount: backDueVal,
            totalDue: backDueVal,
            alreadyPaid: 0,
            totalBill: backDueVal,
          };
        }
        if (m === "0002-DEFERRED-TUITION") {
          const defVal =
            student?.advanceMonthlyFeePaid === false
              ? Math.max(0, Number(student?.advanceMonthlyFeeDue || 0))
              : 0;
          return {
            month: m,
            label: "1st Month Tuition (Admission Optional)",
            monthlyAmount: defVal,
            totalDue: defVal,
            alreadyPaid: 0,
            totalBill: defVal,
          };
        }
        const hist = localFeeList.find(h => h.studentId === fee.studentId && h.month === m)
          || feeHistory.find(h => h.studentId === fee.studentId && h.month === m);
        const priorTermExtra = !hist
          ? resolveScheduledFeesForStudentMonth({
              student: student || ({ id: fee.studentId, classId: fee.classId } as SchoolStudent),
              month: m,
              classObj: targetClass,
              campaigns: termCampaigns,
              feeHistory,
              excludeAdmissionKitFromMonthly: true,
            }).totalExtraHeadsAmount
          : 0;
        const stdRate = monthlyAmount + busAmount + priorTermExtra;
        const alreadyPaid = Number(hist?.paidAmount || 0);
        const due = hist?.balanceDue !== undefined
          ? Number(hist.balanceDue)
          : (hist?.paid ? 0 : Number(hist?.amount || hist?.monthlyAmount || stdRate));

        return {
          month: m,
          label: formatMonthLabel(m),
          monthlyAmount: Number(hist?.monthlyAmount || stdRate),
          totalDue: due,
          alreadyPaid,
          totalBill: Number(hist?.amount || stdRate),
        };
      })
      .filter(item => item.totalDue > 0 || item.month === fee.month);

    // ── COMBINED SIBLING FAMILY SETTLEMENT PATH ──
    if (familyModeEnabled && modalFamilySettlement && modalFamilySiblingsInputs.length > 1) {
      const famReceiptNo = `FAM-RCP-${Math.floor(10000 + Math.random() * 90000)}`;
      const collectorInfoFam = effectivePaid > 0 ? resolveActiveCollector() : undefined;
      const settledFam = calculateFamilyHorizontalSettlement({
        siblings: modalFamilySiblingsInputs,
        paymentAmount: effectivePaid,
        currentMonth: fee.month,
        paidAtIso: paidDate,
        familyReceiptNo: famReceiptNo,
        feeHistory,
      });

      const famGroup = groupAllSchoolSiblings(students).families.find((g) => g.students.some((m) => m.id === fee.studentId));
      const famGroupKey = famGroup?.id || `fam_${fee.studentId}`;

      try {
        for (const childRes of settledFam.perSiblingResults) {
          const sibStudent = students.find((s) => s.id === childRes.studentId);
          const sibFee = fees.find((f) => f.studentId === childRes.studentId);
          const sibCls = rawClasses.find((c) => c.id === (sibStudent?.classId || sibFee?.classId));
          const sibMonthly = Number(sibFee?.monthlyAmount ?? sibCls?.feeStructure?.tuitionFee ?? monthlyAmount);
          const sibBus = sibFee?.includeBusFee ? Number(sibFee?.busFeeAmount || sibStudent?.busFee || 0) : 0;

          // Save regular & prior FIFO allocations for this sibling
          for (const alloc of childRes.allocations) {
            if (alloc.month === "0000-BACK-DUE" || alloc.month === "0001-ADM-DUE" || alloc.month === "0002-DEFERRED-TUITION") continue;
            const existingRec = localFeeList.find((h) => h.studentId === childRes.studentId && h.month === alloc.month)
              || feeHistory.find((h) => h.studentId === childRes.studentId && h.month === alloc.month);
            const isCur = alloc.month === fee.month;
            const isChildDiscOff = familyDisabledDiscountIds.includes(childRes.studentId);
            const childDiscAmt = isCur && !isChildDiscOff ? Math.max(0, Number(childRes.summaryItem.concession || 0)) : 0;
            const childIsSib = Boolean(sibStudent && hasPaidSiblingConcession(sibStudent));
            const childDiscTag = childDiscAmt > 0
              ? inferDiscountTag({
                  id: "tmp",
                  schoolId,
                  studentId: childRes.studentId,
                  studentName: childRes.studentName,
                  className: childRes.className || "",
                  category: childIsSib ? "sibling" : "monthly_fee",
                  whereLabel: "",
                  grossAmount: sibMonthly,
                  discountAmount: childDiscAmt,
                  discountPct: 5,
                  givenByName: actorName,
                  givenByRole: userRole,
                  createdAt: paidDate,
                  paymentDay,
                  graceOverride: Boolean(childIsSib && paymentDay > SIBLING_CONCESSION_CUTOFF_DAY),
                  note: discountReasonNote,
                })
              : undefined;
            const childDiscountType: MonthlyFee["discountType"] =
              childDiscAmt <= 0
                ? "none"
                : childDiscTag === "sibling_5th"
                ? "sibling_5th"
                : childDiscTag === "early_10th"
                ? "early_10th"
                : "grace_approved";
            if (isCur && childDiscAmt > 0) {
              recordDiscountEntry(schoolId, {
                studentId: childRes.studentId,
                studentName: childRes.studentName,
                className: childRes.className || classNames[sibStudent?.classId || ""] || "",
                section: sibStudent?.section || "",
                rollNo: sibStudent?.rollNo || "",
                category: childIsSib ? "sibling" : "monthly_fee",
                whereLabel: `Family Fee (${formatMonthLabel(fee.month)})`,
                grossAmount: Math.max(childDiscAmt, sibMonthly),
                discountAmount: childDiscAmt,
                discountPct: sibMonthly > 0 ? Math.round((childDiscAmt / sibMonthly) * 1000) / 10 : 5,
                givenByName: actorName,
                givenByRole: userRole,
                discountTag: childDiscTag,
                paymentDay,
                month: fee.month,
                graceOverride: childDiscTag === "grace_override",
                note: `Family (${famReceiptNo})${childDiscTag === "grace_override" ? " [GRACE OVERRIDE]" : ""}${discountReasonNote.trim() ? ` (${discountReasonNote.trim()})` : ""}`,
              });
            }
            const sibRecord: MonthlyFee = {
              ...(existingRec || (isCur && sibFee ? sibFee : {})),
              schoolId,
              sessionId: sibStudent?.sessionId || sessionId,
              studentId: childRes.studentId,
              studentName: childRes.studentName,
              rollNo: sibStudent?.rollNo || sibFee?.rollNo || "",
              classId: sibStudent?.classId || sibFee?.classId || fee.classId,
              month: alloc.month,
              monthlyAmount: isCur ? sibMonthly : (existingRec?.monthlyAmount ?? sibMonthly),
              includeBusFee: Boolean(sibFee?.includeBusFee || sibStudent?.usesBus),
              busFeeAmount: sibBus,
              concession: isCur
                ? (isChildDiscOff ? 0 : childRes.summaryItem.concession)
                : existingRec?.concession,
              earlyDiscount: isCur && isChildDiscOff ? 0 : existingRec?.earlyDiscount,
              discountType: isCur ? childDiscountType : existingRec?.discountType,
              discountTag: isCur ? childDiscTag : existingRec?.discountTag,
              amount: isCur
                ? (isChildDiscOff ? alloc.originalDue : (sibFee?.amount ?? alloc.originalDue))
                : (existingRec?.amount ?? alloc.originalDue),
              paid: alloc.status === "PAID",
              paidAmount: alloc.totalPaidAfter,
              balanceDue: alloc.balanceDueAfter,
              paidDate: alloc.allocatedThisTime > 0 ? paidDate : existingRec?.paidDate,
              paidBy: alloc.allocatedThisTime > 0 ? adminId : existingRec?.paidBy,
              collectedBy: alloc.allocatedThisTime > 0 ? collectorInfoFam?.collectedBy : existingRec?.collectedBy,
              collectedByRole: alloc.allocatedThisTime > 0 ? collectorInfoFam?.collectedByRole : existingRec?.collectedByRole,
              collectedByName: alloc.allocatedThisTime > 0 ? collectorInfoFam?.collectedByName : existingRec?.collectedByName,
              collectorSignatureUrl: alloc.allocatedThisTime > 0 ? collectorInfoFam?.collectorSignatureUrl : existingRec?.collectorSignatureUrl,
              receiptNo: alloc.allocatedThisTime > 0 ? (isCur ? famReceiptNo : `FIFO-${alloc.month}-${famReceiptNo}`) : existingRec?.receiptNo,
              payModeInfo: alloc.allocatedThisTime > 0 ? payModeInfo : existingRec?.payModeInfo,
              familyGroupId: famGroupKey,
              familyReceiptNo: famReceiptNo,
              lastBakayaAmount: childRes.summaryItem.dueBefore,
              lastReceiptPaidAmount: alloc.allocatedThisTime > 0 ? childRes.totalPaidNow : existingRec?.lastReceiptPaidAmount,
              advanceCoveredMonths: childRes.advanceMonths,
              advancePaidAt: childRes.advanceMonths.length > 0 ? paidDate : existingRec?.advancePaidAt,
              nextFeeSlipMonth: childRes.nextSlipMonth,
              note: alloc.status === "PAID"
                ? `Family Paid (${famReceiptNo})${childRes.advanceMonths.length > 0 ? ` · Adv: ${formatCoveredMonthsList(childRes.advanceMonths)}` : ""}`
                : alloc.status === "PARTIAL"
                ? `आंशिक बकाया ₹${alloc.balanceDueAfter} (${famReceiptNo})`
                : "Unpaid Due",
            } as MonthlyFee;
            await saveFee(sibRecord).catch(() => {});
            if (isCur && alloc.status === "PAID") {
              await markFeePaid(schoolId, childRes.studentId, fee.month, adminId, collectorInfoFam).catch(() => {});
            }
          }

          // Save future advance months for this sibling horizontally
          for (const adv of childRes.advanceMonthAllocations) {
            const existingFuture = localFeeList.find((h) => h.studentId === childRes.studentId && h.month === adv.month)
              || feeHistory.find((h) => h.studentId === childRes.studentId && h.month === adv.month);
            const advRecord: MonthlyFee = {
              ...(existingFuture || {}),
              schoolId,
              sessionId: sibStudent?.sessionId || sessionId,
              studentId: childRes.studentId,
              studentName: childRes.studentName,
              rollNo: sibStudent?.rollNo || sibFee?.rollNo || "",
              classId: sibStudent?.classId || sibFee?.classId || fee.classId,
              month: adv.month,
              monthlyAmount: sibMonthly,
              includeBusFee: Boolean(sibStudent?.usesBus),
              busFeeAmount: sibBus,
              amount: adv.dueBefore,
              paid: adv.status === "PAID",
              paidAmount: adv.paidNow,
              balanceDue: adv.balanceAfter,
              paidDate,
              paidBy: adminId,
              collectedBy: collectorInfoFam?.collectedBy,
              collectedByRole: collectorInfoFam?.collectedByRole,
              collectedByName: collectorInfoFam?.collectedByName,
              collectorSignatureUrl: collectorInfoFam?.collectorSignatureUrl,
              receiptNo: `ADV-${adv.month}-${famReceiptNo}`,
              payModeInfo,
              familyGroupId: famGroupKey,
              familyReceiptNo: famReceiptNo,
              advanceCoveredMonths: childRes.advanceMonths,
              advancePaidAt: paidDate,
              nextFeeSlipMonth: childRes.nextSlipMonth,
              lastBakayaAmount: childRes.summaryItem.dueBefore,
              lastReceiptPaidAmount: adv.paidNow,
              note: adv.status === "PAID"
                ? `Advance Paid at ${formatCompactDayMonth(paidDate)} (${famReceiptNo})`
                : `Advance Credit ₹${adv.paidNow} (आंशिक बकाया ₹${adv.balanceAfter})`,
            } as MonthlyFee;
            await saveFee(advRecord).catch(() => {});
          }

          // Sync student-level due fields & Tagada auto-settle (admissionDueBalance stays strictly in Admission Kit Desk)
          if (sibStudent) {
            const sp: Partial<SchoolStudent> = {};
            const backAlloc = childRes.allocations.find((a) => a.month === "0000-BACK-DUE");
            if (backAlloc) sp.previousSessionDue = Math.max(0, Number(backAlloc.balanceDueAfter || 0));
            if (Object.keys(sp).length > 0) {
              await updateStudent(schoolId, sibStudent.id, sp).catch(() => {});
            }
          }
          if (childRes.totalPaidNow > 0) {
            void autoSettleFeeCallFollowUp(schoolId, childRes.studentId, {
              receiptNo: famReceiptNo,
              amountPaid: childRes.totalPaidNow,
              remainingDue: childRes.remainingBalanceAfter,
              actorName: collectorInfoFam?.collectedByName || actorName,
              studentName: childRes.studentName,
              fatherName: sibStudent?.fatherName,
              classId: sibStudent?.classId || fee.classId,
              className: childRes.className,
              rollNo: sibStudent?.rollNo,
              phone: sibStudent?.phone || sibStudent?.whatsappNo || "",
            });
          }
        }

        const combinedSnapshot: MonthlyFee = {
          ...fee,
          receiptNo: famReceiptNo,
          familyGroupId: famGroupKey,
          familyReceiptNo: famReceiptNo,
          studentName: `${settledFam.familyMembersSummary.map((m) => m.studentName).join(" & ")} (Family)`,
          className: Array.from(new Set(settledFam.familyMembersSummary.map((m) => m.className))).join(" / "),
          amount: settledFam.totalFamilyDueBefore,
          paid: settledFam.totalFamilyRemainingAfter === 0 && settledFam.totalPaidNow > 0,
          paidAmount: settledFam.totalPaidNow,
          lastReceiptPaidAmount: settledFam.totalPaidNow,
          balanceDue: settledFam.totalFamilyRemainingAfter,
          arrearsAmount: 0,
          paidDate,
          payModeInfo,
          collectedByRole: collectorInfoFam?.collectedByRole || "accountant",
          collectedByName: collectorInfoFam?.collectedByName,
          collectorSignatureUrl: collectorInfoFam?.collectorSignatureUrl,
          items: settledFam.receiptItems,
          lastBakayaAmount: settledFam.totalFamilyDueBefore,
          advanceCoveredMonths: settledFam.advanceCoveredMonths,
          advancePaidAt: settledFam.advanceCoveredMonths.length > 0 ? paidDate : undefined,
          nextFeeSlipMonth: settledFam.nextFeeSlipMonth,
          familyMembersSummary: settledFam.familyMembersSummary,
          note: settledFam.summaryHindi,
        } as MonthlyFee;

        setCollectingFee(null);
        if (settledFam.totalPaidNow > 0) {
          void logAdminAction(
            "FEE_PAYMENT_RECORDED",
            `Family Fee ₹${settledFam.totalPaidNow} (${famReceiptNo}) recorded • Remaining ₹${settledFam.totalFamilyRemainingAfter}`,
            { id: adminId, name: actorName },
            { targetId: fee.studentId, targetName: combinedSnapshot.studentName }
          );
        }
        await loadData(true);
        toast.success(
          settledFam.advanceCoveredMonths.length > 0
            ? `Family Fee & Advance Saved! Next Slip: ${formatMonthNameOnly(settledFam.nextFeeSlipMonth)}`
            : settledFam.totalFamilyRemainingAfter > 0
            ? `Family Partial Saved (आंशिक बकाया ₹${settledFam.totalFamilyRemainingAfter.toLocaleString("en-IN")})`
            : `Combined Family Fee Paid ✓ (${famReceiptNo})`
        );
        if (openDpsReceipt && effectivePaid > 0) {
          setDpsReceiptFee(combinedSnapshot);
        }
      } catch (err) {
        console.error("Family payment error:", err);
        setFeeError("Combined family fee save करने में त्रुटि आई। कृपया पुनः प्रयास करें।");
      } finally {
        setSaving(null);
      }
      return;
    }

    const futureSibDisc = computeSiblingDiscountForDay(student, monthlyAmount, paymentDay);
    const singleAdvPlan = computeSingleStudentAdvancePlan({
      studentId: fee.studentId,
      unpaidMonths: dueItems,
      paymentAmount: markUnpaidDirectly ? 0 : effectivePaid,
      upcomingMonthRate: Math.max(0, monthlyAmount + busAmount - futureSibDisc),
      currentMonth: fee.month,
      paidAtIso: paidDate,
      initialArrears: arrearsAmount,
      feeHistory,
    });
    const fifoResult = singleAdvPlan.fifoResult;
    const advCoveredForSingle = singleAdvPlan.advanceMonths.filter((a) => a.status === "PAID").map((a) => a.month);
    const allCoveredForSingle = singleAdvPlan.advanceMonths.map((a) => a.month);

    const collectorInfo = effectivePaid > 0 ? resolveActiveCollector() : undefined;

    // Settle every month in the database via FIFO! (Skip synthetic carry-due rows; they update student fields directly)
    for (const alloc of fifoResult.allocations) {
      if (alloc.month === "0000-BACK-DUE" || alloc.month === "0001-ADM-DUE" || alloc.month === "0002-DEFERRED-TUITION") continue;
      const existingRecord = localFeeList.find(h => h.studentId === fee.studentId && h.month === alloc.month)
        || feeHistory.find(h => h.studentId === fee.studentId && h.month === alloc.month);
      const isCurrentMonthRecord = alloc.month === fee.month;

      const recordToSave: MonthlyFee = {
        ...(existingRecord || {}),
        schoolId,
        sessionId: student?.sessionId || sessionId,
        studentId: fee.studentId,
        studentName: fee.studentName,
        rollNo: fee.rollNo,
        classId: fee.classId,
        month: alloc.month,
        monthlyAmount: isCurrentMonthRecord ? monthlyAmount : (existingRecord?.monthlyAmount ?? monthlyAmount),
        includeAdmissionFee: isCurrentMonthRecord ? customIncludeAdmissionFee : Boolean(existingRecord?.includeAdmissionFee),
        includeCautionMoney: isCurrentMonthRecord ? customIncludeCautionMoney : Boolean(existingRecord?.includeCautionMoney),
        includeAnnualCharges: isCurrentMonthRecord ? customIncludeAnnualCharges : Boolean(existingRecord?.includeAnnualCharges),
        includeBusFee: isCurrentMonthRecord ? customIncludeBusFee : Boolean(existingRecord?.includeBusFee),
        busFeeAmount: isCurrentMonthRecord ? busAmount : (existingRecord?.busFeeAmount ?? 0),
        busRoute: student?.busRoute || fee.busRoute || "Route 1",
        ...(isCurrentMonthRecord ? {
          appliedTermFees: termExtraItems,
          termCampaignAmount: Number(fee.termCampaignAmount || 0),
          deferredAdmissionHeadsAmount: Number(fee.deferredAdmissionHeadsAmount || 0),
        } : {}),
        amount: isCurrentMonthRecord ? totalBill : (existingRecord?.amount ?? alloc.originalDue),
        paid: alloc.status === "PAID",
        paidAmount: alloc.totalPaidAfter,
        balanceDue: alloc.balanceDueAfter, // Specific to this month
        paidDate: alloc.allocatedThisTime > 0 ? paidDate : existingRecord?.paidDate,
        paidBy: alloc.allocatedThisTime > 0 ? adminId : existingRecord?.paidBy,
        collectedBy: alloc.allocatedThisTime > 0 ? collectorInfo?.collectedBy : existingRecord?.collectedBy,
        collectedByRole: alloc.allocatedThisTime > 0 ? collectorInfo?.collectedByRole : existingRecord?.collectedByRole,
        collectedByName: alloc.allocatedThisTime > 0 ? collectorInfo?.collectedByName : existingRecord?.collectedByName,
        collectorSignatureUrl: alloc.allocatedThisTime > 0 ? collectorInfo?.collectorSignatureUrl : existingRecord?.collectorSignatureUrl,
        receiptNo: alloc.allocatedThisTime > 0 ? (isCurrentMonthRecord ? receiptNo : `FIFO-${alloc.month}-${receiptNo}`) : existingRecord?.receiptNo,
        payModeInfo: alloc.allocatedThisTime > 0 ? payModeInfo : existingRecord?.payModeInfo,
        lastBakayaAmount: singleAdvPlan.lastBakayaAmount,
        discountType: isCurrentMonthRecord ? singleDiscountType : existingRecord?.discountType,
        discountTag: isCurrentMonthRecord ? singleDiscTag : existingRecord?.discountTag,
        advanceCoveredMonths: advCoveredForSingle,
        advancePaidAt: advCoveredForSingle.length > 0 ? paidDate : existingRecord?.advancePaidAt,
        nextFeeSlipMonth: singleAdvPlan.nextFeeSlipMonth,
        note: alloc.status === "PAID"
          ? `Full Paid (Receipt: ${receiptNo})`
          : alloc.status === "PARTIAL"
          ? `आंशिक बकाया ₹${alloc.balanceDueAfter} • Partial Paid ₹${alloc.allocatedThisTime} (Receipt: ${receiptNo})`
          : "Unpaid Due",
      };

      try {
        await saveFee(recordToSave);
      } catch (saveErr) {
        console.warn(`Could not save month ${alloc.month} record:`, saveErr);
      }
    }

    // Persist extra / advance future month settlements when surplus paid > totalBill
    for (const adv of singleAdvPlan.advanceMonths) {
      const existingFuture = localFeeList.find(h => h.studentId === fee.studentId && h.month === adv.month)
        || feeHistory.find(h => h.studentId === fee.studentId && h.month === adv.month);
      const permDiscSib = computeSiblingDiscountForDay(student, monthlyAmount, paymentDay);
      const netFutureMonthly = Math.max(0, monthlyAmount - permDiscSib);
      const futureRec: MonthlyFee = {
        ...(existingFuture || {}),
        schoolId,
        sessionId: student?.sessionId || sessionId,
        studentId: fee.studentId,
        studentName: fee.studentName,
        rollNo: fee.rollNo,
        classId: fee.classId,
        month: adv.month,
        monthlyAmount: netFutureMonthly,
        includeBusFee: customIncludeBusFee,
        busFeeAmount: customIncludeBusFee ? busAmount : 0,
        busRoute: student?.busRoute || fee.busRoute || "Route 1",
        amount: adv.dueBefore,
        paid: adv.status === "PAID",
        paidAmount: adv.paidNow,
        balanceDue: adv.balanceAfter,
        paidDate,
        paidBy: adminId,
        collectedBy: collectorInfo?.collectedBy,
        collectedByRole: collectorInfo?.collectedByRole,
        collectedByName: collectorInfo?.collectedByName,
        collectorSignatureUrl: collectorInfo?.collectorSignatureUrl,
        receiptNo: `ADV-${adv.month}-${receiptNo}`,
        payModeInfo,
        lastBakayaAmount: singleAdvPlan.lastBakayaAmount,
        lastReceiptPaidAmount: effectivePaid,
        advanceCoveredMonths: advCoveredForSingle,
        advancePaidAt: paidDate,
        nextFeeSlipMonth: singleAdvPlan.nextFeeSlipMonth,
        note: adv.status === "PAID"
          ? `Advance Paid at ${formatCompactDayMonth(paidDate)} (${receiptNo})`
          : `Advance Partial Paid ₹${adv.paidNow} (आंशिक बकाया ₹${adv.balanceAfter})`,
      } as MonthlyFee;
      try {
        await saveFee(futureRec);
      } catch (saveErr) {
        console.warn(`Could not save advance month ${adv.month}:`, saveErr);
      }
    }

    const currentAlloc = fifoResult.allocations.find(a => a.month === fee.month);
    const priorRemainingMonths = fifoResult.allocations
      .filter(a => a.month < fee.month && a.balanceDueAfter > 0)
      .map(a => a.month);
    const priorRemainingArrears = fifoResult.allocations
      .filter(a => a.month < fee.month)
      .reduce((sum, a) => sum + a.balanceDueAfter, 0);

    const isCurrentFullPaid = currentAlloc ? currentAlloc.status === "PAID" : false;
    const currentMonthBalance = currentAlloc ? currentAlloc.balanceDueAfter : currentMonthHeadDue;
    const currentMonthPaidAmount = currentAlloc ? currentAlloc.totalPaidAfter : 0;

    // Build itemized current-month lines when single month is settled cleanly (so Tuition, Bus & Term Fees print line-by-line!)
    const isSingleCurrentMonthFifo =
      priorRemainingArrears === 0 &&
      arrearsAmount === 0 &&
      allCoveredForSingle.length === 0 &&
      termExtraItems.length > 0;
    let itemizedReceiptLines = singleAdvPlan.receiptItems.length > 0 ? singleAdvPlan.receiptItems : fifoResult.receiptItems;
    if (isSingleCurrentMonthFifo) {
      const singleLines: NonNullable<MonthlyFee["items"]> = [];
      let remItemPay = currentMonthPaidAmount;
      let slNum = 1;
      const pushHeadLine = (id: string, description: string, dueAmt: number, conAmt = 0, headKey?: string) => {
        const net = Math.max(0, dueAmt - conAmt);
        const p = Math.min(net, Math.max(0, remItemPay));
        remItemPay = Math.max(0, remItemPay - p);
        singleLines.push({ id, slNo: slNum++, description, due: dueAmt, con: conAmt, paid: p, ...(headKey ? { headKey } : {}) });
      };
      pushHeadLine("tuition", "Tuition Fee", monthlyAmount, totalConcession, "tuition");
      if (admAmount > 0) pushHeadLine("admission", "Admission Fee", admAmount, 0, "admission");
      if (cauAmount > 0) pushHeadLine("caution", "Caution Money", cauAmount, 0, "caution");
      if (annAmount > 0) pushHeadLine("annual", "Annual Charges", annAmount, 0, "annual");
      if (busAmount > 0) pushHeadLine("bus", `Bus Fee${student?.busRoute ? ` (${student.busRoute})` : ""}`, busAmount, 0, "bus");
      termExtraItems.forEach((tf) => {
        pushHeadLine(`term_${tf.campaignId}`, tf.title, tf.amount, 0, tf.headKey);
      });
      itemizedReceiptLines = singleLines;
    }

    // Persist only THIS month's allocated paidAmount so Student Ledger never double-counts FIFO months!
    const updatedFee: MonthlyFee = {
      ...fee,
      month,
      monthlyAmount,
      includeAdmissionFee: customIncludeAdmissionFee,
      includeCautionMoney: customIncludeCautionMoney,
      includeAnnualCharges: customIncludeAnnualCharges,
      includeBusFee: customIncludeBusFee,
      busFeeAmount: busAmount,
      busRoute: student?.busRoute || fee.busRoute || "Route 1",
      appliedTermFees: termExtraItems,
      termCampaignAmount: Number(fee.termCampaignAmount || 0),
      deferredAdmissionHeadsAmount: Number(fee.deferredAdmissionHeadsAmount || 0),
      amount: currentMonthHeadDue + priorRemainingArrears,
      paid: isCurrentFullPaid && priorRemainingArrears === 0,
      paidAmount: currentMonthPaidAmount,
      ...(effectivePaid > 0 ? { lastReceiptPaidAmount: effectivePaid } : {}),
      balanceDue: currentMonthBalance,
      arrearsAmount: priorRemainingArrears,
      arrearsMonths: priorRemainingMonths,
      concession: totalConcession,
      earlyDiscount: earlyDiscount,
      discountType: singleDiscountType,
      discountTag: singleDiscTag,
      paidDate: effectivePaid > 0 ? paidDate : undefined,
      paidBy: effectivePaid > 0 ? adminId : undefined,
      collectedBy: effectivePaid > 0 ? collectorInfo?.collectedBy : undefined,
      collectedByRole: effectivePaid > 0 ? collectorInfo?.collectedByRole : undefined,
      collectedByName: effectivePaid > 0 ? collectorInfo?.collectedByName : undefined,
      collectorSignatureUrl: effectivePaid > 0 ? collectorInfo?.collectorSignatureUrl : undefined,
      receiptNo: effectivePaid > 0 ? receiptNo : undefined,
      payModeInfo,
      lastBakayaAmount: singleAdvPlan.lastBakayaAmount,
      advanceCoveredMonths: advCoveredForSingle,
      advancePaidAt: advCoveredForSingle.length > 0 ? paidDate : undefined,
      nextFeeSlipMonth: singleAdvPlan.nextFeeSlipMonth,
      items: itemizedReceiptLines,
      note: advCoveredForSingle.length > 0
        ? `${formatCoveredMonthsList(advCoveredForSingle)} Paid at ${formatCompactDayMonth(paidDate)} • Next Slip in ${formatMonthNameOnly(singleAdvPlan.nextFeeSlipMonth)} (${receiptNo})`
        : earlyDiscount > 0
        ? `Paid on day ${paymentDay} (${slabResolution.label || "Date Offer"}) (-₹${earlyDiscount}) (Receipt: ${receiptNo})`
        : `${fifoResult.summaryHindi} (Receipt: ${receiptNo})`,
    } as MonthlyFee;

    // Snapshot for immediate receipt printing showing full payment collected & total remaining session balance
    const receiptFeeSnapshot: MonthlyFee = {
      ...updatedFee,
      paidAmount: effectivePaid,
      balanceDue: fifoResult.totalOutstandingDueAfter,
      earlyDiscount: earlyDiscount,
      lastBakayaAmount: singleAdvPlan.lastBakayaAmount,
      advanceCoveredMonths: advCoveredForSingle,
      advancePaidAt: advCoveredForSingle.length > 0 ? paidDate : undefined,
      nextFeeSlipMonth: singleAdvPlan.nextFeeSlipMonth,
    };

    // Optimistic UI update
    setFees(prev => prev.map(f => f.studentId === fee.studentId ? updatedFee : f));
    setCollectingFee(null);

    try {
      await saveFee(updatedFee);
      if (updatedFee.paid) {
        await markFeePaid(schoolId, fee.studentId, month, adminId, collectorInfo);
      }

      // Sync student bus status and custom bus fee if modified
      if (student) {
        const studentPatch: Partial<SchoolStudent> = {};
        if (Boolean(student.usesBus) !== customIncludeBusFee) {
          studentPatch.usesBus = customIncludeBusFee;
        }
        if (customIncludeBusFee && Number(customBusFeeAmount) !== student.busFee) {
          studentPatch.busFee = Number(customBusFeeAmount);
        }
        // Deduct exact FIFO allocation for Back Session Tuition Due only (Admission & Kit Due stay strictly in Admission Kit Desk)
        const backDueAlloc = fifoResult.allocations.find(a => a.month === "0000-BACK-DUE");
        if (backDueAlloc) {
          studentPatch.previousSessionDue = Math.max(0, Number(backDueAlloc.balanceDueAfter || 0));
        }
        const defAlloc = fifoResult.allocations.find(a => a.month === "0002-DEFERRED-TUITION");
        if (defAlloc) {
          const remDef = Math.max(0, Number(defAlloc.balanceDueAfter || 0));
          studentPatch.advanceMonthlyFeeDue = remDef;
          if (remDef === 0) {
            studentPatch.advanceMonthlyFeePaid = true;
          }
        } else if (
          student.advanceMonthlyFeePaid === false &&
          effectivePaid > 0 &&
          (fee.month === student.advanceMonthlyFeeMonth ||
            fifoResult.allocations.some(a => a.month === student.advanceMonthlyFeeMonth && a.balanceDueAfter === 0))
        ) {
          if (updatedFee.paid || fifoResult.allocations.some(a => a.month === student.advanceMonthlyFeeMonth && a.balanceDueAfter === 0)) {
            studentPatch.advanceMonthlyFeePaid = true;
            studentPatch.advanceMonthlyFeeDue = 0;
          }
        }
        if (isCurrentFullPaid && termExtraItems.length > 0) {
          const settlePatch = mergeSettlementAfterPayment({
            student,
            appliedItems: termExtraItems,
            isMonthFullyPaid: true,
            month: fee.month,
            classObj: targetClass,
            paidDate,
            receiptNo,
          });
          if (settlePatch.settledFeeHeads) studentPatch.settledFeeHeads = settlePatch.settledFeeHeads;
          if (settlePatch.deferredScheduledHeads) studentPatch.deferredScheduledHeads = settlePatch.deferredScheduledHeads;
        }
        if (Object.keys(studentPatch).length > 0) {
          setStudents(prev => prev.map(st => st.id === student.id ? { ...st, ...studentPatch } : st));
          try {
            await updateStudent(schoolId, student.id, studentPatch);
          } catch (syncErr) {
            console.warn("Could not sync student due/bus details:", syncErr);
          }
        }
      }

      await loadData(true);
      if (effectivePaid > 0) {
        const remAfter = Math.max(0, Number(fifoResult.totalOutstandingDueAfter || 0));
        void logAdminAction(
          "FEE_PAYMENT_RECORDED",
          `Fee ₹${effectivePaid} recorded (${receiptNo}) for ${student?.name || fee.studentName} • Remaining Due ₹${remAfter}`,
          { id: adminId, name: actorName },
          { targetId: fee.studentId, targetName: student?.name || fee.studentName }
        );
        void autoSettleFeeCallFollowUp(schoolId, fee.studentId, {
          receiptNo,
          amountPaid: effectivePaid,
          remainingDue: remAfter,
          actorName: collectorInfo?.collectedByName || actorName,
          studentName: student?.name || fee.studentName,
          fatherName: student?.fatherName,
          classId: fee.classId,
          className: classNames[fee.classId] || student?.className || "",
          rollNo: student?.rollNo || fee.rollNo,
          phone: student?.phone || student?.whatsappNo || "",
        });
        void sendSchoolPushNotification({
          schoolId,
          studentIds: [fee.studentId],
          senderId: "STAFF_ADMIN",
          senderIds: ["STAFF_ADMIN", "school_admin", "accountant_admin"],
          senderName: `${schoolDetails.schoolName || "School"} Fee Counter`,
          type: "FEE_RECEIPT",
          title: `✅ ${schoolDetails.schoolName || "School"} • शुल्क जमा रसीद`,
          body: `${fee.studentName} का ₹${effectivePaid.toLocaleString("en-IN")} शुल्क जमा हो गया है (रसीद: ${receiptNo})। ${remAfter > 0 ? `आंशिक बकाया: ₹${remAfter.toLocaleString("en-IN")}` : advCoveredForSingle.length > 0 ? `Advance Paid (${formatCoveredMonthsList(advCoveredForSingle)}) • Next Slip: ${formatMonthNameOnly(singleAdvPlan.nextFeeSlipMonth)}` : "कोई बकाया नहीं!"}`,
          url: `/?schoolPortal=1&studentId=${encodeURIComponent(fee.studentId)}&schoolTab=fees`,
          urgent: true,
          extraData: {
            monthLabel: fee.month || "",
            slipType: "FEE_RECEIPT",
          },
        });
      }
      if (openDpsReceipt && effectivePaid > 0) {
        setDpsReceiptFee(receiptFeeSnapshot);
      }
    } catch (error) {
      console.error("Could not save fee:", error);
      setFeeError(`Could not save ${fee.studentName}'s fee. Please retry.`);
      await loadData(true);
    } finally {
      setSaving(null);
    }
  };



  const handleInitAllFees = async () => {
    setSaving("all");
    for (const fee of fees) {
      const existing = fees.find(f => f.studentId === fee.studentId);
      if (!existing?.receiptNo) {
        await saveFee({ ...fee, month });
      }
    }
    await loadData(true);
    setSaving(null);
  };

  const changeMonth = (delta: number) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const studentByIdMap = React.useMemo(() => new Map(students.map(s => [s.id, s])), [students]);
  const classByIdMap = React.useMemo(() => new Map(rawClasses.map(c => [c.id, c])), [rawClasses]);

  const paidFees = fees.filter(f => f.paid && (!f.balanceDue || f.balanceDue === 0));
  const partialFees = fees.filter(f => (Number(f.paidAmount || 0) > 0 && Number(f.balanceDue || 0) > 0) || (!f.paid && Number(f.paidAmount || 0) > 0));
  const unpaidFees = fees.filter(f => !f.paid || (f.balanceDue !== undefined && f.balanceDue > 0));
  const busFees = fees.filter(f => {
    const s = studentByIdMap.get(f.studentId);
    return Boolean(f.includeBusFee || s?.usesBus);
  });
  const totalAmount = fees.reduce((sum, f) => sum + (f.amount || 0), 0);
  const collectedAmount = fees.reduce((sum, f) => sum + (f.paidAmount !== undefined ? Number(f.paidAmount) : (f.paid ? Number(f.amount || 0) : 0)), 0);
  const pendingAmount = Math.max(0, totalAmount - collectedAmount);
  const feeChannelBreakdown = React.useMemo(() => computePaymentBreakdown({ fees }), [fees]);

  const due2PlusFees = React.useMemo(
    () => fees.filter(f => !f.paid && (f.arrearsMonths?.length || 0) >= 1),
    [fees]
  );

  const classRecoveryStats = React.useMemo(() => {
    const map = new Map<string, {
      classId: string;
      className: string;
      total: number;
      collected: number;
      paidCount: number;
      unpaidCount: number;
      defaulters2Plus: number;
      pct: number;
    }>();
    for (const f of fees) {
      const cid = f.classId || "unknown";
      const cname = classNames[cid] || rawClasses.find(c => c.id === cid)?.name || f.className || cid;
      let cur = map.get(cid);
      if (!cur) {
        cur = { classId: cid, className: cname, total: 0, collected: 0, paidCount: 0, unpaidCount: 0, defaulters2Plus: 0, pct: 0 };
        map.set(cid, cur);
      }
      const amt = Number(f.amount || f.monthlyAmount || 0);
      const col = f.paidAmount !== undefined ? Number(f.paidAmount) : (f.paid ? amt : 0);
      cur.total += amt;
      cur.collected += Math.min(amt, Math.max(0, col));
      if (f.paid && (!f.balanceDue || f.balanceDue === 0)) cur.paidCount += 1;
      else cur.unpaidCount += 1;
      if (!f.paid && (f.arrearsMonths?.length || 0) >= 1) cur.defaulters2Plus += 1;
    }
    return Array.from(map.values())
      .map(c => ({ ...c, pct: c.total > 0 ? Math.min(100, Math.round((c.collected / c.total) * 100)) : 0 }))
      .sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }));
  }, [fees, classNames, rawClasses]);

  const filteredFees = fees.filter(f => {
    if (recoveryClassFilter !== "ALL" && f.classId !== recoveryClassFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const s = studentByIdMap.get(f.studentId);
      const nameMatch = String(f.studentName || "").toLowerCase().includes(q);
      const rollMatch = String(f.rollNo || "").toLowerCase().includes(q);
      const admMatch = String(s?.admissionNo || "").toLowerCase().includes(q);
      if (!nameMatch && !rollMatch && !admMatch) return false;
    }

    if (duesFilter === "paid") return f.paid && (!f.balanceDue || f.balanceDue === 0);
    if (duesFilter === "partial") return (Number(f.paidAmount || 0) > 0 && Number(f.balanceDue || 0) > 0) || (!f.paid && Number(f.paidAmount || 0) > 0);
    if (duesFilter === "unpaid") return !f.paid || (f.balanceDue !== undefined && f.balanceDue > 0);
    if (duesFilter === "bus") {
      const s = studentByIdMap.get(f.studentId);
      return Boolean(f.includeBusFee || s?.usesBus);
    }
    if (duesFilter === "due2") return !f.paid && (f.arrearsMonths?.length || 0) >= 1;
    if (duesFilter === "due3") return !f.paid && (f.arrearsMonths?.length || 0) >= 3;
    if (duesFilter === "due6") return !f.paid && (f.arrearsMonths?.length || 0) >= 6;
    if (duesFilter === "due8") return !f.paid && (f.arrearsMonths?.length || 0) >= 8;
    return true;
  });

  const feePageSize = 50;
  const totalFeePages = Math.max(1, Math.ceil(filteredFees.length / feePageSize));
  const currentFeePage = Math.min(feePage, totalFeePages);
  const paginatedFees = React.useMemo(() => {
    const start = (currentFeePage - 1) * feePageSize;
    return filteredFees.slice(start, start + feePageSize);
  }, [filteredFees, currentFeePage, feePageSize]);

  const toggleReceiptSelection = (studentId: string) => {
    setSelectedReceiptIds(current => current.includes(studentId)
      ? current.filter(id => id !== studentId)
      : [...current, studentId]);
  };

  const getReceiptMarkup = (fee: MonthlyFee) => {
    const paid = Boolean(fee.paid);
    const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char] as string));
    const student = students.find(item => item.id === fee.studentId);
    const feeClassName = className && className !== "All Classes"
      ? className
      : classNames[fee.classId] || fee.classId || "—";
    const paidDate = fee.paidDate ? new Date(fee.paidDate).toLocaleDateString("en-IN") : "—";
    const showSchoolField = (field: Parameters<typeof schoolPrintFieldEnabled>[2]) =>
      schoolPrintFieldEnabled(schoolDetails.documentPrintFields as SchoolDocumentPrintFields, "feeReceipt", field);
    const schoolHeader = showSchoolField("schoolName") && schoolDetails.schoolName
      ? `<div class="school-name">${escapeHtml(schoolDetails.schoolName)}</div>`
      : "";
    const schoolMeta = [
      showSchoolField("address") && schoolDetails.address ? `Address: ${schoolDetails.address}` : "",
      showSchoolField("phone") && schoolDetails.phone ? `School mobile: ${schoolDetails.phone}` : "",
      showSchoolField("email") && schoolDetails.email ? `Email: ${schoolDetails.email}` : "",
      showSchoolField("principalName") && schoolDetails.principalName ? `Principal: ${schoolDetails.principalName}` : "",
      showSchoolField("principalPhone") && schoolDetails.principalPhone ? `Principal mobile: ${schoolDetails.principalPhone}` : "",
      showSchoolField("directorName") && schoolDetails.directorName ? `Director: ${schoolDetails.directorName}` : "",
      showSchoolField("directorPhone") && schoolDetails.directorPhone ? `Director mobile: ${schoolDetails.directorPhone}` : "",
      showSchoolField("managerName") && schoolDetails.managerName ? `Manager: ${schoolDetails.managerName}` : "",
      showSchoolField("managerPhone") && schoolDetails.managerPhone ? `Manager mobile: ${schoolDetails.managerPhone}` : "",
      showSchoolField("affiliation") && schoolDetails.affiliation ? schoolDetails.affiliation : "",
      showSchoolField("code") && getVisibleSchoolRegNo(school, schoolDetails.code) ? `Reg. No: ${getVisibleSchoolRegNo(school, schoolDetails.code)}` : "",
      ...(showSchoolField("customFields") ? (schoolDetails.customFields || [])
        .filter(field => field.label?.trim() && field.value?.trim())
        .map(field => `${field.label}: ${field.value}`) : []),
    ].filter(Boolean).map(value => `<div>${escapeHtml(value)}</div>`).join("");
    const cleanedQuickLogo = getSavedSchoolLogo(schoolDetails.logoUrl || school?.logoUrl);
    const schoolLogoHtml = cleanedQuickLogo
      ? `<img src="${escapeHtml(cleanedQuickLogo)}" alt="Logo" style="width:38px;height:38px;object-fit:contain;border-radius:6px;border:1px solid #cbd5e1;background:#ffffff;margin-right:8px;flex-shrink:0;" />`
      : "";
    const collectorRole = fee.collectedByRole === "manager" ? "manager" : "accountant";
    const collectorLabel = collectorRole === "manager" ? "Manager Sign" : "Accountant Sign";
    const collectorSig = collectorRole === "manager"
      ? (fee.collectorSignatureUrl || schoolDetails.managerSignatureUrl || school?.managerSignatureUrl || "")
      : (fee.collectorSignatureUrl || schoolDetails.accountantSignatureUrl || school?.accountantSignatureUrl || "");
    const collectorDisplay = fee.collectedByName || fee.collectedBy || (collectorRole === "manager" ? (schoolDetails.managerName || school?.managerName) : (schoolDetails.accountantName || school?.accountantName)) || "";
    return `<article class="receipt">
      <div class="receipt-heading" style="display:flex;align-items:center;gap:6px;">
        ${schoolLogoHtml}
        <div class="school-heading-box" style="flex:1;min-width:0;">
          ${schoolHeader}
          <div class="school-subtitle">${escapeHtml(feeClassName)} • ${paid ? "Monthly Fee Receipt" : "Monthly Fee Due Slip"}</div>
        </div>
        <div class="receipt-status ${paid ? "paid" : "due"}">${paid ? "✓ PAID" : "AMOUNT DUE"}</div>
      </div>
      ${schoolMeta ? `<div class="school-meta">${schoolMeta}</div>` : ""}
      <div class="receipt-number">
        <span>${paid ? "Receipt No" : "Fee Ref"}: <strong>${escapeHtml(paid ? fee.receiptNo || "—" : `${fee.studentId.slice(-8)}-${fee.month}`)}</strong></span>
        <span>Month: <strong>${escapeHtml(new Date(`${fee.month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" }))}</strong></span>
      </div>
      <div class="details">
        <div><span>Student</span><strong>${escapeHtml(fee.studentName)}</strong></div>
        <div><span>Roll No</span><strong>${escapeHtml(fee.rollNo || "—")}</strong></div>
        <div><span>Class</span><strong>${escapeHtml(feeClassName)}</strong></div>
        <div><span>Contact</span><strong>${escapeHtml(student?.phone || "—")}</strong></div>
        ${paid ? `<div><span>Paid on</span><strong>${escapeHtml(paidDate)}</strong></div>` : ""}
        ${paid && collectorDisplay ? `<div><span>Collected By</span><strong>${escapeHtml(`${collectorRole === "manager" ? "Manager" : "Accountant"} (${collectorDisplay})`)}</strong></div>` : ""}
        <div><span>Base Fee</span><strong>₹${escapeHtml(Number(fee.monthlyAmount ?? fee.amount ?? 0).toLocaleString("en-IN"))}</strong></div>
        ${Number(fee.arrearsAmount || 0) > 0 ? `<div><span>Back Due</span><strong style="color:#c2410c">₹${escapeHtml(Number(fee.arrearsAmount).toLocaleString("en-IN"))}</strong></div>` : ""}
        ${fee.arrearsMonths?.length ? `<div style="grid-column:span 2"><span>Unpaid Months</span><strong>${escapeHtml(fee.arrearsMonths.map(value => new Date(`${value}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" })).join(", "))}</strong></div>` : ""}
      </div>
      <div class="amount-row">
        <span>Total Payable / Received</span>
        <strong>₹${escapeHtml(Number(fee.amount || 0).toLocaleString("en-IN"))}</strong>
      </div>
      <div class="receipt-footer">
        <span>${paid ? "Thank you. Keep this slip." : "Please pay dues on time."}</span>
        <span class="sig" style="display:inline-flex; align-items:flex-end; gap:12px;">
          ${paid ? `<span style="display:inline-flex; flex-direction:column; align-items:center;">
            ${collectorSig ? `<img src="${escapeHtml(collectorSig)}" style="height:15px; max-width:65px; object-fit:contain; margin-bottom:2px;" alt="${escapeHtml(collectorLabel)}" />` : ""}
            <span>${escapeHtml(collectorLabel)}</span>
          </span>` : ""}
          <span style="display:inline-flex; flex-direction:column; align-items:flex-end;">
            ${schoolDetails.principalSignatureUrl ? `<img src="${escapeHtml(schoolDetails.principalSignatureUrl)}" style="height:15px; max-width:65px; object-fit:contain; margin-bottom:2px;" alt="Principal Sign" />` : ""}
            <span>${schoolDetails.principalName ? escapeHtml(schoolDetails.principalName) : "Principal Sign"}</span>
          </span>
        </span>
      </div>
    </article>`;
  };

  const printReceipts = (receiptFees: MonthlyFee[], layoutMode: "4in1" | "full" = "4in1") => {
    // 4 receipts per A4 sheet (standard Indian format)
    printDpsReceipts(receiptFees, layoutMode);
  };

  const toggleStudentFeeExpand = (studentId: string) => {
    setExpandedStudentFeeIds(prev =>
      prev.includes(studentId) ? prev.filter(id => id !== studentId) : [...prev, studentId]
    );
  };

  const getFeeItemsForStudent = (fee: MonthlyFee): FeeReceiptItem[] => {
    const arrears = Number(fee.arrearsAmount || 0);
    const isPaid = Boolean(fee.paid);
    const targetClass = rawClasses.find(c => c.id === fee.classId);
    const struct = targetClass?.feeStructure;
    const baseFee = Number(fee.monthlyAmount ?? fee.amount ?? struct?.tuitionFee ?? 2000);
    const effectivePaid = fee.paidAmount !== undefined ? Number(fee.paidAmount) : (fee.paid ? baseFee : 0);
    const student = studentByIdMap.get(fee.studentId) || students.find(s => s.id === fee.studentId);
    const nonAdmArrears = Math.max(0, arrears);
    const nonAdmMonths = (fee.arrearsMonths || []).filter((m) => m !== "0001-ADM-DUE");

    const conciseArrears = formatConciseArrearsMonths(nonAdmMonths);
    const formattedMonths = conciseArrears ? ` (${conciseArrears})` : "";

    if (fee.items && fee.items.length > 0) {
      const nextItems = [...fee.items];
      const hasFifoSummaryRow = nextItems.some((it) => String(it.id || "").startsWith("fifo_"));
      if (!hasFifoSummaryRow && Array.isArray(fee.appliedTermFees) && fee.appliedTermFees.length > 0) {
        fee.appliedTermFees.forEach((tf) => {
          const exists = nextItems.some(
            (it) => it.id === `term_${tf.campaignId}` || it.description === tf.title
          );
          if (!exists) {
            nextItems.push({
              id: `term_${tf.campaignId}`,
              slNo: nextItems.length + 1,
              description: tf.title,
              due: tf.amount,
              con: 0,
              paid: isPaid ? tf.amount : 0,
            });
          }
        });
      }
      const hasArrearsItem = nextItems.some(
        (it) => it.id === "arrears" || String(it.description || "").toLowerCase().includes("arrears") || String(it.description || "").toLowerCase().includes("back due")
      );
      if (nonAdmArrears > 0 && !hasArrearsItem) {
        nextItems.push({
          id: "arrears",
          slNo: nextItems.length + 1,
          description: `Back Due / Previous Arrears${formattedMonths}`,
          due: nonAdmArrears,
          con: 0,
          paid: isPaid ? nonAdmArrears : (fee.paidAmount && fee.paidAmount > (fee.monthlyAmount || 0) ? Math.min(nonAdmArrears, fee.paidAmount - (fee.monthlyAmount || 0)) : 0),
        });
      }
      return nextItems;
    }

    const itemsList: FeeReceiptItem[] = [];
    let sl = 1;

    // 1. Tuition Fee (Unpaid demand slips ALWAYS display 100% full fee — no pre-deducted discount)
    const isUnpaidDemandSlip = !isPaid && effectivePaid === 0 && !isFullFreeSiblingStudent(student);
    itemsList.push({
      id: "tuition",
      slNo: sl++,
      description: "Tuition Fee",
      due: baseFee,
      con: isUnpaidDemandSlip ? 0 : Number(fee.concession || 0),
      paid: isPaid ? effectivePaid : (fee.paidAmount || 0),
    });

    // 2. Admission Fee — ONLY IF ENABLED (Default is OFF)
    if (fee.includeAdmissionFee) {
      const adm = Number(struct?.admissionFee ?? 65000);
      itemsList.push({
        id: "admission",
        slNo: sl++,
        description: "Admission Fee",
        due: adm,
        con: 0,
        paid: isPaid ? adm : 0,
      });
    }

    // 3. Caution Money — ONLY IF ENABLED (Default is OFF)
    if (fee.includeCautionMoney) {
      const cau = Number(struct?.cautionMoney ?? 60000);
      itemsList.push({
        id: "caution",
        slNo: sl++,
        description: "Caution Money",
        due: cau,
        con: 0,
        paid: isPaid ? cau : 0,
      });
    }

    // 4. Annual Charges — ONLY IF ENABLED (Default is OFF)
    if (fee.includeAnnualCharges) {
      const ann = Number(struct?.annualCharges ?? 23320);
      itemsList.push({
        id: "annual",
        slNo: sl++,
        description: "Annual Charges",
        due: ann,
        con: 0,
        paid: isPaid ? ann : 0,
      });
    }

    // 5. Bus Fee — ONLY IF ENABLED (Default is OFF)
    if (fee.includeBusFee) {
      const bus = Number(fee.busFeeAmount !== undefined ? fee.busFeeAmount : (student?.busFee !== undefined ? student.busFee : (struct?.busFee ?? 1000)));
      itemsList.push({
        id: "bus",
        slNo: sl++,
        description: `Bus Fee${student?.busRoute ? ` (${student.busRoute})` : ""}`,
        due: bus,
        con: 0,
        paid: isPaid ? bus : (fee.paidAmount && fee.paidAmount > baseFee ? Math.min(bus, fee.paidAmount - baseFee) : 0),
      });
    }

    // 5b. Applied Term / Exam / Deferred Admission Fee Heads for this month
    if (Array.isArray(fee.appliedTermFees) && fee.appliedTermFees.length > 0) {
      fee.appliedTermFees.forEach((tf) => {
        itemsList.push({
          id: `term_${tf.campaignId}`,
          slNo: sl++,
          description: tf.title,
          due: tf.amount,
          con: 0,
          paid: isPaid ? tf.amount : 0,
        });
      });
    }

    // 6. Back Due / Previous Monthly & Session Arrears
    if (nonAdmArrears > 0) {
      itemsList.push({
        id: "arrears",
        slNo: sl++,
        description: `Back Due / Previous Arrears${formattedMonths}`,
        due: nonAdmArrears,
        con: 0,
        paid: isPaid ? nonAdmArrears : (fee.paidAmount && fee.paidAmount > baseFee ? Math.min(nonAdmArrears, fee.paidAmount - baseFee) : 0),
      });
    }

    return itemsList;
  };

  const getDpsDataForFee = (fee: MonthlyFee): DpsReceiptData => {
    const student = students.find(item => item.id === fee.studentId);
    const feeClassName = className && className !== "All Classes"
      ? className
      : classNames[fee.classId] || fee.classId || "—";
    const paidDate = fee.paidDate
      ? new Date(fee.paidDate).toLocaleDateString("en-IN")
      : new Date().toLocaleDateString("en-IN");

    const items = getFeeItemsForStudent(fee);

    const d = new Date(`${fee.month}-01T00:00:00`);
    const monthName = d.toLocaleDateString("en-IN", { month: "short", year: "numeric" }).toUpperCase();

    const histSummary = computeStudentFeeHistorySummary({
      studentId: fee.studentId,
      schoolId: school?.id || schoolId,
      currentMonth: fee.month,
      currentFee: fee,
      feeHistory,
    });

    const isUnpaidSlip = !fee.paid && Number(fee.paidAmount || 0) === 0;
    const isPaidSibAccount = hasPaidSiblingConcession(student);
    const sibDiscountLabel = formatSiblingConcessionLabel(student) || undefined;
    const computedSlipBalanceDue = isUnpaidSlip && !isFullFreeSiblingStudent(student)
      ? items.reduce((s, it) => s + Math.max(0, Number(it.due || 0)), 0)
      : fee.balanceDue;

    return {
      schoolName: schoolDetails.schoolName || school?.name || "School",
      schoolId: school?.id || schoolId,
      schoolAddress: schoolDetails.address || school?.address || "Institutional Academic Campus, Educational Zone",
      schoolLogoUrl: getSavedSchoolLogo(schoolDetails.logoUrl || school?.logoUrl, school?.id || schoolId),
      schoolPhone: schoolDetails.phone || school?.phone || school?.mobile,
      schoolEmail: schoolDetails.email || school?.email,
      schoolAffiliation: schoolDetails.affiliation || school?.affiliation,
      upiId: schoolDetails.upiId || school?.upiId || "",
      receiptTitle: fee.paid ? "FEE RECEIPT" : "FEE DEMAND SLIP • बकाया शुल्क तकादा पर्ची",
      receiptNo: fee.receiptNo || String(Math.floor(10000 + Math.random() * 90000)),
      admissionNo: student?.admissionNo || fee.rollNo || "140516",
      studentName: fee.studentName,
      fatherName: student?.fatherName || "",
      studentId: student?.id || fee.studentId || "",
      rollNo: student?.rollNo || fee.rollNo || "",
      phone: student?.phone || student?.whatsappNo || (fee as any).phone || "",
      studentPhotoUrl: student?.photoUrl || (student as any)?.photo || "",
      installment: monthName,
      receiptDate: paidDate,
      session: formatAcademicSession(sessionId || "2026-27"),
      className: feeClassName,
      counterNo: fee.paid ? "FEE-RECEIPT" : "DUE-DEMAND",
      items,
      balanceDue: computedSlipBalanceDue,
      earlyDiscount: isUnpaidSlip ? undefined : (Number(fee.earlyDiscount || 0) || undefined),
      isSiblingDiscountAccount: isPaidSibAccount,
      siblingDiscountSummary: sibDiscountLabel,
      lastPaidAmount: fee.lastPaidAmount !== undefined ? fee.lastPaidAmount : histSummary.lastPaidAmount,
      lastPaidDate: fee.lastPaidDate || histSummary.lastPaidDate,
      lastDueAmount: fee.lastDueAmount !== undefined ? fee.lastDueAmount : histSummary.lastDueAmount,
      lastDueDate: fee.lastDueDate || histSummary.lastDueDate,
      lastBakayaAmount: fee.lastBakayaAmount,
      advanceCoveredMonths: fee.advanceCoveredMonths,
      advancePaidAt: fee.advancePaidAt,
      nextFeeSlipMonth: fee.nextFeeSlipMonth,
      familyGroupId: fee.familyGroupId,
      familyReceiptNo: fee.familyReceiptNo,
      familyMembersSummary: fee.familyMembersSummary,
      payModeInfo: fee.payModeInfo || {
        payMode: fee.paid ? "Cash" : "Payment Pending / Due Slip",
        date: paidDate,
        bank: fee.paid ? "SCHOOL COUNTER" : "PENDING",
        number: fee.receiptNo || "—",
      },
      note: fee.note || (fee.paid ? String(Math.floor(100 + Math.random() * 900)) : (isPaidSibAccount ? "Sibling छूट केवल 5 तारीख तक" : "10 तारीख तक 5% छूट")),
      showDigitalSignature: Boolean(
        schoolDetails.principalSignatureUrl ||
        schoolDetails.accountantSignatureUrl ||
        schoolDetails.managerSignatureUrl ||
        schoolDetails.directorSignatureUrl ||
        fee.collectorSignatureUrl
      ),
      principalSignatureUrl: schoolDetails.principalSignatureUrl,
      principalName: schoolDetails.principalName || "Principal",
      principalTitle: "Principal",
      directorSignatureUrl: schoolDetails.directorSignatureUrl,
      directorName: schoolDetails.directorName,
      managerSignatureUrl: schoolDetails.managerSignatureUrl || school?.managerSignatureUrl,
      managerName: schoolDetails.managerName || school?.managerName || "Manager",
      accountantSignatureUrl: schoolDetails.accountantSignatureUrl || school?.accountantSignatureUrl,
      accountantName: schoolDetails.accountantName || school?.accountantName || "Accountant",
      collectedByRole: fee.collectedByRole || "accountant",
      collectedByName: fee.collectedByName,
      collectorSignatureUrl: fee.collectorSignatureUrl,
      signatoryMode:
        fee.paid || Number(fee.paidAmount || 0) > 0
          ? mapFeeReceiptRoutingToSignatoryMode(schoolDetails.signatureRouting || liveSchool?.signatureRouting || school?.signatureRouting)
          : mapFeeSlipRoutingToSignatoryMode(schoolDetails.signatureRouting || liveSchool?.signatureRouting || school?.signatureRouting),
      signatoryTitle: schoolDetails.managerName || school?.managerName || "Manager",
    };
  };

  const printPosSlip = (fee: MonthlyFee) => {
    const dpsData = getDpsDataForFee(fee);
    printPosSlipDirect(dpsData, 80);
  };

  const buildMergedBatchDpsList = (receiptFees: MonthlyFee[]): DpsReceiptData[] => {
    return mergeBatchReceiptsByFamily({
      receiptFees,
      allStudents: students,
      buildReceipt: getDpsDataForFee,
      mergeFamilies: bulkFamilyMerge,
    });
  };

  const printDpsReceipts = (receiptFees: MonthlyFee[], layoutMode: "4in1" | "a6" | "full" = "4in1") => {
    if (!receiptFees.length) return;
    const dpsList = buildMergedBatchDpsList(receiptFees);

    if (layoutMode === "a6" || (dpsList.length === 1 && !receiptFees[0].paid && layoutMode !== "full")) {
      printA6SlipDirect(dpsList[0]);
      return;
    }

    if (layoutMode === "4in1") {
      printDpsReceipts4in1(dpsList);
      return;
    }

    const markup = `<!doctype html>
      <html>
        <head>
          <meta charset="UTF-8">
          <title>Official Fee Receipts</title>
          <style>
            ${DPS_RECEIPT_CSS}
            .dps-page-container {
              page-break-after: always;
              break-after: page;
              padding: 10px 0;
            }
            .dps-page-container:last-child {
              page-break-after: auto;
              break-after: auto;
            }
          </style>
        </head>
        <body>
          ${dpsList.map(data => `
            <div class="dps-full-print-page">
              ${generateDpsReceiptHtml(data, { layout: "full" })}
            </div>
          `).join("")}
        </body>
      </html>`;
    printReceiptHtmlInIframe(markup);
  };

  const downloadBulkDpsPdf = async (receiptFees: MonthlyFee[], fileTag: string) => {
    if (!receiptFees.length || downloadingBulkPdf) return;
    setDownloadingBulkPdf(true);
    try {
      const dpsList = buildMergedBatchDpsList(receiptFees);
      const [{ jsPDF }, { renderHtmlToCanvasSafe }] = await Promise.all([
        import("jspdf"),
        import("../../utils/safePdfCapture"),
      ]);
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      let addedPage = false;
      for (let i = 0; i < dpsList.length; i += 4) {
        const chunk = dpsList.slice(i, i + 4).map((data) => ({ data }));
        const pageHtml = generate4in1A4PageHtml(chunk);
        const canvas = await renderHtmlToCanvasSafe(pageHtml, DPS_RECEIPT_CSS, {
          widthPx: 794,
          scale: 2,
          backgroundColor: "#ffffff",
        });
        const imgData = canvas.toDataURL("image/jpeg", 0.94);
        if (addedPage) pdf.addPage();
        pdf.addImage(imgData, "JPEG", 0, 0, 210, 297);
        addedPage = true;
      }
      const clsSafe = String(className || "All").replace(/[^a-z0-9-_]+/gi, "_");
      pdf.save(`${fileTag}_${clsSafe}_${month}_${bulkFamilyMerge ? "FamilyMerged" : "Individual"}.pdf`);
      toast.success(
        bulkFamilyMerge
          ? `${dpsList.length} Slips (Siblings Merged) PDF downloaded!`
          : `${dpsList.length} Individual Slips PDF downloaded!`
      );
    } catch (err) {
      console.error("Bulk PDF download error:", err);
      toast.error("Bulk PDF तैयार करने में समस्या आई, Print विकल्प उपयोग करें।");
    } finally {
      setDownloadingBulkPdf(false);
    }
  };

  const whatsappTargetOptions = React.useMemo(() => {
    if (!whatsappModalTarget) return null;
    const { fee, student, isDueDemand } = whatsappModalTarget;
    const resolvedClassName = className && className !== "All Classes" ? className : classNames[fee.classId] || fee.classId;
    return {
      fee,
      student,
      schoolName: schoolName || schoolDetails.schoolName,
      className: resolvedClassName,
      feeHistory,
      schoolDetails,
      isDueDemand,
      mode: "pos" as const,
    };
  }, [whatsappModalTarget, className, classNames, schoolName, schoolDetails, feeHistory]);

  const whatsappTargetMeta = React.useMemo(() => {
    if (!whatsappTargetOptions) return null;
    return buildWhatsAppReceiptMessage(whatsappTargetOptions);
  }, [whatsappTargetOptions]);

  const sendReceiptOnWhatsApp = (fee: MonthlyFee) => {
    const student = students.find(item => item.id === fee.studentId);
    setWhatsappModalTarget({ fee, student, isDueDemand: false });
  };

  const sendDueSlipOnWhatsApp = (fee: MonthlyFee) => {
    const student = students.find(item => item.id === fee.studentId);
    setWhatsappModalTarget({ fee, student, isDueDemand: true });
  };

  const sendSlipOnNstaMessenger = async (fee: MonthlyFee) => {
    if (!schoolId || !fee.studentId) return;
    setSendingNstaId(fee.studentId);
    try {
      const student = students.find(item => item.id === fee.studentId);
      const feeItems = getFeeItemsForStudent(fee);
      const totalDue = Number(fee.amount || 0);
      const mFee = Number(fee.monthlyAmount ?? fee.amount ?? 0);
      const arrears = Number(fee.arrearsAmount || 0);
      const monthLabel = fee.month
        ? new Date(`${fee.month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" })
        : currentMonthStr();
      const isPaidSibNsta = hasPaidSiblingConcession(student);
      const sibSummaryNsta = formatSiblingConcessionLabel(student) || undefined;
      await autoSendFeeSlipToSchoolDesk({
        schoolId,
        studentId: fee.studentId,
        studentName: fee.studentName,
        className: fee.className || className || "Class",
        rollNo: String(fee.rollNo || student?.rollNo || ""),
        admissionNo: student?.admissionNo || "",
        feeItems,
        slipType: fee.paid ? "FEE_RECEIPT" : "A6_DEMAND_SLIP",
        month: fee.month || currentMonthStr(),
        monthLabel,
        amount: fee.paid ? Number(fee.paidAmount ?? fee.amount ?? 0) : mFee,
        balanceDue: fee.paid ? 0 : totalDue,
        monthlyAmount: mFee,
        oldArrears: arrears,
        receiptNo: fee.receiptNo,
        dueDate: fee.paid ? undefined : (isPaidSibNsta ? "5 तारीख तक (भाई-बहन छूट)" : "10 तारीख तक (5% छूट)"),
        isSiblingDiscountAccount: isPaidSibNsta,
        siblingDiscountSummary: sibSummaryNsta,
        payLink: !fee.paid && school?.bankUpiId
          ? `upi://pay?pa=${school.bankUpiId}&pn=${encodeURIComponent(schoolName || school?.name || "School")}&am=${totalDue}`
          : undefined,
      });
      void sendSchoolPushNotification({
        schoolId,
        studentIds: [fee.studentId],
        senderId: "STAFF_ADMIN",
        senderIds: ["STAFF_ADMIN", "school_admin", "accountant_admin"],
        senderName: schoolName || school?.name || "School Accounts",
        title: fee.paid ? `फीस रसीद: ${fee.studentName}` : `बकाया फीस स्लिप: ${fee.studentName}`,
        body: fee.paid
          ? `₹${Number(fee.paidAmount ?? fee.amount ?? 0).toLocaleString("en-IN")} की आधिकारिक रसीद NSTA Messenger में भेजी गई।`
          : isPaidSibNsta
          ? `कुल बकाया ₹${totalDue.toLocaleString("en-IN")} (${monthLabel}) — भाई-बहन छूट केवल 5 तारीख तक जमा करने पर ही मिलेगी।`
          : `कुल बकाया ₹${totalDue.toLocaleString("en-IN")} (${monthLabel}) — 10 तारीख तक जमा करने पर 5% डिस्काउंट मिल जाएगा।`,
        type: fee.paid ? "FEE_RECEIPT" : "MONTHLY_FEE",
        icon: school?.logoUrl || undefined,
        url: "/?schoolPortal=1&schoolTab=messenger&subTab=school",
        urgent: true,
        extraData: {
          monthLabel: monthLabel || "",
          dueDate: fee.paid ? "" : (isPaidSibNsta ? "5 तारीख तक" : "10 तारीख तक"),
          slipType: fee.paid ? "FEE_RECEIPT" : "A6_DEMAND_SLIP",
        },
      }).catch(() => {});
      setSentNstaIds((prev) => ({ ...prev, [fee.studentId]: true }));
      toast.success(`${fee.studentName} को ${fee.paid ? "रसीद" : "फीस स्लिप"} NSTA Messenger पर भेज दी गई!`);
    } catch (err) {
      console.warn("NSTA slip send failed:", err);
      toast.error("NSTA Messenger पर स्लिप भेजने में समस्या आई।");
    } finally {
      setSendingNstaId(null);
    }
  };

  const downloadFeeFile = (fee: MonthlyFee) => {
    const student = students.find(item => item.id === fee.studentId);
    downloadFeeDocument({ fee, student, schoolName, className, feeHistory, schoolDetails });
  };

  // Direct Excel (.csv with UTF-8 BOM) export for due & fee register
  const exportFeeRegisterToExcel = () => {
    const classLabel = (className && className !== "All Classes") ? className : "All_Classes";
    const resolvedSchoolName = schoolName || schoolDetails.schoolName || school?.name || "School";
    
    // Headers
    const headers = [
      "Sr No",
      "Roll No",
      "Admission No",
      "Student Name",
      "Class",
      "Father Name",
      "WhatsApp / Mobile",
      "Expected Monthly Fee (₹)",
      "Arrears / Old Due (₹)",
      "Total Bill (₹)",
      "Paid Amount (₹)",
      "Balance Due (₹)",
      "Payment Status",
      "Payment Date",
      "Receipt No",
      "Payment Mode",
      "Session",
      "Fee Month",
    ];

    const escapeCsv = (val: any) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = fees.map((f, index) => {
      const student = students.find(s => s.id === f.studentId);
      const studentClass = classNames[f.classId] || f.classId || className || "—";
      const totalBill = Number(f.amount || f.monthlyAmount || 0);
      const paidAmt = Number(f.paidAmount !== undefined ? f.paidAmount : (f.paid ? totalBill : 0));
      const balDue = Number(f.balanceDue !== undefined ? f.balanceDue : (f.paid ? 0 : totalBill - paidAmt));
      const statusStr = f.paid ? "PAID (जमा)" : (balDue > 0 ? "DUE (बकाया)" : "UNPAID");
      const paidDt = f.paidDate ? new Date(f.paidDate).toLocaleDateString("en-IN") : "—";
      const receiptNum = f.receiptNo || "—";
      const payMode = f.paymentMode || (f.paid ? "Cash" : "—");

      return [
        index + 1,
        f.rollNo || student?.rollNo || "—",
        student?.admissionNo || "—",
        f.studentName || student?.name || "—",
        studentClass,
        student?.fatherName || "—",
        student?.phone || (f as any).phone || "—",
        Number(f.monthlyAmount || f.amount || 0),
        Number(f.arrearsAmount || 0),
        totalBill,
        paidAmt,
        balDue,
        statusStr,
        paidDt,
        receiptNum,
        payMode,
        sessionId || "2026-2027",
        f.month || month,
      ].map(escapeCsv).join(",");
    });

    // Summary calculation
    const totalExpected = fees.reduce((acc, f) => acc + Number(f.amount || f.monthlyAmount || 0), 0);
    const totalCollected = fees.reduce((acc, f) => {
      const bill = Number(f.amount || f.monthlyAmount || 0);
      return acc + Number(f.paidAmount !== undefined ? f.paidAmount : (f.paid ? bill : 0));
    }, 0);
    const totalPending = fees.reduce((acc, f) => {
      const bill = Number(f.amount || f.monthlyAmount || 0);
      const paid = Number(f.paidAmount !== undefined ? f.paidAmount : (f.paid ? bill : 0));
      return acc + Math.max(0, bill - paid);
    }, 0);

    const summaryRows = [
      "",
      `"SUMMARY / कुल सारांश",,,,,,,,,,,,,,,,,`,
      `"Total Students",${fees.length},,,,,,,,,,,,,,,,,`,
      `"Total Expected Bill (₹)",${totalExpected},,,,,,,,,,,,,,,,,`,
      `"Total Collected (₹)",${totalCollected},,,,,,,,,,,,,,,,,`,
      `"Total Pending Due (₹)",${totalPending},,,,,,,,,,,,,,,,,`,
      `"Exported On","${new Date().toLocaleString("en-IN")}",,,,,,,,,,,,,,,,,`,
      `"School","${resolvedSchoolName}",,,,,,,,,,,,,,,,,`,
    ];

    // Prepend UTF-8 BOM (\uFEFF) so Excel opens seamlessly with special characters
    const csvContent = "\uFEFF" + [headers.map(escapeCsv).join(","), ...rows, ...summaryRows].join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeDate = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `${resolvedSchoolName.replace(/[^a-z0-9-_]+/gi, "_")}_Fee_Due_Register_${classLabel.replace(/[^a-z0-9-_]+/gi, "_")}_${month}_${safeDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadFeeReport = () => {
    const rows = fees.map(f =>
      `<tr style="background:${f.paid ? "#f0fdf4" : "#fff7ed"}">
        <td>${f.rollNo}</td>
        <td>${f.studentName}</td>
        <td>₹${f.amount}</td>
        <td><span style="color:${f.paid ? "green" : "red"};font-weight:bold">${f.paid ? "✓ PAID" : "✗ UNPAID"}</span></td>
        <td>${f.paidDate ? new Date(f.paidDate).toLocaleDateString() : "-"}</td>
        <td>${f.receiptNo || "-"}</td>
      </tr>`
    ).join("");

    const html = `<html><head><meta charset="UTF-8"><title>Fee Report</title>
<style>body{font-family:Arial,sans-serif;padding:24px}h1{color:#1e293b}
.summary{display:flex;gap:24px;margin:16px 0}
.card{background:#f1f5f9;border-radius:8px;padding:12px 20px;text-align:center;flex:1}
.card h3{margin:0;font-size:22px;color:#1e293b}.card p{margin:4px 0;color:#64748b;font-size:12px}
table{width:100%;border-collapse:collapse;margin-top:16px}
th{background:#1e293b;color:white;padding:10px;text-align:left}
td{padding:8px 10px;border-bottom:1px solid #e2e8f0}</style></head>
<body>
<h1>💰 Fee Collection Report</h1>
<p><strong>Class:</strong> ${className || classId} &nbsp;|&nbsp; <strong>Month:</strong> ${month} &nbsp;|&nbsp; <strong>Generated:</strong> ${new Date().toLocaleString()}</p>
<div class="summary">
<div class="card"><h3>₹${totalAmount}</h3><p>Total Expected</p></div>
<div class="card" style="background:#dcfce7"><h3>₹${collectedAmount}</h3><p>Collected</p></div>
<div class="card" style="background:#fee2e2"><h3>₹${pendingAmount}</h3><p>Pending</p></div>
<div class="card"><h3>${paidFees.length}/${fees.length}</h3><p>Students Paid</p></div>
</div>
<table><thead><tr><th>Roll No</th><th>Student Name</th><th>Fee Amount</th><th>Status</th><th>Paid Date</th><th>Receipt No</th></tr></thead>
<tbody>${rows}</tbody></table>
<p style="margin-top:24px;color:#94a3b8;font-size:12px">Generated by IIC×NSTA Smart School System</p>
</body></html>`;

    const blob = new Blob([html], { type: "multipart/related" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Fee_Report_${className || classId}_${month}.mhtml`;
    a.click();
    URL.revokeObjectURL(url);
  };


  const modalStudent = collectingFee ? students.find(s => s.id === collectingFee.studentId) : null;
  const modalTargetClass = collectingFee ? rawClasses.find(c => c.id === collectingFee.classId) : null;
  const modalStruct = modalTargetClass?.feeStructure;
  const isCollectingAdmissionFee = Boolean(
    collectingFee &&
      (collectingFee.feeType === "admission" ||
        collectingFee.receiptCategory === "admission" ||
        String(collectingFee.receiptNo || "").toUpperCase().startsWith("ADM-"))
  );
  const modalMonthly = customMonthlyAmount.trim() !== ""
    ? Math.max(0, Number(customMonthlyAmount) || 0)
    : Number(modalStruct?.tuitionFee || 2000);
  const modalAdm = customIncludeAdmissionFee ? Number(modalStruct?.admissionFee ?? 65000) : 0;
  const modalCau = customIncludeCautionMoney ? Number(modalStruct?.cautionMoney ?? 60000) : 0;
  const modalAnn = customIncludeAnnualCharges ? Number(modalStruct?.annualCharges ?? 23320) : 0;
  const studentBusFee = Number(customBusFeeAmount) || 0;
  const modalBus = customIncludeBusFee ? studentBusFee : 0;
  const modalArrears = Number(collectingFee?.arrearsAmount || 0);

  // Dynamic date-limited discount applies STRICTLY to monthly tuition fee — NEVER to Admission Fee.
  // Discounted Sibling Accounts get concession ONLY if paid on/before 5th of month (no slab fallback after 5th).
  const dayParts = (customPaymentDate || "").split("-");
  const modalPaymentDay = dayParts.length >= 3 ? parseInt(dayParts[2], 10) : new Date().getDate();
  const modalIsFullFree = isFullFreeSiblingStudent(modalStudent);
  const modalIsPaidSib = hasPaidSiblingConcession(modalStudent);
  const modalSibDayDisc = isCollectingAdmissionFee ? 0 : computeSiblingDiscountForDay(modalStudent, modalMonthly, modalPaymentDay);
  const modalSlabMatch = (isCollectingAdmissionFee || modalIsFullFree || modalIsPaidSib)
    ? { matchedSlab: null, discountAmount: 0, label: "" }
    : resolveSlabForDay(feeDiscountSlabs, modalPaymentDay, modalMonthly);
  const isEarlyBirdEligible = !isCollectingAdmissionFee && !modalIsPaidSib && Boolean(modalSlabMatch.matchedSlab && modalSlabMatch.discountAmount > 0);
  const modalEarlyDiscount = (isCollectingAdmissionFee || modalIsPaidSib || modalIsFullFree) ? 0 : modalSlabMatch.discountAmount;

  const modalConcession = Number(customConcession) || 0;
  // For unpaid fees, evaluate dynamically by payment date; retain stored discount only if already paid (never on admission fee)
  const isCurrentStudentDiscountOff = Boolean(
    collectingFee && familyDisabledDiscountIds.includes(collectingFee.studentId)
  );
  const effectiveEarlyDiscount =
    isCollectingAdmissionFee || isCurrentStudentDiscountOff || modalIsPaidSib || modalIsFullFree
      ? 0
      : collectingFee?.paid
      ? Number(collectingFee.earlyDiscount || 0)
      : modalEarlyDiscount;
  const modalSlabValueText = modalIsPaidSib
    ? (modalSibDayDisc > 0 ? `${formatSiblingConcessionLabel(modalStudent) || `₹${modalSibDayDisc}`} (5 तक)` : "5 के बाद OFF समाप्त")
    : modalSlabMatch.matchedSlab
    ? (modalSlabMatch.matchedSlab.discountType === "fixed"
        ? `₹${modalSlabMatch.matchedSlab.discountValue} OFF`
        : `${modalSlabMatch.matchedSlab.discountValue}% OFF`)
    : (effectiveEarlyDiscount > 0 ? `₹${effectiveEarlyDiscount} OFF` : "");
  const modalSlabsSummary = formatSlabsHeadline(feeDiscountSlabs);

  // Date-limited offer applies strictly to regular tuition fee, never to old arrears
  const modalTermItems = Array.isArray(collectingFee?.appliedTermFees) ? collectingFee.appliedTermFees : [];
  const modalTermExtra =
    modalTermItems.reduce((s, it) => s + Number(it.amount || 0), 0) ||
    (Number(collectingFee?.termCampaignAmount || 0) + Number(collectingFee?.deferredAdmissionHeadsAmount || 0));
  const currentMonthTuitionAfterDiscount = Math.max(0, modalMonthly - effectiveEarlyDiscount);
  const modalCurrentMonthGross = modalMonthly + modalAdm + modalCau + modalAnn + modalBus + modalTermExtra;
  const modalGrossTotalBeforeDiscount = modalArrears + modalCurrentMonthGross;

  const modalCurrentMonthBill = Math.max(0, currentMonthTuitionAfterDiscount + modalAdm + modalCau + modalAnn + modalBus + modalTermExtra - (modalConcession > effectiveEarlyDiscount ? modalConcession - effectiveEarlyDiscount : 0));
  const modalTotalBill = modalCurrentMonthBill + modalArrears;
  // Default to 0 (Unpaid) when nothing is typed; only allocates what user explicitly writes or clicks
  const enteredPaid = customPaidAmount.trim() !== "" ? Math.max(0, Number(customPaidAmount)) : 0;
  const remainingBalance = Math.max(0, modalTotalBill - enteredPaid);

  // Assemble all chronological unpaid/arrears months for this student
  const modalUnpaidMonths = React.useMemo<MonthDueItem[]>(() => {
    if (!collectingFee) return [];
    const allMonthsSet = new Set<string>();
    if (collectingFee.arrearsMonths && Array.isArray(collectingFee.arrearsMonths)) {
      collectingFee.arrearsMonths.forEach(m => allMonthsSet.add(m));
    }
    allMonthsSet.add(collectingFee.month);
    const sorted = Array.from(allMonthsSet).sort();
    const localFeeList = getLocalFees(schoolId);

    // Compute arrears breakdown matching modalArrears exactly
    const arrearsMonthsList = sorted.filter(m => m !== collectingFee.month);
    const standardRate = modalMonthly + modalBus;

    const activeCollectingStudent = students.find(st => st.id === collectingFee.studentId);

    // Check if recorded history matches modalArrears exactly
    const histRecords = arrearsMonthsList.map(m => {
      if (m === "0000-BACK-DUE") {
        const backVal = Math.max(0, Number(activeCollectingStudent?.previousSessionDue || 0));
        return { month: m, hist: undefined, alreadyPaid: 0, due: backVal };
      }
      if (m === "0002-DEFERRED-TUITION") {
        const defVal =
          activeCollectingStudent?.advanceMonthlyFeePaid === false
            ? Math.max(0, Number(activeCollectingStudent?.advanceMonthlyFeeDue || 0))
            : 0;
        return { month: m, hist: undefined, alreadyPaid: 0, due: defVal };
      }
      const hist = localFeeList.find(h => h.studentId === collectingFee.studentId && h.month === m)
        || feeHistory.find(h => h.studentId === collectingFee.studentId && h.month === m);
      const priorTermExtra = !hist && activeCollectingStudent
        ? resolveScheduledFeesForStudentMonth({
            student: activeCollectingStudent,
            month: m,
            classObj: modalTargetClass,
            campaigns: termCampaigns,
            feeHistory,
            excludeAdmissionKitFromMonthly: true,
          }).totalExtraHeadsAmount
        : 0;
      const alreadyPaid = Number(hist?.paidAmount || 0);
      const due = hist?.balanceDue !== undefined
        ? Number(hist.balanceDue)
        : (hist?.paid ? 0 : Number(hist?.amount || hist?.monthlyAmount || (standardRate + priorTermExtra)));
      return { month: m, hist, alreadyPaid, due };
    });

    const sumHistDues = histRecords.reduce((acc, h) => acc + h.due, 0);
    const useDirectHist = sumHistDues === modalArrears && sumHistDues > 0;

    // If history sum does not match actual modalArrears, allocate modalArrears chronologically (preserving exact synthetic due items first)
    let arrearsRemaining = modalArrears;
    const allocatedArrearsMap = new Map<string, number>();
    arrearsMonthsList.forEach((m, idx) => {
      if (m === "0000-BACK-DUE" || m === "0001-ADM-DUE" || m === "0002-DEFERRED-TUITION") {
        const exactVal = Math.min(arrearsRemaining, histRecords.find(h => h.month === m)?.due || 0);
        allocatedArrearsMap.set(m, exactVal);
        arrearsRemaining = Math.max(0, arrearsRemaining - exactVal);
        return;
      }
      const isLastArrears = idx === arrearsMonthsList.length - 1;
      const alloc = isLastArrears
        ? Math.max(0, arrearsRemaining)
        : Math.min(standardRate, Math.max(0, arrearsRemaining));
      allocatedArrearsMap.set(m, alloc);
      arrearsRemaining = Math.max(0, arrearsRemaining - alloc);
    });

    return sorted
      .map(m => {
        const isCurrent = m === collectingFee.month;
        if (isCurrent) {
          return {
            month: m,
            label: formatMonthLabel(m),
            monthlyAmount: modalMonthly,
            totalDue: modalCurrentMonthBill,
            alreadyPaid: 0,
            totalBill: modalCurrentMonthBill,
          };
        }

        const histItem = histRecords.find(h => h.month === m);
        const alreadyPaid = histItem?.alreadyPaid || 0;
        const due = useDirectHist
          ? (histItem?.due || 0)
          : (allocatedArrearsMap.get(m) ?? 0);

        return {
          month: m,
          label: formatMonthLabel(m),
          monthlyAmount: (m === "0000-BACK-DUE" || m === "0001-ADM-DUE") ? due : Number(histItem?.hist?.monthlyAmount || standardRate),
          totalDue: due,
          alreadyPaid,
          totalBill: (m === "0000-BACK-DUE" || m === "0001-ADM-DUE") ? due : Math.max(due, Number(histItem?.hist?.amount || standardRate)),
        };
      })
      .filter(item => item.totalDue > 0 || item.month === collectingFee.month);
  }, [collectingFee, modalMonthly, modalCurrentMonthBill, modalBus, modalArrears, schoolId, feeHistory, students]);

  const modalFifoResult = React.useMemo<FifoPaymentResult | null>(() => {
    if (!collectingFee || modalUnpaidMonths.length === 0) return null;
    return calculateFifoAllocation({
      unpaidMonths: modalUnpaidMonths,
      paymentAmount: enteredPaid,
      upcomingMonthRate: modalMonthly,
    });
  }, [collectingFee, modalUnpaidMonths, enteredPaid, modalMonthly]);

  const modalAdvancePlan = React.useMemo<SingleAdvancePlanResult | null>(() => {
    if (!collectingFee || modalUnpaidMonths.length === 0) return null;
    const permDisc = computeSiblingDiscountForDay(modalStudent, modalMonthly, modalPaymentDay);
    const futureRate = Math.max(0, modalMonthly + modalBus - permDisc);
    return computeSingleStudentAdvancePlan({
      studentId: collectingFee.studentId,
      unpaidMonths: modalUnpaidMonths,
      paymentAmount: enteredPaid,
      upcomingMonthRate: futureRate,
      currentMonth: collectingFee.month,
      paidAtIso: customPaymentDate,
      initialArrears: modalArrears,
      feeHistory,
    });
  }, [collectingFee, modalUnpaidMonths, enteredPaid, modalStudent, modalMonthly, modalBus, customPaymentDate, modalArrears, feeHistory]);

  const modalFamilyGroup = React.useMemo(() => {
    if (!collectingFee) return null;
    const { families: groups } = groupAllSchoolSiblings(students);
    return groups.find((g) => g.students.some((m) => m.id === collectingFee.studentId)) || null;
  }, [collectingFee, students]);

  const modalFamilySiblingsInputs = React.useMemo<FamilySiblingInput[]>(() => {
    if (!collectingFee || !modalFamilyGroup || modalFamilyGroup.students.length < 2) return [];
    const activeIds = familyOrderIds.filter((id) => familySelectedIds.includes(id));
    const localFeeList = getLocalFees(schoolId);
    const famPayDay = getIstDayOfMonth(customPaymentDate || undefined);
    const out: FamilySiblingInput[] = [];
    for (const sid of activeIds) {
      const st = students.find((s) => s.id === sid);
      if (!st) continue;
      const sibFee = fees.find((f) => f.studentId === sid);
      const cls = rawClasses.find((c) => c.id === st.classId);
      const struct = cls?.feeStructure;
      const baseM = Number(sibFee?.monthlyAmount ?? struct?.tuitionFee ?? cls?.defaultFee ?? 2000);
      const isDiscOff = familyDisabledDiscountIds.includes(sid);
      const permD = (isDiscOff || isFullFreeSiblingStudent(st))
        ? (isFullFreeSiblingStudent(st) && !isDiscOff ? baseM : 0)
        : computeSiblingDiscountForDay(st, baseM, famPayDay);
      const busAmt = sibFee?.includeBusFee || st.usesBus ? Number(sibFee?.busFeeAmount || st.busFee || struct?.busFee || 1000) : 0;
      const upcRate = Math.max(0, baseM - permD + busAmt);

      const mSet = new Set<string>(sibFee?.arrearsMonths || []);
      mSet.add(collectingFee.month);
      const sortedM = Array.from(mSet).sort();
      const termExtraSib = Number(sibFee?.termCampaignAmount || 0) + Number(sibFee?.deferredAdmissionHeadsAmount || 0);
      const isSibFeePaid = Boolean(sibFee?.paid && (!sibFee.balanceDue || sibFee.balanceDue <= 0));
      const isSibPureUnpaid = !sibFee || (!sibFee.paid && Number(sibFee.paidAmount || 0) === 0);
      const rawExistingDue = isSibFeePaid
        ? 0
        : isSibPureUnpaid
        ? Math.max(0, baseM + busAmt + termExtraSib - permD)
        : Math.max(0, Number(sibFee?.balanceDue ?? Math.max(0, baseM + busAmt + termExtraSib - permD)));
      const savedConcession = sibFee && !sibFee.paid
        ? Math.max(Number(sibFee.concession || 0), Number(sibFee.earlyDiscount || 0))
        : 0;
      const curDueAmt = isDiscOff && sibFee && !sibFee.paid
        ? Math.max(rawExistingDue + savedConcession, Math.max(0, baseM + busAmt + termExtraSib - Number(sibFee.paidAmount || 0)))
        : rawExistingDue;

      const uMonths: MonthDueItem[] = sortedM
        .map((m) => {
          if (m === collectingFee.month) {
            return {
              month: m,
              label: formatMonthLabel(m),
              monthlyAmount: baseM,
              totalDue: curDueAmt,
              alreadyPaid: Number(sibFee?.paidAmount || 0),
              totalBill: curDueAmt,
            };
          }
          if (m === "0000-BACK-DUE") {
            const v = Math.max(0, Number(st.previousSessionDue || 0));
            return { month: m, label: formatMonthLabel(m), monthlyAmount: v, totalDue: v, alreadyPaid: 0, totalBill: v };
          }
          const hist = localFeeList.find((h) => h.studentId === sid && h.month === m) || feeHistory.find((h) => h.studentId === sid && h.month === m);
          const dueVal = hist?.balanceDue !== undefined ? Number(hist.balanceDue) : (hist?.paid ? 0 : (isFullFreeSiblingStudent(st) ? 0 : baseM + busAmt));
          return {
            month: m,
            label: formatMonthLabel(m),
            monthlyAmount: baseM,
            totalDue: dueVal,
            alreadyPaid: Number(hist?.paidAmount || 0),
            totalBill: dueVal,
          };
        })
        .filter((item) => item.totalDue > 0 || (item.month === collectingFee.month && curDueAmt > 0));

      out.push({
        student: st,
        className: classNames[st.classId] || st.className || "Class",
        unpaidMonths: uMonths,
        upcomingMonthRate: upcRate,
        concessionThisCycle: isDiscOff ? 0 : Number(sibFee?.paid ? (sibFee.concession || permD) : permD),
      });
    }
    return out;
  }, [collectingFee, modalFamilyGroup, familyOrderIds, familySelectedIds, familyDisabledDiscountIds, schoolId, students, fees, rawClasses, feeHistory, classNames, customPaymentDate]);

  const modalFamilySettlement = React.useMemo<FamilySettlementResult | null>(() => {
    if (!collectingFee || !familyModeEnabled || modalFamilySiblingsInputs.length === 0) return null;
    return calculateFamilyHorizontalSettlement({
      siblings: modalFamilySiblingsInputs,
      paymentAmount: enteredPaid,
      currentMonth: collectingFee.month,
      paidAtIso: customPaymentDate,
      feeHistory,
    });
  }, [collectingFee, familyModeEnabled, modalFamilySiblingsInputs, enteredPaid, customPaymentDate, feeHistory]);

  const computeFamilyDueWithOverrides = (
    targetSelectedIds: string[],
    disabledDiscIds: string[],
    payDayOverride?: number
  ) => {
    if (!modalFamilyGroup || !collectingFee) return 0;
    const famDay = payDayOverride ?? getIstDayOfMonth(customPaymentDate || undefined);
    return targetSelectedIds.reduce((sum, sid) => {
      const st = students.find((x) => x.id === sid);
      if (!st) return sum;
      const mf = fees.find((x) => x.studentId === sid);
      const cls = rawClasses.find((c) => c.id === st.classId);
      const struct = cls?.feeStructure;
      const baseM = Number(mf?.monthlyAmount ?? struct?.tuitionFee ?? cls?.defaultFee ?? 2000);
      const busAmt = mf?.includeBusFee || st.usesBus ? Number(mf?.busFeeAmount || st.busFee || struct?.busFee || 1000) : 0;
      const termExtraSib = Number(mf?.termCampaignAmount || 0) + Number(mf?.deferredAdmissionHeadsAmount || 0);
      const isOff = disabledDiscIds.includes(sid);
      const permD = (isOff || isFullFreeSiblingStudent(st))
        ? (isFullFreeSiblingStudent(st) && !isOff ? baseM : 0)
        : computeSiblingDiscountForDay(st, baseM, famDay);
      const upcRate = Math.max(0, baseM - permD + busAmt);
      if (!mf) return sum + upcRate;
      if (mf.paid && (!mf.balanceDue || mf.balanceDue <= 0)) return sum;
      if (!mf.paid && Number(mf.paidAmount || 0) === 0) {
        const netCur = Math.max(0, baseM + busAmt + termExtraSib - permD);
        return sum + netCur + Number(mf.arrearsAmount || 0);
      }
      const baseDue = Math.max(0, Number(mf.balanceDue ?? mf.amount ?? upcRate));
      const savedConc = Math.max(Number(mf.concession || 0), Number(mf.earlyDiscount || 0));
      const curAdjusted = isOff
        ? Math.max(baseDue + savedConc, Math.max(0, baseM + busAmt + termExtraSib - Number(mf.paidAmount || 0)))
        : baseDue;
      return sum + curAdjusted + Number(mf.arrearsAmount || 0);
    }, 0);
  };

  const handleOpenModalFamilySlip = () => {
    if (!collectingFee || !modalFamilyGroup) return;
    const inputs = modalFamilySiblingsInputs;
    if (inputs.length === 0) {
      toast.info("Kam se kam 1 baccha chunein.");
      return;
    }
    const primaryStu = inputs[0].student;
    const rows = inputs.map((inp) => {
      const mf = fees.find((x) => x.studentId === inp.student.id);
      const alreadyPaid = Number(mf?.paidAmount || 0);
      const isPaid = Boolean(mf?.paid && Number(mf?.balanceDue || 0) === 0);
      const isPureUnpaid = !isPaid && alreadyPaid === 0;
      // On unpaid demand slips, show 100% gross fee (never pre-subtract sibling or early discount)
      const dueBefore = isPureUnpaid
        ? inp.unpaidMonths.reduce((s, u) => s + Math.max(0, Number(u.totalDue || 0)), 0) + (isFullFreeSiblingStudent(inp.student) ? 0 : inp.concessionThisCycle)
        : inp.unpaidMonths.reduce((s, u) => s + Math.max(0, Number(u.totalDue || 0)), 0);
      const appliedConForSlip = isPureUnpaid
        ? (isFullFreeSiblingStudent(inp.student) ? inp.concessionThisCycle : 0)
        : inp.concessionThisCycle;
      const isPartial = Boolean(!isPaid && alreadyPaid > 0 && dueBefore > 0);
      const paidNow = isPaid ? Math.max(inp.upcomingMonthRate, alreadyPaid) : alreadyPaid;
      return {
        inp,
        mf,
        dueBefore,
        appliedConForSlip,
        alreadyPaid,
        isPaid,
        isPartial,
        paidNow,
      };
    });

    const anyUnpaid = rows.some((r) => r.dueBefore > 0);
    const totalDueBefore = rows.reduce((s, r) => s + r.dueBefore, 0);
    const totalPaidAlready = rows.reduce((s, r) => s + r.alreadyPaid, 0);

    const famSummary = rows.map((r) => ({
      studentId: r.inp.student.id,
      studentName: r.inp.student.name,
      className: r.inp.className,
      rollNo: r.inp.student.rollNo,
      admissionNo: r.inp.student.admissionNo,
      monthlyRate: r.inp.upcomingMonthRate + r.appliedConForSlip,
      grossDue: r.dueBefore + r.appliedConForSlip,
      concession: r.appliedConForSlip,
      alreadyPaid: r.alreadyPaid,
      dueBefore: r.dueBefore,
      netDueBefore: r.dueBefore,
      paidNow: r.paidNow,
      paidThisTime: r.paidNow,
      balanceAfter: r.dueBefore,
      status: (r.isPaid ? "FULL_PAID" : r.isPartial ? "PARTIAL" : "UNPAID") as "FULL_PAID" | "PARTIAL" | "UNPAID",
      statusLabel: r.isPaid ? "✓ Full Paid" : r.isPartial ? `आंशिक ₹${r.dueBefore}` : `बकाया ₹${r.dueBefore}`,
    }));

    const items = rows.map((r, idx) => ({
      id: `mod_fam_slip_${r.inp.student.id}`,
      slNo: idx + 1,
      description: `${r.inp.student.name} (${r.inp.className})`,
      due: r.dueBefore > 0 ? r.dueBefore + r.appliedConForSlip : r.inp.upcomingMonthRate + r.appliedConForSlip,
      con: r.appliedConForSlip,
      paid: r.paidNow,
    }));

    const combinedSlip: MonthlyFee = {
      ...collectingFee,
      schoolId,
      sessionId: sessionId || "2026-27",
      studentId: primaryStu.id,
      studentName: `${inputs.map((x) => x.student.name).join(" + ")} (${inputs.length} Siblings)`,
      classId: primaryStu.classId,
      className: Array.from(new Set(inputs.map((x) => x.className))).join(" / "),
      rollNo: inputs.map((x) => x.student.rollNo).filter(Boolean).join(", "),
      month: collectingFee.month,
      monthlyAmount: totalDueBefore,
      amount: totalDueBefore,
      paid: !anyUnpaid,
      paidAmount: anyUnpaid ? totalPaidAlready : rows.reduce((s, r) => s + r.paidNow, 0),
      balanceDue: totalDueBefore,
      receiptNo: anyUnpaid
        ? `FAM-SLIP-${collectingFee.month}`
        : (rows.find((r) => r.mf?.receiptNo)?.mf?.receiptNo || `FAM-RCP-${collectingFee.month}`),
      familyGroupId: modalFamilyGroup.id,
      familyReceiptNo: `FAM-${collectingFee.month}`,
      familyMembersSummary: famSummary,
      items,
      paidDate: anyUnpaid ? undefined : (rows.find((r) => r.mf?.paidDate)?.mf?.paidDate || new Date().toISOString()),
    };

    setDpsModalFormat(anyUnpaid ? "a6" : "4in1");
    setDpsReceiptFee(combinedSlip);
  };

  const admCurrentStudent = students.find((st) => st.id === admSelectedStudentId);

  const tagadaRows = React.useMemo<TagadaStudentFeeRow[]>(() => {
    const feeByStu = new Map<string, MonthlyFee>();
    for (const f of fees) {
      if (f?.studentId) feeByStu.set(f.studentId, f);
    }
    return students
      .filter((st) => {
        if (!st?.id) return false;
        if (classId && classId !== "All Classes") {
          const targetClassLabel =
            (className && className !== "All Classes" ? className : classNames[classId]) || "";
          return isStudentInClass(st, classId, targetClassLabel);
        }
        return true;
      })
      .map((st) => {
        const fee = feeByStu.get(st.id) || null;
        const dueAmount = fee
          ? fee.paid && (!fee.balanceDue || fee.balanceDue <= 0)
            ? 0
            : Math.max(0, Number(fee.balanceDue ?? fee.amount ?? 0))
          : 0;
        const resolvedClassName =
          classNames[st.classId] || st.className || fee?.className || "Class";
        const phone = String(st.phone || st.whatsappNo || (fee as any)?.phone || "").trim();
        const unpaidMonthsCount =
          dueAmount > 0 ? (fee?.arrearsMonths?.length || 0) + 1 : 0;
        return {
          student: st,
          fee,
          className: resolvedClassName,
          phone,
          dueAmount,
          unpaidMonthsCount,
        };
      });
  }, [students, fees, classId, classNames]);

  const tagadaCallTodayCount = React.useMemo(() => {
    const todayYmd = getLocalTodayYmd();
    const recMap = new Map(feeCallFollowUps.map((r) => [r.studentId, r]));
    const familyGroups = buildFamilyTagadaGroups(tagadaRows, recMap, todayYmd);
    let count = 0;
    for (const g of familyGroups) {
      if (g.bucket === "BROKEN_PROMISE" || g.bucket === "CALL_TODAY") count++;
    }
    return count;
  }, [tagadaRows, feeCallFollowUps]);

  if (showClassFeeAlertModal) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <LazyPanelBoundary title="Class Fee Alerts">
          <ClassFeeAlertBroadcastModal
            asPage={true}
            isOpen={true}
            onClose={() => {
              setShowClassFeeAlertModal(false);
              if ((exitOnToolClose || initialTool === "fee_alert") && onBack) {
                onBack();
              }
            }}
            school={school || { id: schoolId, name: schoolName || "School" }}
            students={students}
            fees={fees}
            classes={rawClasses}
            currentMonth={month}
            onSuccess={(msg) => setPushBannerMsg(msg)}
            onViewStudentFeeSlip={(f, st) => {
              setDpsReceiptFee(f);
              setSelectedStudentForModal(st);
            }}
          />
        </LazyPanelBoundary>
        {dpsReceiptFee && (
          <Suspense fallback={null}>
            <OfficialFeeReceiptModal
              isOpen={Boolean(dpsReceiptFee)}
              onClose={() => setDpsReceiptFee(null)}
              school={{
                ...(school || {}),
                id: schoolId,
                name: schoolDetails.schoolName || school?.name || "School",
                address: schoolDetails.address || school?.address || "Institutional Academic Campus, Educational Zone",
                logoUrl: getSavedSchoolLogo(schoolDetails.logoUrl || school?.logoUrl),
                phone: schoolDetails.phone || school?.phone || school?.mobile,
                email: schoolDetails.email || school?.email,
                principalName: schoolDetails.principalName || school?.principalName,
                principalSignatureUrl: schoolDetails.principalSignatureUrl || school?.principalSignatureUrl,
                directorName: schoolDetails.directorName || school?.directorName,
                directorSignatureUrl: schoolDetails.directorSignatureUrl || school?.directorSignatureUrl,
                managerName: schoolDetails.managerName || school?.managerName,
                managerPhone: schoolDetails.managerPhone || school?.managerPhone,
                managerSignatureUrl: schoolDetails.managerSignatureUrl || school?.managerSignatureUrl,
                accountantName: schoolDetails.accountantName || school?.accountantName,
                accountantSignatureUrl: schoolDetails.accountantSignatureUrl || school?.accountantSignatureUrl,
                signatureRouting: schoolDetails.signatureRouting ?? liveSchool?.signatureRouting ?? school?.signatureRouting,
              } as any}
              fee={dpsReceiptFee}
              student={students.find((s) => s.id === dpsReceiptFee.studentId)}
              className={className && className !== "All Classes" ? className : (classNames[dpsReceiptFee.classId] || "Class 6-B")}
              sessionName={formatAcademicSession(sessionId || "2026-27")}
              feeHistory={feeHistory}
              initialFormat={dpsModalFormat}
            />
          </Suspense>
        )}
      </div>
    );
  }

  if (showTermSchedulerModal) {
    return (
      <LazyPanelBoundary title="Fee Term Scheduler">
        <FeeTermSchedulerModal
          asPage={true}
          isOpen={true}
          onClose={() => {
            setShowTermSchedulerModal(false);
            if (exitOnToolClose && initialTool === "term_scheduler" && onBack) onBack();
          }}
          schoolId={schoolId}
          school={liveSchool || school}
          classes={rawClasses}
          students={students}
          feeHistory={feeHistory}
          currentMonth={month}
          sessionId={sessionId}
          actorName={actorName}
          initialClassId={classId}
          onCampaignsUpdated={(nextCampaigns) => {
            setTermCampaigns(nextCampaigns);
            setLiveSchool((prev) => (prev ? { ...prev, feeTermCampaigns: nextCampaigns } : prev));
            void loadData(true, nextCampaigns);
          }}
          onPlansUpdated={(nextPlans, nextCampaigns) => {
            setTermCampaigns(nextCampaigns);
            setLiveSchool((prev) =>
              prev
                ? { ...prev, feeTypeSchedulePlans: nextPlans, feeTermCampaigns: nextCampaigns }
                : ({
                    id: schoolId,
                    name: schoolName || "School",
                    feeTypeSchedulePlans: nextPlans,
                    feeTermCampaigns: nextCampaigns,
                  } as School)
            );
            void loadData(true, nextCampaigns);
          }}
          onStudentDeferredUpdated={(stuId, patch) => {
            setStudents((prev) => prev.map((st) => (st.id === stuId ? { ...st, ...patch } : st)));
            void loadData(true);
          }}
        />
      </LazyPanelBoundary>
    );
  }

  if (showAdmissionKitModal) {
    return (
      <LazyPanelBoundary title="Admission Kit">
        <AdmissionKitManager
          school={(liveSchool || school || { id: schoolId, name: schoolName || "School" }) as School}
          students={students}
          classes={rawClasses}
          sessionId={sessionId}
          actorName={actorName}
          isAdmin={true}
          initialTab="one_time"
          initialStudentId={admissionKitInitialStudentId}
          onBack={() => {
            setShowAdmissionKitModal(false);
            setAdmissionKitInitialStudentId("");
          }}
          onOpenTermPlanner={() => {
            setShowAdmissionKitModal(false);
            setShowTermSchedulerModal(true);
          }}
          onSchoolUpdated={(patch) => {
            if (patch.feeTermCampaigns) setTermCampaigns(patch.feeTermCampaigns);
            setLiveSchool((prev) =>
              prev
                ? { ...prev, ...patch }
                : ({ id: schoolId, name: schoolName || "School", ...patch } as School)
            );
            void loadData(true, patch.feeTermCampaigns);
          }}
          onClassUpdated={(cid, fs) => {
            setRawClasses((prev) =>
              prev.map((c) => (c.id === cid ? { ...c, feeStructure: fs, defaultFee: fs.tuitionFee || c.defaultFee } : c))
            );
          }}
          onStudentUpdated={(updated) => {
            setStudents((prev) =>
              prev.some((s) => s.id === updated.id)
                ? prev.map((s) => (s.id === updated.id ? updated : s))
                : [updated, ...prev]
            );
            void loadData(true);
          }}
        />
      </LazyPanelBoundary>
    );
  }

  if (showFeeTagadaModal) {
    if (!canUseFeeTagada) {
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-8 flex items-center justify-center">
          <div className="w-full max-w-xl">
            <EliteFeatureLockCard
              title="Fee Tagada & Offline SIM Caller"
              description="Defaulter call queue, parent promise dates, post-call follow-up sync aur SIM Caller ID sirf Elite / Supreme Plan schools ke liye uplabdh hai."
              highlights={[
                "Priority Fee Defaulter Call Queue & Promise Dates",
                "Family / Sibling Combined Tagada Calling",
                "Truecaller-style Offline SIM Caller ID & UPI QR",
              ]}
              onBack={() => {
                setShowFeeTagadaModal(false);
                if (exitOnToolClose && initialTool === "fee_tagada" && onBack) onBack();
              }}
            />
          </div>
        </div>
      );
    }
    return (
      <>
        <LazyPanelBoundary title="Fee Tagada Caller">
          <FeeTagadaCallerPage
            asPage={true}
            schoolId={schoolId}
            schoolName={schoolDetails.schoolName || schoolName || school?.name || "School"}
            schoolUpiId={schoolDetails.upiId || school?.upiId || ""}
            actorName={actorName}
            actorId={adminId}
            actorRole={userRole}
            classes={rawClasses}
            rows={tagadaRows}
            onBack={() => {
              setShowFeeTagadaModal(false);
              if (exitOnToolClose && initialTool === "fee_tagada" && onBack) onBack();
            }}
            onCollectFee={(row) => {
              setShowFeeTagadaModal(false);
              if (row.fee) {
                handleOpenPaymentModal(row.fee);
              } else {
                toast.info("Iss student ka current month fee card open karein.");
              }
            }}
            onCollectFamily={(selectedRows) => {
              const firstWithFee = selectedRows.find((r) => r.fee) || selectedRows[0];
              if (!firstWithFee) return;
              const targetFee = firstWithFee.fee || fees.find((f) => f.studentId === firstWithFee.student.id);
              if (!targetFee) {
                toast.info("Pehle fee list load hone dein.");
                return;
              }
              setShowFeeTagadaModal(false);
              handleOpenPaymentModal(targetFee, {
                startFamilyMode: true,
                selectedSiblingIds: selectedRows.map((r) => r.student.id),
              });
            }}
            onOpenWhatsApp={(row) => {
              if (row.fee) {
                sendDueSlipOnWhatsApp(row.fee);
              }
            }}
          />
        </LazyPanelBoundary>
        {whatsappModalTarget && whatsappTargetOptions && whatsappTargetMeta && (
          <Suspense fallback={null}>
            <WhatsAppShareModal
              isOpen={Boolean(whatsappModalTarget)}
              onClose={() => setWhatsappModalTarget(null)}
              studentName={whatsappModalTarget.student?.name || whatsappModalTarget.fee.studentName || "Student"}
              parentPhone={whatsappTargetMeta.rawPhone || whatsappModalTarget.student?.phone || ""}
              className={whatsappTargetOptions.className}
              rollNo={whatsappModalTarget.student?.rollNo || whatsappModalTarget.fee.rollNo}
              admissionNo={whatsappModalTarget.student?.admissionNo}
              fatherName={whatsappModalTarget.student?.fatherName}
              receiptNo={whatsappModalTarget.fee.receiptNo || whatsappTargetMeta.receiptData.receiptNo}
              title={whatsappModalTarget.isDueDemand ? "Fee Due Demand Slip (बकाया पर्ची)" : "Official Fee Payment Receipt (रसीद)"}
              formattedMessage={whatsappTargetMeta.message}
              isDueDemand={whatsappModalTarget.isDueDemand}
              totalAmount={whatsappTargetMeta.totalBill}
              paidAmount={whatsappTargetMeta.paidAmount}
              balanceDue={whatsappTargetMeta.balanceDue}
              generatePdfBlob={() => generateFeeDocumentPdfBlob(whatsappTargetOptions)}
            />
          </Suspense>
        )}
      </>
    );
  }

  if (showSessionRegisterModal) {
    return (
      <LazyPanelBoundary title="Session Monthly Fee Register">
        <SessionMonthlyFeeRegister
          schoolId={schoolId}
          sessionId={sessionId}
          sessionName={activeSessionObj?.name || (liveSchool || school)?.session}
          activeSession={activeSessionObj}
          school={liveSchool || school}
          schoolName={schoolDetails.schoolName || schoolName || school?.name}
          initialClassId={classId}
          onBack={() => {
            setShowSessionRegisterModal(false);
            if (exitOnToolClose && initialTool === "session_register" && onBack) onBack();
          }}
          onCollectStudentFee={(targetStudent, targetMonth) => {
            const matchedFee = fees.find((f) => f.studentId === targetStudent.id);
            if (matchedFee && (!targetMonth || targetMonth === month)) {
              setShowSessionRegisterModal(false);
              handleOpenPaymentModal(matchedFee, { studentOverride: targetStudent });
              return;
            }
            if (targetMonth && targetMonth !== month) {
              setMonth(targetMonth);
            }
            const fallbackFee = {
              schoolId,
              sessionId,
              studentId: targetStudent.id,
              studentName: targetStudent.name,
              rollNo: targetStudent.rollNo,
              classId: targetStudent.classId,
              month: targetMonth || month,
              monthlyAmount: targetStudent.monthlyFee || 2000,
              amount: targetStudent.monthlyFee || 2000,
              paid: false,
              paidAmount: 0,
              balanceDue: targetStudent.monthlyFee || 2000,
            } as MonthlyFee;
            setShowSessionRegisterModal(false);
            handleOpenPaymentModal(fallbackFee, { studentOverride: targetStudent });
          }}
        />
      </LazyPanelBoundary>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
            aria-label="Go back"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
        <div className="flex-1 min-w-[160px]">
          <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
            {className || "All Classes"} — Fee Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {students.length} students enrolled
          </p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 relative w-full sm:w-auto justify-end">
          {/* Quick Search */}
          <div className="relative hidden sm:block">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search student or roll..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-white/20 w-40 lg:w-52"
            />
          </div>

          {/* Quick Fee Tagada Offline Caller (Elite Only) */}
          <button
            type="button"
            onClick={() => setShowFeeTagadaModal(true)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-white text-xs font-bold transition-colors active:scale-95 cursor-pointer whitespace-nowrap shadow-xs ${
              canUseFeeTagada
                ? "bg-emerald-600 hover:bg-emerald-700"
                : "bg-slate-700 hover:bg-slate-800 border border-amber-500/40"
            }`}
            title={
              canUseFeeTagada
                ? "Offline Fee Tagada Caller & Promise Date Scheduler"
                : "Elite Plan Required: Fee Tagada Caller"
            }
          >
            <PhoneCall className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Fee Tagada</span>
            {!canUseFeeTagada ? (
              <Lock className="w-3 h-3 text-amber-300 shrink-0" />
            ) : tagadaCallTodayCount > 0 ? (
              <span className="font-mono text-[10px] bg-rose-600 text-white px-1.5 py-0.2 rounded-full">
                {tagadaCallTodayCount}
              </span>
            ) : null}
          </button>

          {/* UPI Screenshot Verification Queue Button */}
          <button
            type="button"
            onClick={() => setShowUpiApprovals((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-bold transition-colors active:scale-95 cursor-pointer whitespace-nowrap shadow-xs ${
              showUpiApprovals
                ? "bg-amber-500 text-slate-950"
                : pendingUpiCount > 0
                ? "bg-amber-50 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40"
                : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
            title="Parent UPI Screenshot Verification & 1-Click Receipt"
          >
            <QrCode className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">UPI Verify</span>
            {pendingUpiCount > 0 && (
              <span className="font-mono text-[10px] bg-amber-600 text-white px-1.5 py-0.2 rounded-full tabular-nums">
                {pendingUpiCount}
              </span>
            )}
          </button>

          {/* Quick Fee Types & Term Planner Launcher */}
          <button
            type="button"
            onClick={() => setShowTermSchedulerModal(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors active:scale-95 cursor-pointer whitespace-nowrap shadow-xs"
            title="हर Fee Type का अलग पेज: Class-wise अलग रेट, Term/किस्त, Month व Reg-Only Auto-Add सेट करें"
          >
            <CalendarClock className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Fee Types<span className="hidden sm:inline"> &amp; Terms</span></span>
            {termCampaigns.filter((c) => c.active !== false && c.targetMonth === month).length > 0 && (
              <span className="font-mono text-[10px] bg-white/20 px-1.5 py-0.2 rounded">
                {termCampaigns.filter((c) => c.active !== false && c.targetMonth === month).length}
              </span>
            )}
          </button>

          {/* Quick Admission Kit Control & Tracker Launcher */}
          <button
            type="button"
            onClick={() => {
              setAdmissionKitInitialStudentId("");
              setShowAdmissionKitModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors active:scale-95 cursor-pointer whitespace-nowrap shadow-xs"
            title="Admission & Kit Desk: बकाया Admission/Kit आइटम चुनकर अलग जमा करें व Slip निकालें"
          >
            <Package className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Admission Kit</span>
          </button>

          {/* Session Monthly Fee Register (All Students + Class Filter) */}
          <button
            type="button"
            onClick={() => setShowSessionRegisterModal(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors active:scale-95 cursor-pointer whitespace-nowrap shadow-xs"
            title="सभी छात्रों का पूरे सेशन का महीने-वार फीस रिकॉर्ड (जमा व बाकी) क्लास-वार या बिना फ़िल्टर के देखें"
          >
            <CalendarRange className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Session List</span>
          </button>

          {/* Quick Fee Slip Templates Studio */}
          <button
            type="button"
            onClick={() => setShowTemplateStudio(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-indigo-700 text-white text-xs font-black transition-colors active:scale-95 cursor-pointer whitespace-nowrap shadow-xs"
            title="Fee Receipt / Demand Slip के 10+ Templates और Colors बदलें"
          >
            <Palette className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="hidden md:inline">Templates (10+)</span>
          </button>

          {/* Monthly Discount & Concession Audit Report */}
          <button
            type="button"
            onClick={() => {
              setDiscountReportMonth(month);
              setDiscountReportTagFilter("ALL");
              setShowDiscountReportModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-300 text-xs font-bold transition-colors active:scale-95 cursor-pointer whitespace-nowrap"
            title="मासिक Discount & Concession Report (5-Tarikh, 10-Tarikh 5%, Grace Override CSV / PDF)"
          >
            <IndianRupee className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Discount Report</span>
          </button>

          {/* AI Offline Fee Copy Register Scanner */}
          <button
            type="button"
            onClick={() => setShowFeeCopyScannerModal(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 hover:opacity-95 text-white text-xs font-black transition-all active:scale-95 cursor-pointer whitespace-nowrap shadow-xs"
            title="ऑफलाइन फीस कॉपी की फोटो स्कैन करें — AI नाम पढ़कर सुनाएगा और Confirm पर सबका फीस जमा कर देगा"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">AI Copy Scan</span>
          </button>

          {/* Quick Excel Export */}
          <button
            type="button"
            onClick={exportFeeRegisterToExcel}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors active:scale-95 cursor-pointer whitespace-nowrap"
            title="Download complete Fee Due Register (.CSV for Excel)"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="hidden md:inline">Export CSV</span>
          </button>
        </div>
      </div>

      <div className="px-1 py-3 sm:p-5 space-y-4 max-w-5xl mx-auto">
        {!isMonthlyBillingActiveForMonth(billingSchedule, month, getLocalTodayYmd()) && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-extrabold">Pre-Billing Period ({formatYearMonthLabel(month) || month}): </span>
              <span>
                Is school ka Monthly Fee slip release{" "}
                <strong>
                  {billingSchedule.monthlyFeeSlipStartDate ||
                    formatYearMonthLabel(billingSchedule.monthlyFeeStartMonth)}
                </strong>{" "}
                se start hona set hai
                {billingSchedule.schoolOpeningDate || billingSchedule.classesStartDate
                  ? ` (${[
                      billingSchedule.schoolOpeningDate ? `Opening: ${billingSchedule.schoolOpeningDate}` : "",
                      billingSchedule.classesStartDate ? `Padhai Start: ${billingSchedule.classesStartDate}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")})`
                  : ""}. Abhi is mahine ke liye automatic monthly fee ya WhatsApp monthly slip nahi banega.
              </span>
            </div>
          </div>
        )}
        {feeError && (
          <div role="alert" className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-xs sm:text-sm text-red-800 dark:text-red-200">
            {feeError}
          </div>
        )}
        {pushBannerMsg && (
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 p-3 text-xs font-semibold text-indigo-900 dark:text-indigo-200 flex items-center justify-between gap-2">
            <span>{pushBannerMsg}</span>
            <button onClick={() => setPushBannerMsg(null)} className="text-indigo-500 hover:text-indigo-800 dark:hover:text-indigo-100 cursor-pointer px-1">✕</button>
          </div>
        )}

        {pendingUpiCount > 0 && !showUpiApprovals && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-600/50 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-950 dark:text-amber-200">
                {pendingUpiCount} UPI Payment Screenshot{pendingUpiCount > 1 ? "s" : ""} Pending Verification
              </p>
              <p className="text-[11px] text-amber-800 dark:text-amber-300 truncate">
                1-क्लिक में UTR जांचें और रसीद जारी करें
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowUpiApprovals(true)}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold whitespace-nowrap cursor-pointer shrink-0"
            >
              Review Now
            </button>
          </div>
        )}

        {showUpiApprovals && (
          <Suspense fallback={null}>
            <PendingUpiApprovalsPanel
              schoolId={schoolId}
              proofs={upiProofs}
              approverName={resolveActiveCollector().collectedByName}
              approverRole={resolveActiveCollector().collectedByRole}
              approverId={adminId}
              isAdmin={userRole === "SCHOOL_ADMIN" || resolveActiveCollector().collectedByRole === "manager"}
              school={liveSchool || school || null}
              onSchoolUpdated={(updated) => setLiveSchool(updated)}
              onClose={() => setShowUpiApprovals(false)}
              onApprovedReceipt={(approvedFee) => {
                setFees((prev) => {
                  const next = prev.filter(
                    (f) => f.studentId !== approvedFee.studentId
                  );
                  return [approvedFee, ...next];
                });
                setDpsModalFormat("pos");
                setDpsReceiptFee(approvedFee);
              }}
            />
          </Suspense>
        )}

        {/* Month Selector */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => changeMonth(-1)}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2 text-center">
            <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              {new Date(month + "-01").toLocaleString("default", { month: "long", year: "numeric" })}
            </span>
            <span className="text-xs text-slate-400 hidden sm:inline">· Billing Cycle</span>
          </div>
          <button
            type="button"
            onClick={() => changeMonth(1)}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Unified Executive Financial Overview Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          {/* Primary KPI Split */}
          <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-4 sm:p-5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Collected</span>
              </div>
              <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                ₹{collectedAmount.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {paidFees.length} {paidFees.length === 1 ? "student" : "students"} paid
              </p>
            </div>

            <div className="p-4 sm:p-5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Pending Dues</span>
              </div>
              <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight font-mono tabular-nums text-amber-600 dark:text-amber-400">
                ₹{pendingAmount.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {unpaidFees.length} {unpaidFees.length === 1 ? "student" : "students"} pending
              </p>
            </div>
          </div>

          {/* Payment Channel Breakdown Strip (Single-line clean metrics) */}
          <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 px-4 py-2.5 grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-800">
            <div className="pr-2 sm:px-2 first:pl-0">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
                Online QR
              </span>
              <span className="mt-0.5 block text-xs sm:text-sm font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                ₹{feeChannelBreakdown.onlineQr.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="px-3">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
                NSTA Online
              </span>
              <span className="mt-0.5 block text-xs sm:text-sm font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                ₹{feeChannelBreakdown.nstaOnline.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="pl-3">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
                Cash Counter
              </span>
              <span className="mt-0.5 block text-xs sm:text-sm font-bold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                ₹{feeChannelBreakdown.cash.toLocaleString("en-IN")}
              </span>
            </div>
          </div>

          {/* Integrated Collection Progress Bar */}
          <div className="border-t border-slate-100 dark:border-slate-800 px-4 py-3 sm:px-5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">Collection Progress</span>
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <span className="text-slate-500 dark:text-slate-400">
                  ₹{collectedAmount.toLocaleString("en-IN")} / ₹{totalAmount.toLocaleString("en-IN")}
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {totalAmount > 0 ? Math.round((collectedAmount / totalAmount) * 100) : 0}%
                </span>
              </div>
            </div>
            <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full transition-all duration-300"
                style={{ width: `${totalAmount > 0 ? (collectedAmount / totalAmount) * 100 : 0}%` }}
              />
            </div>
          </div>
        </div>

        {/* Class-wise Live Recovery Meter (क्लास-वार लाइव कलेक्शन मीटर) */}
        {classRecoveryStats.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                    क्लास-वार लाइव कलेक्शन मीटर (Recovery Dashboard)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    किसी भी क्लास पर टैप करके फ़िल्टर करें • {due2PlusFees.length > 0 ? `${due2PlusFees.length} छात्रों का 2+ माह से बकाया` : "कोई 2+ माह बकायेदार नहीं"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {recoveryClassFilter !== "ALL" && (
                  <button
                    type="button"
                    onClick={() => setRecoveryClassFilter("ALL")}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer hover:bg-slate-200"
                  >
                    सभी क्लास दिखाएं
                  </button>
                )}
                {due2PlusFees.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setDuesFilter("due2")}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                        duesFilter === "due2"
                          ? "bg-rose-600 text-white"
                          : "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60"
                      }`}
                    >
                      2+ माह बकाया ({due2PlusFees.length})
                    </button>
                    {canUseFeeTagada && (
                      <button
                        type="button"
                        onClick={() => setShowFeeTagadaModal(true)}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shadow-xs"
                        title="बकायेदार अभिभावकों को कॉल और रिमाइंडर के लिए Tagada Caller खोलें"
                      >
                        <PhoneCall className="w-3 h-3" />
                        <span>Tagada Call</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {classRecoveryStats.map((clsStat) => {
                const isSelected = recoveryClassFilter === clsStat.classId;
                const barTone =
                  clsStat.pct >= 80
                    ? "bg-emerald-500"
                    : clsStat.pct >= 50
                    ? "bg-amber-500"
                    : "bg-rose-500";
                const textTone =
                  clsStat.pct >= 80
                    ? "text-emerald-600 dark:text-emerald-400"
                    : clsStat.pct >= 50
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-rose-600 dark:text-rose-400";
                return (
                  <button
                    key={clsStat.classId}
                    type="button"
                    onClick={() =>
                      setRecoveryClassFilter((prev) =>
                        prev === clsStat.classId ? "ALL" : clsStat.classId
                      )
                    }
                    className={`text-left p-2.5 rounded-xl border transition cursor-pointer ${
                      isSelected
                        ? "border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/35 ring-1 ring-indigo-500/40"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                      <span className="truncate text-slate-900 dark:text-white">{clsStat.className}</span>
                      <span className={`font-mono tabular-nums ${textTone}`}>{clsStat.pct}% जमा</span>
                    </div>
                    <div className="mt-1.5 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barTone}`}
                        style={{ width: `${clsStat.pct}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>₹{clsStat.collected.toLocaleString("en-IN")} / ₹{clsStat.total.toLocaleString("en-IN")}</span>
                      <span>
                        {clsStat.paidCount} जमा · {clsStat.unpaidCount} बाकी
                        {clsStat.defaulters2Plus > 0 ? ` · ${clsStat.defaulters2Plus} (2m+)` : ""}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Student fee list */}
        {loading ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <PremiumLoadingState
              title="Loading fee records..."
              subtitle="Reconciling dues, receipts & UPI ledger"
              tone="auto"
              variant="card"
              accent="amber"
              schoolId={schoolId}
              schoolName={school?.name}
              schoolLogoUrl={school?.logoUrl}
            />
          </div>
        ) : (
          <>
          {unpaidFees.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-5 space-y-3.5 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/60 flex items-center justify-center shrink-0 text-amber-600 dark:text-amber-400 mt-0.5">
                    <ReceiptText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                      Unpaid Fee Due Slips
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      <span className="font-semibold text-amber-600 dark:text-amber-400">{unpaidFees.length} Pending</span>
                      <span aria-hidden="true">·</span>
                      <span>DPS 4-in-1 A4 Format</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setBulkFamilyMerge((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      bulkFamilyMerge
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                    }`}
                    title="Ek hi parivar ke bhai-bahano ki alag-alag slips ko 1 combined family slip me merge karein"
                  >
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span>{bulkFamilyMerge ? "Family Merge ON (1 Slip)" : "Individual Slips"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDuesBreakdownTable(!showDuesBreakdownTable)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      showDuesBreakdownTable
                        ? "bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700"
                        : "bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <ReceiptText className="w-3.5 h-3.5 shrink-0" />
                    <span>{showDuesBreakdownTable ? "Hide Due List" : "View Due List"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDueSlipIds(selectedDueSlipIds.length === unpaidFees.length ? [] : unpaidFees.map(fee => fee.studentId))}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    {selectedDueSlipIds.length === unpaidFees.length ? "Deselect All" : "Select All"}
                  </button>
                </div>
              </div>

              {/* Action Buttons for Printing Dues */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => printReceipts(unpaidFees, "4in1")}
                  className="py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center justify-center gap-2 text-xs sm:text-sm whitespace-nowrap active:scale-[0.99] transition-colors cursor-pointer shadow-xs"
                  title="Sabhi pending fees ke DPS slips 4-in-1 A4 paper par print karein"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>Print All Due ({buildMergedBatchDpsList(unpaidFees).length} Slips)</span>
                </button>

                <button
                  type="button"
                  onClick={() => printReceipts(unpaidFees.filter(fee => selectedDueSlipIds.includes(fee.studentId)), "4in1")}
                  disabled={!selectedDueSlipIds.length}
                  className="py-2.5 px-3 bg-amber-600 hover:bg-amber-700 disabled:bg-slate-100 disabled:text-slate-500 disabled:border disabled:border-slate-200 dark:disabled:bg-slate-800 dark:disabled:text-slate-400 dark:disabled:border-slate-700 text-white rounded-xl font-semibold flex items-center justify-center gap-1.5 text-xs sm:text-sm whitespace-nowrap transition-colors cursor-pointer disabled:cursor-not-allowed tabular-nums"
                  title="Print only checked students' due slips"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>Print Selected ({selectedDueSlipIds.length})</span>
                </button>
              </div>

              {/* ── EXPANDABLE ALL DUE STUDENTS LIST WITH ALL 5 FEE HEADS ── */}
              {showDuesBreakdownTable && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 overflow-hidden space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span>Complete 5 Fee Heads Breakdown</span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">{unpaidFees.length} unpaid</span>
                  </div>
                  <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-indigo-600 text-white sticky top-0 z-10 text-[11px]">
                        <tr>
                          <th className="p-2 border-r border-indigo-500">Roll</th>
                          <th className="p-2 border-r border-indigo-500">Student Name</th>
                          <th className="p-2 border-r border-indigo-500 text-right">Admission</th>
                          <th className="p-2 border-r border-indigo-500 text-right">Tuition</th>
                          <th className="p-2 border-r border-indigo-500 text-right">Caution</th>
                          <th className="p-2 border-r border-indigo-500 text-right">Annual</th>
                          <th className="p-2 border-r border-indigo-500 text-right">Bus</th>
                          <th className="p-2 border-r border-indigo-500 text-right">Arrears</th>
                          <th className="p-2 border-r border-indigo-500 text-right font-bold text-amber-200">Total Due</th>
                          <th className="p-2 text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-[11px] tabular-nums">
                        {unpaidFees.map((fee, idx) => {
                          const items = getFeeItemsForStudent(fee);
                          const admItem = items.find(i => String(i.description || "").toLowerCase().includes("admission"))?.due || 0;
                          const tuiItem = items.find(i => String(i.description || "").toLowerCase().includes("tuition"))?.due || 0;
                          const cauItem = items.find(i => String(i.description || "").toLowerCase().includes("caution"))?.due || 0;
                          const annItem = items.find(i => String(i.description || "").toLowerCase().includes("annual"))?.due || 0;
                          const busItem = items.find(i => String(i.description || "").toLowerCase().includes("bus"))?.due || 0;
                          const arrItem = Number(fee.arrearsAmount || 0);

                          return (
                            <tr key={`unpaid-${fee.studentId || fee.rollNo || "row"}-${fee.id || idx}`} className={idx % 2 === 0 ? "bg-white dark:bg-slate-900" : "bg-slate-50/70 dark:bg-slate-900/50"}>
                              <td className="p-2 border-r border-slate-200 dark:border-slate-800 font-mono text-slate-500">{fee.rollNo}</td>
                              <td className="p-2 border-r border-slate-200 dark:border-slate-800 font-semibold text-slate-900 dark:text-white">
                                {fee.studentName}
                                {fee.arrearsMonths?.length ? (
                                  <span className="ml-1.5 text-[10px] font-medium text-rose-600 dark:text-rose-400">
                                    · {fee.arrearsMonths.length}m due
                                  </span>
                                ) : null}
                              </td>
                              <td className="p-2 border-r border-slate-200 dark:border-slate-800 text-right font-mono">₹{Number(admItem).toLocaleString("en-IN")}</td>
                              <td className="p-2 border-r border-slate-200 dark:border-slate-800 text-right font-mono font-semibold text-blue-600 dark:text-blue-400">₹{Number(tuiItem).toLocaleString("en-IN")}</td>
                              <td className="p-2 border-r border-slate-200 dark:border-slate-800 text-right font-mono">₹{Number(cauItem).toLocaleString("en-IN")}</td>
                              <td className="p-2 border-r border-slate-200 dark:border-slate-800 text-right font-mono">₹{Number(annItem).toLocaleString("en-IN")}</td>
                              <td className="p-2 border-r border-slate-200 dark:border-slate-800 text-right font-mono">₹{Number(busItem).toLocaleString("en-IN")}</td>
                              <td className="p-2 border-r border-slate-200 dark:border-slate-800 text-right font-mono text-amber-600 font-semibold">
                                {arrItem > 0 ? `₹${arrItem.toLocaleString("en-IN")}` : "—"}
                              </td>
                              <td className="p-2 border-r border-slate-200 dark:border-slate-800 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                                ₹{Number(fee.amount || 0).toLocaleString("en-IN")}
                              </td>
                              <td className="p-2 text-center whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDpsModalFormat("a6");
                                      setDpsReceiptFee(fee);
                                    }}
                                    className="px-1.5 py-1 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 flex items-center gap-1 text-[10px] font-semibold cursor-pointer"
                                    title="Demand Slip Dekhein (मांग पर्ची A6)"
                                  >
                                    <FileText className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                                    <span>Slip</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDpsModalFormat(fee.feeType === "admission" || fee.receiptCategory === "admission" ? "full" : "pos");
                                      setDpsReceiptFee(fee);
                                    }}
                                    className={`px-1.5 py-1 rounded flex items-center gap-1 text-[10px] font-semibold transition cursor-pointer ${
                                      fee.paid
                                        ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300"
                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                                    }`}
                                    title={fee.paid ? "Official Fee Receipt Dekhein (A4 / POS)" : "Fee jama hone par raseed banegi (Click karke preview karein)"}
                                  >
                                    <ReceiptText className={`w-3 h-3 ${fee.paid ? "text-emerald-600 dark:text-emerald-400" : "text-slate-500"}`} />
                                    <span>Receipt</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openStudentAdmissionStudio(students.find(s => s.id === fee.studentId) || null, fee, "form_only")}
                                    className="px-1.5 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 text-[10px] font-semibold cursor-pointer"
                                    title="Admission Form (Full A4)"
                                  >
                                    Adm Form
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openStudentAdmissionStudio(students.find(s => s.id === fee.studentId) || null, fee, "receipt_only")}
                                    className="px-1.5 py-1 rounded bg-teal-50 text-teal-700 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300 text-[10px] font-semibold cursor-pointer"
                                    title="Admission Fee Receipt (Full A4)"
                                  >
                                    Adm Rcpt
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const dpsData = getDpsDataForFee(fee);
                                      printA6SlipDirect(dpsData);
                                    }}
                                    className="p-1 rounded bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 cursor-pointer"
                                    title="Print Demand Slip (मांग पर्ची प्रिंट करें)"
                                  >
                                    <Printer className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenPaymentModal(fee)}
                                    className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[10px] cursor-pointer"
                                  >
                                    Pay
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {paidFees.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                    <ReceiptText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Paid Fee Receipts</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    4 receipts per A4 page · Select paid students to print
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkFamilyMerge((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      bulkFamilyMerge
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span>{bulkFamilyMerge ? "Family Merge ON" : "Individual"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedReceiptIds(selectedReceiptIds.length === paidFees.length ? [] : paidFees.map(fee => fee.studentId))}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    {selectedReceiptIds.length === paidFees.length ? "Deselect All" : "Select All Paid"}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => printDpsReceipts(paidFees.filter(fee => selectedReceiptIds.includes(fee.studentId)), "4in1")}
                  disabled={!selectedReceiptIds.length}
                  className="w-full py-2.5 px-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-100 disabled:text-slate-500 disabled:border disabled:border-slate-200 dark:disabled:bg-slate-800 dark:disabled:text-slate-400 dark:disabled:border-slate-700 text-white rounded-xl font-semibold flex items-center justify-center gap-2 text-xs whitespace-nowrap transition-colors cursor-pointer disabled:cursor-not-allowed tabular-nums"
                  title="Ek A4 paper par 4 receipts print karein"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>Print 4-in-1 A4 Receipts ({selectedReceiptIds.length})</span>
                </button>
              </div>
            </div>
          )}

          {!classId && fees.length > 0 && (
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => printDpsReceipts(fees.filter(f => f.paid), "4in1")}
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center justify-center gap-2 text-xs whitespace-nowrap transition-colors cursor-pointer tabular-nums shadow-xs"
                title="Ek A4 paper par 4 receipts print karein"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>Print All 4-in-1 A4 Receipts ({buildMergedBatchDpsList(fees.filter(f => f.paid)).length} {bulkFamilyMerge ? "Family" : "Paid"})</span>
              </button>
            </div>
          )}

          {/* ── SEARCH & DUES QUICK FILTER ── */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-3 shadow-xs">
            {/* Live Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Student name, Roll number, ya Admission number se search karein..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Filter by Fee Status</span>
                {recoveryClassFilter !== "ALL" && (
                  <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-200 text-[10px] font-bold">
                    {classNames[recoveryClassFilter] || "Selected Class"} ✕
                  </span>
                )}
              </span>
              <div className="flex items-center gap-2">
                {duesFilter === "due2" && canUseFeeTagada && due2PlusFees.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowFeeTagadaModal(true)}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <PhoneCall className="w-3 h-3" />
                    <span>Open Tagada Caller ({due2PlusFees.length})</span>
                  </button>
                )}
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {filteredFees.length} of {fees.length} students
                </span>
              </div>
            </div>

            {/* Interactive Filter Controls */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs font-semibold no-scrollbar">
              <button
                type="button"
                onClick={() => setDuesFilter("all")}
                className={`px-3 py-1.5 rounded-lg shrink-0 whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                  duesFilter === "all"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                All ({fees.length})
              </button>
              <button
                type="button"
                onClick={() => setDuesFilter("paid")}
                className={`px-3 py-1.5 rounded-lg shrink-0 whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1 tabular-nums ${
                  duesFilter === "paid"
                    ? "bg-emerald-600 text-white"
                    : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                }`}
              >
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>Full Paid ({paidFees.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setDuesFilter("partial")}
                className={`px-3 py-1.5 rounded-lg shrink-0 whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1 tabular-nums ${
                  duesFilter === "partial"
                    ? "bg-amber-600 text-white"
                    : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                }`}
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Partial ({partialFees.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setDuesFilter("unpaid")}
                className={`px-3 py-1.5 rounded-lg shrink-0 whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1 tabular-nums ${
                  duesFilter === "unpaid"
                    ? "bg-rose-600 text-white"
                    : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50"
                }`}
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Unpaid ({unpaidFees.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setDuesFilter("bus")}
                className={`px-3 py-1.5 rounded-lg shrink-0 whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1 tabular-nums ${
                  duesFilter === "bus"
                    ? "bg-teal-600 text-white"
                    : "bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50"
                }`}
              >
                <Bus className="w-3.5 h-3.5 shrink-0" />
                <span>Bus ({busFees.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setDuesFilter("due2")}
                className={`px-3 py-1.5 rounded-lg shrink-0 whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                  duesFilter === "due2"
                    ? "bg-orange-600 text-white"
                    : "bg-orange-50 dark:bg-orange-950/50 text-orange-800 dark:text-orange-200 hover:bg-orange-100"
                }`}
              >
                2+ Mo. Due ({due2PlusFees.length})
              </button>
              <button
                type="button"
                onClick={() => setDuesFilter("due3")}
                className={`px-3 py-1.5 rounded-lg shrink-0 whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                  duesFilter === "due3"
                    ? "bg-amber-700 text-white"
                    : "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 hover:bg-amber-100"
                }`}
              >
                3+ Mo. Due ({fees.filter(f => !f.paid && (f.arrearsMonths?.length || 0) >= 3).length})
              </button>
              <button
                type="button"
                onClick={() => setDuesFilter("due6")}
                className={`px-3 py-1.5 rounded-lg shrink-0 whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                  duesFilter === "due6"
                    ? "bg-rose-700 text-white"
                    : "bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 hover:bg-rose-100"
                }`}
              >
                6+ Mo. Due ({fees.filter(f => !f.paid && (f.arrearsMonths?.length || 0) >= 6).length})
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs overflow-hidden border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {paginatedFees.map((fee, idx) => {
              const student = studentByIdMap.get(fee.studentId) || students.find(s => s.id === fee.studentId);
              const isBusActive = Boolean(fee.includeBusFee || student?.usesBus);
              const targetClass = classByIdMap.get(fee.classId) || rawClasses.find(c => c.id === fee.classId);
              const busRate = Number(student?.busFee || fee.busFeeAmount || targetClass?.feeStructure?.busFee || 1000);
              const totalFee = Number(fee.amount || fee.monthlyAmount || 0);
              const isFullPaid = Boolean(fee.paid && (!fee.balanceDue || fee.balanceDue === 0));
              const lastTxPaid = Number((fee as any).lastReceiptPaidAmount || 0);
              const paidAmt = lastTxPaid > 0
                ? lastTxPaid
                : (fee.paidAmount !== undefined ? Number(fee.paidAmount) : (isFullPaid ? totalFee : 0));
              const dueAmt = isFullPaid
                ? 0
                : (fee.balanceDue !== undefined
                    ? Number(fee.balanceDue) + Number(fee.arrearsAmount || 0)
                    : Math.max(0, totalFee - Number(fee.paidAmount || 0)));
              const isPartial = !isFullPaid && (paidAmt > 0 || Number(fee.paidAmount || 0) > 0);
              const backDueOnly = Math.max(0, Number(fee.arrearsAmount || 0));

              return (
                <div
                  key={`fee-${fee.studentId || fee.rollNo || "row"}-${fee.id || idx}`}
                  className={`p-3.5 sm:px-5 sm:py-4 transition-colors ${
                    isFullPaid ? "bg-emerald-50/20 dark:bg-emerald-950/10" : "hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                  }`}
                >
                  {/* Top Row: Checkbox, Roll No, Student Name, and Crisp Status Text */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        aria-label={`Select ${fee.studentName} slip`}
                        type="checkbox"
                        checked={fee.paid ? selectedReceiptIds.includes(fee.studentId) : selectedDueSlipIds.includes(fee.studentId)}
                        onChange={() => {
                          if (fee.paid) toggleReceiptSelection(fee.studentId);
                          else {
                            setSelectedDueSlipIds(current =>
                              current.includes(fee.studentId)
                                ? current.filter(id => id !== fee.studentId)
                                : [...current, fee.studentId]
                            );
                          }
                        }}
                        className="h-4 w-4 accent-indigo-600 rounded cursor-pointer shrink-0"
                      />
                      <span className="text-xs font-mono font-semibold text-slate-400 shrink-0 tabular-nums">#{fee.rollNo}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const fullStudent = student || ({
                            id: fee.studentId,
                            name: fee.studentName,
                            rollNo: fee.rollNo,
                            classId: fee.classId,
                            monthlyFee: fee.monthlyAmount || fee.amount || 0,
                          } as any);
                          setSelectedStudentForModal(fullStudent);
                          setModalInitialTab("fees");
                        }}
                        className="text-left font-bold text-slate-900 dark:text-white text-sm hover:text-indigo-600 dark:hover:text-indigo-400 truncate cursor-pointer"
                        title="Click student name to view ID Card, Fee Details & Attendance"
                      >
                        {fee.studentName}
                      </button>
                    </div>

                    {/* Clean Status Indicator (No bloated border pills) */}
                    <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums text-xs font-bold">
                      {isFullPaid ? (
                        <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>PAID ₹{paidAmt.toLocaleString("en-IN")}</span>
                        </span>
                      ) : isPartial ? (
                        <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          <span>PARTIAL ₹{paidAmt.toLocaleString("en-IN")}</span>
                        </span>
                      ) : (
                        <span className="text-rose-600 dark:text-rose-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>DUE ₹{dueAmt.toLocaleString("en-IN")}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Middle Row: Clean Divided Financial Metrics */}
                  <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-xl bg-slate-50/90 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 px-3 py-2 text-xs">
                    <div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Total Bill</span>
                      <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                        ₹{totalFee.toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Paid</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                        ₹{paidAmt.toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Balance Due</span>
                      <span className={`font-mono tabular-nums font-bold ${dueAmt > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400 dark:text-slate-500"}`}>
                        ₹{dueAmt.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>

                  {/* Secondary Metadata Line (Zero-pill inline dot-separated details) */}
                  <div className="mt-2 flex items-center gap-x-2.5 gap-y-1 flex-wrap text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      Tuition: <strong className="font-mono text-slate-700 dark:text-slate-200">₹{Number(fee.monthlyAmount ?? targetClass?.feeStructure?.tuitionFee ?? 2000).toLocaleString("en-IN")}</strong>
                    </span>
                    {isBusActive && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-teal-700 dark:text-teal-300 font-medium inline-flex items-center gap-1">
                          <Bus className="w-3 h-3" /> Bus ₹{busRate.toLocaleString("en-IN")}
                        </span>
                      </>
                    )}
                    {Number(student?.admissionDueBalance || 0) > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => {
                            if (student?.id) {
                              setAdmissionKitInitialStudentId(student.id);
                              setShowAdmissionKitModal(true);
                            }
                          }}
                          className="font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                          title="Separate from Monthly Tuition — click to collect in Admission Kit Desk"
                        >
                          Adm/Kit Due: ₹{Number(student?.admissionDueBalance || 0).toLocaleString("en-IN")} (Collect →)
                        </button>
                      </>
                    )}
                    {student?.advanceMonthlyFeePaid === false && Number(student?.advanceMonthlyFeeDue || 0) > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-700 dark:text-amber-300">
                          1st Mo Tuition (Admission Optional): ₹{Number(student.advanceMonthlyFeeDue).toLocaleString("en-IN")}
                        </span>
                      </>
                    )}
                    {backDueOnly > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-700 dark:text-amber-300">
                          Back Due: +₹{backDueOnly.toLocaleString("en-IN")}
                          {fee.arrearsMonths?.filter((m) => m !== "0001-ADM-DUE" && m !== "0002-DEFERRED-TUITION").length ? ` (${fee.arrearsMonths.filter((m) => m !== "0001-ADM-DUE" && m !== "0002-DEFERRED-TUITION").join(", ")})` : ""}
                        </span>
                      </>
                    )}
                    {Array.isArray(fee.appliedTermFees) && fee.appliedTermFees.map((tf) => (
                      <React.Fragment key={tf.campaignId}>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                          {tf.title}: +₹{Number(tf.amount).toLocaleString("en-IN")}
                        </span>
                      </React.Fragment>
                    ))}
                    {fee.receiptNo && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">Rcpt #{fee.receiptNo}</span>
                      </>
                    )}
                    {isPartial && dueAmt > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-700 dark:text-amber-300">
                          आंशिक बकाया ₹{dueAmt.toLocaleString("en-IN")} → अगले माह जुड़ेगा
                        </span>
                      </>
                    )}
                    {Array.isArray(fee.advanceCoveredMonths) && fee.advanceCoveredMonths.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          ✓ {formatCoveredMonthsList(fee.advanceCoveredMonths)} Paid
                          {fee.advancePaidAt ? ` at ${formatCompactDayMonth(fee.advancePaidAt)}` : ""}
                          {fee.nextFeeSlipMonth ? ` · Next Slip: ${formatMonthNameOnly(fee.nextFeeSlipMonth)}` : ""}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Expandable Fee Heads Ledger Table for this student */}
                  {expandedStudentFeeIds.includes(fee.studentId) && (
                    <div className="mt-2.5 p-2.5 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        <span>Fee Items Breakdown ({fee.studentName})</span>
                        <span className={isFullPaid ? "text-emerald-600" : isPartial ? "text-amber-600" : "text-amber-600"}>
                          {isFullPaid ? "PAID" : isPartial ? "PARTIAL PAID" : "PENDING DUE"}
                        </span>
                      </div>
                      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-left text-[11px] border-collapse bg-white dark:bg-slate-900">
                          <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-200 font-bold">
                            <tr>
                              <th className="p-1.5 border-r dark:border-slate-700">Sl.No</th>
                              <th className="p-1.5 border-r dark:border-slate-700">Description</th>
                              <th className="p-1.5 border-r dark:border-slate-700 text-right">Due (₹)</th>
                              <th className="p-1.5 border-r dark:border-slate-700 text-right">Concession (₹)</th>
                              <th className="p-1.5 text-right">Paid (₹)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                            {getFeeItemsForStudent(fee).map((item, itemIdx) => (
                              <tr key={item.id ? `item-${item.id}` : `item-${item.description}-${itemIdx}`}>
                                <td className="p-1.5 border-r dark:border-slate-800 text-slate-400 font-mono">{item.slNo}</td>
                                <td className="p-1.5 border-r dark:border-slate-800 font-semibold text-slate-800 dark:text-slate-200">{item.description}</td>
                                <td className="p-1.5 border-r dark:border-slate-800 text-right font-mono">₹{Number(item.due).toLocaleString("en-IN")}</td>
                                <td className="p-1.5 border-r dark:border-slate-800 text-right font-mono">₹{Number(item.con || 0).toLocaleString("en-IN")}</td>
                                <td className="p-1.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">₹{Number(item.paid).toLocaleString("en-IN")}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Bottom Action Bar */}
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 flex-wrap">
                    {/* Left: Payment Actions */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleOpenPaymentModal(fee)}
                        disabled={saving === fee.studentId}
                        className="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer bg-blue-600 hover:bg-blue-700 text-white shadow-xs flex items-center gap-1 active:scale-95 whitespace-nowrap"
                      >
                        <IndianRupee className="w-3.5 h-3.5" />
                        <span>{isFullPaid ? "Edit Pay" : "Pay Fee"}</span>
                      </button>

                      {(isFullPaid || isPartial) && (
                        <button
                          type="button"
                          onClick={() => setFeeStatus(fee, false)}
                          disabled={saving === fee.studentId}
                          className="rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800 transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-1 whitespace-nowrap"
                          title="पूरा भुगतान हटाकर ₹0 बकाया (Unpaid) करें"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                          <span>Mark Unpaid</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleStudentFeeExpand(fee.studentId)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-50 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer transition flex items-center gap-1 whitespace-nowrap"
                      >
                        <ReceiptText className="w-3.5 h-3.5 text-slate-400" />
                        <span>{expandedStudentFeeIds.includes(fee.studentId) ? "Hide ▲" : "Heads ▼"}</span>
                      </button>
                    </div>

                    {/* Right: Print & Share Actions */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => openStudentAdmissionStudio(student || null, fee, "form_only")}
                        className="px-2.5 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1 transition cursor-pointer bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 whitespace-nowrap"
                        title="Open & Edit Admission Form (Full A4)"
                      >
                        <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>Adm Form</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openStudentAdmissionStudio(student || null, fee, "receipt_only")}
                        className="px-2.5 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1 transition cursor-pointer bg-teal-50 hover:bg-teal-100 text-teal-700 dark:bg-teal-950/50 dark:text-teal-200 border border-teal-200 dark:border-teal-800 whitespace-nowrap"
                        title="Open Admission Fee Receipt (Full A4)"
                      >
                        <ReceiptText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span>Adm Receipt</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDpsModalFormat("a6");
                          setDpsReceiptFee(fee);
                        }}
                        className="px-2.5 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1 transition cursor-pointer bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-200 border border-blue-200 dark:border-blue-800 whitespace-nowrap"
                        title="Preview Fee Demand Slip (मांग पर्ची A6)"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Slip</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDpsModalFormat(fee.feeType === "admission" || fee.receiptCategory === "admission" ? "full" : "pos");
                          setDpsReceiptFee(fee);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                          fee.paid
                            ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                        }`}
                        title={fee.paid ? "Open Official Fee Receipt (POS / 4-in-1 A4)" : "Fee jama hone par raseed banegi (Click karke preview karein)"}
                      >
                        <ReceiptText className={`w-3.5 h-3.5 ${fee.paid ? "text-emerald-100" : "text-slate-500"}`} />
                        <span>Receipt</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => printPosSlip(fee)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs flex items-center gap-1 shadow-xs transition cursor-pointer whitespace-nowrap"
                        title="1-Click Mini Thermal POS Print (80mm / 58mm Roll Slip)"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>POS</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => (fee.paid ? sendReceiptOnWhatsApp(fee) : sendDueSlipOnWhatsApp(fee))}
                        disabled={sendingWhatsAppId === fee.studentId}
                        className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 transition disabled:opacity-50 cursor-pointer"
                        title="WhatsApp PDF to parent"
                        aria-label={`Send ${fee.studentName} on WhatsApp`}
                      >
                        {sendingWhatsAppId === fee.studentId ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                        ) : (
                          <MessageCircle className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => sendSlipOnNstaMessenger(fee)}
                        disabled={sendingNstaId === fee.studentId}
                        className="px-2 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 transition disabled:opacity-50 cursor-pointer inline-flex items-center gap-1 text-[10px] font-semibold whitespace-nowrap"
                        title="NSTA Messenger par Slip / Receipt bhejein"
                        aria-label={`Send ${fee.studentName} on NSTA Messenger`}
                      >
                        {sendingNstaId === fee.studentId ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                        ) : sentNstaIds[fee.studentId] ? (
                          <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-300" />
                        ) : (
                          <MessageSquare className="w-3.5 h-3.5" />
                        )}
                        <span>{sentNstaIds[fee.studentId] ? "NSTA Sent" : "NSTA"}</span>
                      </button>

                      {!fee.paid && (
                        <button
                          type="button"
                          onClick={() => downloadFeeFile(fee)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 transition cursor-pointer"
                          title={`Download ${fee.studentName} fee due slip`}
                          aria-label={`Download ${fee.studentName} unpaid fee slip`}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            {filteredFees.length === 0 && (
              <div className="text-center py-12 text-slate-400">
                <Users className="w-10 h-10 mx-auto mb-2 opacity-30" />
                <p className="text-xs font-medium">No students found</p>
              </div>
            )}
          </div>

          {/* Fee Manager Pagination Controls */}
          {totalFeePages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs">
              <span className="text-slate-500 font-medium">
                Showing <strong className="text-slate-800 dark:text-white tabular-nums font-mono">{(currentFeePage - 1) * feePageSize + 1}</strong> to <strong className="text-slate-800 dark:text-white tabular-nums font-mono">{Math.min(currentFeePage * feePageSize, filteredFees.length)}</strong> of <strong className="text-slate-800 dark:text-white tabular-nums font-mono">{filteredFees.length}</strong> students
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentFeePage <= 1}
                  onClick={() => setFeePage(p => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700/60 transition cursor-pointer"
                >
                  Previous
                </button>
                <div className="flex items-center gap-1 px-2 font-mono font-bold text-slate-600 dark:text-slate-300">
                  <span className="tabular-nums text-indigo-600 dark:text-indigo-400">{currentFeePage}</span>
                  <span>/</span>
                  <span className="tabular-nums">{totalFeePages}</span>
                </div>
                <button
                  type="button"
                  disabled={currentFeePage >= totalFeePages}
                  onClick={() => setFeePage(p => Math.min(totalFeePages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700/60 transition cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
          </>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={exportFeeRegisterToExcel}
            className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
            title="Download full due & fee register as Microsoft Excel spreadsheet (.csv)"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-100 shrink-0" />
            <span>Export Fee Register (.csv)</span>
          </button>

          <button
            type="button"
            onClick={downloadFeeReport}
            className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Download Fee Report (MHTML)</span>
          </button>
        </div>

      </div>
      <Suspense fallback={null}>
        {showSchoolHeaderModal && (
          <SchoolHeaderEditorModal
            isOpen={showSchoolHeaderModal}
            onClose={() => {
              setShowSchoolHeaderModal(false);
              if (exitOnToolClose && onBack) onBack();
            }}
            school={school}
            schoolId={schoolId}
            currentDetails={schoolDetails}
            onApply={setSchoolDetails}
            title="School Details for Fee Receipt"
            subtitle="School ke contacts aur receipt par dikhne wali details set karein"
          />
        )}
        {selectedStudentForModal && (
          <StudentQuickActionModal
            isOpen={Boolean(selectedStudentForModal)}
            onClose={() => setSelectedStudentForModal(null)}
            student={selectedStudentForModal}
            school={liveSchool || school}
            activeSession={activeSessionObj}
            classes={rawClasses}
            currentMonth={month}
            adminUid={adminId}
            initialTab={modalInitialTab}
            onFeeUpdated={() => loadData(true)}
          />
        )}
        {dpsReceiptFee && (
          <OfficialFeeReceiptModal
            isOpen={Boolean(dpsReceiptFee)}
            onClose={() => {
              setDpsReceiptFee(null);
              if (exitOnToolClose && initialTool === "qr_scanner" && onBack) onBack();
            }}
            school={{
              ...(school || {}),
              id: schoolId,
              name: schoolDetails.schoolName || school?.name || "School",
              address: schoolDetails.address || school?.address || "Institutional Academic Campus, Educational Zone",
              logoUrl: getSavedSchoolLogo(schoolDetails.logoUrl || school?.logoUrl),
              phone: schoolDetails.phone || school?.phone || school?.mobile,
              email: schoolDetails.email || school?.email,
              principalName: schoolDetails.principalName || school?.principalName,
              principalSignatureUrl: schoolDetails.principalSignatureUrl || school?.principalSignatureUrl,
              directorName: schoolDetails.directorName || school?.directorName,
              directorSignatureUrl: schoolDetails.directorSignatureUrl || school?.directorSignatureUrl,
              managerName: schoolDetails.managerName || school?.managerName,
              managerPhone: schoolDetails.managerPhone || school?.managerPhone,
              managerSignatureUrl: schoolDetails.managerSignatureUrl || school?.managerSignatureUrl,
              accountantName: schoolDetails.accountantName || school?.accountantName,
              accountantSignatureUrl: schoolDetails.accountantSignatureUrl || school?.accountantSignatureUrl,
              signatureRouting: schoolDetails.signatureRouting ?? liveSchool?.signatureRouting ?? school?.signatureRouting,
            } as any}
            fee={dpsReceiptFee}
            student={students.find(s => s.id === dpsReceiptFee.studentId)}
            className={className && className !== "All Classes" ? className : (classNames[dpsReceiptFee.classId] || "Class 6-B")}
            sessionName={formatAcademicSession(sessionId || "2026-27")}
            feeHistory={feeHistory}
            initialFormat={dpsModalFormat}
          />
        )}
        {showClassFeeModal && (
          <ClassFeeStructureModal
            isOpen={showClassFeeModal}
            onClose={() => {
              setShowClassFeeModal(false);
              if (exitOnToolClose && onBack) onBack();
            }}
            classes={rawClasses}
            schoolId={schoolId}
            onUpdated={() => loadData(true)}
          />
        )}
        {showQrScannerModal && (
          <QrFeeScannerModal
            isOpen={showQrScannerModal}
            onClose={() => {
              setShowQrScannerModal(false);
              if (qrSwappedToStudentModalRef.current) {
                qrSwappedToStudentModalRef.current = false;
                return;
              }
              if (exitOnToolClose && onBack) onBack();
            }}
            schoolId={schoolId}
            students={students}
            fees={fees}
            classes={rawClasses}
            onSelectStudentForPayment={(student, fee) => {
              qrSwappedToStudentModalRef.current = true;
              const targetFee = fee || fees.find(f => f.studentId === student.id);
              if (targetFee) {
                handleOpenPaymentModal(targetFee);
              } else {
                const minimalFee = {
                  schoolId,
                  sessionId,
                  studentId: student.id,
                  studentName: student.name,
                  rollNo: student.rollNo,
                  classId: student.classId,
                  month,
                  monthlyAmount: student.monthlyFee || 2000,
                  amount: student.monthlyFee || 2000,
                  paid: false,
                  paidAmount: 0,
                  balanceDue: student.monthlyFee || 2000,
                } as MonthlyFee;
                handleOpenPaymentModal(minimalFee);
              }
            }}
            onSelectStudentForReceipt={(fee) => {
              qrSwappedToStudentModalRef.current = true;
              setDpsReceiptFee(fee);
            }}
          />
        )}
        {showFeeCopyScannerModal && (
          <OfflineFeeRegisterScannerModal
            isOpen={showFeeCopyScannerModal}
            onClose={() => {
              setShowFeeCopyScannerModal(false);
              if (exitOnToolClose && onBack) onBack();
            }}
            schoolId={schoolId}
            schoolName={schoolName || schoolDetails.schoolName}
            school={liveSchool || school}
            sessionId={sessionId}
            adminId={adminId}
            actorName={collectorCustomName.trim() || actorName}
            students={students}
            classes={rawClasses}
            existingFees={fees}
            feeHistory={feeHistory}
            defaultMonth={month}
            onCompleted={() => loadData(true)}
          />
        )}
        {showBusModal && (
          <BusTransportModal
            isOpen={showBusModal}
            onClose={() => {
              setShowBusModal(false);
              if (exitOnToolClose && onBack) onBack();
            }}
            schoolId={schoolId}
            classes={rawClasses}
            students={students}
            initialClassId={classId}
            onUpdated={() => loadData(true)}
          />
        )}
      </Suspense>

      {/* ── CUSTOM PAYMENT ENTRY MODAL (Admission Fee Opt-In, Partial Payment & Individual Student Saving) ── */}
      {collectingFee && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4 my-6">
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-700 pb-3">
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <IndianRupee className="w-5 h-5 text-emerald-600" />
                    Fee Payment & Head Customization
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Student: <strong className="text-slate-800 dark:text-slate-200">{collectingFee.studentName}</strong> (Roll: {collectingFee.rollNo}) • {classNames[collectingFee.classId] || className}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setCollectingFee(null);
                    if (exitOnToolClose && initialTool === "qr_scanner" && onBack) onBack();
                  }}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Informational Guidance on Default vs Opt-in Fees */}
              <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 text-xs text-blue-900 dark:text-blue-200">
                <span className="font-bold flex items-center gap-1 text-[11px] uppercase tracking-wider mb-0.5 text-blue-700 dark:text-blue-300">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  Default Rule (Admission Fee Band Hai)
                </span>
                Default me sirf regular <strong>Tuition Fee</strong> shamil hai. Admission Fee ya anya one-time heads shamil karne ke liye niche unke samne tick karein ("Enable").
              </div>

              {/* Fee Heads Toggles (Per-student customization) */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-2.5">
                <span className="text-[11px] font-black uppercase text-slate-700 dark:text-slate-300 block">
                  1. Fee Heads Shamil Karein (Is Student Ke Liye):
                </span>

                {/* Regular Tuition Fee */}
                <div className="flex items-center justify-between gap-3 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div>
                    <span className="font-bold text-xs text-slate-800 dark:text-slate-200 block">Tuition Fee (Monthly Fee)</span>
                    <span className="text-[10px] text-emerald-600 font-semibold">✓ Hamesha Shamil (Monthly Cycle)</span>
                  </div>
                  <div className="w-32">
                    <input
                      type="number"
                      value={customMonthlyAmount}
                      onChange={e => setCustomMonthlyAmount(e.target.value)}
                      placeholder="Amount"
                      className="w-full px-2 py-1 text-right text-xs font-black rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Admission Fee Toggle (Default: OFF) */}
                <label className={`flex items-center justify-between gap-3 p-2 rounded-lg border transition cursor-pointer ${customIncludeAdmissionFee ? "bg-purple-50 dark:bg-purple-950/40 border-purple-300 dark:border-purple-700" : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"}`}>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={customIncludeAdmissionFee}
                      onChange={e => setCustomIncludeAdmissionFee(e.target.checked)}
                      className="h-4 w-4 rounded accent-purple-600 cursor-pointer"
                    />
                    <div>
                      <span className="font-bold text-xs text-slate-800 dark:text-slate-200 block">
                        Admission Fee (+₹{Number(modalStruct?.admissionFee ?? 65000).toLocaleString("en-IN")})
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {customIncludeAdmissionFee ? "✓ Shamil Hai (Naye Admission Par)" : "Default: Band (Disabled)"}
                      </span>
                    </div>
                  </div>
                  <span className={`text-xs font-black px-2 py-0.5 rounded ${customIncludeAdmissionFee ? "bg-purple-200 text-purple-900 dark:bg-purple-900 dark:text-purple-200" : "bg-slate-100 text-slate-500"}`}>
                    {customIncludeAdmissionFee ? `+₹${Number(modalStruct?.admissionFee ?? 65000).toLocaleString("en-IN")}` : "₹0"}
                  </span>
                </label>

                {/* Caution Money Toggle (Default: OFF) */}
                <label className={`flex items-center justify-between gap-3 p-2 rounded-lg border transition cursor-pointer ${customIncludeCautionMoney ? "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700" : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"}`}>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={customIncludeCautionMoney}
                      onChange={e => setCustomIncludeCautionMoney(e.target.checked)}
                      className="h-4 w-4 rounded accent-amber-600 cursor-pointer"
                    />
                    <div>
                      <span className="font-bold text-xs text-slate-800 dark:text-slate-200 block">
                        Caution Money (+₹{Number(modalStruct?.cautionMoney ?? 60000).toLocaleString("en-IN")})
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {customIncludeCautionMoney ? "✓ Shamil Hai (Security Deposit)" : "Default: Band (Disabled)"}
                      </span>
                    </div>
                  </div>
                  <span className={`text-xs font-black px-2 py-0.5 rounded ${customIncludeCautionMoney ? "bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-200" : "bg-slate-100 text-slate-500"}`}>
                    {customIncludeCautionMoney ? `+₹${Number(modalStruct?.cautionMoney ?? 60000).toLocaleString("en-IN")}` : "₹0"}
                  </span>
                </label>

                {/* Annual Charges Toggle (Default: OFF) */}
                <label className={`flex items-center justify-between gap-3 p-2 rounded-lg border transition cursor-pointer ${customIncludeAnnualCharges ? "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700" : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"}`}>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={customIncludeAnnualCharges}
                      onChange={e => setCustomIncludeAnnualCharges(e.target.checked)}
                      className="h-4 w-4 rounded accent-indigo-600 cursor-pointer"
                    />
                    <div>
                      <span className="font-bold text-xs text-slate-800 dark:text-slate-200 block">
                        Annual Charges (+₹{Number(modalStruct?.annualCharges ?? 23320).toLocaleString("en-IN")})
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {customIncludeAnnualCharges ? "✓ Shamil Hai" : "Default: Band (Disabled)"}
                      </span>
                    </div>
                  </div>
                  <span className={`text-xs font-black px-2 py-0.5 rounded ${customIncludeAnnualCharges ? "bg-indigo-200 text-indigo-900 dark:bg-indigo-900 dark:text-indigo-200" : "bg-slate-100 text-slate-500"}`}>
                    {customIncludeAnnualCharges ? `+₹${Number(modalStruct?.annualCharges ?? 23320).toLocaleString("en-IN")}` : "₹0"}
                  </span>
                </label>

                {/* Bus Fee Toggle (Default: OFF unless student uses bus) */}
                <label className={`flex items-center justify-between gap-3 p-2 rounded-lg border transition cursor-pointer ${customIncludeBusFee ? "bg-teal-50 dark:bg-teal-950/40 border-teal-300 dark:border-teal-700" : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"}`}>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={customIncludeBusFee}
                      onChange={e => setCustomIncludeBusFee(e.target.checked)}
                      className="h-4 w-4 rounded accent-teal-600 cursor-pointer"
                    />
                    <div>
                      <span className="font-bold text-xs text-slate-800 dark:text-slate-200 block flex items-center gap-1.5">
                        <Bus className="w-3.5 h-3.5 text-teal-600 inline" />
                        Bus Transport Fee (+₹{Number(studentBusFee).toLocaleString("en-IN")})
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {modalStudent?.usesBus ? `✓ Student Bus Active${modalStudent.busRoute ? ` • Route: ${modalStudent.busRoute}` : ""}` : (customIncludeBusFee ? "✓ Bus Fee Added to Bill" : "Default: Band (Disabled)")}
                      </span>
                    </div>
                  </div>
                  <span className={`text-xs font-black px-2 py-0.5 rounded ${customIncludeBusFee ? "bg-teal-200 text-teal-900 dark:bg-teal-900 dark:text-teal-200" : "bg-slate-100 text-slate-500"}`}>
                    {customIncludeBusFee ? `+₹${Number(studentBusFee).toLocaleString("en-IN")}` : "₹0"}
                  </span>
                </label>

                {/* Applied Term Fee / Exam Fee / Deferred Admission Heads for this Month */}
                {modalTermItems.map((tf) => (
                  <div
                    key={tf.campaignId}
                    className="p-2 rounded-lg bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs flex items-center justify-between text-indigo-900 dark:text-indigo-200"
                  >
                    <div>
                      <span className="font-black block">{tf.title}</span>
                      <span className="text-[10px] text-indigo-700 dark:text-indigo-300">
                        {tf.source === "deferred_admission"
                          ? "Admission Deferred Head • Is mahine shamil"
                          : "Scheduled Term / Exam Fee • Full-Paid Students Exempt"}
                      </span>
                    </div>
                    <span className="font-black text-sm text-indigo-700 dark:text-indigo-300 font-mono tabular-nums">
                      +₹{Number(tf.amount || 0).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}

                {/* Admission & Kit Balance Notice (Strictly Separate — Not Added to Monthly Bill) */}
                {Number(modalStudent?.admissionDueBalance || 0) > 0 && (
                  <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                    <div>
                      <span className="font-bold block">📦 Admission &amp; Kit Balance (अलग खाता — Monthly में नहीं जुड़ा):</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        बकाया ₹{Number(modalStudent?.admissionDueBalance || 0).toLocaleString("en-IN")} · Admission Kit Desk से अलग जमा करें
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = modalStudent?.id || "";
                        setCollectingFee(null);
                        setAdmissionKitInitialStudentId(targetId);
                        setShowAdmissionKitModal(true);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Kit Desk खोलें →
                    </button>
                  </div>
                )}

                {/* Optional 1st Month Tuition Deferred at Admission */}
                {modalStudent?.advanceMonthlyFeePaid === false && Number(modalStudent?.advanceMonthlyFeeDue || 0) > 0 && (() => {
                  const isSameAsCurrentMonth = Boolean(
                    modalStudent?.advanceMonthlyFeeMonth &&
                    modalStudent.advanceMonthlyFeeMonth === collectingFee.month
                  );
                  return (
                    <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs flex items-center justify-between gap-2 text-amber-900 dark:text-amber-200">
                      <div>
                        <span className="font-black block">📅 1st Month Tuition Fee (Admission के समय Optional / Skipped):</span>
                        <span className="text-[10px] text-amber-700 dark:text-amber-300">
                          {isSameAsCurrentMonth
                            ? `प्रवेश के समय Skipped — इसी माह (${formatMonthLabel(collectingFee.month)}) की मुख्य फीस में शामिल है`
                            : "प्रवेश के समय नहीं लिया गया — इस मासिक फीस खाते में स्वतः जुड़ा है"}
                        </span>
                      </div>
                      <span className="font-black text-sm text-amber-700 dark:text-amber-300 tabular-nums shrink-0">
                        {isSameAsCurrentMonth ? "शामिल" : `₹${Number(modalStudent.advanceMonthlyFeeDue).toLocaleString("en-IN")}`}
                      </span>
                    </div>
                  );
                })()}

                {/* Previous Arrears Warning if any */}
                {modalArrears > 0 && (
                  <div className="p-2 rounded-lg bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800 text-xs flex items-center justify-between text-orange-900 dark:text-orange-200">
                    <div>
                      <span className="font-black block">⚠️ Pichhle Mahine Ka Baki (Arrears):</span>
                      <span className="text-[10px] text-orange-700 dark:text-orange-300">
                        {collectingFee.arrearsMonths?.filter((m) => m !== "0001-ADM-DUE" && m !== "0002-DEFERRED-TUITION" && m !== collectingFee.month).join(", ") || "Previous Unpaid Months"}
                      </span>
                    </div>
                    <span className="font-black text-sm text-orange-600 tabular-nums">
                      +₹{modalArrears.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
              </div>

              {/* Date-Limited Offer Rule Callout Card */}
              {isCollectingAdmissionFee ? (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold">
                    ℹ️ Admission Fee पर मासिक 5% अर्ली-पेमेंट छूट लागू नहीं होती — पूरा प्रवेश शुल्क देय है।
                  </span>
                  <span className="text-xs font-black shrink-0">कुल देय: ₹{modalTotalBill}</span>
                </div>
              ) : effectiveEarlyDiscount > 0 ? (
                <div className="p-3 rounded-xl bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-100/70 dark:from-emerald-950/40 dark:to-teal-950/30 border border-emerald-300 dark:border-emerald-700/60 text-xs shadow-sm space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-black text-emerald-900 dark:text-emerald-200">
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      <span>🎉 {modalSlabMatch.label || "समय पर भुगतान छूट लागू!"}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-600 text-white">
                      -₹{effectiveEarlyDiscount} ({modalSlabValueText || "OFF"})
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center bg-white/80 dark:bg-slate-800/80 p-2 rounded-lg border border-emerald-200/60 dark:border-emerald-800/40 text-[11px]">
                    <div>
                      <span className="text-slate-500 block text-[10px]">पुराना बकाया (Due)</span>
                      <strong className="text-slate-800 dark:text-slate-200 font-black">₹{modalArrears}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">चालू माह (छूट बाद)</span>
                      <strong className="text-emerald-700 dark:text-emerald-400 font-black">
                        ₹{currentMonthTuitionAfterDiscount} <span className="line-through text-[9px] text-slate-400">₹{modalMonthly}</span>
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">कुल देय राशि</span>
                      <strong className="text-indigo-700 dark:text-indigo-400 font-black">₹{modalTotalBill}</strong>
                    </div>
                  </div>
                  <p className="text-[10px] text-emerald-800 dark:text-emerald-300 font-medium">
                    ⚡ <strong>नियम:</strong> समय-सीमा छूट केवल चालू माह की मासिक ट्यूशन फीस (₹{modalMonthly} - ₹{effectiveEarlyDiscount} = ₹{currentMonthTuitionAfterDiscount}) पर लागू है (Admission Fee या पुराने बकाये ₹{modalArrears} पर लागू नहीं)।
                  </p>
                  {modalSlabsSummary && (
                    <p className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold">
                      📅 सक्रिय स्लैब्स: {modalSlabsSummary}
                    </p>
                  )}
                </div>
              ) : modalIsPaidSib ? (
                <div className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                  modalPaymentDay <= SIBLING_CONCESSION_CUTOFF_DAY
                    ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200"
                    : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200"
                }`}>
                  <div>
                    <span className="font-bold block text-[11px]">
                      {modalPaymentDay <= SIBLING_CONCESSION_CUTOFF_DAY
                        ? `⏳ भाई-बहन छूट लागू (${modalPaymentDay} तारीख ≤ 5 तारीख): -₹${modalSibDayRes.discountAmount}`
                        : `⏳ भाई-बहन छूट समाप्त (${modalPaymentDay} तारीख > 5 तारीख):`}
                    </span>
                    <span className="text-[10px] opacity-90 block">
                      {modalPaymentDay <= SIBLING_CONCESSION_CUTOFF_DAY
                        ? `इस खाते पर छूट (${formatSiblingConcessionLabel(modalStudent) || "Sibling Off"}) केवल 5 तारीख तक जमा करने पर ही मिलती है।`
                        : "नियम अनुसार इस खाते की छूट केवल 5 तारीख तक जमा करने पर ही मिलती है — 5 तारीख के बाद कोई छूट नहीं, पूरा 100% शुल्क देय है।"}
                    </span>
                  </div>
                  <span className="text-xs font-black shrink-0">
                    कुल देय: ₹{modalTotalBill}
                  </span>
                </div>
              ) : feeDiscountSlabs.length > 0 ? (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-bold block text-[11px]">ℹ️ छूट की तय तिथि समाप्त ({modalPaymentDay} तारीख):</span>
                    <span className="text-[10px] text-amber-800 dark:text-amber-300 block">
                      अंतिम ऑफर तिथियाँ ({modalSlabsSummary}) निकल चुकी हैं, इसलिए स्लिप पर लिखा पूरा शुल्क देय है।
                    </span>
                  </div>
                  <span className="text-xs font-black text-amber-800 dark:text-amber-300 shrink-0">
                    कुल देय: ₹{modalTotalBill}
                  </span>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold">कोई तारीख-सीमा छूट सक्रिय नहीं है — स्लिप की पूरी राशि देय है।</span>
                  <span className="text-xs font-black shrink-0">कुल देय: ₹{modalTotalBill}</span>
                </div>
              )}

              {/* Combined Sibling Family Mode Switcher, All/Individual Discount OFF & Slip Print */}
              {modalFamilyGroup && modalFamilyGroup.students.length > 1 && (() => {
                const allFamilyIds = modalFamilyGroup.students.map((m) => m.id);
                const isAllDiscountOff =
                  allFamilyIds.length > 0 &&
                  allFamilyIds.every((id) => familyDisabledDiscountIds.includes(id));

                return (
                <div className="p-3 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <span className="text-xs font-black text-indigo-950 dark:text-indigo-100">
                        Sibling Account ({modalFamilyGroup.students.length} Children linked)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          const nextDisabled = isAllDiscountOff ? [] : allFamilyIds;
                          setFamilyDisabledDiscountIds(nextDisabled);
                          if (!isAllDiscountOff) {
                            setCustomConcession("");
                          }
                          if (familyModeEnabled) {
                            const nextTotal = computeFamilyDueWithOverrides(familySelectedIds, nextDisabled);
                            setCustomPaidAmount(String(nextTotal));
                          } else if (!isAllDiscountOff) {
                            setCustomPaidAmount(String(modalGrossTotalBeforeDiscount));
                          }
                          toast.success(
                            !isAllDiscountOff
                              ? "सभी भाई-बहनों का डिस्काउंट बंद (OFF) कर दिया गया!"
                              : "सभी भाई-बहनों का डिस्काउंट फिर से चालू (ON) किया गया।"
                          );
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
                          isAllDiscountOff
                            ? "bg-rose-600 text-white shadow-xs"
                            : "bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/80 dark:hover:bg-rose-900 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700"
                        }`}
                        title="सभी भाई-बहनों का डिस्काउंट एक साथ बंद या चालू करें"
                      >
                        {isAllDiscountOff ? "✓ सबका छूट OFF (ON करें)" : "सबका छूट बंद (All OFF)"}
                      </button>

                      <button
                        type="button"
                        onClick={handleOpenModalFamilySlip}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-black bg-amber-600 hover:bg-amber-500 text-white inline-flex items-center gap-1 shadow-xs transition cursor-pointer"
                        title="चुने गए भाई-बहनों की संयुक्त फीस स्लिप देखें व प्रिंट करें"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Slip Print</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const nextMode = !familyModeEnabled;
                          setFamilyModeEnabled(nextMode);
                          if (nextMode) {
                            const totalFam = computeFamilyDueWithOverrides(familySelectedIds, familyDisabledDiscountIds);
                            if (totalFam > 0) setCustomPaidAmount(String(totalFam));
                          } else {
                            setCustomPaidAmount(String(modalTotalBill));
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
                          familyModeEnabled
                            ? "bg-indigo-600 text-white shadow-xs"
                            : "bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700"
                        }`}
                      >
                        {familyModeEnabled ? "✓ Combined Family Mode ON" : "Collect All Siblings Together"}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 flex-wrap gap-1">
                      <span>
                        {familyModeEnabled
                          ? "बच्चे चुनें (☑), क्रम बदलें या अलग-अलग छूट बंद (OFF) करें:"
                          : "अलग-अलग बच्चे का डिस्काउंट बंद/चालू करें (या ऊपर Combined Mode चुनें):"}
                      </span>
                      {familyModeEnabled && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextSel = familySelectedIds.length === allFamilyIds.length ? [collectingFee.studentId] : allFamilyIds;
                            setFamilySelectedIds(nextSel);
                            const nextTotal = computeFamilyDueWithOverrides(nextSel, familyDisabledDiscountIds);
                            setCustomPaidAmount(String(nextTotal));
                          }}
                          className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          {familySelectedIds.length === modalFamilyGroup.students.length ? "Only Current" : "Select All Kids"}
                        </button>
                      )}
                    </div>
                    <div className="divide-y divide-indigo-200/70 dark:divide-indigo-800/60 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900">
                      {familyOrderIds.map((sid, idx) => {
                        const st = students.find((x) => x.id === sid);
                        if (!st) return null;
                        const mf = fees.find((x) => x.studentId === sid);
                        const cls = rawClasses.find((c) => c.id === st.classId);
                        const struct = cls?.feeStructure;
                        const baseM = Number(mf?.monthlyAmount ?? struct?.tuitionFee ?? cls?.defaultFee ?? 2000);
                        const busAmt = mf?.includeBusFee || st.usesBus ? Number(mf?.busFeeAmount || st.busFee || struct?.busFee || 1000) : 0;
                        const termExtraSib = Number(mf?.termCampaignAmount || 0) + Number(mf?.deferredAdmissionHeadsAmount || 0);
                        const isChildDiscOff = familyDisabledDiscountIds.includes(sid);
                        const rawPermD = isFullFreeSiblingStudent(st)
                          ? baseM
                          : computeSiblingDiscountForDay(st, baseM, modalPaymentDay);
                        const isChildPaidSib = hasPaidSiblingConcession(st);
                        const activeDiscAmt = isChildDiscOff
                          ? 0
                          : Math.max(rawPermD, mf?.paid ? Number(mf?.concession || 0) : 0, mf?.paid ? Number(mf?.earlyDiscount || 0) : 0);
                        const isPureUnpaidRow = !mf || (!mf.paid && Number(mf.paidAmount || 0) === 0);
                        const baseDue = mf?.paid && (!mf.balanceDue || mf.balanceDue <= 0)
                          ? 0
                          : isPureUnpaidRow
                          ? Math.max(0, baseM + busAmt + termExtraSib - (isChildDiscOff ? 0 : rawPermD))
                          : Math.max(0, Number(mf?.balanceDue ?? mf?.amount ?? 0));
                        const savedConc = mf && !mf.paid ? Math.max(Number(mf.concession || 0), Number(mf.earlyDiscount || 0)) : 0;
                        const sibDue = mf && mf.paid && (!mf.balanceDue || mf.balanceDue <= 0)
                          ? 0
                          : (isChildDiscOff
                              ? Math.max(baseDue + savedConc, Math.max(0, baseM + busAmt + termExtraSib - Number(mf?.paidAmount || 0)))
                              : baseDue) + Number(mf?.arrearsAmount || 0);
                        const isChecked = familySelectedIds.includes(sid);
                        return (
                          <div key={sid} className="px-2.5 py-2 flex items-center justify-between gap-2 text-xs flex-wrap sm:flex-nowrap">
                            <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                              {familyModeEnabled && (
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    setFamilySelectedIds((prev) => {
                                      const next = prev.includes(sid) ? prev.filter((x) => x !== sid) : [...prev, sid];
                                      const finalSel = next.length > 0 ? next : prev;
                                      const nextTotal = computeFamilyDueWithOverrides(finalSel, familyDisabledDiscountIds);
                                      setCustomPaidAmount(String(nextTotal));
                                      return finalSel;
                                    });
                                  }}
                                  className="h-4 w-4 accent-indigo-600 rounded cursor-pointer shrink-0"
                                />
                              )}
                              <div className="min-w-0">
                                <span className="font-bold text-slate-900 dark:text-white truncate block">
                                  {idx + 1}. {st.name} <span className="text-slate-500 font-normal">({classNames[st.classId] || st.className || "Class"})</span>
                                </span>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {isChildDiscOff ? (
                                    <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                      छूट OFF (₹0 Discount)
                                    </span>
                                  ) : activeDiscAmt > 0 ? (
                                    <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                                      छूट सक्रिय ({isChildPaidSib ? "5 तारीख तक" : "स्थायी"}): -₹{activeDiscAmt}
                                    </span>
                                  ) : isChildPaidSib ? (
                                    <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                      5 तारीख के बाद छूट समाप्त (100% देय)
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-slate-400">सामान्य फीस</span>
                                  )}
                                  {mf?.advanceCoveredMonths?.length ? (
                                    <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">
                                      · Adv: {formatCoveredMonthsList(mf.advanceCoveredMonths)}
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            </label>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextDisabled = isChildDiscOff
                                    ? familyDisabledDiscountIds.filter((id) => id !== sid)
                                    : [...familyDisabledDiscountIds, sid];
                                  setFamilyDisabledDiscountIds(nextDisabled);
                                  if (!isChildDiscOff && sid === collectingFee.studentId) {
                                    setCustomConcession("");
                                  }
                                  if (familyModeEnabled) {
                                    const nextTotal = computeFamilyDueWithOverrides(familySelectedIds, nextDisabled);
                                    setCustomPaidAmount(String(nextTotal));
                                  } else if (!isChildDiscOff && sid === collectingFee.studentId) {
                                    setCustomPaidAmount(String(modalGrossTotalBeforeDiscount));
                                  }
                                }}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-black border transition cursor-pointer whitespace-nowrap ${
                                  isChildDiscOff
                                    ? "bg-rose-600 text-white border-rose-500"
                                    : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700 hover:bg-rose-600 hover:text-white"
                                }`}
                                title={`${st.name} का डिस्काउंट अलग से बंद या चालू करें`}
                              >
                                {isChildDiscOff ? "छूट OFF ✓ (ON)" : "छूट OFF करें"}
                              </button>
                              <span className={`font-mono font-bold tabular-nums ${sibDue > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                                {sibDue > 0 ? `₹${sibDue.toLocaleString("en-IN")}` : "Clear"}
                              </span>
                              {familyModeEnabled && idx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFamilyOrderIds((prev) => {
                                      const arr = [...prev];
                                      [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                                      return arr;
                                    });
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                                  title="Priority up"
                                >
                                  ▲
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
                );
              })()}

              {/* Total Calculated Bill Overview */}
              <div className="p-3 bg-indigo-700 text-white rounded-xl flex items-center justify-between shadow-xs">
                <div>
                  <span className="text-[11px] text-indigo-100 font-bold block uppercase tracking-wider">
                    {familyModeEnabled && modalFamilySettlement
                      ? `Family Kul Dey (${modalFamilySiblingsInputs.length} Selected):`
                      : "Kul Dey (Total Payable):"}
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl font-black font-mono tabular-nums text-amber-300">
                      ₹{(familyModeEnabled && modalFamilySettlement
                        ? modalFamilySettlement.totalFamilyDueBefore
                        : modalTotalBill).toLocaleString("en-IN")}
                    </span>
                    {!familyModeEnabled && effectiveEarlyDiscount > 0 && (
                      <span className="text-xs text-indigo-200 line-through font-mono tabular-nums">
                        ₹{modalGrossTotalBeforeDiscount.toLocaleString("en-IN")}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right text-[11px] text-indigo-100">
                  <span>Month: <strong>{new Date(`${collectingFee.month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</strong></span>
                </div>
              </div>

              {/* Payment Entry: Custom Amount, Presets & Partial Carry-Forward Alert */}
              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-black text-slate-800 dark:text-slate-200">
                      Kitna Paid Kiya? (₹)
                    </label>
                    <div className="flex items-center gap-1 flex-wrap">
                      {effectiveEarlyDiscount > 0 && (
                        <button
                          type="button"
                          onClick={() => setCustomPaidAmount(String(modalTotalBill))}
                          className="px-2.5 py-0.5 rounded text-[10px] font-black bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm cursor-pointer"
                          title={modalSlabMatch.label || "समय पर भुगतान छूट के बाद कुल देय"}
                        >
                          ⚡ {modalSlabValueText || "OFFER"}: ₹{modalTotalBill.toLocaleString("en-IN")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setCustomPaidAmount(String(modalTotalBill))}
                        className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 hover:bg-emerald-200 text-emerald-800 cursor-pointer"
                      >
                        Full (₹{modalTotalBill.toLocaleString("en-IN")})
                      </button>
                      {effectiveEarlyDiscount > 0 && (
                        <button
                          type="button"
                          onClick={() => setCustomPaidAmount(String(modalGrossTotalBeforeDiscount))}
                          className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                          title="बिना छूट के कुल राशि"
                        >
                          Gross (₹{modalGrossTotalBeforeDiscount.toLocaleString("en-IN")})
                        </button>
                      )}
                      {modalTotalBill >= 10000 && (
                        <button
                          type="button"
                          onClick={() => setCustomPaidAmount("10000")}
                          className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 hover:bg-indigo-200 text-indigo-800 cursor-pointer"
                          title="Test 10 Months (₹18,000 Due -> ₹10,000 Paid)"
                        >
                          ₹10,000
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setCustomPaidAmount(String(Math.floor(modalTotalBill / 2)))}
                        className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-800 cursor-pointer"
                      >
                        Half (₹{Math.floor(modalTotalBill / 2).toLocaleString("en-IN")})
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomPaidAmount("0")}
                        className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                      >
                        Unpaid (₹0)
                      </button>
                    </div>
                  </div>
                  <div className="relative">
                    <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="number"
                      placeholder="राशि दर्ज करें (खाली = Unpaid ₹0, जितना मिला उतना लिखें)"
                      value={customPaidAmount}
                      onChange={e => setCustomPaidAmount(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-sm font-black text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  {/* ── LIVE HORIZONTAL FAMILY / FIFO + ADVANCE SIMULATOR CARD ── */}
                  {familyModeEnabled && modalFamilySettlement ? (
                    <div className="mt-3 p-3 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-gradient-to-b from-indigo-50/70 to-blue-50/50 dark:from-indigo-950/30 dark:to-slate-900/40 space-y-2.5">
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <span className="font-black text-xs text-indigo-900 dark:text-indigo-200">
                          👨‍👩‍👧‍👦 Family Smart Settlement ({modalFamilySiblingsInputs.length} Siblings)
                        </span>
                        <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                          {modalFamilySettlement.advanceCoveredMonths.length > 0
                            ? `Advance: ${formatCoveredMonthsList(modalFamilySettlement.advanceCoveredMonths)}`
                            : modalFamilySettlement.totalFamilyRemainingAfter > 0
                            ? `आंशिक बकाया: ₹${modalFamilySettlement.totalFamilyRemainingAfter.toLocaleString("en-IN")}`
                            : "Full Family Settled ✓"}
                        </span>
                      </div>
                      <div className="overflow-x-auto rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-800">
                        <table className="w-full text-left text-[11px] border-collapse">
                          <thead className="bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px]">
                            <tr>
                              <th className="p-1.5">Student</th>
                              <th className="p-1.5 text-right">Due</th>
                              <th className="p-1.5 text-right">Paid Now</th>
                              <th className="p-1.5 text-right">Balance / Adv</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-700 tabular-nums">
                            {modalFamilySettlement.familyMembersSummary.map((fm) => (
                              <tr key={fm.studentId}>
                                <td className="p-1.5 font-bold text-slate-900 dark:text-white">
                                  {fm.studentName} <span className="text-[10px] font-normal text-slate-500">({fm.className})</span>
                                </td>
                                <td className="p-1.5 text-right">₹{fm.dueBefore.toLocaleString("en-IN")}</td>
                                <td className="p-1.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                                  ₹{fm.paidNow.toLocaleString("en-IN")}
                                </td>
                                <td className="p-1.5 text-right font-bold">
                                  {fm.balanceAfter > 0 ? (
                                    <span className="text-amber-600 dark:text-amber-400">
                                      आंशिक बकाया ₹{fm.balanceAfter.toLocaleString("en-IN")}
                                    </span>
                                  ) : fm.advanceMonths && fm.advanceMonths.length > 0 ? (
                                    <span className="text-emerald-600 dark:text-emerald-400">
                                      ✓ Adv ({formatCoveredMonthsList(fm.advanceMonths)})
                                    </span>
                                  ) : (
                                    <span className="text-emerald-600 dark:text-emerald-400">✓ Full Paid</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="p-2.5 rounded-lg bg-indigo-700 text-white space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span>Total Family Paid:</span>
                          <strong className="font-mono text-emerald-300">₹{modalFamilySettlement.totalPaidNow.toLocaleString("en-IN")}</strong>
                        </div>
                        {modalFamilySettlement.advanceCoveredMonths.length > 0 ? (
                          <div className="flex items-center justify-between border-t border-indigo-500/60 pt-1 text-emerald-200">
                            <span>🎉 {formatCoveredMonthsList(modalFamilySettlement.advanceCoveredMonths)} Paid at {formatCompactDayMonth(customPaymentDate)}</span>
                            <strong>Next Slip: {formatMonthNameOnly(modalFamilySettlement.nextFeeSlipMonth)}</strong>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between border-t border-indigo-500/60 pt-1">
                            <span>{modalFamilySettlement.totalFamilyRemainingAfter > 0 ? "आंशिक बकाया (अगले माह जुड़ेगा):" : "Next Fee Slip:"}</span>
                            <strong className="font-mono text-amber-300">
                              {modalFamilySettlement.totalFamilyRemainingAfter > 0
                                ? `₹${modalFamilySettlement.totalFamilyRemainingAfter.toLocaleString("en-IN")}`
                                : formatMonthNameOnly(modalFamilySettlement.nextFeeSlipMonth)}
                            </strong>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : modalFifoResult && (
                    <div className="mt-3 p-3 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-gradient-to-b from-indigo-50/70 to-blue-50/50 dark:from-indigo-950/30 dark:to-slate-900/40 space-y-2.5">
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <div className="flex items-center gap-1.5 font-black text-xs text-indigo-900 dark:text-indigo-200">
                          <RotateCcw className="w-3.5 h-3.5 text-indigo-600" />
                          <span>FIFO Month-by-Month Fill-up (शुरू से महीने भरते जाएंगे):</span>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-indigo-200 text-indigo-900 dark:bg-indigo-900 dark:text-indigo-200">
                          {modalFifoResult.fullyPaidMonths.length} Paid • {modalFifoResult.partialMonth ? "1 आंशिक बकाया" : "0 Partial"} • {modalFifoResult.unpaidMonths.length} Unpaid
                        </span>
                      </div>

                      {/* Month by month waterfall table */}
                      <div className="overflow-x-auto max-h-48 overflow-y-auto rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-800">
                        <table className="w-full text-left text-[11px] border-collapse">
                          <thead className="bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 sticky top-0 text-[10px]">
                            <tr>
                              <th className="p-1.5 border-r dark:border-slate-600">Month</th>
                              <th className="p-1.5 border-r dark:border-slate-600">Total Due</th>
                              <th className="p-1.5 border-r dark:border-slate-600">Paid Now</th>
                              <th className="p-1.5 border-r dark:border-slate-600">Remaining</th>
                              <th className="p-1.5">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                            {modalFifoResult.allocations.map((alloc, allocIdx) => (
                              <tr key={`alloc-${alloc.month || "m"}-${alloc.monthIndex || allocIdx}-${allocIdx}`} className={alloc.status === "PAID" ? "bg-emerald-50/40 dark:bg-emerald-950/20" : alloc.status === "PARTIAL" ? "bg-amber-50/60 dark:bg-amber-950/30" : "bg-white dark:bg-slate-800"}>
                                <td className="p-1.5 border-r dark:border-slate-700 font-bold text-slate-800 dark:text-slate-200">
                                  #{alloc.monthIndex} {alloc.label}
                                </td>
                                <td className="p-1.5 border-r dark:border-slate-700">
                                  ₹{alloc.effectiveDueBefore.toLocaleString("en-IN")}
                                </td>
                                <td className="p-1.5 border-r dark:border-slate-700 font-bold text-emerald-600 dark:text-emerald-400">
                                  ₹{alloc.allocatedThisTime.toLocaleString("en-IN")}
                                </td>
                                <td className={`p-1.5 border-r dark:border-slate-700 font-bold ${alloc.balanceDueAfter > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400"}`}>
                                  ₹{alloc.balanceDueAfter.toLocaleString("en-IN")}
                                </td>
                                <td className="p-1.5">
                                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${alloc.badgeClass}`}>
                                    {alloc.status === "PAID" ? "✓ Full Paid" : alloc.status === "PARTIAL" ? "⚠️ आंशिक बकाया" : "✗ Unpaid"}
                                  </span>
                                </td>
                              </tr>
                            ))}
                            {modalAdvancePlan && modalAdvancePlan.advanceMonths.map((adv) => (
                              <tr key={`adv-${adv.month}`} className="bg-emerald-50/80 dark:bg-emerald-950/30">
                                <td className="p-1.5 border-r dark:border-slate-700 font-bold text-emerald-800 dark:text-emerald-300">
                                  ⚡ {formatMonthShort(adv.month)} (Advance)
                                </td>
                                <td className="p-1.5 border-r dark:border-slate-700">
                                  ₹{adv.dueBefore.toLocaleString("en-IN")}
                                </td>
                                <td className="p-1.5 border-r dark:border-slate-700 font-bold text-emerald-600 dark:text-emerald-400">
                                  ₹{adv.paidNow.toLocaleString("en-IN")}
                                </td>
                                <td className="p-1.5 border-r dark:border-slate-700 font-bold text-slate-500">
                                  ₹{adv.balanceAfter.toLocaleString("en-IN")}
                                </td>
                                <td className="p-1.5">
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                                    {adv.status === "PAID" ? "✓ Adv Full Paid" : "⚡ Adv Credit"}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Advance Paid / Next Slip / Partial Summary Banner */}
                      {modalAdvancePlan && modalAdvancePlan.advanceMonths.filter((a) => a.status === "PAID").length > 0 && (
                        <div className="p-2.5 rounded-lg bg-emerald-700 text-white text-xs flex flex-wrap items-center justify-between gap-2">
                          <span>
                            🎉 <strong>{formatCoveredMonthsList(modalAdvancePlan.advanceMonths.filter((a) => a.status === "PAID").map((a) => a.month))} Paid at {formatCompactDayMonth(customPaymentDate)}</strong> (कोई स्लिप नहीं बनेगी)
                          </span>
                          <span className="font-bold bg-emerald-800 px-2 py-0.5 rounded">
                            Next Slip: {formatMonthNameOnly(modalAdvancePlan.nextFeeSlipMonth)}
                          </span>
                        </div>
                      )}

                      {/* Next Billing & Print Due Summary Banner */}
                      <div className="p-2.5 rounded-lg bg-indigo-700 text-white space-y-1.5 text-xs shadow-sm">
                        <div className="flex items-center justify-between text-indigo-100">
                          <span>Total Paid Now (अभी जमा हुआ):</span>
                          <strong className="text-emerald-300 font-mono tabular-nums font-black text-sm">₹{enteredPaid.toLocaleString("en-IN")}</strong>
                        </div>
                        <div className="flex items-center justify-between text-indigo-100 border-t border-indigo-500/60 pt-1">
                          <span>{modalFifoResult.totalOutstandingDueAfter > 0 ? "आंशिक बकाया (अगले माह जुड़ेगा):" : "Remaining Balance Due:"}</span>
                          <strong className="text-amber-300 font-mono tabular-nums font-black text-sm">₹{modalFifoResult.totalOutstandingDueAfter.toLocaleString("en-IN")}</strong>
                        </div>
                        <div className="flex items-center justify-between text-indigo-100 border-t border-indigo-500/60 pt-1">
                          <span>Next Slip / Next Bill ({modalAdvancePlan ? formatMonthNameOnly(modalAdvancePlan.nextFeeSlipMonth) : "Next Month"}):</span>
                          <strong className="text-white font-mono tabular-nums font-black text-sm bg-indigo-600 px-2 py-0.5 rounded">
                            ₹{modalFifoResult.nextBillingTotalWithUpcoming.toLocaleString("en-IN")}
                          </strong>
                        </div>
                        <p className="text-[10px] text-indigo-100/90 pt-0.5 italic">
                          💡 <strong>स्लिप नियम:</strong>{" "}
                          {modalAdvancePlan && modalAdvancePlan.advanceMonths.length > 0
                            ? `एडवांस महीनों की स्लिप नहीं आएगी — अगली स्लिप सीधे ${formatMonthNameOnly(modalAdvancePlan.nextFeeSlipMonth)} में दिखेगी।`
                            : modalFifoResult.partialMonth
                            ? `${modalFifoResult.partialMonth.label} का आंशिक बकाया ₹${modalFifoResult.partialMonth.balanceDueAfter.toLocaleString("en-IN")} अगले माह में जुड़कर आएगा।`
                            : "पिछला बकाया + चालू माह सेटल होकर अगली रसीद तैयार होगी।"}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Online + Offline Split Payment Inputs */}
                <div className="bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-bold text-xs text-slate-700 dark:text-slate-300 min-w-0 flex-1">
                      💳 Online + 💵 Offline Split Payment (दोनों में अलग-अलग राशि डाल सकते हैं):
                    </label>
                    <span className="text-[11px] font-black text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0 tabular-nums">
                      कुल जमा: ₹{((Number(customOnlinePaid) || 0) + (Number(customOfflinePaid) || 0) > 0 ? (Number(customOnlinePaid) || 0) + (Number(customOfflinePaid) || 0) : (Number(customPaidAmount) || 0)).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-blue-700 dark:text-blue-400 mb-0.5">Online / UPI (₹)</label>
                      <input
                        type="number"
                        min={0}
                        placeholder="0"
                        value={customOnlinePaid}
                        onChange={e => {
                          const v = e.target.value;
                          setCustomOnlinePaid(v);
                          const sum = (Number(v) || 0) + (Number(customOfflinePaid) || 0);
                          setCustomPaidAmount(String(sum));
                          if ((Number(v) || 0) > 0 && (Number(customOfflinePaid) || 0) > 0) setCustomPayMode("Online + Offline");
                          else if ((Number(v) || 0) > 0) setCustomPayMode("Online / UPI");
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border-2 border-blue-400 bg-white dark:bg-slate-900 font-black text-xs text-blue-700 dark:text-blue-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-emerald-700 dark:text-emerald-400 mb-0.5">Offline / Cash (₹)</label>
                      <input
                        type="number"
                        min={0}
                        placeholder="0"
                        value={customOfflinePaid}
                        onChange={e => {
                          const v = e.target.value;
                          setCustomOfflinePaid(v);
                          const sum = (Number(customOnlinePaid) || 0) + (Number(v) || 0);
                          setCustomPaidAmount(String(sum));
                          if ((Number(customOnlinePaid) || 0) > 0 && (Number(v) || 0) > 0) setCustomPayMode("Online + Offline");
                          else if ((Number(v) || 0) > 0) setCustomPayMode("Cash");
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border-2 border-emerald-500 bg-white dark:bg-slate-900 font-black text-xs text-emerald-700 dark:text-emerald-300"
                      />
                    </div>
                  </div>
                </div>

                {/* Payment Mode Selector */}
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Mode:
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {["Cash", "Cheque", "Online / UPI", "Bank Transfer", "Card"].map(mode => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setCustomPayMode(mode)}
                        className={`py-2 px-1 text-center rounded-lg text-xs font-bold border transition cursor-pointer ${
                          customPayMode === mode
                            ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                            : "bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Bank & Cheque details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Bank Name:</label>
                    <input
                      type="text"
                      placeholder="e.g. HDFC BANK / CASH COUNTER"
                      value={customBankName}
                      onChange={e => setCustomBankName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 font-bold text-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Cheque / UTR / Ref No:</label>
                    <input
                      type="text"
                      placeholder="e.g. 689870 / UTR123456"
                      value={customChequeNo}
                      onChange={e => setCustomChequeNo(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 font-bold text-slate-800 dark:text-white"
                    />
                  </div>
                </div>

                {/* Concession & Payment Date */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {canGiveDiscount ? (
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <label className="block font-bold text-slate-700 dark:text-slate-300">Concession / Discount (₹):</label>
                        {!isCollectingAdmissionFee && (
                          <button
                            type="button"
                            onClick={() => {
                              const fivePct = Math.round(((Number(customMonthlyAmount) || 0) * 5) / 100);
                              setCustomConcession(String(fivePct));
                            }}
                            className="px-1.5 py-0.5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[9px] font-black cursor-pointer"
                          >
                            {DISPLAY_DISCOUNT_LABEL}
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        placeholder="0"
                        value={customConcession}
                        onChange={e => {
                          const gross = Number(customMonthlyAmount) || 0;
                          const clamped = clampByRoleLimit(gross, Math.max(0, Number(e.target.value) || 0));
                          setCustomConcession(String(clamped));
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 font-bold text-slate-800 dark:text-white"
                      />
                      {!isCollectingAdmissionFee &&
                        modalIsPaidSib &&
                        modalPaymentDay > SIBLING_CONCESSION_CUTOFF_DAY &&
                        Number(customConcession || 0) > 0 && (
                          <div className="mt-2 p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700 text-[11px] font-bold text-rose-800 dark:text-rose-200">
                            ⚠️ Grace Cutoff Audit: 5 तारीख के बाद भाई-बहन छूट देने पर यह रसीद &quot;Grace Approved&quot; के रूप में ऑडिट रजिस्टर में दर्ज होगी।
                          </div>
                        )}
                      {isAccountantRole && Number(customConcession || 0) > 0 && (
                        <div className="mt-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 space-y-1.5 text-[11px]">
                          <label className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={principalApprovalConfirmed}
                              onChange={(e) => setPrincipalApprovalConfirmed(e.target.checked)}
                              className="w-4 h-4 accent-amber-600"
                            />
                            <span>Principal Approval Received (अनिवार्य)</span>
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              placeholder="Approver Name (Principal) *"
                              value={principalApproverName}
                              onChange={(e) => setPrincipalApproverName(e.target.value)}
                              className="px-2 py-1 rounded-lg border border-amber-300 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                            />
                            <input
                              type="text"
                              placeholder="Discount Reason *"
                              value={discountReasonNote}
                              onChange={(e) => setDiscountReasonNote(e.target.value)}
                              className="px-2 py-1 rounded-lg border border-amber-300 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center">
                      ⚠️ Discount केवल Admin / Accountant दे सकते हैं।
                    </div>
                  )}
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Payment Date{" "}
                      {!isCollectingAdmissionFee && (modalIsPaidSib ? (
                        modalPaymentDay <= SIBLING_CONCESSION_CUTOFF_DAY ? (
                          <span className="text-emerald-600 font-bold">(भाई-बहन छूट 5 तक लागू)</span>
                        ) : (
                          <span className="text-amber-600 font-bold">(5 तारीख समाप्त — पूरा 100%)</span>
                        )
                      ) : feeDiscountSlabs.length > 0 ? (
                        isEarlyBirdEligible ? (
                          <span className="text-emerald-600 font-bold">({modalSlabMatch.label} लागू)</span>
                        ) : (
                          <span className="text-amber-600 font-bold">(छूट तिथि समाप्त — पूरा पेमेंट)</span>
                        )
                      ) : null)}
                      :
                    </label>
                    <input
                      type="date"
                      value={customPaymentDate}
                      onChange={e => {
                        const newDt = e.target.value;
                        setCustomPaymentDate(newDt);
                        if (isCollectingAdmissionFee) return;
                        const parts = newDt.split("-");
                        const d = parts.length >= 3 ? parseInt(parts[2], 10) : new Date(newDt).getDate();
                        let totalDisc = 0;
                        if (modalIsFullFree) {
                          totalDisc = modalMonthly;
                        } else if (modalIsPaidSib) {
                          totalDisc = isCurrentStudentDiscountOff
                            ? 0
                            : computeSiblingDiscountForDay(modalStudent, modalMonthly, d);
                        } else {
                          totalDisc = isCurrentStudentDiscountOff
                            ? 0
                            : resolveSlabForDay(feeDiscountSlabs, d, modalMonthly).discountAmount;
                        }
                        setCustomConcession(totalDisc > 0 ? String(totalDisc) : "");
                        if (familyModeEnabled && modalFamilyGroup && modalFamilyGroup.students.length > 1) {
                          const nextFam = computeFamilyDueWithOverrides(familySelectedIds, familyDisabledDiscountIds, d);
                          setCustomPaidAmount(String(nextFam));
                        } else {
                          const newNet = modalArrears + Math.max(0, modalMonthly - totalDisc + modalAdm + modalCau + modalAnn + modalBus + modalTermExtra);
                          setCustomPaidAmount(String(newNet));
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 font-bold text-slate-800 dark:text-white"
                    />
                  </div>
                </div>

                {/* Fee Collected By (Accountant vs Manager) Selector */}
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-black text-slate-800 dark:text-slate-100">
                      कौन फीस जमा कर रहा है? (Collected By)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCollectorRole("accountant");
                          setCollectorCustomName("");
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                          collectorRole === "accountant"
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                            : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600"
                        }`}
                      >
                        🧾 Accountant
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCollectorRole("manager");
                          setCollectorCustomName("");
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                          collectorRole === "manager"
                            ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                            : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600"
                        }`}
                      >
                        🛡️ Manager
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                    {collectorRole === "accountant" && accountants.length > 0 ? (
                      <select
                        value={selectedAccountantId || (accountants.find(a => a.active !== false)?.id || accountants[0]?.id || "")}
                        onChange={e => {
                          setSelectedAccountantId(e.target.value);
                          setCollectorCustomName("");
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-[11px] font-bold"
                      >
                        {accountants.map(acc => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ({acc.employeeId || "ACC"}) {acc.signatureUrl ? "✓ Sign" : ""}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {collectorRole === "manager"
                          ? `Manager Sign: ${schoolDetails.managerSignatureUrl ? "✓ रसीद पर दिखेगा" : "⚠️ Settings में Manager Sign जोड़ें"}`
                          : `Accountant Sign: ${schoolDetails.accountantSignatureUrl ? "✓ रसीद पर दिखेगा" : "⚠️ Settings में Accountant Sign जोड़ें"}`}
                      </div>
                    )}
                    <input
                      type="text"
                      value={collectorCustomName}
                      onChange={e => setCollectorCustomName(e.target.value)}
                      placeholder={
                        collectorRole === "manager"
                          ? `Manager नाम: ${schoolDetails.managerName || school?.managerName || "Manager"}`
                          : `Accountant नाम: ${resolveActiveCollector().collectedByName}`
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-[11px] font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons: Save per student, Open DPS Receipt, Mark Unpaid, Cancel */}
              <div className="pt-2 flex flex-col sm:flex-row items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCollectingFee(null);
                    if (exitOnToolClose && initialTool === "qr_scanner" && onBack) onBack();
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                {(collectingFee.paid || Number(collectingFee.paidAmount || 0) > 0) && (
                  <button
                    type="button"
                    onClick={() => handleConfirmPayment(false, true)}
                    disabled={saving === collectingFee.studentId}
                    className="w-full sm:w-auto px-3.5 py-2.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs font-black transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                    title="पूरा भुगतान हटाकर ₹0 बकाया (Unpaid) करें"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                    <span>Mark Unpaid (₹0)</span>
                  </button>
                )}
                <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleConfirmPayment(false, false)}
                    disabled={saving === collectingFee.studentId}
                    className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {saving === collectingFee.studentId ? "Saving..." : "✓ Save Payment"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmPayment(true, false)}
                    disabled={saving === collectingFee.studentId}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-xs font-black transition shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <ReceiptText className="w-4 h-4 text-amber-300" />
                    <span>Save &amp; Official Receipt</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── ADMISSION FEE COLLECTION MODAL ── */}
        {showAdmissionModal && (
          <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="bg-white dark:bg-slate-800 rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-700 my-6 max-h-[92vh] overflow-y-auto space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md">
                    <ReceiptText className="w-6 h-6 text-amber-300" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                      प्रवेश शुल्क रसीद (Admission Fee Collection)
                    </h3>
                    <p className="text-xs text-slate-500">
                      छात्र का नया प्रवेश शुल्क भरें और आधिकारिक रसीद प्रिंट करें
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAdmissionModal(false);
                    if (exitOnToolClose && onBack) onBack();
                  }}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Student Selector */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Select Student (छात्र चुनें) *
                </label>
                <select
                  value={admSelectedStudentId}
                  onChange={(e) => handleSelectAdmStudent(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-bold"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                      {s.name} (Roll #{s.rollNo || "—"}, {s.className || className || "Class"}) • Father: {s.fatherName || "—"}
                    </option>
                  ))}
                </select>

                {admCurrentStudent && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200 dark:border-slate-700">
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                      <span>Admission No: <strong className="font-mono text-indigo-600 dark:text-indigo-400">{admCurrentStudent.admissionNo || "New"}</strong></span>
                      <span>Class: <strong>{admCurrentStudent.className || className}</strong></span>
                      <span>Phone: <strong>{admCurrentStudent.phone || "—"}</strong></span>
                      {admCurrentStudent.usesBus && <span className="text-teal-600 font-bold">🚌 Bus: {admCurrentStudent.busRoute || "Active"}</span>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openStudentAdmissionStudio(admCurrentStudent, null, "form_only")}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3 h-3" />
                        <span>View Form (A4)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openStudentAdmissionStudio(admCurrentStudent, null, "receipt_only")}
                        className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <ReceiptText className="w-3 h-3" />
                        <span>View Receipt (A4)</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Itemized Admission Fee Table */}
              <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <IndianRupee className="w-4 h-4" /> Admission Charges Breakdown (शुल्क विवरण)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setAdmFeeItems((p) => [
                          ...p,
                          { id: `bk_${Date.now()}`, description: "Books & Stationery Set (किताबें)", due: 1200 },
                        ])
                      }
                      className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-emerald-300 text-[11px] font-bold text-emerald-700 cursor-pointer"
                    >
                      + Books
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAdmFeeItems((p) => [
                          ...p,
                          { id: `dr_${Date.now()}`, description: "School Uniform / Dress (ड्रेस)", due: 950 },
                        ])
                      }
                      className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-emerald-300 text-[11px] font-bold text-emerald-700 cursor-pointer"
                    >
                      + Dress
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAdmFeeItems((p) => [
                          ...p,
                          { id: `adm_c_${Date.now()}`, description: "Other Admission Charge", due: 0 },
                        ])
                      }
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add Head
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {admFeeItems.map((row, idx) => (
                    <div key={row.id} className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-400 w-5">{idx + 1}.</span>
                      <input
                        type="text"
                        value={row.description}
                        onChange={(e) =>
                          setAdmFeeItems((p) =>
                            p.map((r) => (r.id === row.id ? { ...r, description: e.target.value } : r))
                          )
                        }
                        className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs font-semibold"
                      />
                      <input
                        type="number"
                        value={row.due}
                        onChange={(e) =>
                          setAdmFeeItems((p) =>
                            p.map((r) => (r.id === row.id ? { ...r, due: Math.max(0, Number(e.target.value)) } : r))
                          )
                        }
                        className="w-24 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs font-black text-right"
                      />
                      <button
                        type="button"
                        onClick={() => setAdmFeeItems((p) => p.filter((r) => r.id !== row.id))}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-emerald-200 dark:border-emerald-800/60">
                  {canGiveDiscount && (
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <label className="block text-[10px] font-bold text-slate-500">Discount (छूट ₹)</label>
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={admConcession}
                        onChange={(e) => setAdmConcession(clampByRoleLimit(admGross, Math.max(0, Number(e.target.value))))}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs font-bold"
                      />
                    </div>
                  )}
                  {canGiveDiscount && isAccountantRole && Number(admConcession || 0) > 0 && (
                    <div className="col-span-2 sm:col-span-4 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 space-y-1.5 text-[11px]">
                      <label className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={principalApprovalConfirmed}
                          onChange={(e) => setPrincipalApprovalConfirmed(e.target.checked)}
                          className="w-4 h-4 accent-amber-600"
                        />
                        <span>Principal Approval Received for Admission Discount (अनिवार्य)</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          placeholder="Approver Name (Principal) *"
                          value={principalApproverName}
                          onChange={(e) => setPrincipalApproverName(e.target.value)}
                          className="px-2 py-1 rounded-lg border border-amber-300 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                        />
                        <input
                          type="text"
                          placeholder="Discount Reason *"
                          value={discountReasonNote}
                          onChange={(e) => setDiscountReasonNote(e.target.value)}
                          className="px-2 py-1 rounded-lg border border-amber-300 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                        />
                      </div>
                    </div>
                  )}
                  <div>
                    <label className="block text-[10px] font-bold text-blue-700 dark:text-blue-300 mb-1">Online / UPI (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={admOnlinePaid}
                      onChange={(e) => {
                        setAdmPaidManual(true);
                        const v = e.target.value;
                        setAdmOnlinePaid(v);
                        setAdmPaidAmount(String((Number(v) || 0) + (Number(admOfflinePaid) || 0)));
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl border-2 border-blue-400 bg-white dark:bg-slate-900 text-xs font-black text-blue-700 dark:text-blue-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-emerald-700 dark:text-emerald-300 mb-1">Offline / Cash (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={admOfflinePaid || admPaidAmount}
                      onChange={(e) => {
                        setAdmPaidManual(true);
                        const v = e.target.value;
                        setAdmOfflinePaid(v);
                        setAdmPaidAmount(String((Number(admOnlinePaid) || 0) + (Number(v) || 0)));
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl border-2 border-emerald-500 bg-white dark:bg-slate-900 text-xs font-black text-emerald-700 dark:text-emerald-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Ref / UTR No.</label>
                    <input
                      type="text"
                      value={admPayRef}
                      onChange={(e) => setAdmPayRef(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs font-semibold"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs bg-white dark:bg-slate-900 px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800">
                  <span>
                    Net Payable: <strong>₹{admNet.toLocaleString("en-IN")}</strong>
                  </span>
                  <span className="font-black text-emerald-700 dark:text-emerald-300">
                    Paid: ₹{(Number(admPaidAmount) || 0).toLocaleString("en-IN")} • Due: ₹
                    {Math.max(0, admNet - (Number(admPaidAmount) || 0)).toLocaleString("en-IN")}
                  </span>
                </div>

                {/* Collector Selector for Admission Fee Receipt */}
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-black text-slate-700 dark:text-slate-200">
                    कौन जमा कर रहा है? (Signatory on Receipt):
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setCollectorRole("accountant")}
                      className={`px-2.5 py-1 rounded-lg font-black border cursor-pointer ${
                        collectorRole === "accountant"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600"
                      }`}
                    >
                      🧾 Accountant ({schoolDetails.accountantName || school?.accountantName || "Default"})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCollectorRole("manager")}
                      className={`px-2.5 py-1 rounded-lg font-black border cursor-pointer ${
                        collectorRole === "manager"
                          ? "bg-amber-600 text-white border-amber-600"
                          : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600"
                      }`}
                    >
                      🛡️ Manager ({schoolDetails.managerName || school?.managerName || "Manager"})
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdmissionModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveAdmissionFee("receipt_only")}
                  disabled={admSaving || !admSelectedStudentId}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-lg flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <ReceiptText className="w-4 h-4" />
                  <span>{admSaving ? "Saving..." : "✓ Save & Print Admission Receipt (A4)"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveAdmissionFee("combined")}
                  disabled={admSaving || !admSelectedStudentId}
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs shadow-lg flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Printer className="w-4 h-4" />
                  <span>Save &amp; Form + Receipt (A4)</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <Suspense fallback={null}>
          {/* ── COMBINED ADMISSION FORM & RECEIPT PRINT STUDIO ── */}
          {admPrintStudio.open && (
            <AdmissionFormPrintModal
              isOpen={admPrintStudio.open}
              onClose={() => setAdmPrintStudio({ open: false, student: null, fee: null, mode: "receipt_only" })}
              school={school || { id: schoolId, name: schoolName || "School" } as any}
              student={admPrintStudio.student}
              className={
                rawClasses.find((c) => c.id === admPrintStudio.student?.classId)?.name ||
                admPrintStudio.student?.className ||
                className ||
                "Class"
              }
              sessionName={formatAcademicSession(sessionId || "2026-27")}
              feeRecord={admPrintStudio.fee}
              initialMode={admPrintStudio.mode}
            />
          )}

          {/* ── DEDICATED WHATSAPP SHARE & SEND MODAL (1-Click Number Copy + Direct Document Share) ── */}
          {whatsappModalTarget && whatsappTargetOptions && whatsappTargetMeta && (
            <WhatsAppShareModal
              isOpen={Boolean(whatsappModalTarget)}
              onClose={() => setWhatsappModalTarget(null)}
              studentName={whatsappModalTarget.student?.name || whatsappModalTarget.fee.studentName || "Student"}
              parentPhone={whatsappTargetMeta.rawPhone || whatsappModalTarget.student?.phone || ""}
              className={whatsappTargetOptions.className}
              rollNo={whatsappModalTarget.student?.rollNo || whatsappModalTarget.fee.rollNo}
              admissionNo={whatsappModalTarget.student?.admissionNo}
              fatherName={whatsappModalTarget.student?.fatherName}
              receiptNo={whatsappModalTarget.fee.receiptNo || whatsappTargetMeta.receiptData.receiptNo}
              title={whatsappModalTarget.isDueDemand ? "Fee Due Demand Slip (बकाया पर्ची)" : "Official Fee Payment Receipt (रसीद)"}
              formattedMessage={whatsappTargetMeta.message}
              isDueDemand={whatsappModalTarget.isDueDemand}
              totalAmount={whatsappTargetMeta.totalBill}
              paidAmount={whatsappTargetMeta.paidAmount}
              balanceDue={whatsappTargetMeta.balanceDue}
              generatePdfBlob={() => generateFeeDocumentPdfBlob(whatsappTargetOptions)}
            />
          )}

          {/* ── RECEIPT CANCELLATION & REFUND VOUCHER MODAL ── */}
          {showReceiptCancellationModal && (
            <ReceiptCancellationModal
              school={liveSchool || school || { id: schoolId, name: schoolName || "School" }}
              activeSession={activeSessionObj}
              isOpen={showReceiptCancellationModal}
              onClose={() => {
                setShowReceiptCancellationModal(false);
                if (exitOnToolClose && onBack) onBack();
              }}
              onReceiptCancelled={() => {
                loadData(true);
              }}
            />
          )}

          {/* ── PER-SCHOOL RAZORPAY ONLINE FEE & AUTO-WEBHOOK SETTINGS ── */}
          {showRazorpaySettingsModal && (
            <RazorpaySettingsModal
              isOpen={showRazorpaySettingsModal}
              onClose={() => {
                setShowRazorpaySettingsModal(false);
                if (exitOnToolClose && onBack) onBack();
              }}
              schoolId={schoolId}
              schoolName={schoolName || school?.name}
              adminUid={adminId}
              onSaved={() => {
                setPushBannerMsg("✅ Razorpay Online Fee & Auto-Webhook settings update ho gayi!");
              }}
            />
          )}

          {/* ── DOCUMENT TEMPLATE STUDIO (FEE SLIPS: 10+ DESIGNS + COLOR CUSTOMIZER) ── */}
          {showTemplateStudio && (
            <DocumentTemplateStudioModal
              school={school || ({ id: schoolId, name: schoolName || "School" } as any)}
              initialDocType="fee_slip"
              onClose={() => setShowTemplateStudio(false)}
              onTemplateApplied={() => setTemplateTick((t) => t + 1)}
            />
          )}
        </Suspense>

        {/* ── MONTHLY DISCOUNT & CONCESSION AUDIT REPORT MODAL ── */}
        {showDiscountReportModal && (() => {
          const allLedger = getCombinedDiscountLedger(schoolId, students, feeHistory.length > 0 ? feeHistory : fees);
          const monthSummary = buildMonthlyDiscountSummary(allLedger, discountReportMonth);
          const availableMonths = Array.from(
            new Set([
              month,
              ...allLedger.map((e) => e.month || String(e.createdAt || "").slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m)),
            ])
          ).sort().reverse();
          const filteredRows = monthSummary.entries.filter((e) => {
            if (discountReportTagFilter === "ALL") return true;
            return inferDiscountTag(e) === discountReportTagFilter;
          });
          const schoolTitle = schoolName || schoolDetails.schoolName || school?.name || "School";

          const handleDownloadCsv = () => {
            const csvText = buildDiscountLedgerCsv(filteredRows);
            const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `Discount_Concession_Report_${discountReportMonth}_${schoolTitle.replace(/[^a-zA-Z0-9]/g, "_")}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            toast.success("Discount Report Excel (CSV) downloaded!");
          };

          const handlePrintDiscountPdf = () => {
            const esc = (v: unknown) =>
              String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
            const rowsHtml = filteredRows
              .map((r, i) => {
                const tag = inferDiscountTag(r);
                const dt = r.createdAt ? new Date(r.createdAt).toLocaleDateString("en-IN") : "—";
                return `<tr>
                  <td>${i + 1}</td>
                  <td>${esc(dt)}</td>
                  <td><b>${esc(r.studentName)}</b><br/><small>${esc(r.className)}${r.rollNo ? ` • Roll #${esc(r.rollNo)}` : ""}</small></td>
                  <td>${esc(DISCOUNT_TAG_LABELS[tag])}${tag === "grace_override" ? ' <b style="color:#b91c1c">(GRACE)</b>' : ""}</td>
                  <td style="text-align:right">₹${Math.round(Number(r.grossAmount) || 0).toLocaleString("en-IN")}</td>
                  <td style="text-align:right;font-weight:700;color:#047857">-₹${Math.round(Number(r.discountAmount) || 0).toLocaleString("en-IN")} (${Number(r.discountPct || 0)}%)</td>
                  <td>${esc(r.givenByName)} (${esc(r.givenByRole)})${r.note ? `<br/><small>${esc(r.note)}</small>` : ""}</td>
                </tr>`;
              })
              .join("");

            const html = `<!doctype html><html><head><meta charset="utf-8"><title>Discount & Concession Report</title>
              <style>
                body{font-family:Arial,sans-serif;padding:20px;color:#0f172a;font-size:12px}
                h1{margin:0;font-size:18px;text-align:center}
                .sub{text-align:center;color:#475569;margin:4px 0 14px;font-size:12px}
                .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px}
                .kpi{border:1px solid #cbd5e1;border-radius:8px;padding:8px;background:#f8fafc}
                .kpi small{color:#475569;display:block;font-size:10px}
                .kpi b{font-size:14px}
                table{width:100%;border-collapse:collapse;font-size:11px}
                th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top}
                th{background:#1e293b;color:#fff}
                .signs{display:flex;justify-content:space-between;margin-top:34px;font-size:11px;font-weight:700}
              </style></head><body>
              <h1>${esc(schoolTitle)} — Monthly Discount & Concession Audit Report</h1>
              <div class="sub">Period: ${esc(discountReportMonth === "ALL" ? "All Months" : formatMonthLabel(discountReportMonth))} | Total Waived: ₹${monthSummary.totalAmount.toLocaleString("en-IN")} (${filteredRows.length} entries)</div>
              <div class="kpis">
                <div class="kpi"><small>Total Concession</small><b>₹${monthSummary.totalAmount.toLocaleString("en-IN")}</b></div>
                <div class="kpi"><small>5-Tarikh Sibling (${monthSummary.siblingCount})</small><b>₹${monthSummary.siblingAmount.toLocaleString("en-IN")}</b></div>
                <div class="kpi"><small>10-Tarikh 5% Early (${monthSummary.earlyBirdCount})</small><b>₹${monthSummary.earlyBirdAmount.toLocaleString("en-IN")}</b></div>
                <div class="kpi"><small>Grace Override (${monthSummary.graceOverrideCount})</small><b style="color:#b91c1c">₹${monthSummary.graceOverrideAmount.toLocaleString("en-IN")}</b></div>
              </div>
              <table>
                <thead><tr><th>#</th><th>Date</th><th>Student / Class</th><th>Discount Type</th><th>Gross Fee</th><th>Discount</th><th>Approved By &amp; Audit Note</th></tr></thead>
                <tbody>${rowsHtml || '<tr><td colspan="7" style="text-align:center">No records found</td></tr>'}</tbody>
              </table>
              <div class="signs"><span>Accountant Signature</span><span>Principal / Director Signature (Audit)</span></div>
              </body></html>`;
            printReceiptHtmlInIframe(html, `${schoolTitle} Discount Report`);
          };

          return (
            <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
              <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60">
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                      🏷️ मासिक Discount &amp; Concession रिपोर्ट (+ Grace Audit)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      प्रिंसिपल / डायरेक्टर ऑडिट — 5 तारीख भाई-बहन छूट, 10 तारीख 5% छूट और लेट Grace छूट का पूरा हिसाब
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadCsv}
                      disabled={filteredRows.length === 0}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Export Excel (CSV)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintDiscountPdf}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDiscountReportModal(false)}
                      className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      aria-label="Close report"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
                  {/* Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[
                        { id: "ALL", label: `All (${monthSummary.entries.length})` },
                        { id: "sibling_5th", label: `5-Tarikh Sibling (${monthSummary.siblingCount})` },
                        { id: "early_10th", label: `10-Tarikh 5% (${monthSummary.earlyBirdCount})` },
                        { id: "grace_override", label: `Grace Audit (${monthSummary.graceOverrideCount})` },
                        { id: "manual", label: `Manual / Adm (${monthSummary.manualCount})` },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setDiscountReportTagFilter(tab.id)}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer border transition ${
                            discountReportTagFilter === tab.id
                              ? tab.id === "grace_override"
                                ? "bg-rose-600 text-white border-rose-600"
                                : "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <select
                      value={discountReportMonth}
                      onChange={(e) => setDiscountReportMonth(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                    >
                      <option value="ALL">All Months</option>
                      {availableMonths.map((m) => (
                        <option key={m} value={m}>{formatMonthLabel(m)}</option>
                      ))}
                    </select>
                  </div>

                  {/* 4 KPI Summary Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                      <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 uppercase">Total Waived</p>
                      <p className="text-lg font-black text-emerald-800 dark:text-emerald-200 font-mono tabular-nums">
                        ₹{monthSummary.totalAmount.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
                      <p className="text-[10px] font-bold text-blue-700 dark:text-blue-300 uppercase">5-Tarikh Sibling</p>
                      <p className="text-lg font-black text-blue-800 dark:text-blue-200 font-mono tabular-nums">
                        ₹{monthSummary.siblingAmount.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800">
                      <p className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 uppercase">10-Tarikh 5% Off</p>
                      <p className="text-lg font-black text-indigo-800 dark:text-indigo-200 font-mono tabular-nums">
                        ₹{monthSummary.earlyBirdAmount.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800">
                      <p className="text-[10px] font-bold text-rose-700 dark:text-rose-300 uppercase">Grace Override ({monthSummary.graceOverrideCount})</p>
                      <p className="text-lg font-black text-rose-800 dark:text-rose-200 font-mono tabular-nums">
                        ₹{monthSummary.graceOverrideAmount.toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>

                  {/* Ledger Rows */}
                  {filteredRows.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                      इस माह / श्रेणी में कोई Discount एंट्री नहीं मिली।
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                          <tr>
                            <th className="p-2.5">Student</th>
                            <th className="p-2.5">Category / Tag</th>
                            <th className="p-2.5 text-right">Waived ₹</th>
                            <th className="p-2.5">Approved By &amp; Audit Note</th>
                            <th className="p-2.5">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {filteredRows.map((r) => {
                            const tag = inferDiscountTag(r);
                            const tagBadge =
                              tag === "grace_override"
                                ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                                : tag === "sibling_5th"
                                ? "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                                : tag === "early_10th"
                                ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
                            return (
                              <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                                <td className="p-2.5">
                                  <div className="font-bold text-slate-900 dark:text-white">{r.studentName}</div>
                                  <div className="text-[10px] text-slate-500">{r.className || "Class"} {r.rollNo ? `· Roll #${r.rollNo}` : ""}</div>
                                </td>
                                <td className="p-2.5">
                                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${tagBadge}`}>
                                    {DISCOUNT_TAG_LABELS[tag]}
                                  </span>
                                  <div className="text-[10px] text-slate-500 mt-0.5">{r.whereLabel}</div>
                                </td>
                                <td className="p-2.5 text-right font-mono font-black text-emerald-600 dark:text-emerald-400">
                                  -₹{Number(r.discountAmount || 0).toLocaleString("en-IN")} ({r.discountPct}%)
                                </td>
                                <td className="p-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                                  <strong>{r.givenByName}</strong> ({r.givenByRole})
                                  {r.note ? <div className="text-[10px] text-slate-500">{r.note}</div> : null}
                                </td>
                                <td className="p-2.5 text-[11px] text-slate-500 whitespace-nowrap">
                                  {r.createdAt ? new Date(r.createdAt).toLocaleDateString("en-IN") : "—"}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </div>
  );
};

