import localforage from "localforage";
import {
  decryptSchoolDoc,
  encryptSchoolDoc,
  extractSchoolEncryptionTarget,
  isEncryptedEnvelope,
  isEncryptedSchoolCollection,
  onSchoolEncryptionKeyReady,
  registerEncryptionLogoutCleanup,
} from "../utils/schoolEncryption";

export type OfflineSyncCategory =
  | "Student"
  | "Fee"
  | "Attendance"
  | "Staff Attendance"
  | "Marks/Exam"
  | "Homework"
  | "Class/Subject"
  | "Staff/HRM"
  | "Expense"
  | "Notice/Event"
  | "Admission"
  | "School Profile"
  | "Message"
  | "Notes/Study"
  | "General";

export interface OfflineFirestoreOp {
  type: "set" | "update" | "delete";
  path: string;
  data?: any;
  merge?: boolean;
}

export interface OfflineRtdbOp {
  type: "set" | "update" | "remove";
  path: string;
  data?: any;
}

export interface OfflineImageUploadSpec {
  fieldPath: string;
  filenamePrefix: string;
}

export interface OfflineCustomAction {
  type:
    | "MARK_STUDENT_QR_ATTENDANCE"
    | "MARK_STAFF_ATOMIC_ATTENDANCE"
    | "SAVE_CLASS_ATTENDANCE"
    | "SAVE_USER_LIVE"
    | "SAVE_CHAPTER_DATA"
    | "SAVE_SYSTEM_SETTINGS"
    | "ATTENDANCE_BATCH_ALERTS"
    | "BRIDGE_SET_DOC"
    | "BRIDGE_DELETE_DOC"
    | "BRIDGE_BATCH"
    | "BRIDGE_RTDB_WRITE";
  payload: any;
}

export interface OfflineSyncItem {
  id: string;
  coalesceKey: string;
  kind: "WRITE_PAIR" | "DELETE_PAIR" | "CUSTOM_ACTION";
  category: OfflineSyncCategory;
  label: string;
  schoolId?: string;
  entityCollection?: string; // e.g., "students", "classes", "teachers", "exams", "fees", "notices", etc.
  entityId?: string;
  firestoreOp?: OfflineFirestoreOp;
  rtdbOp?: OfflineRtdbOp;
  extraFirestoreOps?: OfflineFirestoreOp[];
  extraRtdbOps?: OfflineRtdbOp[];
  imageFieldsToUpload?: OfflineImageUploadSpec[];
  customAction?: OfflineCustomAction;
  createdAt: string;
  updatedAt: string;
  retryCount: number;
  lastError?: string;
  status: "pending" | "syncing" | "failed";
}

export interface OfflineSyncSnapshot {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  failedCount: number;
  syncProgress: { done: number; total: number } | null;
  lastSyncedAt: string | null;
  lastSyncedCount: number;
  items: OfflineSyncItem[];
}

const syncDb = localforage.createInstance({
  name: "nst_offline_sync_v1",
  storeName: "sync_queue",
  description: "Persistent Offline Mutation & Cloud Sync Queue",
});

const QUEUE_STORAGE_KEY = "nst_offline_sync_queue_items_v1";
const META_STORAGE_KEY = "nst_offline_sync_meta_v1";
const MAX_RETRY_ATTEMPTS = 6;

let memQueue: OfflineSyncItem[] = [];
const pendingEncryptedQueueItems = new Map<string, any>();
let hydrated = false;
let hydrationPromise: Promise<void> | null = null;
let isSyncingNow = false;
let syncProgressState: { done: number; total: number } | null = null;
let lastSyncedAtState: string | null = null;
let lastSyncedCountState = 0;
let listenersSetup = false;
let autoSyncIntervalId: ReturnType<typeof setInterval> | null = null;
let lastFlushAttemptAt = 0;

const subscribers = new Set<(snap: OfflineSyncSnapshot) => void>();

function resolveSyncItemSchoolId(item: any): string {
  if (!item || typeof item !== "object") return "";
  if (item.schoolId) return String(item.schoolId).trim();
  const candidatePaths = [
    item.firestoreOp?.path,
    item.rtdbOp?.path,
    item.customAction?.payload?.path,
    item.customAction?.payload?.docPath,
    item.customAction?.payload?.rtdbPath,
  ];
  for (const p of candidatePaths) {
    if (typeof p === "string" && p) {
      const target = extractSchoolEncryptionTarget(p);
      if (target.schoolId) return target.schoolId;
    }
  }
  return "";
}

function isSensitiveSyncItem(item: OfflineSyncItem): boolean {
  if (item.entityCollection && isEncryptedSchoolCollection(item.entityCollection)) {
    return true;
  }
  const paths = [
    item.firestoreOp?.path,
    item.rtdbOp?.path,
    item.customAction?.payload?.path,
    item.customAction?.payload?.docPath,
    item.customAction?.payload?.rtdbPath,
  ];
  for (const p of paths) {
    if (typeof p === "string" && extractSchoolEncryptionTarget(p).encrypted) {
      return true;
    }
  }
  if (
    item.customAction?.type === "MARK_STUDENT_QR_ATTENDANCE" ||
    item.customAction?.type === "MARK_STAFF_ATOMIC_ATTENDANCE" ||
    item.customAction?.type === "SAVE_CLASS_ATTENDANCE"
  ) {
    return true;
  }
  if (item.customAction?.type === "BRIDGE_BATCH" && Array.isArray(item.customAction.payload?.ops)) {
    return item.customAction.payload.ops.some(
      (op: any) => typeof op?.path === "string" && extractSchoolEncryptionTarget(op.path).encrypted
    );
  }
  return false;
}

registerEncryptionLogoutCleanup(() => {
  memQueue = [];
  pendingEncryptedQueueItems.clear();
  syncProgressState = null;
  lastSyncedAtState = null;
  lastSyncedCountState = 0;
  void syncDb.clear().catch(() => {});
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(QUEUE_STORAGE_KEY);
      localStorage.removeItem(META_STORAGE_KEY);
    }
  } catch {}
  emitSnapshot();
});

onSchoolEncryptionKeyReady((schoolId) => {
  if (!schoolId || pendingEncryptedQueueItems.size === 0) return;
  const matched: Array<[string, any]> = [];
  pendingEncryptedQueueItems.forEach((rawEnv, key) => {
    const sid = resolveSyncItemSchoolId(rawEnv);
    if (sid === schoolId) matched.push([key, rawEnv]);
  });
  if (matched.length === 0) return;

  void Promise.all(
    matched.map(async ([key, rawEnv]) => {
      const dec = await decryptSchoolDoc(schoolId, rawEnv);
      if (!isEncryptedEnvelope(dec) && dec?.id) {
        pendingEncryptedQueueItems.delete(key);
        return dec as OfflineSyncItem;
      }
      return null;
    })
  ).then((decodedList) => {
    const valid = decodedList.filter(Boolean) as OfflineSyncItem[];
    if (valid.length === 0) return;
    const map = new Map<string, OfflineSyncItem>();
    valid.forEach((it) => map.set(it.coalesceKey || it.id, it));
    memQueue.forEach((it) => {
      if (!(it as any).__metaOnly) {
        map.set(it.coalesceKey || it.id, it);
      }
    });
    memQueue = Array.from(map.values()).sort((a, b) =>
      (a.createdAt || "").localeCompare(b.createdAt || "")
    );
    emitSnapshot();
    if (getIsOnline() && memQueue.some((i) => i.status === "pending")) {
      void flushOfflineSyncQueue();
    }
  });
});

// Synchronously seed memQueue from localStorage mirror on boot for 0ms readiness
function primeFromLocalStorageMirror() {
  if (typeof window === "undefined" || typeof localStorage === "undefined") return;
  try {
    const rawMeta = localStorage.getItem(META_STORAGE_KEY);
    if (rawMeta) {
      const parsed = JSON.parse(rawMeta);
      if (parsed?.lastSyncedAt) lastSyncedAtState = parsed.lastSyncedAt;
    }
    const rawItems = localStorage.getItem(QUEUE_STORAGE_KEY);
    if (rawItems) {
      const arr = JSON.parse(rawItems);
      if (Array.isArray(arr)) {
        memQueue = arr.map((it: OfflineSyncItem) => ({
          ...it,
          status: it.status === "syncing" ? "pending" : (it.status || "pending"),
        }));
      }
    }
  } catch {}
}

primeFromLocalStorageMirror();

function stripSensitiveDataForMirror(it: OfflineSyncItem): any {
  const isSens = isSensitiveSyncItem(it);
  if (!isSens) {
    const jsonLen = (() => {
      try {
        return JSON.stringify(it).length;
      } catch {
        return 999999;
      }
    })();
    if (jsonLen < 120000) return it;
  }
  return {
    id: it.id,
    coalesceKey: it.coalesceKey,
    kind: it.kind,
    category: it.category,
    label: it.label,
    schoolId: it.schoolId,
    entityCollection: it.entityCollection,
    entityId: it.entityId,
    createdAt: it.createdAt,
    updatedAt: it.updatedAt,
    retryCount: it.retryCount,
    lastError: it.lastError,
    status: it.status,
    __metaOnly: true,
    firestoreOp: it.firestoreOp
      ? { type: it.firestoreOp.type, path: it.firestoreOp.path, merge: it.firestoreOp.merge }
      : undefined,
    rtdbOp: it.rtdbOp ? { type: it.rtdbOp.type, path: it.rtdbOp.path } : undefined,
  };
}

function persistQueue() {
  const snapshot = [...memQueue];
  void (async () => {
    try {
      const encoded = await Promise.all(
        snapshot.map(async (it) => {
          if ((it as any).__metaOnly) return it;
          if (!isSensitiveSyncItem(it)) return it;
          const sid = resolveSyncItemSchoolId(it);
          if (!sid) return it;
          return encryptSchoolDoc(sid, it);
        })
      );
      await syncDb.setItem(QUEUE_STORAGE_KEY, encoded);
    } catch {}
  })();

  try {
    if (typeof localStorage !== "undefined") {
      // Never write sensitive plaintext payloads to localStorage; full encrypted items live in syncDb IndexedDB
      const mirrorSafe = snapshot.map(stripSensitiveDataForMirror);
      if (JSON.stringify(mirrorSafe).length < 1500000) {
        localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(mirrorSafe));
      }
      localStorage.setItem(
        META_STORAGE_KEY,
        JSON.stringify({ lastSyncedAt: lastSyncedAtState, pendingCount: snapshot.length })
      );
    }
  } catch {}
}

function getIsOnline(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine !== false;
}

export function isNetworkOfflineImmediate(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

const COLLECTION_META_MAP: Record<string, { category: OfflineSyncCategory; title: string }> = {
  students: { category: "Student", title: "Student" },
  fees: { category: "Fee", title: "Fee Record" },
  fee_receipts: { category: "Fee", title: "Fee Receipt" },
  fee_call_followups: { category: "Fee", title: "Fee Follow-up" },
  upi_payment_proofs: { category: "Fee", title: "UPI Proof" },
  attendance: { category: "Attendance", title: "Student Attendance" },
  staff_attendance: { category: "Staff Attendance", title: "Staff Attendance" },
  admin_attendance: { category: "Staff Attendance", title: "Admin Attendance" },
  exams: { category: "Marks/Exam", title: "Exam / Marks" },
  admit_cards: { category: "Marks/Exam", title: "Admit Card" },
  mcq_results: { category: "Marks/Exam", title: "MCQ Test Result" },
  homework: { category: "Homework", title: "Homework" },
  classes: { category: "Class/Subject", title: "Class" },
  subjects: { category: "Class/Subject", title: "Subject" },
  lessons: { category: "Notes/Study", title: "Lesson" },
  daily_lectures: { category: "Notes/Study", title: "Daily Lecture" },
  sessions: { category: "Class/Subject", title: "Session" },
  teachers: { category: "Staff/HRM", title: "Teacher" },
  staff: { category: "Staff/HRM", title: "Staff Member" },
  accountants: { category: "Staff/HRM", title: "Accountant" },
  leaves: { category: "Staff/HRM", title: "Leave Request" },
  payroll_policy_adj: { category: "Staff/HRM", title: "Payroll Adjustment" },
  expenses: { category: "Expense", title: "Expense Voucher" },
  store_sales: { category: "Expense", title: "Store Sale" },
  store_items: { category: "Expense", title: "Store Item" },
  notices: { category: "Notice/Event", title: "Notice" },
  holidays: { category: "Notice/Event", title: "Holiday" },
  events: { category: "Notice/Event", title: "School Event" },
  admissions: { category: "Admission", title: "Admission Application" },
  inquiries: { category: "Admission", title: "Admission Inquiry" },
  messages: { category: "Message", title: "Message" },
  community_posts: { category: "Message", title: "Community Post" },
  certificates: { category: "Student", title: "Certificate" },
  sim_call_logs: { category: "Fee", title: "Call Log" },
};

export function classifySchoolPath(
  rawPath: string,
  data?: Record<string, any> | null,
  isDelete = false
): {
  category: OfflineSyncCategory;
  label: string;
  schoolId?: string;
  entityCollection?: string;
  entityId?: string;
} {
  const parts = String(rawPath || "")
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean);
  const verb = isDelete ? "Delete" : "Save";
  const hint =
    data && typeof data === "object"
      ? String(
          data.studentName ||
            data.name ||
            data.title ||
            data.staffName ||
            data.receiptNo ||
            data.month ||
            data.date ||
            ""
        )
          .trim()
          .slice(0, 42)
      : "";

  if (parts[0] === "schools") {
    const schoolId = parts[1];
    if (parts.length === 2) {
      return {
        category: "School Profile",
        label: `${verb} School Profile${hint ? `: ${hint}` : ""}`,
        schoolId,
        entityCollection: "schools",
        entityId: schoolId,
      };
    }
    const colName = parts[2] || "";
    const entityId = parts[3] || "";
    const mapped = COLLECTION_META_MAP[colName] || {
      category: "General" as OfflineSyncCategory,
      title: colName ? colName.replace(/_/g, " ") : "School Record",
    };
    return {
      category: mapped.category,
      label: `${verb} ${mapped.title}${hint ? `: ${hint}` : entityId ? ` (${entityId.slice(0, 14)})` : ""}`,
      schoolId,
      entityCollection: colName,
      entityId,
    };
  }

  if (parts[0] === "users") {
    return {
      category: "General",
      label: `${verb} User Profile${hint ? `: ${hint}` : ""}`,
      entityCollection: "users",
      entityId: parts[1] || "",
    };
  }

  return {
    category: "General",
    label: `${verb} ${parts[0] || "Record"}${hint ? `: ${hint}` : ""}`,
    entityCollection: parts[0] || undefined,
    entityId: parts[1] || undefined,
  };
}

export function getOfflineSyncSnapshot(): OfflineSyncSnapshot {
  const pendingCount = memQueue.filter((i) => i.status !== "failed").length;
  const failedCount = memQueue.filter((i) => i.status === "failed").length;
  return {
    isOnline: getIsOnline(),
    isSyncing: isSyncingNow,
    pendingCount,
    failedCount,
    syncProgress: syncProgressState,
    lastSyncedAt: lastSyncedAtState,
    lastSyncedCount: lastSyncedCountState,
    items: [...memQueue],
  };
}

function emitSnapshot() {
  const snap = getOfflineSyncSnapshot();
  subscribers.forEach((cb) => {
    try {
      cb(snap);
    } catch {}
  });
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent("nst-offline-sync-updated", { detail: snap }));
    } catch {}
  }
}

export function subscribeOfflineSyncState(cb: (snap: OfflineSyncSnapshot) => void): () => void {
  ensureOfflineSyncInitialized();
  subscribers.add(cb);
  cb(getOfflineSyncSnapshot());
  return () => {
    subscribers.delete(cb);
  };
}

/**
 * Absorb any legacy AttendanceManager queues (`nst_offline_attendance_queue_*`) into the unified engine.
 */
function absorbLegacyAttendanceQueues() {
  if (typeof window === "undefined" || typeof localStorage === "undefined") return;
  try {
    const legacyKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("nst_offline_attendance_queue_")) {
        legacyKeys.push(k);
      }
    }
    let changed = false;
    for (const k of legacyKeys) {
      const schoolId = k.replace("nst_offline_attendance_queue_", "");
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length > 0) {
        for (const leg of arr) {
          if (!leg?.record) continue;
          const docId = leg.id || `${leg.classId}_${leg.date}`;
          const cKey = `att_sheet:${schoolId}:${docId}`;
          if (!memQueue.some((q) => q.coalesceKey === cKey)) {
            const nowIso = new Date().toISOString();
            memQueue.push({
              id: `sync_leg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              coalesceKey: cKey,
              kind: "CUSTOM_ACTION",
              category: "Attendance",
              label: `Attendance: ${leg.className || leg.classId} (${leg.date})`,
              schoolId,
              entityCollection: "attendance",
              entityId: docId,
              customAction: {
                type: "SAVE_CLASS_ATTENDANCE",
                payload: { record: leg.record, className: leg.className },
              },
              createdAt: leg.timestamp || nowIso,
              updatedAt: nowIso,
              retryCount: 0,
              status: "pending",
            });
            changed = true;
          }
        }
      }
      localStorage.removeItem(k);
    }
    if (changed) {
      persistQueue();
    }
  } catch {}
}

export async function hydrateOfflineSyncQueue(): Promise<void> {
  if (hydrated) return;
  if (hydrationPromise) return hydrationPromise;

  hydrationPromise = (async () => {
    try {
      const storedRaw = await syncDb.getItem<any[]>(QUEUE_STORAGE_KEY);
      if (Array.isArray(storedRaw) && storedRaw.length > 0) {
        const decodedItems = await Promise.all(
          storedRaw.map(async (entry) => {
            if (!entry || typeof entry !== "object") return null;
            if (isEncryptedEnvelope(entry)) {
              const sid = resolveSyncItemSchoolId(entry);
              const dec = sid ? await decryptSchoolDoc(sid, entry) : entry;
              if (isEncryptedEnvelope(dec)) {
                pendingEncryptedQueueItems.set(String(entry.id || Math.random()), entry);
                return null;
              }
              return dec as OfflineSyncItem;
            }
            return entry as OfflineSyncItem;
          })
        );

        const mergedMap = new Map<string, OfflineSyncItem>();
        decodedItems.forEach((it) => {
          if (it?.id) {
            mergedMap.set(it.coalesceKey || it.id, {
              ...it,
              status: it.status === "syncing" ? "pending" : (it.status || "pending"),
            });
          }
        });
        // Keep newer non-stripped mutations written synchronously during current boot
        memQueue.forEach((it) => {
          if (it?.id && !(it as any).__metaOnly) {
            mergedMap.set(it.coalesceKey || it.id, it);
          }
        });
        memQueue = Array.from(mergedMap.values()).sort((a, b) =>
          (a.createdAt || "").localeCompare(b.createdAt || "")
        );
      } else {
        // Strip metadata-only placeholders if IndexedDB queue was empty
        memQueue = memQueue.filter((it) => !(it as any).__metaOnly);
      }
      absorbLegacyAttendanceQueues();
      // One-time recovery for previously-failed school kv-sync items (e.g. sim_call_logs / newly allowed subcollections)
      try {
        const REVIVE_FLAG = "nst_offline_sync_revive_kv_v2";
        if (typeof localStorage !== "undefined" && localStorage.getItem(REVIVE_FLAG) !== "1") {
          let revivedCount = 0;
          memQueue = memQueue.map((it) => {
            if (
              it.status === "failed" &&
              (it.entityCollection === "sim_call_logs" ||
                it.customAction?.type === "BRIDGE_SET_DOC" ||
                it.customAction?.type === "BRIDGE_DELETE_DOC" ||
                it.customAction?.type === "BRIDGE_BATCH")
            ) {
              revivedCount++;
              return { ...it, status: "pending", retryCount: 0, lastError: undefined };
            }
            return it;
          });
          localStorage.setItem(REVIVE_FLAG, "1");
          if (revivedCount > 0) {
            // Will persistQueue below
          }
        }
      } catch {}
      hydrated = true;
      persistQueue();
      emitSnapshot();
    } catch {
      hydrated = true;
    }
  })();

  return hydrationPromise;
}

export function ensureOfflineSyncInitialized() {
  if (typeof window === "undefined") return;
  void hydrateOfflineSyncQueue().then(() => {
    if (getIsOnline() && memQueue.some((i) => i.status === "pending")) {
      void flushOfflineSyncQueue();
    }
  });

  if (listenersSetup) return;
  listenersSetup = true;

  const triggerSync = () => {
    // Re-queue transient failed items automatically when network returns
    if (getIsOnline()) {
      let revived = false;
      memQueue = memQueue.map((it) => {
        if (it.status === "failed" && !isPermanentFirebaseError(it.lastError)) {
          revived = true;
          return { ...it, status: "pending", retryCount: 0, lastError: undefined };
        }
        return it;
      });
      if (revived) persistQueue();
    }
    emitSnapshot();
    if (getIsOnline() && memQueue.some((i) => i.status === "pending")) {
      void flushOfflineSyncQueue();
    }
  };

  window.addEventListener("online", triggerSync);
  window.addEventListener("offline", () => emitSnapshot());
  window.addEventListener("focus", () => {
    if (getIsOnline() && memQueue.some((i) => i.status === "pending")) {
      const now = Date.now();
      if (now - lastFlushAttemptAt > 5000) {
        void flushOfflineSyncQueue();
      }
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && getIsOnline() && memQueue.some((i) => i.status === "pending")) {
      void flushOfflineSyncQueue();
    }
  });

  // Also trigger immediately when Firebase RTDB `.info/connected` or auth session reports ready
  window.addEventListener("nst-firebase-connected", triggerSync);
  window.addEventListener("nst-auth-session-ready", triggerSync);

  autoSyncIntervalId = setInterval(() => {
    if (getIsOnline() && !isSyncingNow && memQueue.some((i) => i.status === "pending")) {
      void flushOfflineSyncQueue();
    }
  }, 12000);
}

/**
 * Enqueue an offline mutation with coalescing support.
 */
export function enqueueOfflineSyncItem(
  input: Omit<OfflineSyncItem, "id" | "createdAt" | "updatedAt" | "retryCount" | "status">
): OfflineSyncItem {
  ensureOfflineSyncInitialized();
  const nowIso = new Date().toISOString();

  // Check if an un-started pending/failed item with the same coalesceKey exists
  const existingIdx = memQueue.findIndex(
    (item) => item.coalesceKey === input.coalesceKey && item.status !== "syncing"
  );

  if (existingIdx >= 0) {
    const prev = memQueue[existingIdx];
    // Merge update payloads if both are WRITE_PAIR updates on same doc
    let mergedFirestoreOp = input.firestoreOp;
    if (
      prev.kind === "WRITE_PAIR" &&
      input.kind === "WRITE_PAIR" &&
      prev.firestoreOp?.data &&
      input.firestoreOp?.data &&
      input.firestoreOp.type === "update"
    ) {
      mergedFirestoreOp = {
        ...input.firestoreOp,
        type: prev.firestoreOp.type,
        data: { ...prev.firestoreOp.data, ...input.firestoreOp.data },
      };
    }

    let mergedRtdbOp = input.rtdbOp;
    if (
      prev.kind === "WRITE_PAIR" &&
      input.kind === "WRITE_PAIR" &&
      prev.rtdbOp?.data &&
      input.rtdbOp?.data &&
      input.rtdbOp.type === "update"
    ) {
      mergedRtdbOp = {
        ...input.rtdbOp,
        type: prev.rtdbOp.type,
        data: { ...prev.rtdbOp.data, ...input.rtdbOp.data },
      };
    }

    let mergedCustomAction = input.customAction;
    if (
      prev.kind === "CUSTOM_ACTION" &&
      input.kind === "CUSTOM_ACTION" &&
      prev.customAction?.type === "BRIDGE_SET_DOC" &&
      input.customAction?.type === "BRIDGE_SET_DOC" &&
      input.customAction.payload?.merge !== false &&
      prev.customAction.payload?.data &&
      input.customAction.payload?.data
    ) {
      mergedCustomAction = {
        type: "BRIDGE_SET_DOC",
        payload: {
          ...input.customAction.payload,
          merge: prev.customAction.payload.merge,
          data: { ...prev.customAction.payload.data, ...input.customAction.payload.data },
        },
      };
    }

    const updatedItem: OfflineSyncItem = {
      ...prev,
      ...input,
      firestoreOp: mergedFirestoreOp,
      rtdbOp: mergedRtdbOp,
      customAction: mergedCustomAction,
      id: prev.id,
      createdAt: prev.createdAt,
      updatedAt: nowIso,
      retryCount: 0,
      lastError: undefined,
      status: "pending",
    };
    memQueue[existingIdx] = updatedItem;
    persistQueue();
    emitSnapshot();
    return updatedItem;
  }

  const newItem: OfflineSyncItem = {
    ...input,
    id: `sync_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: nowIso,
    updatedAt: nowIso,
    retryCount: 0,
    status: "pending",
  };

  memQueue.push(newItem);
  persistQueue();
  emitSnapshot();
  return newItem;
}

export function removeOfflineSyncItem(id: string) {
  memQueue = memQueue.filter((it) => it.id !== id);
  persistQueue();
  emitSnapshot();
}

export function retryFailedOfflineSyncItems() {
  let changed = false;
  memQueue = memQueue.map((it) => {
    if (it.status === "failed") {
      changed = true;
      return { ...it, status: "pending", retryCount: 0, lastError: undefined };
    }
    return it;
  });
  if (changed) {
    persistQueue();
    emitSnapshot();
    void flushOfflineSyncQueue(true);
  }
}

export function clearFailedOfflineSyncItems() {
  memQueue = memQueue.filter((it) => it.status !== "failed");
  persistQueue();
  emitSnapshot();
}

/**
 * Overlay any pending offline mutations onto a remote list so stale cloud snapshots
 * never clobber newly added/edited/deleted items before the sync queue finishes flushing.
 */
export function applyPendingSchoolEntityOverlay<T extends Record<string, any>>(
  schoolId: string,
  entityCollection: string,
  list: T[],
  idResolver: (item: T) => string = (it) => String(it?.id || "")
): T[] {
  if (!schoolId || memQueue.length === 0) return list;
  const relevant = memQueue.filter(
    (q) => q.schoolId === schoolId && q.entityCollection === entityCollection
  );
  if (relevant.length === 0) return list;

  const map = new Map<string, T>();
  for (const item of list) {
    const id = idResolver(item);
    if (id) map.set(id, item);
  }

  for (const q of relevant) {
    const eid = q.entityId;
    if (!eid) continue;
    if (q.kind === "DELETE_PAIR") {
      map.delete(eid);
    } else if (q.kind === "WRITE_PAIR") {
      const data = q.firestoreOp?.data || q.rtdbOp?.data;
      if (data && typeof data === "object") {
        const existing = map.get(eid);
        if (q.firestoreOp?.type === "update" || q.rtdbOp?.type === "update") {
          map.set(eid, { ...(existing || ({ id: eid } as any)), ...data } as T);
        } else {
          map.set(eid, { ...(existing || {}), ...data, id: data.id || eid } as T);
        }
      }
    } else if (q.kind === "CUSTOM_ACTION" && q.customAction) {
      if (q.customAction.type === "BRIDGE_DELETE_DOC") {
        map.delete(eid);
      } else if (q.customAction.type === "BRIDGE_SET_DOC" && q.customAction.payload?.data) {
        const data = q.customAction.payload.data;
        const existing = map.get(eid);
        map.set(eid, { ...(existing || {}), ...data, id: data.id || eid } as T);
      }
    }
  }

  return Array.from(map.values());
}

/**
 * Inspect pending BRIDGE_* mutations for a single document path so offline reads stay 100% consistent.
 */
export function getPendingBridgeDocOverlay(docPath: string): {
  status: "none" | "deleted" | "written";
  data?: Record<string, any>;
  merge?: boolean;
} {
  const clean = String(docPath || "").split("/").map((p) => p.trim()).filter(Boolean).join("/");
  if (!clean || memQueue.length === 0) return { status: "none" };
  let state: { status: "none" | "deleted" | "written"; data?: Record<string, any>; merge?: boolean } = {
    status: "none",
  };
  for (const q of memQueue) {
    if (q.kind !== "CUSTOM_ACTION" || !q.customAction) continue;
    const { type, payload } = q.customAction;
    if (type === "BRIDGE_SET_DOC" && payload?.path === clean) {
      state = {
        status: "written",
        merge: payload.merge !== false,
        data:
          payload.merge !== false && state.data
            ? { ...state.data, ...(payload.data || {}) }
            : { ...(payload.data || {}) },
      };
    } else if (type === "BRIDGE_DELETE_DOC" && payload?.path === clean) {
      state = { status: "deleted" };
    } else if (type === "BRIDGE_BATCH" && Array.isArray(payload?.ops)) {
      for (const op of payload.ops) {
        if (op?.path !== clean) continue;
        if (op.type === "delete") {
          state = { status: "deleted" };
        } else if (op.type === "set") {
          state = {
            status: "written",
            merge: op.merge !== false,
            data:
              op.merge !== false && state.data
                ? { ...state.data, ...(op.data || {}) }
                : { ...(op.data || {}) },
          };
        }
      }
    }
  }
  return state;
}

/**
 * Apply pending BRIDGE_* mutations onto a collection list for immediate offline-first consistency.
 */
export function applyPendingBridgeCollectionOverlay(
  collectionPath: string,
  rows: Array<{ id: string; data: any }>
): Array<{ id: string; data: any }> {
  const cleanCol = String(collectionPath || "").split("/").map((p) => p.trim()).filter(Boolean).join("/");
  if (!cleanCol || memQueue.length === 0) return rows;
  const prefix = `${cleanCol}/`;
  const map = new Map<string, any>();
  for (const r of rows) {
    if (r?.id) map.set(r.id, r.data);
  }
  let touched = false;
  const applyOp = (opType: "set" | "delete", path: string, data?: any, merge = true) => {
    if (!path.startsWith(prefix)) return;
    const rest = path.slice(prefix.length);
    if (!rest || rest.includes("/")) return;
    touched = true;
    if (opType === "delete") {
      map.delete(rest);
    } else if (data && typeof data === "object") {
      const existing = map.get(rest);
      map.set(rest, merge && existing ? { ...existing, ...data, id: data.id || rest } : { ...data, id: data.id || rest });
    }
  };
  for (const q of memQueue) {
    if (q.kind !== "CUSTOM_ACTION" || !q.customAction) continue;
    const { type, payload } = q.customAction;
    if (type === "BRIDGE_SET_DOC" && payload?.path) {
      applyOp("set", payload.path, payload.data, payload.merge !== false);
    } else if (type === "BRIDGE_DELETE_DOC" && payload?.path) {
      applyOp("delete", payload.path);
    } else if (type === "BRIDGE_BATCH" && Array.isArray(payload?.ops)) {
      for (const op of payload.ops) {
        if (op?.path) applyOp(op.type, op.path, op.data, op.merge !== false);
      }
    }
  }
  if (!touched) return rows;
  return Array.from(map.entries()).map(([id, data]) => ({ id, data }));
}

/**
 * Helper to check if an error is clearly a permanent permission/bad-argument failure vs transient network failure.
 */
function isPermanentFirebaseError(err: any): boolean {
  const code = String(err?.code || "").toLowerCase();
  const msg = String(err?.message || err || "").toLowerCase();
  if (
    code.includes("permission-denied") ||
    code.includes("invalid-argument") ||
    msg.includes("permission_denied") ||
    msg.includes("missing or insufficient permissions") ||
    msg.includes("invalid document reference")
  ) {
    return true;
  }
  return false;
}

const withShortTimeout = <T>(p: Promise<T>, ms = 6000): Promise<T> =>
  Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`Sync timeout after ${ms}ms`)), ms)),
  ]);

function getNestedField(obj: any, dotPath: string): any {
  const parts = dotPath.split(".");
  let cur = obj;
  for (const p of parts) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = cur[p];
  }
  return cur;
}

function setNestedField(obj: any, dotPath: string, value: any) {
  if (!obj || typeof obj !== "object") return;
  const parts = dotPath.split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (!cur[p] || typeof cur[p] !== "object") cur[p] = {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

async function resolveDeferredImageUploads(item: OfflineSyncItem): Promise<void> {
  if (!item.imageFieldsToUpload || item.imageFieldsToUpload.length === 0) return;
  const { uploadImageToImgBB } = await import("./imgbbService");

  for (const spec of item.imageFieldsToUpload) {
    const fsVal = item.firestoreOp?.data ? getNestedField(item.firestoreOp.data, spec.fieldPath) : undefined;
    const rtVal = item.rtdbOp?.data ? getNestedField(item.rtdbOp.data, spec.fieldPath) : undefined;
    const candidate =
      typeof fsVal === "string" && fsVal.startsWith("data:image/")
        ? fsVal
        : typeof rtVal === "string" && rtVal.startsWith("data:image/")
        ? rtVal
        : "";

    if (!candidate) continue;
    try {
      const cdnUrl = await withShortTimeout(
        uploadImageToImgBB(candidate, `${spec.filenamePrefix}_${Date.now()}.png`),
        8000
      );
      if (cdnUrl && !cdnUrl.startsWith("data:image/")) {
        if (item.firestoreOp?.data) setNestedField(item.firestoreOp.data, spec.fieldPath, cdnUrl);
        if (item.rtdbOp?.data) setNestedField(item.rtdbOp.data, spec.fieldPath, cdnUrl);
      }
    } catch {
      // Keep base64 fallback cleanly if ImgBB unreachable; don't block Firestore/RTDB sync
    }
  }
}

const AUTO_UPLOAD_IMAGE_FIELDS = [
  "photoUrl",
  "photo",
  "logoUrl",
  "imageUrl",
  "receiptUrl",
  "attachmentUrl",
  "signatureUrl",
  "principalPhotoUrl",
  "fatherPhotoUrl",
  "motherPhotoUrl",
  "studentPhoto",
  "staffPhoto",
  "proofImageUrl",
  "heroBannerUrl",
];

async function uploadDeferredBase64ImagesInObject(obj: any, prefix = "offline_sync"): Promise<any> {
  if (!obj || typeof obj !== "object") return obj;
  let imgbbMod: typeof import("./imgbbService") | null = null;
  const clone = Array.isArray(obj) ? [...obj] : { ...obj };
  for (const key of AUTO_UPLOAD_IMAGE_FIELDS) {
    const val = (clone as any)[key];
    if (typeof val === "string" && val.startsWith("data:image/")) {
      try {
        if (!imgbbMod) imgbbMod = await import("./imgbbService");
        const cdnUrl = await withShortTimeout(
          imgbbMod.uploadImageToImgBB(val, `${prefix}_${key}_${Date.now()}.png`),
          8000
        );
        if (cdnUrl && !cdnUrl.startsWith("data:image/")) {
          (clone as any)[key] = cdnUrl;
        }
      } catch {
        // Keep base64 fallback safely if CDN unreachable
      }
    }
  }
  return clone;
}

async function executeSingleSyncItem(item: OfflineSyncItem): Promise<void> {
  const [{ db, rtdb }, fsMod, rtdbMod] = await Promise.all([
    import("../firebase"),
    import("firebase/firestore"),
    import("firebase/database"),
  ]);

  // Upload any deferred base64 photos first while online
  await resolveDeferredImageUploads(item);

  if (item.kind === "CUSTOM_ACTION" && item.customAction) {
    const { type, payload } = item.customAction;

    if (type === "BRIDGE_SET_DOC") {
      const bridge = await import("./supabaseSchoolBridge");
      const cleanData = await uploadDeferredBase64ImagesInObject(
        payload.data || {},
        item.entityCollection || "school"
      );
      try {
        await withShortTimeout(
          bridge.sbBridgeSetDocDirect(payload.path, cleanData, { merge: payload.merge !== false }),
          12000
        );
        return;
      } catch (bridgeErr) {
        // Extra RTDB direct fallback for valid schools/{schoolId}/{collection}/{docId} records
        const cleanPathStr = String(payload.path || "")
          .split("/")
          .map((s) => s.trim())
          .filter(Boolean)
          .join("/");
        const pathParts = cleanPathStr.split("/");
        if (
          rtdb &&
          pathParts.length === 4 &&
          pathParts[0] === "schools" &&
          !/[.#$\[\]]/.test(cleanPathStr)
        ) {
          const safeObj: Record<string, any> = {};
          for (const [k, v] of Object.entries(cleanData || {})) {
            if (v !== undefined) safeObj[String(k).replace(/[.#$\[\]/]/g, "_")] = v;
          }
          const encTarget = extractSchoolEncryptionTarget(cleanPathStr);
          const wireObj =
            encTarget.encrypted && encTarget.schoolId
              ? await encryptSchoolDoc(encTarget.schoolId, safeObj)
              : safeObj;
          await withShortTimeout(rtdbMod.set(rtdbMod.ref(rtdb, cleanPathStr), wireObj), 5000);
          return;
        }
        throw bridgeErr;
      }
    }

    if (type === "BRIDGE_DELETE_DOC") {
      const bridge = await import("./supabaseSchoolBridge");
      await bridge.sbBridgeDeleteDocDirect(payload.path);
      return;
    }

    if (type === "BRIDGE_BATCH") {
      const bridge = await import("./supabaseSchoolBridge");
      const rawOps = Array.isArray(payload?.ops) ? payload.ops : [];
      const preparedOps = await Promise.all(
        rawOps.map(async (op: any) =>
          op?.type === "set"
            ? {
                ...op,
                data: await uploadDeferredBase64ImagesInObject(op.data || {}, "batch"),
              }
            : op
        )
      );
      await bridge.sbBridgeCommitBatchDirect(preparedOps);
      return;
    }

    if (type === "BRIDGE_RTDB_WRITE") {
      const { path, op, data } = payload || {};
      if (!path) return;
      const encTarget = extractSchoolEncryptionTarget(path);
      let wireData = data;
      if (
        op !== "remove" &&
        encTarget.encrypted &&
        encTarget.schoolId &&
        data &&
        typeof data === "object" &&
        !Array.isArray(data) &&
        !isEncryptedEnvelope(data)
      ) {
        wireData = await encryptSchoolDoc(encTarget.schoolId, data);
      }
      let anyRtOk = false;
      let lastErr: any = null;
      if (rtdb) {
        try {
          const r = rtdbMod.ref(rtdb, path);
          if (op === "remove") await withShortTimeout(rtdbMod.remove(r), 4500);
          else if (op === "update" && !isEncryptedEnvelope(wireData))
            await withShortTimeout(rtdbMod.update(r, wireData || {}), 4500);
          else await withShortTimeout(rtdbMod.set(r, wireData ?? null), 4500);
          anyRtOk = true;
        } catch (err) {
          lastErr = err;
        }
      }
      try {
        const { sbRtdbSet } = await import("./supabaseDbAdapter");
        const ok = await withShortTimeout(sbRtdbSet(path, op === "remove" ? null : wireData), 4500);
        if (ok) anyRtOk = true;
      } catch (err) {
        if (!lastErr) lastErr = err;
      }
      if (!anyRtOk && lastErr) throw lastErr;
      return;
    }

    if (type === "SAVE_CLASS_ATTENDANCE") {
      const schoolFb = await import("../school-firebase");
      await schoolFb.saveAttendanceDirectCloud(payload.record);
      // Also dispatch parent alerts for today's records if applicable
      const today = schoolFb.todayStr();
      if (payload.record?.date === today && payload.record?.students) {
        try {
          const { dispatchAttendanceBatchAlerts } = await import("../utils/attendanceAlertDispatcher");
          const alertItems = Object.entries(payload.record.students).map(([sid, st]: [string, any]) => ({
            studentId: sid,
            studentName: st?.name || "Student",
            rollNo: st?.rollNo || "",
            classId: payload.record.classId,
            className: payload.className || payload.record.classId,
            status: st?.present === false ? ("absent" as const) : st?.status === "late" ? ("late" as const) : ("present" as const),
            timeText: st?.inTime || undefined,
          }));
          if (alertItems.length > 0) {
            void dispatchAttendanceBatchAlerts({
              schoolId: payload.record.schoolId,
              classId: payload.record.classId,
              className: payload.className || payload.record.classId,
              date: payload.record.date,
              sourceLabel: "क्लास अटेंडेंस (ऑटो सिंक)",
              items: alertItems,
            }).catch(() => {});
          }
        } catch {}
      }
      return;
    }

    if (type === "MARK_STUDENT_QR_ATTENDANCE") {
      const schoolFb = await import("../school-firebase");
      if (payload?.record && payload?.docPath) {
        const bridge = await import("./supabaseSchoolBridge");
        await bridge.sbBridgeSetDocDirect(payload.docPath, payload.record, { merge: true });
        if (rtdb) {
          const encTarget = extractSchoolEncryptionTarget(payload.docPath);
          const wireRec =
            encTarget.encrypted && encTarget.schoolId
              ? await encryptSchoolDoc(encTarget.schoolId, payload.record)
              : payload.record;
          void rtdbMod.set(rtdbMod.ref(rtdb, payload.docPath), wireRec).catch(() => {});
        }
      } else {
        await schoolFb.replayOfflineStudentAttendancePunch(payload);
      }
      return;
    }

    if (type === "MARK_STAFF_ATOMIC_ATTENDANCE") {
      const schoolFb = await import("../school-firebase");
      if (payload?.dayObj && payload?.docPath) {
        const bridge = await import("./supabaseSchoolBridge");
        await bridge.sbBridgeSetDocDirect(payload.docPath, payload.dayObj, { merge: true });
        if (rtdb && payload.rtdbPath) {
          const encTarget = extractSchoolEncryptionTarget(payload.rtdbPath);
          const wireDay =
            encTarget.encrypted && encTarget.schoolId
              ? await encryptSchoolDoc(encTarget.schoolId, payload.dayObj)
              : payload.dayObj;
          void rtdbMod.set(rtdbMod.ref(rtdb, payload.rtdbPath), wireDay).catch(() => {});
        }
      } else {
        await schoolFb.replayOfflineStaffAttendancePunch(payload);
      }
      return;
    }

    if (type === "SAVE_USER_LIVE") {
      const fb = await import("../firebase");
      const ok = await fb.saveUserToLive(payload.user, { immediate: true });
      if (!ok) throw new Error("User profile sync did not complete");
      return;
    }

    if (type === "SAVE_CHAPTER_DATA") {
      const fb = await import("../firebase");
      await fb.saveChapterData(payload.key, payload.data, payload.historyMeta);
      return;
    }

    if (type === "SAVE_SYSTEM_SETTINGS") {
      const fb = await import("../firebase");
      await fb.saveSystemSettings(payload.settings);
      return;
    }

    return;
  }

  // Standard WRITE_PAIR or DELETE_PAIR
  const promises: Promise<void>[] = [];
  let fsPermError: any = null;
  let rtdbPermError: any = null;
  let anySucceeded = false;

  const runFsOp = async (op: OfflineFirestoreOp) => {
    if (!db) throw new Error("Firestore unavailable");
    const docRef = fsMod.doc(db, op.path);
    if (op.type === "delete") {
      await withShortTimeout(fsMod.deleteDoc(docRef), 5000);
      return;
    }
    const encTarget = extractSchoolEncryptionTarget(op.path);
    let wireData = op.data || {};
    let forceFullSet = false;
    if (encTarget.encrypted && encTarget.schoolId && !isEncryptedEnvelope(wireData)) {
      let existingPlain: any = null;
      if (op.type === "update" || op.merge) {
        try {
          const cur = await withShortTimeout(fsMod.getDoc(docRef), 2000);
          if (cur.exists()) {
            const rawCur = cur.data();
            existingPlain = isEncryptedEnvelope(rawCur)
              ? await decryptSchoolDoc(encTarget.schoolId, rawCur)
              : rawCur;
          }
        } catch {}
      }
      const merged = existingPlain && typeof existingPlain === "object" ? { ...existingPlain, ...wireData } : wireData;
      const enc = await encryptSchoolDoc(encTarget.schoolId, merged);
      if (isEncryptedEnvelope(enc)) {
        wireData = enc;
        forceFullSet = true;
      }
    }
    if (op.type === "update" && !forceFullSet) {
      await withShortTimeout(fsMod.setDoc(docRef, wireData, { merge: true }), 5000);
    } else {
      await withShortTimeout(
        op.merge && !forceFullSet ? fsMod.setDoc(docRef, wireData, { merge: true }) : fsMod.setDoc(docRef, wireData),
        5000
      );
    }
  };

  const runRtdbOp = async (op: OfflineRtdbOp) => {
    if (!rtdb) throw new Error("RTDB unavailable");
    const r = rtdbMod.ref(rtdb, op.path);
    if (op.type === "remove") {
      await withShortTimeout(rtdbMod.remove(r), 4500);
      return;
    }
    const encTarget = extractSchoolEncryptionTarget(op.path);
    let wireData = op.data;
    let forceSet = false;
    if (encTarget.encrypted && encTarget.schoolId && wireData && typeof wireData === "object" && !isEncryptedEnvelope(wireData)) {
      let existingPlain: any = null;
      if (op.type === "update") {
        try {
          const cur = await withShortTimeout(rtdbMod.get(r), 2000);
          if (cur.exists()) {
            const rawCur = cur.val();
            existingPlain = isEncryptedEnvelope(rawCur)
              ? await decryptSchoolDoc(encTarget.schoolId, rawCur)
              : rawCur;
          }
        } catch {}
      }
      const merged = existingPlain && typeof existingPlain === "object" ? { ...existingPlain, ...wireData } : wireData;
      const enc = await encryptSchoolDoc(encTarget.schoolId, merged);
      if (isEncryptedEnvelope(enc)) {
        wireData = enc;
        forceSet = true;
      }
    }
    if (op.type === "update" && !forceSet) {
      await withShortTimeout(rtdbMod.update(r, wireData || {}), 4500);
    } else {
      await withShortTimeout(rtdbMod.set(r, wireData ?? null), 4500);
    }
  };

  const allFsOps: OfflineFirestoreOp[] = [
    ...(item.firestoreOp ? [item.firestoreOp] : []),
    ...(item.extraFirestoreOps || []),
  ];
  const allRtdbOps: OfflineRtdbOp[] = [
    ...(item.rtdbOp ? [item.rtdbOp] : []),
    ...(item.extraRtdbOps || []),
  ];

  for (const op of allRtdbOps) {
    promises.push(
      runRtdbOp(op)
        .then(() => {
          anySucceeded = true;
        })
        .catch((err) => {
          if (isPermanentFirebaseError(err)) rtdbPermError = err;
          else throw err;
        })
    );
  }

  for (const op of allFsOps) {
    promises.push(
      runFsOp(op)
        .then(() => {
          anySucceeded = true;
        })
        .catch((err) => {
          if (isPermanentFirebaseError(err)) fsPermError = err;
          else throw err;
        })
    );
  }

  const results = await Promise.allSettled(promises);
  const transientFailures = results.filter((r) => r.status === "rejected");

  // If browser went offline mid-flight or all targets failed transiently -> throw so item stays queued!
  if (!anySucceeded && transientFailures.length > 0) {
    throw (transientFailures[0] as PromiseRejectedResult).reason;
  }

  // If only permanent errors occurred (e.g. permission denied on both)
  if (!anySucceeded && (fsPermError || rtdbPermError)) {
    throw fsPermError || rtdbPermError;
  }
}

export async function flushOfflineSyncQueue(forceIncludeFailed = false): Promise<{
  synced: number;
  remaining: number;
}> {
  await hydrateOfflineSyncQueue();

  if (isSyncingNow) {
    return { synced: 0, remaining: memQueue.length };
  }
  if (!getIsOnline()) {
    emitSnapshot();
    return { synced: 0, remaining: memQueue.length };
  }

  // Reset any stale 'syncing' statuses from interrupted previous sessions so items are never stuck
  let resetAny = false;
  memQueue = memQueue.map((it) => {
    if (it.status === "syncing") {
      resetAny = true;
      return { ...it, status: "pending" };
    }
    return it;
  });
  if (resetAny) persistQueue();

  const candidates = memQueue.filter((i) =>
    forceIncludeFailed ? i.status === "pending" || i.status === "failed" : i.status === "pending"
  );
  if (candidates.length === 0) {
    emitSnapshot();
    return { synced: 0, remaining: memQueue.length };
  }

  isSyncingNow = true;
  lastFlushAttemptAt = Date.now();
  syncProgressState = { done: 0, total: candidates.length };
  emitSnapshot();

  let synced = 0;

  try {
    for (let idx = 0; idx < candidates.length; idx++) {
      if (!getIsOnline()) break;

      const candidate = candidates[idx];
      const liveIdx = memQueue.findIndex((x) => x.id === candidate.id);
      if (liveIdx < 0) continue;

      memQueue[liveIdx] = { ...memQueue[liveIdx], status: "syncing" };
      emitSnapshot();

      try {
        await executeSingleSyncItem(memQueue[liveIdx]);
        // Remove succeeded item
        memQueue = memQueue.filter((x) => x.id !== candidate.id);
        synced++;
        syncProgressState = { done: synced, total: candidates.length };
        persistQueue();
        emitSnapshot();
      } catch (err: any) {
        const currentIdx = memQueue.findIndex((x) => x.id === candidate.id);
        if (currentIdx >= 0) {
          const prevItem = memQueue[currentIdx];
          const nextRetry = prevItem.retryCount + 1;
          const permanent = isPermanentFirebaseError(err);
          memQueue[currentIdx] = {
            ...prevItem,
            retryCount: nextRetry,
            lastError: String(err?.message || err || "Network error"),
            status: permanent || nextRetry >= MAX_RETRY_ATTEMPTS ? "failed" : "pending",
          };
          persistQueue();
          emitSnapshot();
        }
        // If offline now, pause remaining items until connectivity resumes
        if (!getIsOnline()) break;
      }
    }

    if (synced > 0) {
      lastSyncedAtState = new Date().toISOString();
      lastSyncedCountState = synced;
      persistQueue();
      if (typeof window !== "undefined") {
        try {
          window.dispatchEvent(new CustomEvent("nst-offline-sync-completed", { detail: { synced } }));
        } catch {}
      }
    }
  } finally {
    isSyncingNow = false;
    syncProgressState = null;
    emitSnapshot();
  }

  return { synced, remaining: memQueue.length };
}

if (typeof window !== "undefined") {
  ensureOfflineSyncInitialized();
}
