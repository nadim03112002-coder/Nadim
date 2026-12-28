import { auth } from "../firebase";
import type { FeeDiscountSlab, School, SchoolStudent } from "../school-types";
import { supabase } from "../services/supabaseClient";
import { authFetch } from "./authFetch";
import { loadSchoolSubcollection, saveSchoolSubdoc } from "./schoolCloudSync";

export type WhatsAppOutboxKind =
  | "FEE_DEMAND_PDF"
  | "FAMILY_FEE_DEMAND_PDF"
  | "FEE_RECEIPT_PDF"
  | "ATTENDANCE_ALERT"
  | "FEE_LAST_CHANCE_REMINDER"
  | "PROMISE_DATE_REMINDER";

export type WhatsAppOutboxStatus =
  | "PENDING"
  | "SENT"
  | "SKIPPED_ALREADY_PAID"
  | "SKIPPED_NO_PHONE"
  | "FAILED"
  | "CANCELLED";

export interface WhatsAppOutboxChildDetail {
  studentId: string;
  studentName: string;
  className: string;
  rollNo?: string;
  admissionNo?: string;
  month?: string;
  monthLabel?: string;
  monthlyAmount: number;
  oldArrears: number;
  balanceDue: number;
  earlyDiscount?: number;
  netPayableWithDiscount?: number;
  discountLabel?: string;
  isSiblingDiscountAccount?: boolean;
  siblingDiscountSummary?: string;
  lastPaidAmount?: number;
  lastPaidDate?: string;
  lastDueAmount?: number;
  lastDueDate?: string;
  feeItems?: Array<{ label: string; amount: number; due?: number; con?: number; paid?: number }>;
}

export interface WhatsAppOutboxItem {
  id: string;
  dedupeKey: string;
  kind: WhatsAppOutboxKind;
  status: WhatsAppOutboxStatus;
  priority: number; // 1 = instant transactional (receipt/attendance), 5 = slow background drip (demand slip)
  phone10: string;
  parentName?: string;
  studentId: string;
  studentName: string;
  className?: string;
  rollNo?: string;
  admissionNo?: string;
  month?: string;
  monthLabel?: string;
  amount: number;
  balanceDue: number;
  monthlyAmount?: number;
  oldArrears?: number;
  lastPaidAmount?: number;
  lastPaidDate?: string;
  lastDueAmount?: number;
  lastDueDate?: string;
  earlyDiscount?: number;
  netPayableWithDiscount?: number;
  discountLabel?: string;
  isSiblingDiscountAccount?: boolean;
  siblingDiscountSummary?: string;
  discountSlabs?: FeeDiscountSlab[];
  dueDate?: string;
  receiptNo?: string;
  receiptCategory?: "admission" | "monthly" | "store_fee_sync";
  receiptTitle?: string;
  paidDate?: string;
  paymentMode?: string;
  collectedByRole?: string;
  collectedByName?: string;
  payLink?: string;
  upiId?: string;
  schoolName?: string;
  schoolAddress?: string;
  schoolPhone?: string;
  customRemark?: string;
  sendImmediately?: boolean;
  attendanceStatus?: string;
  attendanceDate?: string;
  messageText?: string;
  children?: WhatsAppOutboxChildDetail[];
  includeNstaPrompt?: boolean;
  slotIdSent?: number;
  skipReason?: string;
  lastError?: string;
  // Optional Supabase Storage pre-rendered PDF & auto-cleanup tracking
  pdfStorageBucket?: string;
  pdfStoragePath?: string;
  pdfUrl?: string;
  storageCleanedAt?: string;
  // Baileys delivery / read (blue-tick) tracking via messages.update
  waMessageId?: string;
  waRemoteJid?: string;
  deliveryStatus?: "SENT" | "DELIVERED" | "READ" | "PLAYED";
  deliveryStatusCode?: number;
  deliveredAt?: string;
  readAt?: string;
  // Parent reply & fee promise date tracking
  lastReplyText?: string;
  lastReplyAt?: string;
  promisedDate?: string;
  suggestedPromiseDate?: string;
  promiseConfidence?: "EXACT" | "AMBIGUOUS" | "NONE";
  needsDateReview?: boolean;
  promiseReviewedAt?: string;
  promiseNotes?: string;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
}

export interface WhatsAppOutboxDoc {
  id: string;
  schoolId: string;
  paused?: boolean;
  items: WhatsAppOutboxItem[];
  updatedAt: string;
}

export interface WhatsAppPaidEntry {
  studentId: string;
  month?: string;
  receiptNo?: string;
  paidAmount?: number;
  remainingBalance: number;
  paidAt: string;
}

export interface WhatsAppPaidIndexDoc {
  id: string;
  schoolId: string;
  paidMap: Record<string, WhatsAppPaidEntry>;
  updatedAt: string;
}

const OUTBOX_LOCAL_KEY = (schoolId: string) => `school_whatsapp_bot_outbox_${schoolId}`;
const PAID_LOCAL_KEY = (schoolId: string) => `school_whatsapp_bot_paid_${schoolId}`;
const CFG_LOCAL_KEY = (schoolId: string) => `school_whatsapp_bot_cfg_${schoolId}`;

export const normalizeWaPhone10 = (raw?: string | null): string => {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
};

export const extractStudentParentPhone10 = (student?: Partial<SchoolStudent> | any): string => {
  if (!student) return "";
  const candidates = [
    student.whatsappNo,
    student.phone,
    student.parentPhone,
    student.mobile,
    student.fatherWhatsapp,
    student.motherPhone,
    student.emergencyPhone,
  ];
  for (const c of candidates) {
    const p10 = normalizeWaPhone10(c);
    if (p10.length === 10) return p10;
  }
  return "";
};

function readLocalStudentById(schoolId: string, studentId: string): Partial<SchoolStudent> | null {
  if (typeof window === "undefined" || !schoolId || !studentId) return null;
  const candidateKeys = [`nst_school_students_${schoolId}`, `school_students_${schoolId}`];
  for (const key of candidateKeys) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const list = JSON.parse(raw);
      if (Array.isArray(list)) {
        const found = list.find((s: any) => s && (s.id === studentId || s.admissionNo === studentId));
        if (found) return found;
      }
    } catch {}
  }
  return null;
}

function readLocalSchoolMeta(schoolId: string): Partial<School> | null {
  if (typeof window === "undefined" || !schoolId) return null;
  try {
    const raw = localStorage.getItem("nst_schools");
    if (raw) {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) {
        const found = list.find((s: any) => s && s.id === schoolId);
        if (found) return found;
      }
    }
  } catch {}
  try {
    const raw = localStorage.getItem(`school_whatsapp_bot_cfg_${schoolId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      const doc = Array.isArray(parsed) ? parsed[0] : parsed;
      if (doc) {
        return {
          id: schoolId,
          name: doc.schoolName,
          address: doc.schoolAddress,
          phone: doc.schoolContact,
        } as any;
      }
    }
  } catch {}
  return null;
}

export function readCachedWhatsAppBotConfig(schoolId: string): any | null {
  if (typeof window === "undefined" || !schoolId) return null;
  try {
    const raw = localStorage.getItem(CFG_LOCAL_KEY(schoolId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const doc = Array.isArray(parsed) ? parsed.find((d: any) => d?.id === "main") || parsed[0] : parsed;
    return doc && typeof doc === "object" ? doc : null;
  } catch {
    return null;
  }
}

export async function loadWhatsAppBotConfigLive(schoolId: string): Promise<any | null> {
  if (!schoolId) return null;
  const cached = readCachedWhatsAppBotConfig(schoolId);
  if (cached) return cached;
  try {
    const list = await loadSchoolSubcollection<any>(schoolId, "whatsapp_bot_config", CFG_LOCAL_KEY(schoolId), false);
    if (Array.isArray(list) && list.length > 0) {
      return list.find((d: any) => d?.id === "main") || list[0];
    }
  } catch {}
  return null;
}

// ── NSTA INSTALLED STUDENT DETECTION (3-MINUTE MEMORY CACHE) ──────────────────
const nstaInstalledCache = new Map<string, { at: number; ids: Set<string>; ok: boolean }>();
const NSTA_CACHE_TTL_MS = 3 * 60 * 1000;

export async function fetchNstaInstalledStudentIds(
  schoolId: string,
  forceRefresh = false
): Promise<{ installedIds: Set<string>; ok: boolean }> {
  if (!schoolId || typeof window === "undefined") {
    return { installedIds: new Set(), ok: false };
  }
  const existing = nstaInstalledCache.get(schoolId);
  if (!forceRefresh && existing && Date.now() - existing.at < NSTA_CACHE_TTL_MS) {
    return { installedIds: new Set(existing.ids), ok: existing.ok };
  }
  try {
    const idToken = await auth?.currentUser?.getIdToken().catch(() => null);
    if (!idToken) {
      return { installedIds: new Set(), ok: false };
    }
    const resp = await fetch(`/api/school-push/installed-students?schoolId=${encodeURIComponent(schoolId)}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!resp.ok) {
      return { installedIds: new Set(), ok: false };
    }
    const data = await resp.json().catch(() => null);
    const ids = new Set<string>(
      Array.isArray(data?.installedStudentIds) ? data.installedStudentIds.map(String) : []
    );
    nstaInstalledCache.set(schoolId, { at: Date.now(), ids, ok: true });
    return { installedIds: new Set(ids), ok: true };
  } catch {
    return { installedIds: new Set(), ok: false };
  }
}

// ── OUTBOX LOAD / SAVE HELPERS ────────────────────────────────────────────────
export async function loadWhatsAppOutboxDoc(
  schoolId: string,
  forceRefresh = false
): Promise<WhatsAppOutboxDoc> {
  const empty: WhatsAppOutboxDoc = {
    id: "main",
    schoolId,
    paused: false,
    items: [],
    updatedAt: new Date().toISOString(),
  };
  if (!schoolId) return empty;
  try {
    const docs = await loadSchoolSubcollection<WhatsAppOutboxDoc>(
      schoolId,
      "whatsapp_bot_outbox",
      OUTBOX_LOCAL_KEY(schoolId),
      forceRefresh
    );
    const main = Array.isArray(docs) ? docs.find((d) => d.id === "main") || docs[0] : null;
    if (main && Array.isArray(main.items)) {
      return {
        ...empty,
        ...main,
        items: main.items,
      };
    }
  } catch {}
  return empty;
}

function compactOutboxItems(items: WhatsAppOutboxItem[]): WhatsAppOutboxItem[] {
  const pending = items.filter((i) => i.status === "PENDING");
  const finished = items
    .filter((i) => i.status !== "PENDING")
    .sort((a, b) => {
      // Preserve items waiting for promise date review first so admins never lose ambiguous replies
      const revA = a.needsDateReview ? 1 : 0;
      const revB = b.needsDateReview ? 1 : 0;
      if (revA !== revB) return revB - revA;
      return String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || ""));
    })
    .slice(0, 260);
  // Keep priority 1 first, then FIFO within priority
  pending.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return String(a.createdAt).localeCompare(String(b.createdAt));
  });
  return [...pending.slice(0, 400), ...finished];
}

// ── SUPABASE STORAGE AUTO-CLEANUP FOR PRE-RENDERED OUTBOX PDFS ────────────────
export async function cleanupOutboxStorageObjects(
  itemsToClean: WhatsAppOutboxItem[],
  allRemainingItems: WhatsAppOutboxItem[] = []
): Promise<{ cleanedCount: number; cleanedKeys: Set<string> }> {
  const cleanedKeys = new Set<string>();
  if (!supabase || !Array.isArray(itemsToClean) || itemsToClean.length === 0) {
    return { cleanedCount: 0, cleanedKeys };
  }

  // Never delete a Storage file if another active PENDING item still points to it
  const activePendingKeys = new Set(
    allRemainingItems
      .filter((i) => i && i.status === "PENDING" && i.pdfStoragePath)
      .map((i) => `${i.pdfStorageBucket || "whatsapp-slips"}::${i.pdfStoragePath}`)
  );

  const pathsByBucket = new Map<string, string[]>();
  for (const item of itemsToClean) {
    if (!item?.pdfStoragePath || item.storageCleanedAt) continue;
    const bucket = String(item.pdfStorageBucket || "whatsapp-slips").trim();
    const path = String(item.pdfStoragePath).trim().replace(/^\/+/, "");
    if (!bucket || !path) continue;
    const key = `${bucket}::${path}`;
    if (activePendingKeys.has(key) || cleanedKeys.has(key)) continue;
    cleanedKeys.add(key);
    const list = pathsByBucket.get(bucket) || [];
    list.push(path);
    pathsByBucket.set(bucket, list);
  }

  let cleanedCount = 0;
  for (const [bucket, paths] of pathsByBucket.entries()) {
    for (let i = 0; i < paths.length; i += 100) {
      const chunk = paths.slice(i, i + 100);
      try {
        const { error } = await supabase.storage.from(bucket).remove(chunk);
        if (!error) cleanedCount += chunk.length;
      } catch {
        // Non-fatal: storage cleanup failure must never block outbox updates
      }
    }
  }
  return { cleanedCount, cleanedKeys };
}

export async function saveWhatsAppOutboxDoc(
  schoolId: string,
  doc: WhatsAppOutboxDoc
): Promise<WhatsAppOutboxDoc> {
  const nextDoc: WhatsAppOutboxDoc = {
    ...doc,
    id: "main",
    schoolId,
    items: compactOutboxItems(doc.items || []),
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(OUTBOX_LOCAL_KEY(schoolId), JSON.stringify([nextDoc]));
  } catch {}
  await saveSchoolSubdoc(schoolId, "whatsapp_bot_outbox", nextDoc);
  return nextDoc;
}

export async function enqueueWhatsAppOutboxItems(
  schoolId: string,
  newItems: WhatsAppOutboxItem[],
  options?: { forceResend?: boolean }
): Promise<{ queued: number; totalPending: number }> {
  if (!schoolId || newItems.length === 0) {
    return { queued: 0, totalPending: 0 };
  }
  const current = await loadWhatsAppOutboxDoc(schoolId, true);
  const items = [...(current.items || [])];
  const dedupeIncoming = new Set(newItems.map((i) => i.dedupeKey));

  // Replace stale PENDING items matching the same dedupeKey so updated dues replace older slips
  const filtered = items.filter((existing) => {
    if (existing.status === "PENDING" && dedupeIncoming.has(existing.dedupeKey)) {
      return false;
    }
    return true;
  });

  // Skip items that were already SENT for the exact same transactional receipt key (unless forceResend is requested)
  const alreadySentKeys = options?.forceResend
    ? new Set<string>()
    : new Set(
        filtered
          .filter((i) => i.status === "SENT" && i.kind === "FEE_RECEIPT_PDF")
          .map((i) => i.dedupeKey)
      );

  const accepted: WhatsAppOutboxItem[] = [];
  for (const item of newItems) {
    if (item.kind === "FEE_RECEIPT_PDF" && alreadySentKeys.has(item.dedupeKey)) continue;
    accepted.push(item);
  }

  const saved = await saveWhatsAppOutboxDoc(schoolId, {
    ...current,
    items: [...filtered, ...accepted],
  });

  return {
    queued: accepted.length,
    totalPending: saved.items.filter((i) => i.status === "PENDING").length,
  };
}

// ── FEE DEMAND SLIP QUEUE BUILDER (SINGLE + 2-3 SIBLING COMBINED FAMILY PDF) ───
export interface DemandSlipQueueStudentInput {
  studentId: string;
  studentName: string;
  className: string;
  rollNo?: string;
  admissionNo?: string;
  parentName?: string;
  phone?: string;
  monthlyAmount: number;
  oldArrears: number;
  balanceDue: number;
  earlyDiscount?: number;
  netPayableWithDiscount?: number;
  discountLabel?: string;
  isSiblingDiscountAccount?: boolean;
  siblingDiscountSummary?: string;
  lastPaidAmount?: number;
  lastPaidDate?: string;
  lastDueAmount?: number;
  lastDueDate?: string;
  feeItems?: Array<{ label: string; amount: number; due?: number; con?: number; paid?: number }>;
}

export async function queueWhatsAppFeeDemandSlips(params: {
  school: Partial<School>;
  month: string;
  monthLabel: string;
  dueDate?: string;
  discountSlabs?: FeeDiscountSlab[];
  customRemark?: string;
  students: DemandSlipQueueStudentInput[];
  scope: "ALL_UNPAID" | "NON_NSTA_ONLY";
  combineSiblings: boolean;
}): Promise<{
  queuedMessages: number;
  coveredStudents: number;
  combinedFamilies: number;
  skippedNstaCount: number;
  skippedNoPhoneCount: number;
  totalPendingInQueue: number;
}> {
  const schoolId = String(params.school?.id || "").trim();
  if (!schoolId || !Array.isArray(params.students) || params.students.length === 0) {
    return {
      queuedMessages: 0,
      coveredStudents: 0,
      combinedFamilies: 0,
      skippedNstaCount: 0,
      skippedNoPhoneCount: 0,
      totalPendingInQueue: 0,
    };
  }

  let installedIds = new Set<string>();
  if (params.scope === "NON_NSTA_ONLY") {
    const res = await fetchNstaInstalledStudentIds(schoolId, true);
    installedIds = res.installedIds;
  }

  let skippedNstaCount = 0;
  let skippedNoPhoneCount = 0;
  const eligible: Array<DemandSlipQueueStudentInput & { phone10: string }> = [];

  for (const st of params.students) {
    if (!st.studentId || Number(st.balanceDue || 0) <= 0) continue;
    if (params.scope === "NON_NSTA_ONLY" && installedIds.has(st.studentId)) {
      skippedNstaCount += 1;
      continue;
    }
    const localMeta = !st.phone ? readLocalStudentById(schoolId, st.studentId) : null;
    const phone10 = normalizeWaPhone10(st.phone || extractStudentParentPhone10(localMeta));
    if (phone10.length !== 10) {
      skippedNoPhoneCount += 1;
      continue;
    }
    eligible.push({ ...st, phone10 });
  }

  if (eligible.length === 0) {
    const doc = await loadWhatsAppOutboxDoc(schoolId, false);
    return {
      queuedMessages: 0,
      coveredStudents: 0,
      combinedFamilies: 0,
      skippedNstaCount,
      skippedNoPhoneCount,
      totalPendingInQueue: doc.items.filter((i) => i.status === "PENDING").length,
    };
  }

  const nowIso = new Date().toISOString();
  const schoolName = params.school?.name || "School";
  const schoolAddress = params.school?.address || "";
  const schoolPhone = params.school?.phone || "";
  const upiId = String((params.school as any)?.bankUpiId || (params.school as any)?.upiId || "").trim();
  const outboxItems: WhatsAppOutboxItem[] = [];
  let combinedFamilies = 0;

  if (params.combineSiblings) {
    const byPhone = new Map<string, Array<DemandSlipQueueStudentInput & { phone10: string }>>();
    for (const item of eligible) {
      const group = byPhone.get(item.phone10) || [];
      group.push(item);
      byPhone.set(item.phone10, group);
    }

    for (const [phone10, group] of byPhone.entries()) {
      const sumDue = group.reduce((s, x) => s + Number(x.balanceDue || 0), 0);
      const sumMonthly = group.reduce((s, x) => s + Number(x.monthlyAmount || 0), 0);
      const sumArrears = group.reduce((s, x) => s + Number(x.oldArrears || 0), 0);
      // Demand slips ALWAYS show 100% gross fee without pre-deduction
      const sumDiscount = 0;
      const sumNet = sumDue;
      const anySiblingDiscAcc = group.some((g) => Boolean(g.isSiblingDiscountAccount));
      const sibLabels = group.map((g) => g.siblingDiscountSummary).filter(Boolean);
      const isFamily = group.length > 1;
      if (isFamily) combinedFamilies += 1;

      const first = group[0];
      const children: WhatsAppOutboxChildDetail[] = group.map((g) => ({
        studentId: g.studentId,
        studentName: g.studentName,
        className: g.className,
        rollNo: g.rollNo,
        admissionNo: g.admissionNo,
        month: params.month,
        monthLabel: params.monthLabel,
        monthlyAmount: g.monthlyAmount,
        oldArrears: g.oldArrears,
        balanceDue: g.balanceDue,
        earlyDiscount: 0,
        netPayableWithDiscount: g.balanceDue,
        discountLabel: g.discountLabel,
        isSiblingDiscountAccount: g.isSiblingDiscountAccount,
        siblingDiscountSummary: g.siblingDiscountSummary,
        ...(g.lastPaidAmount !== undefined ? { lastPaidAmount: g.lastPaidAmount } : {}),
        ...(g.lastPaidDate ? { lastPaidDate: g.lastPaidDate } : {}),
        ...(g.lastDueAmount !== undefined ? { lastDueAmount: g.lastDueAmount } : {}),
        ...(g.lastDueDate ? { lastDueDate: g.lastDueDate } : {}),
        feeItems: g.feeItems,
      }));

      outboxItems.push({
        id: `wa_out_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        dedupeKey: `demand__${params.month}__${phone10}`,
        kind: isFamily ? "FAMILY_FEE_DEMAND_PDF" : "FEE_DEMAND_PDF",
        status: "PENDING",
        priority: 5,
        phone10,
        parentName: first.parentName || "Parent",
        studentId: first.studentId,
        studentName: isFamily ? group.map((g) => g.studentName).join(", ") : first.studentName,
        className: isFamily ? group.map((g) => g.className).join(" / ") : first.className,
        rollNo: first.rollNo,
        admissionNo: first.admissionNo,
        month: params.month,
        monthLabel: params.monthLabel,
        amount: sumMonthly,
        balanceDue: sumDue,
        monthlyAmount: sumMonthly,
        oldArrears: sumArrears,
        ...(first.lastPaidAmount !== undefined ? { lastPaidAmount: first.lastPaidAmount } : {}),
        ...(first.lastPaidDate ? { lastPaidDate: first.lastPaidDate } : {}),
        ...(first.lastDueAmount !== undefined ? { lastDueAmount: first.lastDueAmount } : {}),
        ...(first.lastDueDate ? { lastDueDate: first.lastDueDate } : {}),
        earlyDiscount: sumDiscount,
        netPayableWithDiscount: sumNet,
        discountLabel: first.discountLabel,
        isSiblingDiscountAccount: anySiblingDiscAcc,
        siblingDiscountSummary: sibLabels[0] || undefined,
        discountSlabs: anySiblingDiscAcc ? undefined : params.discountSlabs,
        dueDate: anySiblingDiscAcc ? "5 तारीख तक (भाई-बहन छूट)" : params.dueDate,
        upiId,
        payLink: upiId
          ? `upi://pay?pa=${upiId}&pn=${encodeURIComponent(schoolName)}&am=${sumDue}`
          : undefined,
        schoolName,
        schoolAddress,
        schoolPhone,
        customRemark: params.customRemark,
        children,
        includeNstaPrompt: !group.some((g) => installedIds.has(g.studentId)),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  } else {
    for (const st of eligible) {
      const net = st.balanceDue;
      outboxItems.push({
        id: `wa_out_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        dedupeKey: `demand__${params.month}__${st.studentId}`,
        kind: "FEE_DEMAND_PDF",
        status: "PENDING",
        priority: 5,
        phone10: st.phone10,
        parentName: st.parentName || "Parent",
        studentId: st.studentId,
        studentName: st.studentName,
        className: st.className,
        rollNo: st.rollNo,
        admissionNo: st.admissionNo,
        month: params.month,
        monthLabel: params.monthLabel,
        amount: st.monthlyAmount,
        balanceDue: st.balanceDue,
        monthlyAmount: st.monthlyAmount,
        oldArrears: st.oldArrears,
        ...(st.lastPaidAmount !== undefined ? { lastPaidAmount: st.lastPaidAmount } : {}),
        ...(st.lastPaidDate ? { lastPaidDate: st.lastPaidDate } : {}),
        ...(st.lastDueAmount !== undefined ? { lastDueAmount: st.lastDueAmount } : {}),
        ...(st.lastDueDate ? { lastDueDate: st.lastDueDate } : {}),
        earlyDiscount: 0,
        netPayableWithDiscount: net,
        discountLabel: st.discountLabel,
        isSiblingDiscountAccount: st.isSiblingDiscountAccount,
        siblingDiscountSummary: st.siblingDiscountSummary,
        discountSlabs: st.isSiblingDiscountAccount ? undefined : params.discountSlabs,
        dueDate: st.isSiblingDiscountAccount ? "5 तारीख तक (भाई-बहन छूट)" : params.dueDate,
        upiId,
        payLink: upiId
          ? `upi://pay?pa=${upiId}&pn=${encodeURIComponent(schoolName)}&am=${net}`
          : undefined,
        schoolName,
        schoolAddress,
        schoolPhone,
        customRemark: params.customRemark,
        children: [
          {
            studentId: st.studentId,
            studentName: st.studentName,
            className: st.className,
            rollNo: st.rollNo,
            admissionNo: st.admissionNo,
            month: params.month,
            monthLabel: params.monthLabel,
            monthlyAmount: st.monthlyAmount,
            oldArrears: st.oldArrears,
            balanceDue: st.balanceDue,
            earlyDiscount: 0,
            netPayableWithDiscount: net,
            discountLabel: st.discountLabel,
            isSiblingDiscountAccount: st.isSiblingDiscountAccount,
            siblingDiscountSummary: st.siblingDiscountSummary,
            ...(st.lastPaidAmount !== undefined ? { lastPaidAmount: st.lastPaidAmount } : {}),
            ...(st.lastPaidDate ? { lastPaidDate: st.lastPaidDate } : {}),
            ...(st.lastDueAmount !== undefined ? { lastDueAmount: st.lastDueAmount } : {}),
            ...(st.lastDueDate ? { lastDueDate: st.lastDueDate } : {}),
            feeItems: st.feeItems,
          },
        ],
        includeNstaPrompt: !installedIds.has(st.studentId),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  const res = await enqueueWhatsAppOutboxItems(schoolId, outboxItems);
  return {
    queuedMessages: res.queued,
    coveredStudents: eligible.length,
    combinedFamilies,
    skippedNstaCount,
    skippedNoPhoneCount,
    totalPendingInQueue: res.totalPending,
  };
}

// ── LIVE PAYMENT MARKER + PAID RECEIPT WHATSAPP QUEUE ─────────────────────────
export async function markStudentFeePaidForWhatsApp(params: {
  schoolId: string;
  studentId: string;
  month?: string;
  receiptNo?: string;
  paidAmount?: number;
  remainingBalance?: number;
}): Promise<void> {
  const { schoolId, studentId, month, receiptNo, paidAmount } = params;
  if (!schoolId || !studentId) return;
  const remaining = Math.max(0, Number(params.remainingBalance ?? 0));
  const nowIso = new Date().toISOString();

  // 1. Persist fast paid lookup doc so the remote Node bot checks it right before sending any Demand PDF
  try {
    const paidDocs = await loadSchoolSubcollection<WhatsAppPaidIndexDoc>(
      schoolId,
      "whatsapp_bot_paid",
      PAID_LOCAL_KEY(schoolId),
      false
    ).catch(() => []);
    const existing = Array.isArray(paidDocs) ? paidDocs.find((d) => d.id === "main") || paidDocs[0] : null;
    const paidMap: Record<string, WhatsAppPaidEntry> = { ...(existing?.paidMap || {}) };
    const entry: WhatsAppPaidEntry = {
      studentId,
      ...(month ? { month } : {}),
      ...(receiptNo ? { receiptNo } : {}),
      ...(paidAmount !== undefined ? { paidAmount } : {}),
      remainingBalance: remaining,
      paidAt: nowIso,
    };
    if (month) {
      paidMap[`${studentId}__${month}`] = entry;
    }
    paidMap[`${studentId}__latest`] = entry;

    // Trim oldest entries beyond 1200 to keep payload compact
    const keys = Object.keys(paidMap);
    if (keys.length > 1200) {
      keys
        .sort((a, b) => String(paidMap[a]?.paidAt || "").localeCompare(String(paidMap[b]?.paidAt || "")))
        .slice(0, keys.length - 1200)
        .forEach((k) => delete paidMap[k]);
    }

    const nextPaidDoc: WhatsAppPaidIndexDoc = {
      id: "main",
      schoolId,
      paidMap,
      updatedAt: nowIso,
    };
    try {
      localStorage.setItem(PAID_LOCAL_KEY(schoolId), JSON.stringify([nextPaidDoc]));
    } catch {}
    await saveSchoolSubdoc(schoolId, "whatsapp_bot_paid", nextPaidDoc);
  } catch {}

  // 2. Immediately cancel/skip any PENDING demand slip for this student if balanceDue <= 0
  if (remaining <= 0) {
    try {
      const outbox = await loadWhatsAppOutboxDoc(schoolId, true);
      let changed = false;
      const nextItems = outbox.items.map((item) => {
        if (item.status !== "PENDING") return item;
        if (item.kind === "FEE_DEMAND_PDF" && item.studentId === studentId) {
          changed = true;
          return {
            ...item,
            status: "SKIPPED_ALREADY_PAID" as const,
            skipReason: `Fees already paid (${receiptNo || month || "Cleared"})`,
            updatedAt: nowIso,
          };
        }
        if (item.kind === "FAMILY_FEE_DEMAND_PDF" && Array.isArray(item.children)) {
          const hasChild = item.children.some((c) => c.studentId === studentId);
          if (!hasChild) return item;
          const remainingKids = item.children.filter((c) => c.studentId !== studentId);
          changed = true;
          if (remainingKids.length === 0) {
            return {
              ...item,
              status: "SKIPPED_ALREADY_PAID" as const,
              skipReason: `All children fees paid (${receiptNo || month || "Cleared"})`,
              updatedAt: nowIso,
            };
          }
          const newDue = remainingKids.reduce((s, c) => s + Number(c.balanceDue || 0), 0);
          return {
            ...item,
            kind: (remainingKids.length > 1 ? "FAMILY_FEE_DEMAND_PDF" : "FEE_DEMAND_PDF") as WhatsAppOutboxKind,
            studentId: remainingKids[0].studentId,
            studentName: remainingKids.map((c) => c.studentName).join(", "),
            className: remainingKids.map((c) => c.className).join(" / "),
            balanceDue: newDue,
            earlyDiscount: 0,
            netPayableWithDiscount: newDue,
            isSiblingDiscountAccount: remainingKids.some((c) => Boolean(c.isSiblingDiscountAccount)),
            children: remainingKids,
            updatedAt: nowIso,
          };
        }
        return item;
      });
      if (changed) {
        const skippedWithStorage = nextItems.filter(
          (i) => i.status === "SKIPPED_ALREADY_PAID" && i.pdfStoragePath && !i.storageCleanedAt
        );
        if (skippedWithStorage.length > 0) {
          const { cleanedKeys } = await cleanupOutboxStorageObjects(skippedWithStorage, nextItems);
          if (cleanedKeys.size > 0) {
            for (const it of nextItems) {
              if (it.status === "SKIPPED_ALREADY_PAID" && it.pdfStoragePath && !it.storageCleanedAt) {
                const k = `${it.pdfStorageBucket || "whatsapp-slips"}::${String(it.pdfStoragePath).trim().replace(/^\/+/, "")}`;
                if (cleanedKeys.has(k)) it.storageCleanedAt = nowIso;
              }
            }
          }
        }
        await saveWhatsAppOutboxDoc(schoolId, { ...outbox, items: nextItems });
      }
    } catch {}
  }
}

export async function uploadOutboxPdfBlob(
  schoolId: string,
  dedupeKey: string,
  blob: Blob | null | undefined,
  folderPrefix = "outbox"
): Promise<{ pdfStorageBucket: string; pdfStoragePath: string } | null> {
  if (!blob || blob.size < 1200) return null;
  const safeSlug = String(dedupeKey || "receipt").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  const storagePath = `${folderPrefix}/${schoolId}/${safeSlug}_${Date.now()}.pdf`;
  if (supabase) {
    try {
      const { error } = await supabase.storage
        .from("whatsapp-slips")
        .upload(storagePath, blob, { contentType: "application/pdf", upsert: true });
      if (!error) {
        return { pdfStorageBucket: "whatsapp-slips", pdfStoragePath: storagePath };
      }
    } catch {}
  }
  // Fallback through authenticated server proxy (uses SUPABASE_SERVICE_ROLE_KEY & auto-creates bucket)
  try {
    const ab = await blob.arrayBuffer();
    const bytes = new Uint8Array(ab);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const pdfBase64 = btoa(binary);
    const resp = await authFetch("/api/whatsapp-bot/upload-temp-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ schoolId, storagePath, pdfBase64 }),
    });
    if (resp.ok) {
      const j = await resp.json().catch(() => null);
      if (j?.ok && j?.path) {
        return { pdfStorageBucket: j.bucket || "whatsapp-slips", pdfStoragePath: j.path };
      }
    }
  } catch {}
  return null;
}

export async function enqueueWhatsAppPaidReceipt(params: {
  schoolId: string;
  studentId: string;
  studentName: string;
  className?: string;
  rollNo?: string;
  admissionNo?: string;
  month: string;
  monthLabel: string;
  amount: number;
  balanceDue: number;
  receiptNo?: string;
  receiptCategory?: "admission" | "monthly" | "store_fee_sync";
  receiptTitle?: string;
  paidDate?: string;
  feeItems?: Array<{ label: string; amount: number; due?: number; con?: number; paid?: number }>;
  paymentMode?: string;
  collectedByRole?: string;
  collectedByName?: string;
  lastPaidAmount?: number;
  lastPaidDate?: string;
  lastDueAmount?: number;
  lastDueDate?: string;
  phone?: string;
  forceResend?: boolean;
  sendImmediately?: boolean;
  allowWhenAutoDisabled?: boolean;
  pdfBlob?: Blob;
  generatePdfBlob?: () => Promise<Blob | null | undefined>;
}): Promise<boolean> {
  if (!params.schoolId || !params.studentId) return false;
  try {
    const cfg = await loadWhatsAppBotConfigLive(params.schoolId);
    if (!cfg || cfg.enabled === false) {
      return false;
    }
    if (!params.allowWhenAutoDisabled && cfg.autoWhatsappReceiptEnabled === false) {
      return false;
    }

    const stuMeta = readLocalStudentById(params.schoolId, params.studentId);
    const phone10 = normalizeWaPhone10(params.phone || extractStudentParentPhone10(stuMeta));
    if (phone10.length !== 10) return false;

    const schMeta = readLocalSchoolMeta(params.schoolId);
    const nowIso = new Date().toISOString();
    const isAdmission = params.receiptCategory === "admission";
    const dedupeKey = `receipt__${params.studentId}__${params.receiptNo || params.month}`;

    let uploadedRef: { pdfStorageBucket: string; pdfStoragePath: string } | null = null;
    try {
      const renderedBlob = params.pdfBlob || (params.generatePdfBlob ? await params.generatePdfBlob() : null);
      if (renderedBlob && renderedBlob.size >= 1200) {
        uploadedRef = await uploadOutboxPdfBlob(params.schoolId, dedupeKey, renderedBlob);
      }
    } catch {
      uploadedRef = null;
    }

    const item: WhatsAppOutboxItem = {
      id: `wa_rcp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      dedupeKey,
      kind: "FEE_RECEIPT_PDF",
      status: "PENDING",
      priority: 1, // Instant 1-to-1 transactional receipt priority
      phone10,
      parentName: (stuMeta as any)?.fatherName || "Parent",
      studentId: params.studentId,
      studentName: params.studentName || (stuMeta as any)?.name || "Student",
      className: params.className || (stuMeta as any)?.className || "",
      rollNo: params.rollNo || String((stuMeta as any)?.rollNo || ""),
      admissionNo: params.admissionNo || (stuMeta as any)?.admissionNo || "",
      month: params.month,
      monthLabel: params.monthLabel,
      amount: Number(params.amount || 0),
      balanceDue: Math.max(0, Number(params.balanceDue || 0)),
      receiptNo: params.receiptNo || `RCP-${Date.now().toString().slice(-6)}`,
      ...(isAdmission ? { receiptCategory: "admission" as const } : params.receiptCategory ? { receiptCategory: params.receiptCategory } : {}),
      ...(params.receiptTitle ? { receiptTitle: params.receiptTitle } : isAdmission ? { receiptTitle: "OFFICIAL ADMISSION FEE RECEIPT" } : {}),
      ...(params.paidDate ? { paidDate: params.paidDate } : {}),
      ...(params.sendImmediately ? { sendImmediately: true } : {}),
      ...(params.collectedByRole ? { collectedByRole: params.collectedByRole } : {}),
      ...(params.collectedByName ? { collectedByName: params.collectedByName } : {}),
      ...(params.lastPaidAmount !== undefined ? { lastPaidAmount: params.lastPaidAmount } : {}),
      ...(params.lastPaidDate ? { lastPaidDate: params.lastPaidDate } : {}),
      ...(params.lastDueAmount !== undefined ? { lastDueAmount: params.lastDueAmount } : {}),
      ...(params.lastDueDate ? { lastDueDate: params.lastDueDate } : {}),
      ...(uploadedRef ? uploadedRef : {}),
      paymentMode: params.paymentMode || "Paid",
      schoolName: schMeta?.name || cfg.schoolName || "School",
      schoolAddress: schMeta?.address || cfg.schoolAddress || "",
      schoolPhone: schMeta?.phone || cfg.schoolContact || "",
      children: [
        {
          studentId: params.studentId,
          studentName: params.studentName || (stuMeta as any)?.name || "Student",
          className: params.className || (stuMeta as any)?.className || "",
          rollNo: params.rollNo || String((stuMeta as any)?.rollNo || ""),
          admissionNo: params.admissionNo || (stuMeta as any)?.admissionNo || "",
          month: params.month,
          monthLabel: params.monthLabel,
          monthlyAmount: Number(params.amount || 0),
          oldArrears: 0,
          balanceDue: Math.max(0, Number(params.balanceDue || 0)),
          ...(params.lastPaidAmount !== undefined ? { lastPaidAmount: params.lastPaidAmount } : {}),
          ...(params.lastPaidDate ? { lastPaidDate: params.lastPaidDate } : {}),
          ...(params.lastDueAmount !== undefined ? { lastDueAmount: params.lastDueAmount } : {}),
          ...(params.lastDueDate ? { lastDueDate: params.lastDueDate } : {}),
          feeItems: params.feeItems,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const res = await enqueueWhatsAppOutboxItems(params.schoolId, [item], {
      forceResend: params.forceResend,
    });
    return res.queued > 0 || res.totalPending > 0;
  } catch {
    return false;
  }
}

// ── NSTA-AWARE ATTENDANCE ALERT QUEUE (NON-NSTA STUDENTS ONLY, 0 AI COST) ─────
export interface AttendanceWhatsAppCandidate {
  studentId: string;
  studentName: string;
  className?: string;
  rollNo?: string;
  status: string;
  timeText?: string;
  stayDuration?: string;
  messageText: string;
}

export async function enqueueWhatsAppAttendanceAlertsForNonNsta(params: {
  schoolId: string;
  schoolName?: string;
  date: string;
  candidates: AttendanceWhatsAppCandidate[];
}): Promise<{ queued: number; skippedNsta: number }> {
  if (!params.schoolId || !Array.isArray(params.candidates) || params.candidates.length === 0) {
    return { queued: 0, skippedNsta: 0 };
  }
  try {
    const cfg = await loadWhatsAppBotConfigLive(params.schoolId);
    if (!cfg || cfg.enabled === false || cfg.autoWhatsappAttendanceEnabled === false) {
      return { queued: 0, skippedNsta: 0 };
    }

    const { installedIds } = await fetchNstaInstalledStudentIds(params.schoolId, false);
    const scope = cfg.attendanceWhatsappScope === "ALL" ? "ALL" : "NON_NSTA_ONLY";
    const schMeta = readLocalSchoolMeta(params.schoolId);
    const schoolName = params.schoolName || schMeta?.name || cfg.schoolName || "School";

    let skippedNsta = 0;
    const byPhone = new Map<string, AttendanceWhatsAppCandidate[]>();

    for (const c of params.candidates) {
      if (!c.studentId) continue;
      if (scope === "NON_NSTA_ONLY" && installedIds.has(c.studentId)) {
        skippedNsta += 1;
        continue;
      }
      const stuMeta = readLocalStudentById(params.schoolId, c.studentId);
      const phone10 = extractStudentParentPhone10(stuMeta);
      if (phone10.length !== 10) continue;
      const arr = byPhone.get(phone10) || [];
      arr.push(c);
      byPhone.set(phone10, arr);
    }

    if (byPhone.size === 0) {
      return { queued: 0, skippedNsta };
    }

    const nowIso = new Date().toISOString();
    const outboxItems: WhatsAppOutboxItem[] = [];

    for (const [phone10, group] of byPhone.entries()) {
      const first = group[0];
      const combinedText =
        group.length === 1
          ? first.messageText
          : `🏫 *${schoolName} — Family Attendance Update (${params.date})*\n\n` +
            group
              .map(
                (g, i) =>
                  `${i + 1}. *${g.studentName}*${g.className ? ` (${g.className})` : ""}: *${String(g.status || "").toUpperCase()}*${g.timeText ? ` (${g.timeText})` : ""}`
              )
              .join("\n");

      const anyChildHasApp = group.some((g) => installedIds.has(g.studentId));
      const nstaLine = anyChildHasApp
        ? ""
        : `\n\n📱 _NSTA School App install karein taaki fee slip, receipt, homework aur attendance ki turant notification (awaaz ke saath) mile: ${cfg.appDownloadUrl || cfg.portalUrl || "https://lmps27.vercel.app"}_`;

      outboxItems.push({
        id: `wa_att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        dedupeKey: `att__${params.date}__${phone10}__${group.map((g) => `${g.studentId}:${g.status}`).join(",")}`,
        kind: "ATTENDANCE_ALERT",
        status: "PENDING",
        priority: 2,
        phone10,
        studentId: first.studentId,
        studentName: group.map((g) => g.studentName).join(", "),
        className: group.map((g) => g.className || "").filter(Boolean).join(" / "),
        attendanceStatus: first.status,
        attendanceDate: params.date,
        schoolName,
        amount: 0,
        balanceDue: 0,
        messageText: `${combinedText}${nstaLine}`,
        includeNstaPrompt: !anyChildHasApp,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    const res = await enqueueWhatsAppOutboxItems(params.schoolId, outboxItems);
    return { queued: res.queued, skippedNsta };
  } catch {
    return { queued: 0, skippedNsta: 0 };
  }
}

export async function updateWhatsAppOutboxControl(
  schoolId: string,
  action: "PAUSE" | "RESUME" | "RETRY_FAILED" | "CLEAR_DONE" | "CANCEL_PENDING"
): Promise<WhatsAppOutboxDoc> {
  const doc = await loadWhatsAppOutboxDoc(schoolId, true);
  const nowIso = new Date().toISOString();
  let items = [...(doc.items || [])];
  let paused = Boolean(doc.paused);

  if (action === "PAUSE") paused = true;
  else if (action === "RESUME") paused = false;
  else if (action === "RETRY_FAILED") {
    items = items.map((i) =>
      i.status === "FAILED" ? { ...i, status: "PENDING", lastError: undefined, updatedAt: nowIso } : i
    );
  } else if (action === "CLEAR_DONE") {
    const doneWithFiles = items.filter((i) => i.status !== "PENDING" && i.pdfStoragePath && !i.storageCleanedAt);
    const pendingOnly = items.filter((i) => i.status === "PENDING");
    if (doneWithFiles.length > 0) {
      await cleanupOutboxStorageObjects(doneWithFiles, pendingOnly);
    }
    items = pendingOnly;
  } else if (action === "CANCEL_PENDING") {
    const cancelledTargets: WhatsAppOutboxItem[] = [];
    items = items.map((i) => {
      if (i.status !== "PENDING") return i;
      const next: WhatsAppOutboxItem = {
        ...i,
        status: "CANCELLED",
        skipReason: "Cancelled by Admin",
        updatedAt: nowIso,
      };
      if (next.pdfStoragePath && !next.storageCleanedAt) cancelledTargets.push(next);
      return next;
    });
    if (cancelledTargets.length > 0) {
      const { cleanedKeys } = await cleanupOutboxStorageObjects(cancelledTargets, items);
      if (cleanedKeys.size > 0) {
        items = items.map((i) => {
          if (i.status === "CANCELLED" && i.pdfStoragePath && !i.storageCleanedAt) {
            const k = `${i.pdfStorageBucket || "whatsapp-slips"}::${String(i.pdfStoragePath).trim().replace(/^\/+/, "")}`;
            if (cleanedKeys.has(k)) return { ...i, storageCleanedAt: nowIso };
          }
          return i;
        });
      }
    }
  }

  return saveWhatsAppOutboxDoc(schoolId, {
    ...doc,
    paused,
    items,
  });
}

export async function updateOutboxItemPromiseConfirmation(
  schoolId: string,
  outboxItemId: string,
  confirmedDateYmd: string,
  notes?: string
): Promise<WhatsAppOutboxDoc | null> {
  if (!schoolId || !outboxItemId || !/^\d{4}-\d{2}-\d{2}$/.test(confirmedDateYmd)) return null;
  const doc = await loadWhatsAppOutboxDoc(schoolId, true);
  const nowIso = new Date().toISOString();
  let updated = false;
  const items = (doc.items || []).map((item) => {
    if (item.id !== outboxItemId) return item;
    updated = true;
    return {
      ...item,
      promisedDate: confirmedDateYmd,
      promiseConfidence: "EXACT" as const,
      needsDateReview: false,
      promiseReviewedAt: nowIso,
      ...(notes ? { promiseNotes: notes } : {}),
      updatedAt: nowIso,
    };
  });
  if (!updated) return doc;
  return saveWhatsAppOutboxDoc(schoolId, { ...doc, items });
}
