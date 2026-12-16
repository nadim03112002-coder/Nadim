import crypto from "crypto";
import {
  authenticateRequest,
  isAuthorizedSchoolMember,
  rtdbAdminFetch,
  rtdbAdminPut,
} from "./_firebaseAdminAuth.js";
import {
  getServerSecretDoc,
  isSupabaseServiceRoleConfigured,
  upsertServerSecretDoc,
} from "./_supabaseServer.js";

const EPHEMERAL_MASTER_SECRET = crypto.randomBytes(32).toString("hex");
let cachedDbMasterSecret = "";
let masterInitPromise: Promise<string> | null = null;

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
  [metaKey: string]: any;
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

function getEnvMasterSecret(): string {
  return (
    String(process.env.DATA_ENCRYPTION_MASTER_KEY || "").trim() ||
    String(process.env.SESSION_SECRET || "").trim() ||
    String(process.env.OTP_SECRET || "").trim() ||
    String(process.env.QR_TOKEN_SECRET || "").trim() ||
    String(process.env.FIREBASE_PRIVATE_KEY || "").trim() ||
    String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim()
  );
}

export async function resolveDataMasterSecret(): Promise<string> {
  const envSecret = getEnvMasterSecret();
  if (envSecret) return envSecret;
  if (cachedDbMasterSecret) return cachedDbMasterSecret;
  if (masterInitPromise) return masterInitPromise;

  masterInitPromise = (async () => {
    try {
      const fromSb = isSupabaseServiceRoleConfigured()
        ? await getServerSecretDoc<{ secret?: string }>("system_config/data_encryption_master").catch(() => null)
        : null;
      if (fromSb?.secret && String(fromSb.secret).trim()) {
        cachedDbMasterSecret = String(fromSb.secret).trim();
        return cachedDbMasterSecret;
      }

      const fromRtdb = await rtdbAdminFetch<{ secret?: string }>("system_config/data_encryption_master").catch(
        () => null
      );
      if (fromRtdb?.secret && String(fromRtdb.secret).trim()) {
        cachedDbMasterSecret = String(fromRtdb.secret).trim();
        if (isSupabaseServiceRoleConfigured()) {
          void upsertServerSecretDoc("system_config/data_encryption_master", {
            secret: cachedDbMasterSecret,
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
        }
        return cachedDbMasterSecret;
      }

      const generated = crypto.randomBytes(32).toString("hex");
      const docPayload = { secret: generated, createdAt: new Date().toISOString() };
      const [sbOk, rtdbOk] = await Promise.all([
        isSupabaseServiceRoleConfigured()
          ? upsertServerSecretDoc("system_config/data_encryption_master", docPayload).catch(() => false)
          : Promise.resolve(false),
        rtdbAdminPut("system_config/data_encryption_master", docPayload).catch(() => false),
      ]);
      if (sbOk || rtdbOk) {
        cachedDbMasterSecret = generated;
        return cachedDbMasterSecret;
      }
    } catch {}
    return EPHEMERAL_MASTER_SECRET;
  })().finally(() => {
    masterInitPromise = null;
  });

  return masterInitPromise;
}

export async function deriveSchoolAesKey(schoolId: string): Promise<Buffer> {
  const cleanSid = String(schoolId || "").trim() || "default";
  const master = await resolveDataMasterSecret();
  return crypto.createHmac("sha256", master).update(`nsta-school-aes256gcm-v1:${cleanSid}`).digest();
}

export async function encryptSchoolRecordServer<T extends Record<string, any>>(
  schoolId: string,
  plainRecord: T
): Promise<EncryptedSchoolEnvelope | T> {
  if (!plainRecord || typeof plainRecord !== "object" || Array.isArray(plainRecord)) {
    return plainRecord;
  }
  const cleanSid = String(schoolId || plainRecord.schoolId || "").trim();
  if (!cleanSid) return plainRecord;

  const key = await deriveSchoolAesKey(cleanSid);
  const iv = crypto.randomBytes(12);

  // Strip any stale envelope markers before encrypting inner JSON
  const cleanPlain: Record<string, any> = {};
  const preservedMeta: Record<string, any> = {};
  for (const [k, v] of Object.entries(plainRecord)) {
    if (v === undefined) continue;
    if (k === "__enc" || k === "v" || k === "iv" || k === "ct") continue;
    cleanPlain[k] = v;
    if (PRESERVED_INDEX_FIELDS.has(k)) {
      preservedMeta[k] = v;
    }
  }
  if (!preservedMeta.schoolId) {
    preservedMeta.schoolId = cleanSid;
  }

  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(cleanPlain), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  // WebCrypto AES-GCM compatible layout: [ciphertext || 16-byte authTag]
  const combinedCt = Buffer.concat([encrypted, tag]);

  return {
    __enc: 1,
    v: "aes-gcm-v1",
    iv: iv.toString("base64"),
    ct: combinedCt.toString("base64"),
    ...preservedMeta,
  };
}

export async function decryptSchoolRecordServer<T = any>(
  schoolId: string,
  record: T
): Promise<T> {
  if (!isEncryptedEnvelope(record)) {
    return record;
  }
  const cleanSid = String(schoolId || record.schoolId || "").trim();
  if (!cleanSid) return record;

  try {
    const key = await deriveSchoolAesKey(cleanSid);
    const iv = Buffer.from(record.iv, "base64");
    const rawCt = Buffer.from(record.ct, "base64");
    if (iv.length !== 12 || rawCt.length <= 16) {
      return record;
    }
    const ciphertext = rawCt.subarray(0, rawCt.length - 16);
    const authTag = rawCt.subarray(rawCt.length - 16);

    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    const decryptedJson = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    const inner = JSON.parse(decryptedJson);
    if (!inner || typeof inner !== "object") return record;

    const { __enc: _e, v: _v, iv: _iv, ct: _ct, ...outerMeta } = record as Record<string, any>;
    return {
      ...inner,
      ...outerMeta,
    } as T;
  } catch {
    return record;
  }
}

export async function decryptSchoolCollectionMapServer<T = any>(
  schoolId: string,
  mapObj: Record<string, T> | null | undefined
): Promise<Record<string, T>> {
  if (!mapObj || typeof mapObj !== "object") return {};
  const entries = Object.entries(mapObj);
  if (entries.length === 0) return {};
  const hasAnyEncrypted = entries.some(([, v]) => isEncryptedEnvelope(v));
  if (!hasAnyEncrypted) return mapObj;

  const decryptedPairs = await Promise.all(
    entries.map(async ([k, v]) => [k, await decryptSchoolRecordServer(schoolId, v)] as const)
  );
  return Object.fromEntries(decryptedPairs) as Record<string, T>;
}

export async function handleGetSchoolCryptoKey(req: any, res: any): Promise<any> {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");

  const caller = await authenticateRequest(req);
  if (!caller || caller.isAnonymous) {
    return res.status(401).json({ ok: false, error: "Authentication required for school encryption key" });
  }

  const singleSid = String(req?.query?.schoolId || req?.body?.schoolId || "").trim();
  const multiRaw = String(req?.query?.schoolIds || "").trim();
  const bodyIds = Array.isArray(req?.body?.schoolIds)
    ? req.body.schoolIds.map((x: any) => String(x || "").trim())
    : [];

  const requestedIds = Array.from(
    new Set<string>([
      ...(singleSid ? [singleSid] : []),
      ...(multiRaw ? multiRaw.split(",").map((s) => s.trim()) : []),
      ...bodyIds,
    ].filter(Boolean))
  ).slice(0, 20);

  if (requestedIds.length === 0) {
    return res.status(400).json({ ok: false, error: "schoolId is required" });
  }

  const SAFE_SCHOOL_RE = /^[A-Za-z0-9_.-]{1,120}$/;
  for (const sid of requestedIds) {
    if (!SAFE_SCHOOL_RE.test(sid)) {
      return res.status(400).json({ ok: false, error: "Invalid schoolId format" });
    }
  }

  const keys: Record<string, string> = {};
  for (const sid of requestedIds) {
    const allowed = await isAuthorizedSchoolMember(caller, sid);
    if (!allowed) {
      return res.status(403).json({
        ok: false,
        error: "Not authorized to access encryption key for requested school",
      });
    }
    const keyBuf = await deriveSchoolAesKey(sid);
    keys[sid] = keyBuf.toString("base64");
  }

  if (requestedIds.length === 1) {
    const sid = requestedIds[0];
    return res.status(200).json({
      ok: true,
      schoolId: sid,
      keyB64: keys[sid],
      keys,
      alg: "AES-256-GCM",
      v: "aes-gcm-v1",
    });
  }

  return res.status(200).json({
    ok: true,
    keys,
    alg: "AES-256-GCM",
    v: "aes-gcm-v1",
  });
}
