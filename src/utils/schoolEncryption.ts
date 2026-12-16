import localforage from "localforage";
import { authFetch, getFirebaseIdToken, registerAuthLogoutCleanup } from "./authFetch";

export const ENCRYPTED_SCHOOL_COLLECTIONS = new Set([
  "students",
  "deleted_students",
  "recycle_bin_students",
  "teachers",
  "deleted_teachers",
  "recycle_bin_teachers",
  "staff",
  "deleted_staff",
  "accountants",
  "fees",
  "fee_receipts",
  "fee_call_followups",
  "sim_call_logs",
  "upi_proofs",
  "upi_payment_proofs",
  "expenses",
  "payroll",
  "payroll_policy_adj",
  "referral_payouts",
  "store_sales",
  "attendance",
  "staff_attendance",
  "admin_attendance",
  "school_staff_attendance",
  "school_admin_attendance",
  "absentee_call_logs",
  "leaves",
  "staff_leaves",
  "student_leaves",
  "exams",
  "admit_schedules",
  "admitSchedules",
  "mcq_results",
  "homework",
  "curriculum_notes",
  "daily_lectures",
  "lectures",
  "lessons",
  "entrance_test_attempts",
  "saved_question_papers",
  "timetables",
  "annual_activity_plan",
  "nsta_messages",
  "nsta_statuses",
  "messages",
  "parent_queries",
  "community_posts",
  "face_descriptors",
  "face_descriptors_v2",
  "device_alerts",
  "student_home_pins",
  "teacher_rules_acceptances",
]);

export const PRESERVED_INDEX_FIELDS = new Set([
  "id",
  "schoolId",
  "sessionId",
  "classId",
  "subjectId",
  "studentId",
  "teacherId",
  "staffId",
  "employeeId",
  "userId",
  "uid",
  "senderId",
  "recipientId",
  "threadType",
  "month",
  "date",
  "status",
  "active",
  "cancelled",
  "deleted",
  "isDeleted",
  "deletedFor",
  "deletedForEveryone",
  "deletedForEveryoneAt",
  "createdAt",
  "updatedAt",
  "expiresAt",
  "deletedAt",
  "updated_at",
  "created_at",
]);

export interface EncryptedSchoolEnvelope {
  __enc: 1;
  v: "aes-gcm-v1";
  iv: string;
  ct: string;
  __wrap?: 1;
  [metaKey: string]: any;
}

const SENSITIVE_IDB_PREFIXES = [
  "nst_school_students_",
  "nst_school_teachers_",
  "nst_school_staff_",
  "nst_school_accountants_",
  "nst_deleted_teachers_",
  "nst_deleted_staff_",
  "nst_recycle_teachers_",
  "nst_recycle_students_",
  "nst_school_recycle_teachers_",
  "nst_school_recycle_students_",
  "nst_school_attendance_",
  "nst_staff_daily_att_",
  "nst_school_exams_",
  "nst_school_fees_",
  "school_fee_records_",
  "nst_school_homework_",
  "nst_school_expenses_",
  "nst_school_curriculum_notes_",
  "nst_teacher_rules_ack_",
  "nst_payroll_policy_adj_",
  "nst_staff_leaves_",
  "nst_student_leaves_",
  "nst_absentee_call_logs_",
  "nst_school_fee_followups_",
  "nst_sim_call_logs_v1_",
  "nst_upi_proofs_",
  "nst_school_nsta_msgs_",
  "nst_school_nsta_statuses_",
  "nst_school_lessons_",
  "nst_school_mcq_res_",
  "nst_school_community_",
];

const keyVaultDb = localforage.createInstance({
  name: "nst_key_vault_v1",
  storeName: "crypto_keys",
  description: "Non-extractable WebCrypto AES-256-GCM key vault",
});

const memSchoolKeys = new Map<string, CryptoKey>();
const inflightKeyFetches = new Map<string, Promise<CryptoKey | null>>();
const failedFetchCooldownUntil = new Map<string, number>();
const keyReadyCallbacks = new Set<(schoolId: string) => void>();
const logoutCleanupCallbacks = new Set<() => void>();

let listenersBound = false;
function bindAuthSessionListener() {
  if (listenersBound || typeof window === "undefined") return;
  listenersBound = true;
  window.addEventListener("nst-auth-session-ready", () => {
    failedFetchCooldownUntil.clear();
  });
}
if (typeof window !== "undefined") {
  bindAuthSessionListener();
}

export function onSchoolEncryptionKeyReady(cb: (schoolId: string) => void): () => void {
  keyReadyCallbacks.add(cb);
  return () => {
    keyReadyCallbacks.delete(cb);
  };
}

export function registerEncryptionLogoutCleanup(cb: () => void): () => void {
  logoutCleanupCallbacks.add(cb);
  return () => {
    logoutCleanupCallbacks.delete(cb);
  };
}

function notifyKeyReady(schoolId: string) {
  keyReadyCallbacks.forEach((cb) => {
    try {
      cb(schoolId);
    } catch {}
  });
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent("nst-encryption-key-ready", { detail: { schoolId } }));
    } catch {}
  }
}

export function clearSchoolEncryptionKeys(): void {
  memSchoolKeys.clear();
  inflightKeyFetches.clear();
  failedFetchCooldownUntil.clear();
  void keyVaultDb.clear().catch(() => {});
  logoutCleanupCallbacks.forEach((cb) => {
    try {
      cb();
    } catch {}
  });
}

registerAuthLogoutCleanup(clearSchoolEncryptionKeys);

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function isEncryptedEnvelope(val: any): val is EncryptedSchoolEnvelope {
  return Boolean(
    val &&
      typeof val === "object" &&
      !Array.isArray(val) &&
      val.__enc === 1 &&
      typeof val.iv === "string" &&
      val.iv.length > 0 &&
      typeof val.ct === "string" &&
      val.ct.length > 0
  );
}

export function isEncryptedSchoolCollection(collectionName?: string | null): boolean {
  const clean = String(collectionName || "").trim();
  return Boolean(clean && ENCRYPTED_SCHOOL_COLLECTIONS.has(clean));
}

export function extractSchoolEncryptionTarget(rawPath: string): {
  encrypted: boolean;
  schoolId: string;
  collectionName: string;
  docId: string;
} {
  const parts = String(rawPath || "")
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts[0] === "schools" && parts.length >= 3) {
    const schoolId = parts[1];
    const collectionName = parts[2];
    const docId = parts.length === 4 ? parts[3] : parts.slice(3).join("/");
    const encrypted =
      parts.length === 3 || parts.length === 4
        ? isEncryptedSchoolCollection(collectionName)
        : collectionName === "absentee_call_logs" || collectionName === "payroll_policy_adj";
    return {
      encrypted,
      schoolId,
      collectionName,
      docId,
    };
  }

  if (
    (parts[0] === "school_staff_attendance" || parts[0] === "school_admin_attendance") &&
    parts.length >= 2
  ) {
    const collectionName = parts[0];
    if (parts.length >= 3) {
      return {
        encrypted: parts.length === 3,
        schoolId: parts[1],
        collectionName,
        docId: parts[2],
      };
    }
    const seg = parts[1];
    const schoolId = seg.includes("_") ? seg.split("_")[0] : seg;
    return {
      encrypted: true,
      schoolId,
      collectionName,
      docId: seg,
    };
  }

  return { encrypted: false, schoolId: "", collectionName: "", docId: "" };
}

export function extractSchoolIdFromStorageKey(storageKey: string): string {
  const clean = String(storageKey || "").trim();
  if (!clean) return "";
  for (const prefix of SENSITIVE_IDB_PREFIXES) {
    if (clean.startsWith(prefix)) {
      const rest = clean.slice(prefix.length).trim();
      if (
        prefix === "nst_staff_daily_att_" ||
        prefix === "nst_payroll_policy_adj_" ||
        prefix === "nst_absentee_call_logs_"
      ) {
        // Sometimes `${schoolId}_${date}` or `${schoolId}_${month}`
        if (rest.includes("_20")) {
          return rest.split("_20")[0];
        }
      }
      return rest;
    }
  }
  return "";
}

export function isSensitiveStorageKey(storageKey: string): boolean {
  return Boolean(extractSchoolIdFromStorageKey(storageKey));
}

export function getCachedSchoolKeySync(schoolId: string): CryptoKey | null {
  const clean = String(schoolId || "").trim();
  return clean ? memSchoolKeys.get(clean) || null : null;
}

export async function ensureSchoolEncryptionKey(schoolId: string): Promise<CryptoKey | null> {
  const cleanSid = String(schoolId || "").trim();
  if (!cleanSid || typeof crypto === "undefined" || !crypto.subtle) return null;

  const memHit = memSchoolKeys.get(cleanSid);
  if (memHit) return memHit;

  const inflight = inflightKeyFetches.get(cleanSid);
  if (inflight) return inflight;

  const task = (async (): Promise<CryptoKey | null> => {
    // 1. Check non-extractable CryptoKey persisted in IndexedDB vault (works offline!)
    try {
      const vaulted = await keyVaultDb.getItem<CryptoKey>(`k:${cleanSid}`);
      if (vaulted && vaulted.type === "secret") {
        memSchoolKeys.set(cleanSid, vaulted);
        return vaulted;
      }
    } catch {}

    // 2. Respect short cooldown after 401/403 until auth session updates
    const cooldownUntil = failedFetchCooldownUntil.get(cleanSid) || 0;
    if (Date.now() < cooldownUntil) {
      return null;
    }

    const token = await getFirebaseIdToken({ allowAnonymous: false }).catch(() => null);
    if (!token) {
      failedFetchCooldownUntil.set(cleanSid, Date.now() + 3000);
      return null;
    }

    try {
      const res = await authFetch(
        `/api/school-crypto/key?schoolId=${encodeURIComponent(cleanSid)}`,
        {
          method: "GET",
          cache: "no-store",
        },
        { allowAnonymous: false }
      );
      if (!res.ok) {
        failedFetchCooldownUntil.set(
          cleanSid,
          Date.now() + (res.status === 401 || res.status === 403 ? 15_000 : 5000)
        );
        return null;
      }
      const data = await res.json().catch(() => null);
      const rawB64 = String(data?.keyB64 || data?.keys?.[cleanSid] || "").trim();
      if (!rawB64) return null;

      const rawBytes = fromBase64(rawB64);
      let importedKey: CryptoKey;
      try {
        importedKey = await crypto.subtle.importKey(
          "raw",
          rawBytes as BufferSource,
          { name: "AES-GCM", length: 256 },
          false, // non-extractable handle
          ["encrypt", "decrypt"]
        );
      } finally {
        rawBytes.fill(0);
      }

      memSchoolKeys.set(cleanSid, importedKey);
      failedFetchCooldownUntil.delete(cleanSid);
      void keyVaultDb.setItem(`k:${cleanSid}`, importedKey).catch(() => {});
      notifyKeyReady(cleanSid);
      return importedKey;
    } catch {
      failedFetchCooldownUntil.set(cleanSid, Date.now() + 4000);
      return null;
    }
  })().finally(() => {
    inflightKeyFetches.delete(cleanSid);
  });

  inflightKeyFetches.set(cleanSid, task);
  return task;
}

export async function encryptSchoolDoc<T extends Record<string, any>>(
  schoolId: string,
  plainDoc: T
): Promise<EncryptedSchoolEnvelope | T> {
  if (!plainDoc || typeof plainDoc !== "object" || Array.isArray(plainDoc)) {
    return plainDoc;
  }
  if (isEncryptedEnvelope(plainDoc)) {
    return plainDoc;
  }
  const cleanSid = String(schoolId || plainDoc.schoolId || "").trim();
  if (!cleanSid) return plainDoc;

  const cryptoKey = await ensureSchoolEncryptionKey(cleanSid);
  if (!cryptoKey) return plainDoc;

  const cleanPlain: Record<string, any> = {};
  const preservedMeta: Record<string, any> = {};
  for (const [k, v] of Object.entries(plainDoc)) {
    if (v === undefined) continue;
    if (k === "__enc" || k === "v" || k === "iv" || k === "ct" || k === "__wrap") continue;
    cleanPlain[k] = v;
    if (PRESERVED_INDEX_FIELDS.has(k)) {
      preservedMeta[k] = v;
    }
  }
  if (!preservedMeta.schoolId) {
    preservedMeta.schoolId = cleanSid;
  }

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(cleanPlain));
  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    cryptoKey,
    encoded as BufferSource
  );

  return {
    __enc: 1,
    v: "aes-gcm-v1",
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(cipherBuf)),
    ...preservedMeta,
  };
}

export async function decryptSchoolDoc<T = any>(
  schoolId: string,
  record: T,
  keyOverride?: CryptoKey | null
): Promise<T> {
  if (!isEncryptedEnvelope(record)) {
    return record;
  }
  const cleanSid = String(schoolId || record.schoolId || "").trim();
  if (!cleanSid) return record;

  const cryptoKey = keyOverride || (await ensureSchoolEncryptionKey(cleanSid));
  if (!cryptoKey) return record;

  try {
    const iv = fromBase64(record.iv);
    const ct = fromBase64(record.ct);
    const plainBuf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      cryptoKey,
      ct as BufferSource
    );
    const parsed = JSON.parse(new TextDecoder().decode(plainBuf));
    if (!parsed || typeof parsed !== "object") return record;
    if (record.__wrap === 1 && Object.prototype.hasOwnProperty.call(parsed, "__payload")) {
      return parsed.__payload as T;
    }
    const { __enc: _e, v: _v, iv: _iv, ct: _ct, __wrap: _w, ...outerMeta } = record as Record<string, any>;
    return {
      ...parsed,
      ...outerMeta,
    } as T;
  } catch {
    return record;
  }
}

export async function decryptSchoolDocsBatch(
  schoolId: string,
  rows: Array<{ id: string; data: any }>
): Promise<Array<{ id: string; data: any }>> {
  if (!Array.isArray(rows) || rows.length === 0) return rows;
  const hasEncrypted = rows.some((r) => isEncryptedEnvelope(r?.data));
  if (!hasEncrypted) return rows;

  const key = await ensureSchoolEncryptionKey(schoolId);
  if (!key) return rows;

  return Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      data: isEncryptedEnvelope(r.data) ? await decryptSchoolDoc(schoolId, r.data, key) : r.data,
    }))
  );
}

export async function decryptSchoolCollectionMapClient(
  schoolId: string,
  rawMap: Record<string, any> | null | undefined
): Promise<Record<string, any> | null | undefined> {
  if (!rawMap || typeof rawMap !== "object" || Array.isArray(rawMap)) return rawMap;
  const entries = Object.entries(rawMap);
  if (entries.length === 0) return rawMap;

  const key = await ensureSchoolEncryptionKey(schoolId);
  if (!key) return rawMap;

  const out: Record<string, any> = {};
  await Promise.all(
    entries.map(async ([k, val]) => {
      if (isEncryptedEnvelope(val)) {
        out[k] = await decryptSchoolDoc(schoolId, val, key);
      } else if (val && typeof val === "object" && !Array.isArray(val)) {
        // Handle 2-level nested buckets such as absentee_call_logs/{date}/{id}
        const subEntries = Object.entries(val);
        const hasNestedEnv = subEntries.some(([, subV]) => isEncryptedEnvelope(subV));
        if (hasNestedEnv) {
          const nestedOut: Record<string, any> = {};
          await Promise.all(
            subEntries.map(async ([sk, sv]) => {
              nestedOut[sk] = isEncryptedEnvelope(sv) ? await decryptSchoolDoc(schoolId, sv, key) : sv;
            })
          );
          out[k] = nestedOut;
        } else {
          out[k] = val;
        }
      } else {
        out[k] = val;
      }
    })
  );
  return out;
}

export async function encryptIdbValueIfNeeded(storageKey: string, value: any): Promise<any> {
  const schoolId = extractSchoolIdFromStorageKey(storageKey);
  if (!schoolId || value === undefined || value === null) return value;
  if (isEncryptedEnvelope(value)) return value;

  const cryptoKey = await ensureSchoolEncryptionKey(schoolId);
  if (!cryptoKey) return value;

  try {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(JSON.stringify({ __payload: value }));
    const cipherBuf = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      cryptoKey,
      encoded as BufferSource
    );
    return {
      __enc: 1,
      v: "aes-gcm-v1",
      __wrap: 1,
      schoolId,
      iv: toBase64(iv),
      ct: toBase64(new Uint8Array(cipherBuf)),
    } satisfies EncryptedSchoolEnvelope;
  } catch {
    return value;
  }
}

export async function decryptIdbValueIfNeeded(
  storageKey: string,
  storedValue: any
): Promise<{ decrypted: boolean; value: any }> {
  if (!isEncryptedEnvelope(storedValue)) {
    return { decrypted: true, value: storedValue };
  }
  const schoolId = String(storedValue.schoolId || extractSchoolIdFromStorageKey(storageKey) || "").trim();
  if (!schoolId) return { decrypted: false, value: storedValue };

  const cryptoKey = await ensureSchoolEncryptionKey(schoolId);
  if (!cryptoKey) return { decrypted: false, value: storedValue };

  try {
    const iv = fromBase64(storedValue.iv);
    const ct = fromBase64(storedValue.ct);
    const plainBuf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      cryptoKey,
      ct as BufferSource
    );
    const parsed = JSON.parse(new TextDecoder().decode(plainBuf));
    if (storedValue.__wrap === 1 && parsed && typeof parsed === "object" && "__payload" in parsed) {
      return { decrypted: true, value: parsed.__payload };
    }
    return { decrypted: true, value: parsed };
  } catch {
    return { decrypted: false, value: storedValue };
  }
}

async function derivePasswordAesKey(
  password: string,
  salt: Uint8Array,
  iterations = 120_000,
  usage: KeyUsage[] = ["encrypt", "decrypt"]
): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password) as BufferSource,
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    usage
  );
}

export async function encryptBackupStringWithPassword(
  plainText: string,
  password: string
): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 120_000;
  const key = await derivePasswordAesKey(password, salt, iterations, ["encrypt"]);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    new TextEncoder().encode(plainText) as BufferSource
  );
  return JSON.stringify({
    v: 2,
    kdf: "PBKDF2-SHA256",
    iter: iterations,
    alg: "AES-256-GCM",
    salt: toBase64(salt),
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(cipherBuf)),
  });
}

export async function decryptBackupStringWithPassword(
  rawPayload: string,
  password: string
): Promise<string> {
  const trimmed = String(rawPayload || "").trim();
  if (trimmed.startsWith("{")) {
    try {
      const env = JSON.parse(trimmed);
      if (env?.v === 2 && env?.alg === "AES-256-GCM" && env.salt && env.iv && env.ct) {
        const salt = fromBase64(env.salt);
        const iv = fromBase64(env.iv);
        const ct = fromBase64(env.ct);
        const iterations = Number(env.iter) || 120_000;
        const key = await derivePasswordAesKey(password, salt, iterations, ["decrypt"]);
        const plainBuf = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: iv as BufferSource },
          key,
          ct as BufferSource
        );
        return new TextDecoder().decode(plainBuf);
      }
    } catch {
      throw new Error("गलत डिक्रिप्शन पासवर्ड या करप्ट बैकअप फ़ाइल!");
    }
  }

  // Legacy XOR backup compatibility
  const xorString = decodeURIComponent(atob(trimmed));
  let decrypted = "";
  for (let i = 0; i < xorString.length; i++) {
    decrypted += String.fromCharCode(xorString.charCodeAt(i) ^ password.charCodeAt(i % password.length));
  }
  return decrypted;
}
