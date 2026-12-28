import fs from "fs";
import os from "os";
import path from "path";

const DEFAULT_SUPABASE_URL = "https://mcdwtjpiekqpusnfjnco.supabase.co";
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_n5m3wcMptKipbj1uOI4jSg_YmhdwnXB";

function getServerSupabaseConfig(): { url: string; apiKey: string; isServiceRole: boolean } {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL
  )
    .trim()
    .replace(/\/+$/, "");

  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_PUBLISHABLE_KEY
  ).trim();

  return {
    url,
    apiKey: serviceRoleKey || anonKey,
    isServiceRole: Boolean(serviceRoleKey),
  };
}

function normalizeServerDocPath(rawPath: string, explicitSchoolId?: string) {
  const parts = String(rawPath || "")
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean);
  const path = parts.join("/");
  const docId = parts.length > 0 ? parts[parts.length - 1] : "";
  const collectionPath = parts.length > 1 ? parts.slice(0, -1).join("/") : "_root";
  let schoolId = explicitSchoolId ? String(explicitSchoolId).trim() : "";
  if (!schoolId && parts[0] === "schools" && parts.length >= 2) {
    schoolId = parts[1];
  }
  return { path, collectionPath, docId, schoolId };
}

async function sbRestFetch(
  endpointPath: string,
  init: RequestInit = {},
  timeoutMs = 4500
): Promise<Response | null> {
  const { url, apiKey } = getServerSupabaseConfig();
  if (!url || !apiKey) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(`${url}/rest/v1/${endpointPath}`, {
      ...init,
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        ...(init.headers || {}),
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res;
  } catch {
    return null;
  }
}

export function isSupabaseServiceRoleConfigured(): boolean {
  return getServerSupabaseConfig().isServiceRole;
}

export async function getServerSecretDoc<T = any>(
  secretKey: string,
  timeoutMs = 4500
): Promise<T | null> {
  const { isServiceRole } = getServerSupabaseConfig();
  if (!isServiceRole) return null;
  const cleanKey = String(secretKey || "").trim();
  if (!cleanKey) return null;
  const res = await sbRestFetch(
    `server_secrets?key=eq.${encodeURIComponent(cleanKey)}&select=data&limit=1`,
    { method: "GET" },
    timeoutMs
  );
  if (!res?.ok) return null;
  const rows = (await res.json().catch(() => null)) as any[];
  return Array.isArray(rows) && rows[0]?.data !== undefined ? (rows[0].data as T) : null;
}

export async function upsertServerSecretDoc(
  secretKey: string,
  payload: Record<string, any>,
  timeoutMs = 4500
): Promise<boolean> {
  const { isServiceRole } = getServerSupabaseConfig();
  if (!isServiceRole) return false;
  const cleanKey = String(secretKey || "").trim();
  if (!cleanKey) return false;
  const res = await sbRestFetch(
    "server_secrets?on_conflict=key",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        key: cleanKey,
        data: payload || {},
        updated_at: new Date().toISOString(),
      }),
    },
    timeoutMs
  );
  return Boolean(res?.ok);
}

export async function patchServerSecretDoc(
  secretKey: string,
  patch: Record<string, any>
): Promise<boolean> {
  const existing = (await getServerSecretDoc<Record<string, any>>(secretKey)) || {};
  return upsertServerSecretDoc(secretKey, { ...existing, ...patch });
}

export async function supabaseServerKeepalive(): Promise<{ ok: boolean; status: number; usingServiceRole: boolean }> {
  const { isServiceRole } = getServerSupabaseConfig();
  const res = await sbRestFetch("kv_documents?select=path&limit=1", { method: "GET" });
  return { ok: Boolean(res?.ok), status: res?.status || 500, usingServiceRole: isServiceRole };
}

function getRecordFreshnessMs(rec: any, rowUpdatedAt?: string): number {
  const candidates = [
    rec?.passwordUpdatedAt,
    rec?.otpResetVerifiedAt,
    rec?.updatedAt,
    rec?.recoveryUpdatedAt,
    rowUpdatedAt,
    rec?.createdAt,
  ];
  let best = 0;
  for (const val of candidates) {
    if (!val) continue;
    const ms = Date.parse(String(val));
    if (Number.isFinite(ms) && ms > best) best = ms;
  }
  return best;
}

export async function findAllSupabaseUsersByEmailServer<T = Record<string, any>>(
  email: string,
  timeoutMs = 4500
): Promise<T[]> {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail) return [];
  const res = await sbRestFetch(
    `users?email=eq.${encodeURIComponent(cleanEmail)}&select=id,email,school_id,role,data,updated_at&order=updated_at.desc&limit=20`,
    { method: "GET" },
    timeoutMs
  );
  if (!res?.ok) return [];
  const rows = (await res.json().catch(() => null)) as any[];
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((row) => {
      if (!row?.data) return false;
      const docEmail = String(row.data?.email || row.email || "").trim().toLowerCase();
      return !docEmail || docEmail === cleanEmail;
    })
    .sort((a, b) => getRecordFreshnessMs(b.data, b.updated_at) - getRecordFreshnessMs(a.data, a.updated_at))
    .map((row) => ({ ...(row.data || {}), id: row.data?.id || row.id } as T));
}

export async function findSupabaseUserByEmailServer<T = Record<string, any>>(
  email: string,
  timeoutMs = 4500,
  options?: { includeRecovery?: boolean }
): Promise<T | null> {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail) return null;
  const primaryMatches = await findAllSupabaseUsersByEmailServer<T>(cleanEmail, timeoutMs);
  if (primaryMatches.length > 0) {
    return primaryMatches[0];
  }
  if (options?.includeRecovery) {
    const recRes = await sbRestFetch(
      `users?data->>recoveryEmail=eq.${encodeURIComponent(cleanEmail)}&select=id,email,school_id,role,data,updated_at&order=updated_at.desc&limit=5`,
      { method: "GET" },
      timeoutMs
    );
    if (recRes?.ok) {
      const rows = (await recRes.json().catch(() => null)) as any[];
      if (Array.isArray(rows) && rows[0]?.data) {
        return rows[0].data as T;
      }
    }
  }
  return null;
}

export async function upsertSupabaseUserServer(
  user: Record<string, any>,
  timeoutMs = 4500
): Promise<boolean> {
  const id = String(user?.id || user?.uid || "").trim();
  if (!id) return false;
  const res = await sbRestFetch(
    "users?on_conflict=id",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        id,
        email: String(user?.email || "").trim().toLowerCase(),
        mobile: String(user?.mobile || user?.phone || "").trim(),
        school_id: String(user?.schoolId || "").trim(),
        role: String(user?.role || "STUDENT").trim().toUpperCase(),
        data: user,
        updated_at: new Date().toISOString(),
      }),
    },
    timeoutMs
  );
  return Boolean(res?.ok);
}

// ── FCM TOKENS ───────────────────────────────────────────────────────────────

export async function fetchFcmTokensFromSupabase(): Promise<Record<string, any> | null> {
  const res = await sbRestFetch(
    "fcm_tokens?select=token_key,user_id,student_id,school_id,class_id,class_name,role,platform,token,device_id,updated_at&limit=5000",
    { method: "GET" }
  );
  if (!res?.ok) return null;
  const rows = (await res.json().catch(() => null)) as any[];
  if (!Array.isArray(rows)) return null;

  const map: Record<string, any> = {};
  for (const r of rows) {
    if (!r?.token_key || !r?.token) continue;
    map[String(r.token_key)] = {
      token: String(r.token),
      userId: r.user_id || "",
      studentId: r.student_id || "",
      schoolId: r.school_id || "",
      classId: r.class_id || "",
      className: r.class_name || "",
      role: r.role || "",
      platform: r.platform || "pwa",
      deviceId: r.device_id || "",
      updatedAt: r.updated_at || "",
    };
  }
  return map;
}

export async function upsertFcmTokenInSupabase(record: {
  tokenKey: string;
  userId?: string;
  studentId?: string;
  schoolId?: string;
  classId?: string;
  className?: string;
  role?: string;
  platform?: string;
  token: string;
  deviceId?: string;
}): Promise<boolean> {
  if (!record.tokenKey || !record.token) return false;
  const res = await sbRestFetch("fcm_tokens?on_conflict=token_key", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({
      token_key: String(record.tokenKey),
      user_id: String(record.userId || ""),
      student_id: String(record.studentId || ""),
      school_id: String(record.schoolId || ""),
      class_id: String(record.classId || ""),
      class_name: String(record.className || ""),
      role: String(record.role || ""),
      platform: String(record.platform || "pwa"),
      token: String(record.token),
      device_id: String(record.deviceId || ""),
      updated_at: new Date().toISOString(),
    }),
  });
  return Boolean(res?.ok);
}

export async function deleteFcmTokenFromSupabase(tokenKey: string): Promise<void> {
  if (!tokenKey) return;
  await sbRestFetch(`fcm_tokens?token_key=eq.${encodeURIComponent(tokenKey)}`, { method: "DELETE" });
}

// ── SCHOOLS TABLE ────────────────────────────────────────────────────────────

export async function fetchAllSchoolsFromSupabase(): Promise<any[] | null> {
  const res = await sbRestFetch("schools?select=id,code,name,data&limit=1000", { method: "GET" });
  if (!res?.ok) return null;
  const rows = (await res.json().catch(() => null)) as any[];
  if (!Array.isArray(rows)) return null;
  return rows.map((r) => ({ ...(r?.data || {}), id: r?.data?.id || r?.id }));
}

export async function getSchoolFromSupabase(schoolId: string): Promise<any | null> {
  if (!schoolId) return null;
  const cleanId = String(schoolId).trim();
  const res = await sbRestFetch(
    `schools?id=eq.${encodeURIComponent(cleanId)}&select=id,code,name,data&limit=1`,
    { method: "GET" }
  );
  if (!res?.ok) return null;
  const rows = (await res.json().catch(() => null)) as any[];
  if (!Array.isArray(rows) || !rows[0]) return null;
  return { ...(rows[0].data || {}), id: rows[0]?.data?.id || rows[0].id || cleanId };
}

export async function upsertSchoolInSupabase(schoolId: string, data: Record<string, any>): Promise<boolean> {
  if (!schoolId) return false;
  const cleanId = String(schoolId).trim();
  const res = await sbRestFetch("schools?on_conflict=id", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({
      id: cleanId,
      code: String(data?.code || "").trim(),
      name: String(data?.name || "").trim(),
      data: { ...data, id: cleanId },
      updated_at: new Date().toISOString(),
    }),
  });
  return Boolean(res?.ok);
}

export async function patchSchoolInSupabase(schoolId: string, patch: Record<string, any>): Promise<boolean> {
  if (!schoolId) return false;
  const cleanId = String(schoolId).trim();
  const existing = (await getSchoolFromSupabase(cleanId)) || {};
  return upsertSchoolInSupabase(cleanId, { ...existing, ...patch, id: cleanId });
}

// ── WEBPUSH SUBSCRIPTIONS & DUES ─────────────────────────────────────────────

export async function fetchWebpushSubsFromSupabase(): Promise<Record<string, any> | null> {
  const res = await sbRestFetch("webpush_subs?select=id,data&limit=5000", { method: "GET" });
  if (!res?.ok) return null;
  const rows = (await res.json().catch(() => null)) as any[];
  if (!Array.isArray(rows)) return null;
  const map: Record<string, any> = {};
  for (const r of rows) {
    if (r?.id && r?.data) {
      map[String(r.id)] = { ...r.data, id: String(r.id) };
    }
  }
  return map;
}

export async function getWebpushSubFromSupabase(subId: string): Promise<any | null> {
  if (!subId) return null;
  const res = await sbRestFetch(`webpush_subs?id=eq.${encodeURIComponent(subId)}&select=data&limit=1`, {
    method: "GET",
  });
  if (!res?.ok) return null;
  const rows = (await res.json().catch(() => null)) as any[];
  return Array.isArray(rows) && rows[0]?.data ? rows[0].data : null;
}

export async function upsertWebpushSubInSupabase(record: any): Promise<boolean> {
  if (!record?.id) return false;
  const res = await sbRestFetch("webpush_subs?on_conflict=id", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({
      id: String(record.id),
      user_id: String(record.userId || ""),
      school_id: String(record.schoolId || ""),
      data: record,
      updated_at: new Date().toISOString(),
    }),
  });
  return Boolean(res?.ok);
}

export async function deleteWebpushSubFromSupabase(subId: string): Promise<void> {
  if (!subId) return;
  await sbRestFetch(`webpush_subs?id=eq.${encodeURIComponent(subId)}`, { method: "DELETE" });
}

export async function fetchWebpushDuesFromSupabase(): Promise<Record<string, any> | null> {
  const res = await sbRestFetch("webpush_dues?select=due_key,data&limit=10000", { method: "GET" });
  if (!res?.ok) return null;
  const rows = (await res.json().catch(() => null)) as any[];
  if (!Array.isArray(rows)) return null;
  const map: Record<string, any> = {};
  for (const r of rows) {
    if (r?.due_key && r?.data) {
      map[String(r.due_key)] = r.data;
    }
  }
  return map;
}

export async function upsertWebpushDueInSupabase(dueKey: string, payload: any): Promise<boolean> {
  if (!dueKey || !payload) return false;
  const res = await sbRestFetch("webpush_dues?on_conflict=due_key", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({
      due_key: String(dueKey),
      student_id: String(payload.studentId || ""),
      school_id: String(payload.schoolId || ""),
      data: payload,
      updated_at: new Date().toISOString(),
    }),
  });
  return Boolean(res?.ok);
}

// ── KV_DOCUMENTS SERVER ADAPTER ──────────────────────────────────────────────

export async function getKvDocFromSupabase<T = any>(
  docPath: string,
  timeoutMs = 4500
): Promise<T | null> {
  const { path } = normalizeServerDocPath(docPath);
  if (!path) return null;
  const res = await sbRestFetch(
    `kv_documents?path=eq.${encodeURIComponent(path)}&select=data&limit=1`,
    { method: "GET" },
    timeoutMs
  );
  if (!res?.ok) return null;
  const rows = (await res.json().catch(() => null)) as any[];
  return Array.isArray(rows) && rows[0]?.data !== undefined ? (rows[0].data as T) : null;
}

export async function upsertKvDocInSupabase(
  docPath: string,
  payload: Record<string, any>,
  explicitSchoolId?: string,
  timeoutMs = 4500
): Promise<boolean> {
  const meta = normalizeServerDocPath(docPath, explicitSchoolId);
  if (!meta.path || !meta.docId) return false;
  const res = await sbRestFetch(
    "kv_documents?on_conflict=path",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        path: meta.path,
        collection_path: meta.collectionPath,
        doc_id: meta.docId,
        school_id: String(payload?.schoolId || meta.schoolId || ""),
        data: payload || {},
        updated_at: new Date().toISOString(),
      }),
    },
    timeoutMs
  );
  return Boolean(res?.ok);
}

export async function patchKvDocInSupabase(
  docPath: string,
  patch: Record<string, any>,
  explicitSchoolId?: string
): Promise<boolean> {
  const existing = (await getKvDocFromSupabase<Record<string, any>>(docPath)) || {};
  return upsertKvDocInSupabase(docPath, { ...existing, ...patch }, explicitSchoolId);
}

export async function queryKvCollectionFromSupabase<T = Record<string, any>>(
  collectionPath: string,
  options?: { schoolId?: string; limit?: number },
  timeoutMs = 5000
): Promise<Array<{ id: string; data: T }> | null> {
  const cleanCol = String(collectionPath || "")
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean)
    .join("/");
  if (!cleanCol) return [];
  const lim = options?.limit && options.limit > 0 ? Math.min(options.limit, 5000) : 2000;
  const schoolFilter = options?.schoolId ? `&school_id=eq.${encodeURIComponent(String(options.schoolId).trim())}` : "";
  const res = await sbRestFetch(
    `kv_documents?collection_path=eq.${encodeURIComponent(cleanCol)}${schoolFilter}&select=doc_id,data&order=updated_at.desc&limit=${lim}`,
    { method: "GET" },
    timeoutMs
  );
  if (!res?.ok) return null;
  const rows = (await res.json().catch(() => null)) as any[];
  if (!Array.isArray(rows)) return null;
  return rows.map((row) => ({
    id: String(row?.doc_id || row?.data?.id || "").trim(),
    data: (row?.data || {}) as T,
  }));
}

export async function deleteKvDocFromSupabase(
  docPath: string,
  timeoutMs = 4500
): Promise<boolean> {
  const { path } = normalizeServerDocPath(docPath);
  if (!path) return false;
  const res = await sbRestFetch(
    `kv_documents?path=eq.${encodeURIComponent(path)}`,
    { method: "DELETE" },
    timeoutMs
  );
  return Boolean(res?.ok);
}

export async function deleteKvCollectionFromSupabase(
  collectionPath: string,
  timeoutMs = 8000
): Promise<boolean> {
  const cleanCol = String(collectionPath || "").trim();
  if (!cleanCol) return false;
  const res = await sbRestFetch(
    `kv_documents?collection_path=eq.${encodeURIComponent(cleanCol)}`,
    { method: "DELETE" },
    timeoutMs
  );
  return Boolean(res?.ok);
}

const TG_STAGE_ID_RE = /^tgs_[A-Za-z0-9_-]{6,64}$/;
const TG_STAGE_MAX_CHUNKS = 64;

function getLocalStageDir(uploadId: string): string {
  return path.join(os.tmpdir(), "nst_tg_stage", uploadId);
}

export function isValidTelegramStageId(uploadId?: string | null): boolean {
  return Boolean(uploadId && TG_STAGE_ID_RE.test(String(uploadId).trim()));
}

export async function saveTelegramStagingChunk(opts: {
  uploadId: string;
  chunkIndex: number;
  buffer: Buffer;
}): Promise<boolean> {
  if (!isValidTelegramStageId(opts.uploadId)) return false;
  if (!Number.isInteger(opts.chunkIndex) || opts.chunkIndex < 0 || opts.chunkIndex >= TG_STAGE_MAX_CHUNKS) return false;
  if (!opts.buffer || opts.buffer.length === 0) return false;

  let localSaved = false;
  try {
    const dir = getLocalStageDir(opts.uploadId);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `chunk_${opts.chunkIndex}.bin`), opts.buffer);
    localSaved = true;
  } catch {}

  const payload = {
    index: opts.chunkIndex,
    size: opts.buffer.length,
    data: opts.buffer.toString("base64"),
    createdAt: new Date().toISOString(),
  };

  let sbSaved = await upsertKvDocInSupabase(
    `tg_stage/${opts.uploadId}/chunk_${opts.chunkIndex}`,
    payload,
    "_tg_stage",
    15000
  );
  if (!sbSaved) {
    await new Promise((r) => setTimeout(r, 350));
    sbSaved = await upsertKvDocInSupabase(
      `tg_stage/${opts.uploadId}/chunk_${opts.chunkIndex}`,
      payload,
      "_tg_stage",
      15000
    );
  }

  // On non-Vercel persistent Node servers (Cloud Run / AI Studio / local), /tmp binary staging is authoritative & instant.
  if (process.env.VERCEL !== "1" && localSaved) {
    return true;
  }
  return sbSaved;
}

export async function readTelegramStagingChunks(opts: {
  uploadId: string;
  chunkCount: number;
  maxBytes: number;
}): Promise<{ ok: true; buffer: Buffer } | { ok: false; status: number; error: string }> {
  if (!isValidTelegramStageId(opts.uploadId)) {
    return { ok: false, status: 400, error: "Invalid staging uploadId" };
  }
  const count = Number(opts.chunkCount);
  if (!Number.isInteger(count) || count < 1 || count > TG_STAGE_MAX_CHUNKS) {
    return { ok: false, status: 400, error: "Invalid chunkCount" };
  }

  const buffers: Buffer[] = new Array(count);
  let totalBytes = 0;
  const stageDir = getLocalStageDir(opts.uploadId);

  for (let i = 0; i < count; i += 2) {
    const batch = Array.from({ length: Math.min(2, count - i) }, (_, offset) => i + offset);
    const docs = await Promise.all(
      batch.map(async (idx) => {
        try {
          const localFile = path.join(stageDir, `chunk_${idx}.bin`);
          if (fs.existsSync(localFile)) {
            return fs.readFileSync(localFile);
          }
        } catch {}

        let doc = await getKvDocFromSupabase<{ data?: string }>(
          `tg_stage/${opts.uploadId}/chunk_${idx}`,
          12000
        );
        if (!doc?.data) {
          await new Promise((r) => setTimeout(r, 300));
          doc = await getKvDocFromSupabase<{ data?: string }>(
            `tg_stage/${opts.uploadId}/chunk_${idx}`,
            12000
          );
        }
        return doc?.data ? Buffer.from(doc.data, "base64") : null;
      })
    );
    for (let j = 0; j < batch.length; j++) {
      const idx = batch[j];
      const buf = docs[j];
      if (!buf) {
        return { ok: false, status: 404, error: `Missing staging chunk ${idx}` };
      }
      totalBytes += buf.length;
      if (totalBytes > opts.maxBytes) {
        return { ok: false, status: 413, error: "File 19.5MB limit se badi hai." };
      }
      buffers[idx] = buf;
    }
  }

  return { ok: true, buffer: Buffer.concat(buffers) };
}

export async function purgeTelegramStaging(uploadId: string): Promise<void> {
  if (!isValidTelegramStageId(uploadId)) return;
  try {
    fs.rmSync(getLocalStageDir(uploadId), { recursive: true, force: true });
  } catch {}
  try {
    await deleteKvCollectionFromSupabase(`tg_stage/${uploadId}`, 8000);
  } catch {}
}

// ── MEDIA VAULT FALLBACK STORE (Handles Telegram 429 FloodWait & >4.5MB uploads) ──

const MEDIA_VAULT_CHUNK_BYTES = 512 * 1024; // 512 KB raw binary per chunk
const MEDIA_VAULT_MAX_SINGLE_SLICE_BYTES = 3 * 1024 * 1024; // 3 MB per response slice (safe under Vercel 4.5MB limit)
const MEDIA_VAULT_ID_RE = /^mv_[A-Za-z0-9_-]{6,80}$/;

export function isValidMediaVaultId(mediaId?: string | null): boolean {
  return Boolean(mediaId && MEDIA_VAULT_ID_RE.test(String(mediaId).trim()));
}

export interface MediaVaultMeta {
  mediaId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  chunkCount: number;
  chunkSize: number;
  encoding: "base64";
  data?: string;
  createdAt: string;
}

export async function saveMediaVaultToSupabase(opts: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  schoolId?: string;
}): Promise<{ ok: true; mediaId: string } | { ok: false; error: string }> {
  const mediaId = `mv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const totalSize = opts.buffer.length;
  const createdAt = new Date().toISOString();
  const cleanSchoolId = String(opts.schoolId || "").trim();
  const scopeSchoolId = cleanSchoolId || "_media";

  if (totalSize <= MEDIA_VAULT_CHUNK_BYTES) {
    const ok = await upsertKvDocInSupabase(
      `media_vault/${mediaId}`,
      {
        mediaId,
        fileName: opts.fileName,
        mimeType: opts.mimeType,
        fileSize: totalSize,
        chunkCount: 1,
        chunkSize: totalSize,
        encoding: "base64",
        data: opts.buffer.toString("base64"),
        createdAt,
        ...(cleanSchoolId ? { schoolId: cleanSchoolId } : {}),
      },
      scopeSchoolId,
      15000
    );
    return ok ? { ok: true, mediaId } : { ok: false, error: "Media vault write failed" };
  }

  const chunkCount = Math.ceil(totalSize / MEDIA_VAULT_CHUNK_BYTES);
  const chunkIndices = Array.from({ length: chunkCount }, (_, i) => i);

  // Upload chunks in small batches of 3 to avoid saturating connections
  for (let i = 0; i < chunkIndices.length; i += 3) {
    const batch = chunkIndices.slice(i, i + 3);
    const results = await Promise.all(
      batch.map(async (idx) => {
        const start = idx * MEDIA_VAULT_CHUNK_BYTES;
        const end = Math.min(totalSize, start + MEDIA_VAULT_CHUNK_BYTES);
        const sliceB64 = opts.buffer.subarray(start, end).toString("base64");
        return upsertKvDocInSupabase(
          `media_vault/${mediaId}/chunk_${idx}`,
          {
            index: idx,
            data: sliceB64,
            ...(cleanSchoolId ? { schoolId: cleanSchoolId } : {}),
          },
          scopeSchoolId,
          15000
        );
      })
    );
    if (results.some((ok) => !ok)) {
      return { ok: false, error: "Media vault chunk upload failed" };
    }
  }

  const metaOk = await upsertKvDocInSupabase(
    `media_vault/${mediaId}`,
    {
      mediaId,
      fileName: opts.fileName,
      mimeType: opts.mimeType,
      fileSize: totalSize,
      chunkCount,
      chunkSize: MEDIA_VAULT_CHUNK_BYTES,
      encoding: "base64",
      createdAt,
      ...(cleanSchoolId ? { schoolId: cleanSchoolId } : {}),
    },
    scopeSchoolId,
    15000
  );

  return metaOk ? { ok: true, mediaId } : { ok: false, error: "Media vault metadata write failed" };
}

export async function readMediaVaultSlice(opts: {
  mediaId: string;
  rangeHeader?: string | null;
  allowFullRead?: boolean;
}): Promise<
  | {
      ok: true;
      buffer: Buffer;
      fileName: string;
      mimeType: string;
      totalSize: number;
      start: number;
      end: number;
      isPartial: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const cleanId = String(opts.mediaId || "").trim();
  if (!isValidMediaVaultId(cleanId)) {
    return { ok: false, status: 400, error: "Invalid mediaId" };
  }

  const meta = await getKvDocFromSupabase<MediaVaultMeta>(`media_vault/${cleanId}`, 12000);
  if (!meta || !Number.isFinite(Number(meta.fileSize))) {
    return { ok: false, status: 404, error: "Media not found in vault" };
  }

  const totalSize = Number(meta.fileSize);
  const fileName = String(meta.fileName || `${cleanId}.bin`);
  const mimeType = String(meta.mimeType || "application/octet-stream");
  const chunkSize = Number(meta.chunkSize || MEDIA_VAULT_CHUNK_BYTES);
  const chunkCount = Math.max(1, Number(meta.chunkCount || 1));

  if (totalSize <= 0) {
    return {
      ok: true,
      buffer: Buffer.alloc(0),
      fileName,
      mimeType,
      totalSize: 0,
      start: 0,
      end: 0,
      isPartial: false,
    };
  }

  let start = 0;
  let end = totalSize - 1;
  let isPartial = false;

  const rawRange = String(opts.rangeHeader || "").trim();
  if (rawRange.startsWith("bytes=")) {
    const spec = rawRange.slice(6).split(",")[0].trim();
    const [rawStart, rawEnd] = spec.split("-");
    if (rawStart === "" && rawEnd) {
      const suffixLen = Number(rawEnd);
      if (Number.isFinite(suffixLen) && suffixLen > 0) {
        start = Math.max(0, totalSize - suffixLen);
        end = totalSize - 1;
        isPartial = true;
      }
    } else {
      const parsedStart = Number(rawStart);
      if (Number.isFinite(parsedStart) && parsedStart >= 0 && parsedStart < totalSize) {
        start = parsedStart;
        const parsedEnd = rawEnd ? Number(rawEnd) : totalSize - 1;
        end = Number.isFinite(parsedEnd) ? Math.min(totalSize - 1, Math.max(start, parsedEnd)) : totalSize - 1;
        isPartial = true;
      } else if (Number.isFinite(parsedStart) && parsedStart >= totalSize) {
        return { ok: false, status: 416, error: "Requested range not satisfiable" };
      }
    }
  }

  // Cap single chunked response slice to 3MB unless full read is explicitly requested (e.g. Express APK download)
  if (!opts.allowFullRead && end - start + 1 > MEDIA_VAULT_MAX_SINGLE_SLICE_BYTES) {
    end = start + MEDIA_VAULT_MAX_SINGLE_SLICE_BYTES - 1;
    isPartial = true;
  }

  if (chunkCount === 1 && typeof meta.data === "string") {
    const fullBuf = Buffer.from(meta.data, "base64");
    const sliced = isPartial ? fullBuf.subarray(start, end + 1) : fullBuf;
    return {
      ok: true,
      buffer: sliced,
      fileName,
      mimeType,
      totalSize: fullBuf.length,
      start,
      end: isPartial ? start + sliced.length - 1 : fullBuf.length - 1,
      isPartial,
    };
  }

  const startChunk = Math.floor(start / chunkSize);
  const endChunk = Math.floor(end / chunkSize);
  const chunkIndexes = Array.from({ length: endChunk - startChunk + 1 }, (_, i) => startChunk + i);
  const chunkDocs = await Promise.all(
    chunkIndexes.map((c) =>
      getKvDocFromSupabase<{ data?: string }>(`media_vault/${cleanId}/chunk_${c}`, 12000)
    )
  );
  const chunkBuffers: Buffer[] = [];
  for (let i = 0; i < chunkDocs.length; i++) {
    const chunkDoc = chunkDocs[i];
    if (!chunkDoc?.data) {
      return { ok: false, status: 404, error: `Missing media chunk ${startChunk + i}` };
    }
    chunkBuffers.push(Buffer.from(chunkDoc.data, "base64"));
  }

  const combined = Buffer.concat(chunkBuffers);
  const localOffset = start - startChunk * chunkSize;
  const length = end - start + 1;
  const sliced = combined.subarray(localOffset, localOffset + length);

  return {
    ok: true,
    buffer: sliced,
    fileName,
    mimeType,
    totalSize,
    start,
    end: start + sliced.length - 1,
    isPartial,
  };
}

export async function uploadWhatsAppTempPdfToSupabase(
  storagePath: string,
  pdfBuffer: Buffer
): Promise<{ ok: boolean; bucket: string; path: string; error?: string }> {
  const bucket = "whatsapp-slips";
  const cleanPath = String(storagePath || "")
    .trim()
    .replace(/^\/+/, "")
    .replace(/\.\./g, "");
  if (!cleanPath || !Buffer.isBuffer(pdfBuffer) || pdfBuffer.length < 1200) {
    return { ok: false, bucket, path: cleanPath, error: "Invalid PDF payload" };
  }
  if (pdfBuffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    return { ok: false, bucket, path: cleanPath, error: "Payload is not a valid PDF" };
  }

  const { url, apiKey } = getServerSupabaseConfig();
  if (!url || !apiKey) {
    return { ok: false, bucket, path: cleanPath, error: "Supabase credentials missing" };
  }

  const tryUpload = async (): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      return await fetch(`${url}/storage/v1/object/${bucket}/${cleanPath}`, {
        method: "POST",
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/pdf",
          "x-upsert": "true",
        },
        body: new Uint8Array(pdfBuffer),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let res = await tryUpload();
    if (!res.ok && res.status === 404) {
      await fetch(`${url}/storage/v1/bucket`, {
        method: "POST",
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id: bucket, name: bucket, public: false }),
      }).catch(() => {});
      res = await tryUpload();
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return { ok: false, bucket, path: cleanPath, error: txt || `HTTP ${res.status}` };
    }
    return { ok: true, bucket, path: cleanPath };
  } catch (err: any) {
    return { ok: false, bucket, path: cleanPath, error: err?.message || "Upload failed" };
  }
}

