import crypto from "crypto";
import {
  fetchAllSchoolsFromSupabase,
  findSupabaseUserByEmailServer,
  getKvDocFromSupabase,
  getSchoolFromSupabase,
  queryKvCollectionFromSupabase,
  upsertKvDocInSupabase,
} from "./_supabaseServer.js";
import { decryptSchoolRecordServer } from "./_schoolCrypto.js";

const FIREBASE_PROJECT_ID = (process.env.FIREBASE_PROJECT_ID || "nst2512-6a2e4").trim();
const RTDB_BASE_URL = (
  process.env.FIREBASE_DATABASE_URL ||
  "https://nst2512-6a2e4-default-rtdb.asia-southeast1.firebasedatabase.app"
)
  .trim()
  .replace(/\/+$/, "");

export const SUPERADMIN_EMAIL = "nadimanwar794@gmail.com";

export interface AuthenticatedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAnonymous: boolean;
  signInProvider: string;
  claims: Record<string, any>;
  role: string;
  schoolId: string;
  studentId: string;
  studentIds?: string[];
  isSuperAdmin: boolean;
  scope?: "portal" | "media_upload";
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache | null = null;
let cachedRtdbAccessToken: { token: string; expiresAt: number } | null = null;

function b64urlDecode(str: string): Buffer {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  return Buffer.from(padded, "base64");
}

function b64urlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function normalizeFirebaseServiceAccount(): { clientEmail: string; privateKey: string } | null {
  const rawEmail = (process.env.FIREBASE_CLIENT_EMAIL || "").trim();
  const rawKey = (process.env.FIREBASE_PRIVATE_KEY || "").trim();
  if (!rawEmail || !rawKey) return null;

  const match = rawEmail.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const clientEmail = match ? match[0] : rawEmail.replace(/^["']+|["',\s]+$/g, "");

  let key = rawKey.replace(/\\n/g, "\n").trim();
  if (key.startsWith("nMI")) {
    key = key.slice(1);
  }
  if (!key.includes("-----BEGIN PRIVATE KEY-----")) {
    key = `-----BEGIN PRIVATE KEY-----\n${key}\n-----END PRIVATE KEY-----`;
  }
  return { clientEmail, privateKey: key };
}

export async function getFirebaseAdminRtdbToken(): Promise<string | null> {
  if (cachedRtdbAccessToken && Date.now() < cachedRtdbAccessToken.expiresAt - 60_000) {
    return cachedRtdbAccessToken.token;
  }

  const sa = normalizeFirebaseServiceAccount();
  if (!sa) return null;

  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = b64urlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claim = b64urlEncode(
      JSON.stringify({
        iss: sa.clientEmail,
        scope:
          "https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/firebase.database",
        aud: "https://oauth2.googleapis.com/token",
        iat: nowSec,
        exp: nowSec + 3600,
      })
    );
    const unsignedJwt = `${header}.${claim}`;
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(unsignedJwt);
    signer.end();
    const signature = b64urlEncode(signer.sign(sa.privateKey));
    const assertion = `${unsignedJwt}.${signature}`;

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }).toString(),
    });
    if (!tokenRes.ok) return null;
    const tokenJson = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
    if (!tokenJson.access_token) return null;

    cachedRtdbAccessToken = {
      token: tokenJson.access_token,
      expiresAt: Date.now() + Number(tokenJson.expires_in || 3600) * 1000,
    };
    return tokenJson.access_token;
  } catch {
    return null;
  }
}

export async function rtdbAdminFetch<T = any>(rtdbPath: string): Promise<T | null> {
  const cleanPath = String(rtdbPath || "").replace(/^\/+/, "");
  if (!cleanPath) return null;
  const token = await getFirebaseAdminRtdbToken();
  const authSuffix = token ? `?access_token=${encodeURIComponent(token)}` : "";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`${RTDB_BASE_URL}/${cleanPath}.json${authSuffix}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function rtdbAdminPut(rtdbPath: string, payload: unknown): Promise<boolean> {
  const cleanPath = String(rtdbPath || "").replace(/^\/+/, "");
  if (!cleanPath) return false;
  const token = await getFirebaseAdminRtdbToken();
  const authSuffix = token ? `?access_token=${encodeURIComponent(token)}` : "";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`${RTDB_BASE_URL}/${cleanPath}.json${authSuffix}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export async function rtdbAdminPatch(rtdbPath: string, payload: unknown): Promise<boolean> {
  const cleanPath = String(rtdbPath || "").replace(/^\/+/, "");
  if (!cleanPath) return false;
  const token = await getFirebaseAdminRtdbToken();
  const authSuffix = token ? `?access_token=${encodeURIComponent(token)}` : "";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`${RTDB_BASE_URL}/${cleanPath}.json${authSuffix}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export async function rtdbAdminDelete(rtdbPath: string): Promise<boolean> {
  const cleanPath = String(rtdbPath || "").replace(/^\/+/, "");
  if (!cleanPath) return false;
  const token = await getFirebaseAdminRtdbToken();
  const authSuffix = token ? `?access_token=${encodeURIComponent(token)}` : "";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`${RTDB_BASE_URL}/${cleanPath}.json${authSuffix}`, {
      method: "DELETE",
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

function getRtdbRecordFreshnessMs(rec: any): number {
  const candidates = [
    rec?.passwordUpdatedAt,
    rec?.otpResetVerifiedAt,
    rec?.updatedAt,
    rec?.recoveryUpdatedAt,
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

export async function rtdbAdminFindAllUsersByEmail<T = any>(email: string): Promise<Array<{ key: string; data: T }>> {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail) return [];
  const token = await getFirebaseAdminRtdbToken();
  const authPrefix = token ? `access_token=${encodeURIComponent(token)}&` : "";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const q = `${authPrefix}orderBy=${encodeURIComponent(JSON.stringify("email"))}&equalTo=${encodeURIComponent(JSON.stringify(cleanEmail))}`;
    const res = await fetch(`${RTDB_BASE_URL}/users.json?${q}`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return [];
    const val = (await res.json().catch(() => null)) as Record<string, any> | null;
    if (!val || typeof val !== "object") return [];
    return Object.entries(val)
      .filter(([, rec]) => {
        if (!rec || typeof rec !== "object") return false;
        const recEmail = String(rec.email || "").trim().toLowerCase();
        return !recEmail || recEmail === cleanEmail;
      })
      .sort((a, b) => getRtdbRecordFreshnessMs(b[1]) - getRtdbRecordFreshnessMs(a[1]))
      .map(([key, data]) => ({ key, data: data as T }));
  } catch {
    return [];
  }
}

export async function rtdbAdminFindUserByEmail<T = any>(
  email: string,
  options?: { includeRecovery?: boolean }
): Promise<T | null> {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail) return null;
  const primaryMatches = await rtdbAdminFindAllUsersByEmail<T>(cleanEmail);
  if (primaryMatches.length > 0) {
    return primaryMatches[0].data;
  }
  if (options?.includeRecovery) {
    const token = await getFirebaseAdminRtdbToken();
    const authPrefix = token ? `access_token=${encodeURIComponent(token)}&` : "";
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const q = `${authPrefix}orderBy=${encodeURIComponent(JSON.stringify("recoveryEmail"))}&equalTo=${encodeURIComponent(JSON.stringify(cleanEmail))}&limitToFirst=1`;
      const res = await fetch(`${RTDB_BASE_URL}/users.json?${q}`, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const val = (await res.json().catch(() => null)) as Record<string, any> | null;
        if (val && typeof val === "object") {
          const entries = Object.values(val);
          if (entries.length > 0 && entries[0]) return entries[0] as T;
        }
      }
    } catch {}
  }
  return null;
}

let cachedIdentityAccessToken: { token: string; expiresAt: number } | null = null;

export async function getFirebaseIdentityAdminToken(): Promise<string | null> {
  if (cachedIdentityAccessToken && Date.now() < cachedIdentityAccessToken.expiresAt - 60_000) {
    return cachedIdentityAccessToken.token;
  }
  const sa = normalizeFirebaseServiceAccount();
  if (!sa) return null;
  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = b64urlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claim = b64urlEncode(
      JSON.stringify({
        iss: sa.clientEmail,
        scope:
          "https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/firebase.database",
        aud: "https://oauth2.googleapis.com/token",
        iat: nowSec,
        exp: nowSec + 3600,
      })
    );
    const unsignedJwt = `${header}.${claim}`;
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(unsignedJwt);
    signer.end();
    const signature = b64urlEncode(signer.sign(sa.privateKey));
    const assertion = `${unsignedJwt}.${signature}`;

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }).toString(),
    });
    if (!tokenRes.ok) return null;
    const tokenJson = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
    if (!tokenJson.access_token) return null;
    cachedIdentityAccessToken = {
      token: tokenJson.access_token,
      expiresAt: Date.now() + Number(tokenJson.expires_in || 3600) * 1000,
    };
    return tokenJson.access_token;
  } catch {
    return null;
  }
}

export interface FirebaseAuthUserSummary {
  localId: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
  disabled?: boolean;
}

export async function lookupFirebaseAuthUserByEmail(
  email: string
): Promise<FirebaseAuthUserSummary | null> {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail) return null;
  const token = await getFirebaseIdentityAdminToken();
  if (!token) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/accounts:lookup`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email: [cleanEmail] }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as { users?: any[] } | null;
    const u = Array.isArray(data?.users) ? data!.users[0] : null;
    if (!u?.localId) return null;
    return {
      localId: String(u.localId),
      email: String(u.email || cleanEmail).trim().toLowerCase(),
      emailVerified: Boolean(u.emailVerified),
      displayName: u.displayName ? String(u.displayName) : undefined,
      disabled: Boolean(u.disabled),
    };
  } catch {
    return null;
  }
}

export async function updateFirebaseAuthUser(
  uid: string,
  updates: { password?: string; emailVerified?: boolean; displayName?: string }
): Promise<boolean> {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid) return false;
  const token = await getFirebaseIdentityAdminToken();
  if (!token) return false;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/accounts:update`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          localId: cleanUid,
          ...(updates.password ? { password: updates.password } : {}),
          ...(typeof updates.emailVerified === "boolean" ? { emailVerified: updates.emailVerified } : {}),
          ...(updates.displayName ? { displayName: updates.displayName } : {}),
        }),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function createFirebaseAuthUser(
  email: string,
  password: string,
  displayName?: string
): Promise<FirebaseAuthUserSummary | null> {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail || !password) return null;
  const token = await getFirebaseIdentityAdminToken();
  if (!token) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/accounts`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email: cleanEmail,
          password,
          emailVerified: true,
          ...(displayName ? { displayName } : {}),
        }),
      }
    );
    if (!res.ok) return null;
    const u = (await res.json().catch(() => null)) as any;
    if (!u?.localId) return null;
    return {
      localId: String(u.localId),
      email: cleanEmail,
      emailVerified: Boolean(u.emailVerified ?? true),
      displayName: u.displayName ? String(u.displayName) : displayName,
    };
  } catch {
    return null;
  }
}

export function mintFirebaseCustomToken(
  uid: string,
  claims: Record<string, any> = {}
): string | null {
  const cleanUid = String(uid || "").trim();
  if (!cleanUid || cleanUid.length > 128) return null;
  const sa = normalizeFirebaseServiceAccount();
  if (!sa) return null;

  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const filteredClaims: Record<string, any> = {};
    const reserved = new Set([
      "acr",
      "amr",
      "at_hash",
      "aud",
      "auth_time",
      "azp",
      "cnf",
      "c_hash",
      "exp",
      "iat",
      "iss",
      "jti",
      "nbf",
      "nonce",
      "sub",
      "firebase",
    ]);
    for (const [k, v] of Object.entries(claims)) {
      if (!reserved.has(k) && v !== undefined && v !== null) {
        filteredClaims[k] = v;
      }
    }

    const header = b64urlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const payload = b64urlEncode(
      JSON.stringify({
        iss: sa.clientEmail,
        sub: sa.clientEmail,
        aud: "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
        iat: nowSec,
        exp: nowSec + 3600,
        uid: cleanUid,
        ...(Object.keys(filteredClaims).length > 0 ? { claims: filteredClaims } : {}),
      })
    );
    const unsigned = `${header}.${payload}`;
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(unsigned);
    signer.end();
    const sig = b64urlEncode(signer.sign(sa.privateKey));
    return `${unsigned}.${sig}`;
  } catch {
    return null;
  }
}

const EPHEMERAL_APP_SESSION_SECRET = crypto.randomBytes(32).toString("hex");
const uploadSessionRateMap = new Map<string, { count: number; resetAt: number }>();

function getAppSessionSigningKey(): Buffer {
  const raw =
    process.env.SESSION_SECRET ||
    process.env.OTP_SECRET ||
    process.env.QR_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    EPHEMERAL_APP_SESSION_SECRET;
  return crypto.createHash("sha256").update(`nst-app-session:${raw}`).digest();
}

export function mintAppSessionToken(input: {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  role?: string;
  schoolId?: string;
  studentId?: string;
  studentIds?: string[];
  isAnonymous?: boolean;
  provider?: string;
  scope?: "portal" | "media_upload";
  ttlSec?: number;
}): string | null {
  const cleanUid = String(input.uid || "").trim();
  if (!cleanUid || cleanUid.length > 160) return null;

  const scope = input.scope === "media_upload" ? "media_upload" : "portal";
  const isAnonymous = scope === "media_upload" ? true : Boolean(input.isAnonymous);
  const nowSec = Math.floor(Date.now() / 1000);
  const maxTtl = scope === "media_upload" ? 3600 : 12 * 3600;
  const ttlSec = Math.max(60, Math.min(maxTtl, Math.floor(Number(input.ttlSec || maxTtl))));
  const cleanStudentIds = Array.from(
    new Set<string>(
      [
        ...(input.studentId ? [String(input.studentId).trim()] : []),
        ...(Array.isArray(input.studentIds) ? input.studentIds.map((x) => String(x || "").trim()) : []),
      ].filter(Boolean)
    )
  ).slice(0, 20);

  const payload = {
    v: 1,
    uid: cleanUid,
    email: String(input.email || "").trim().toLowerCase(),
    emailVerified: Boolean(input.emailVerified),
    role: String(input.role || (isAnonymous ? "ANONYMOUS" : "STUDENT")).trim().toUpperCase(),
    schoolId: String(input.schoolId || "").trim(),
    studentId: String(input.studentId || cleanStudentIds[0] || "").trim(),
    ...(cleanStudentIds.length > 0 ? { studentIds: cleanStudentIds } : {}),
    isAnonymous,
    provider: String(input.provider || "app_session").trim().toLowerCase(),
    scope,
    iat: nowSec,
    exp: nowSec + ttlSec,
  };

  const encodedPayload = b64urlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac("sha256", getAppSessionSigningKey()).update(encodedPayload).digest();
  return `nsts1.${encodedPayload}.${b64urlEncode(sig)}`;
}

export function verifyAppSessionTokenString(token: string): AuthenticatedCaller | null {
  if (!token || !token.startsWith("nsts1.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "nsts1") return null;

  try {
    const [, encodedPayload, encodedSig] = parts;
    const expectedSig = crypto.createHmac("sha256", getAppSessionSigningKey()).update(encodedPayload).digest();
    const actualSig = b64urlDecode(encodedSig);
    if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
      return null;
    }

    const payload = JSON.parse(b64urlDecode(encodedPayload).toString("utf8"));
    if (!payload || payload.v !== 1 || typeof payload.uid !== "string" || !payload.uid.trim()) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== "number" || payload.exp <= nowSec - 30) return null;
    if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) return null;

    const scope: "portal" | "media_upload" =
      payload.scope === "media_upload" ? "media_upload" : "portal";
    const isAnonymous = scope === "media_upload" ? true : Boolean(payload.isAnonymous);
    const email = String(payload.email || "").trim().toLowerCase();
    const emailVerified = Boolean(payload.emailVerified);
    const isSuperAdmin = Boolean(
      scope === "portal" && !isAnonymous && emailVerified && email === SUPERADMIN_EMAIL
    );
    const resolvedRole = isSuperAdmin
      ? "SUPERADMIN"
      : isAnonymous
      ? "ANONYMOUS"
      : String(payload.role || "STUDENT").trim().toUpperCase();
    const studentId = String(payload.studentId || "").trim();
    const studentIds = Array.from(
      new Set<string>(
        [
          ...(studentId ? [studentId] : []),
          ...(Array.isArray(payload.studentIds) ? payload.studentIds.map((x: any) => String(x || "").trim()) : []),
        ].filter(Boolean)
      )
    );

    return {
      uid: String(payload.uid).trim(),
      email,
      emailVerified,
      isAnonymous,
      signInProvider: String(payload.provider || "app_session").trim().toLowerCase(),
      claims: payload,
      role: resolvedRole,
      schoolId: String(payload.schoolId || "").trim(),
      studentId: studentId || studentIds[0] || "",
      ...(studentIds.length > 0 ? { studentIds } : {}),
      isSuperAdmin,
      scope,
    };
  } catch {
    return null;
  }
}

export async function issueUploadSessionHandler(
  rawBody: any,
  clientIp = "unknown"
): Promise<{ status: number; body: Record<string, any> }> {
  const ip = String(clientIp || "unknown").trim() || "unknown";
  const now = Date.now();
  if (uploadSessionRateMap.size > 1000) {
    for (const [k, b] of uploadSessionRateMap.entries()) {
      if (now > b.resetAt) uploadSessionRateMap.delete(k);
    }
  }
  const bucket = uploadSessionRateMap.get(ip);
  if (!bucket || now > bucket.resetAt) {
    uploadSessionRateMap.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
  } else {
    if (bucket.count >= 60) {
      return {
        status: 429,
        body: { ok: false, error: "Too many upload session requests. Please wait a moment." },
      };
    }
    bucket.count += 1;
  }

  const cleanSchoolId = String(rawBody?.schoolId || "").trim().slice(0, 120);
  if (cleanSchoolId && !/^[A-Za-z0-9_.-]{1,120}$/.test(cleanSchoolId)) {
    return { status: 400, body: { ok: false, error: "Invalid schoolId" } };
  }

  const token = mintAppSessionToken({
    uid: `anon_up_${crypto.randomBytes(8).toString("hex")}`,
    schoolId: cleanSchoolId,
    isAnonymous: true,
    role: "ANONYMOUS",
    provider: "upload_session",
    scope: "media_upload",
    ttlSec: 3600,
  });

  if (!token) {
    return { status: 500, body: { ok: false, error: "Failed to create upload session" } };
  }

  return {
    status: 200,
    body: {
      ok: true,
      token,
      expiresInSec: 3600,
      scope: "media_upload",
    },
  };
}

async function fetchFirebasePublicCerts(): Promise<Record<string, string>> {
  if (certCache && Date.now() < certCache.expiresAt) {
    return certCache.certs;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(
      "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) {
      if (certCache) return certCache.certs;
      throw new Error("Failed to fetch Firebase public keys");
    }
    const certs = (await res.json()) as Record<string, string>;
    const cc = String(res.headers.get("cache-control") || "");
    const maxAgeMatch = cc.match(/max-age=(\d+)/i);
    const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
    certCache = { certs, expiresAt: Date.now() + ttlMs };
    return certs;
  } catch (err) {
    if (certCache) return certCache.certs;
    throw err;
  }
}

export function extractBearerToken(req: any): string {
  const raw = String(req?.headers?.authorization || req?.headers?.Authorization || "").trim();
  if (!raw.toLowerCase().startsWith("bearer ")) return "";
  return raw.slice(7).trim();
}

export async function verifyFirebaseIdTokenString(
  idToken: string
): Promise<AuthenticatedCaller | null> {
  if (!idToken || idToken.split(".").length !== 3) return null;

  try {
    const [rawHeader, rawPayload, rawSig] = idToken.split(".");
    const header = JSON.parse(b64urlDecode(rawHeader).toString("utf8"));
    const payload = JSON.parse(b64urlDecode(rawPayload).toString("utf8"));

    if (header?.alg !== "RS256" || !header?.kid) return null;

    const certs = await fetchFirebasePublicCerts();
    const certPem = certs[String(header.kid)];
    if (!certPem) return null;

    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${rawHeader}.${rawPayload}`);
    verifier.end();
    const sigOk = verifier.verify(certPem, b64urlDecode(rawSig));
    if (!sigOk) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    const expectedIss = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
    if (payload?.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload?.iss !== expectedIss) return null;
    if (!payload?.sub || typeof payload.sub !== "string") return null;
    if (typeof payload.exp !== "number" || payload.exp <= nowSec - 30) return null;
    if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) return null;

    const uid = String(payload.sub).trim();
    const email = String(payload.email || "").trim().toLowerCase();
    const emailVerified = Boolean(payload.email_verified);
    const signInProvider = String(payload.firebase?.sign_in_provider || "").trim().toLowerCase();
    const isAnonymous = signInProvider === "anonymous";
    const claimRole = String(payload.role || "").trim().toUpperCase();
    const claimSchoolId = String(payload.schoolId || "").trim();
    const claimStudentId = String(payload.studentId || "").trim();
    const claimStudentIds = Array.isArray(payload.studentIds)
      ? payload.studentIds.map((x: any) => String(x || "").trim()).filter(Boolean)
      : [];

    let resolvedRole = claimRole;
    let resolvedSchoolId = claimSchoolId;
    let resolvedStudentId = claimStudentId;
    const resolvedStudentIdSet = new Set<string>([
      ...(claimStudentId ? [claimStudentId] : []),
      ...claimStudentIds,
    ]);
    const isSuperAdmin = Boolean(
      !isAnonymous && emailVerified && email === SUPERADMIN_EMAIL
    );

    if (isSuperAdmin) {
      resolvedRole = "SUPERADMIN";
    } else if (!isAnonymous && (!resolvedRole || !resolvedSchoolId || resolvedStudentIdSet.size === 0)) {
      const [userRecord, schoolUserRecord, linkedBundle] = await Promise.all([
        getKvDocFromSupabase<any>(`users/${uid}`).then((v) => v || rtdbAdminFetch<any>(`users/${uid}`)).catch(() => null),
        getKvDocFromSupabase<any>(`school_users/${uid}`).then((v) => v || rtdbAdminFetch<any>(`school_users/${uid}`)).catch(() => null),
        getKvDocFromSupabase<any>(`users/${uid}/linkedStudents`).then((v) => v || rtdbAdminFetch<any>(`users/${uid}/linkedStudents`)).catch(() => null),
      ]);
      for (const rec of [schoolUserRecord, userRecord]) {
        if (rec && typeof rec === "object") {
          if (!resolvedRole && (rec.role || rec.schoolRole)) {
            resolvedRole = String(rec.role || rec.schoolRole).trim().toUpperCase();
          }
          if (!resolvedSchoolId && rec.schoolId) {
            resolvedSchoolId = String(rec.schoolId).trim();
          }
          if (!resolvedStudentId && (rec.studentId || rec.studentRef)) {
            resolvedStudentId = String(rec.studentId || rec.studentRef).trim();
          }
          if (rec.studentId) resolvedStudentIdSet.add(String(rec.studentId).trim());
          if (rec.studentRef) resolvedStudentIdSet.add(String(rec.studentRef).trim());
          if (Array.isArray(rec.studentIds)) {
            rec.studentIds.forEach((x: any) => {
              const s = String(x || "").trim();
              if (s) resolvedStudentIdSet.add(s);
            });
          }
        }
      }
      if (linkedBundle && Array.isArray(linkedBundle.students)) {
        for (const st of linkedBundle.students) {
          const sid = String(st?.id || "").trim();
          if (sid) resolvedStudentIdSet.add(sid);
          if (!resolvedSchoolId && st?.schoolId) {
            resolvedSchoolId = String(st.schoolId).trim();
          }
        }
      }
      if (!resolvedStudentId && resolvedStudentIdSet.size > 0) {
        resolvedStudentId = Array.from(resolvedStudentIdSet)[0];
      }
    }

    const finalStudentIds = Array.from(resolvedStudentIdSet).filter(Boolean);
    return {
      uid,
      email,
      emailVerified,
      isAnonymous,
      signInProvider,
      claims: payload,
      role: resolvedRole || (isAnonymous ? "ANONYMOUS" : "STUDENT"),
      schoolId: resolvedSchoolId,
      studentId: resolvedStudentId,
      ...(finalStudentIds.length > 0 ? { studentIds: finalStudentIds } : {}),
      isSuperAdmin,
    };
  } catch {
    return null;
  }
}

export async function authenticateRequest(
  req: any,
  options?: { allowUploadScope?: boolean }
): Promise<AuthenticatedCaller | null> {
  const token = extractBearerToken(req);
  if (!token) return null;
  const caller = token.startsWith("nsts1.")
    ? verifyAppSessionTokenString(token)
    : await verifyFirebaseIdTokenString(token);
  if (!caller) return null;
  if (caller.scope === "media_upload" && !options?.allowUploadScope) {
    return null;
  }
  return caller;
}

export function isSchoolAdminRoleValue(role?: string): boolean {
  const r = String(role || "").trim().toUpperCase();
  return (
    r === "SCHOOL_ADMIN" ||
    r === "SCHOOLADMIN" ||
    r === "PRINCIPAL" ||
    r === "SCHOOL_SUB_ADMIN" ||
    r === "ADMIN" ||
    r === "SUPERADMIN"
  );
}

export function isSchoolStaffRoleValue(role?: string): boolean {
  if (isSchoolAdminRoleValue(role)) return true;
  const r = String(role || "").trim().toUpperCase();
  return r === "TEACHER" || r === "ACCOUNTANT" || r === "STAFF" || r === "CASHIER";
}

export async function isAuthorizedSchoolAdmin(
  caller: AuthenticatedCaller | null,
  targetSchoolId: string
): Promise<boolean> {
  if (!caller || caller.isAnonymous) return false;
  if (caller.isSuperAdmin) return true;

  const cleanSchoolId = String(targetSchoolId || "").trim();
  if (!cleanSchoolId) return false;

  if (isSchoolAdminRoleValue(caller.role) && caller.schoolId === cleanSchoolId) {
    return true;
  }

  // Verify against school_users profile for this caller
  try {
    const schoolUser =
      (await getKvDocFromSupabase<any>(`school_users/${caller.uid}`)) ||
      (await rtdbAdminFetch<any>(`school_users/${caller.uid}`));
    if (schoolUser && typeof schoolUser === "object") {
      const suSchool = String(schoolUser.schoolId || "").trim();
      const suRole = String(schoolUser.role || schoolUser.schoolRole || "").trim().toUpperCase();
      if ((!suSchool || suSchool === cleanSchoolId) && isSchoolAdminRoleValue(suRole)) {
        return true;
      }
    }
  } catch {}

  // Fallback: verify against school's registered adminEmail / adminUid in DB (Supabase schools table or RTDB)
  try {
    const schoolDoc =
      (await getSchoolFromSupabase(cleanSchoolId)) ||
      (await getKvDocFromSupabase<any>(`schools/${cleanSchoolId}`)) ||
      (await rtdbAdminFetch<any>(`schools_profiles/${cleanSchoolId}`)) ||
      (await rtdbAdminFetch<any>(`schools/${cleanSchoolId}/info`));
    if (schoolDoc && typeof schoolDoc === "object") {
      const adminEmail = String(schoolDoc.adminEmail || schoolDoc.email || "")
        .trim()
        .toLowerCase();
      const adminUid = String(schoolDoc.adminUid || "").trim();
      if (adminUid && adminUid === caller.uid) {
        return true;
      }
      const canMatchEmail = Boolean(
        caller.email &&
          (caller.emailVerified ||
            caller.signInProvider === "password" ||
            caller.signInProvider === "app_session" ||
            caller.signInProvider === "custom")
      );
      if (canMatchEmail && adminEmail && adminEmail === caller.email) {
        return true;
      }
    }
  } catch {}

  return false;
}

const staffAuthPositiveCache = new Map<string, number>();

export async function isAuthorizedSchoolStaff(
  caller: AuthenticatedCaller | null,
  targetSchoolId: string
): Promise<boolean> {
  if (!caller || caller.isAnonymous) return false;
  if (caller.isSuperAdmin) return true;
  const cleanSchoolId = String(targetSchoolId || "").trim();
  if (!cleanSchoolId) return false;

  const cacheKey = `${caller.uid}::${cleanSchoolId}`;
  const cachedExp = staffAuthPositiveCache.get(cacheKey);
  if (cachedExp && Date.now() < cachedExp) {
    return true;
  }

  const rememberPositive = () => {
    if (staffAuthPositiveCache.size > 500) staffAuthPositiveCache.clear();
    staffAuthPositiveCache.set(cacheKey, Date.now() + 2 * 60 * 1000);
    return true;
  };

  if (await isAuthorizedSchoolAdmin(caller, cleanSchoolId)) return rememberPositive();
  if (isSchoolStaffRoleValue(caller.role) && caller.schoolId === cleanSchoolId) {
    return rememberPositive();
  }

  // Fallback: verify against school_users profile, users profile, or school staff rosters in DB
  try {
    const [schoolUser, userDoc] = await Promise.all([
      getKvDocFromSupabase<any>(`school_users/${caller.uid}`).then(
        (v) => v || rtdbAdminFetch<any>(`school_users/${caller.uid}`)
      ),
      getKvDocFromSupabase<any>(`users/${caller.uid}`).then(
        (v) => v || rtdbAdminFetch<any>(`users/${caller.uid}`)
      ),
    ]);
    for (const prof of [schoolUser, userDoc]) {
      if (prof && typeof prof === "object") {
        const suSchool = String(prof.schoolId || "").trim();
        const suRole = String(prof.role || prof.schoolRole || "").trim().toUpperCase();
        if (
          (!suSchool || suSchool === cleanSchoolId) &&
          (isSchoolStaffRoleValue(suRole) || suRole === "DRIVER")
        ) {
          return rememberPositive();
        }
      }
    }

    const rosterCols = ["teachers", "accountants", "staff"];
    for (const colName of rosterCols) {
      const colPath = `schools/${cleanSchoolId}/${colName}`;
      const [sbRows, rtdbVal] = await Promise.all([
        queryKvCollectionFromSupabase<any>(colPath, { schoolId: cleanSchoolId, limit: 500 }).catch(() => null),
        rtdbAdminFetch<any>(colPath).catch(() => null),
      ]);
      const rawEntries: any[] = [];
      if (Array.isArray(sbRows)) sbRows.forEach((r) => r?.data && rawEntries.push(r.data));
      if (rtdbVal && typeof rtdbVal === "object") {
        (Array.isArray(rtdbVal) ? rtdbVal : Object.values(rtdbVal)).forEach((v) => v && rawEntries.push(v));
      }
      const entries = await Promise.all(rawEntries.map((item) => decryptSchoolRecordServer(cleanSchoolId, item)));
      const matched = entries.some((t: any) => {
        if (!t || typeof t !== "object" || t.active === false || t.isDeleted === true) return false;
        const tUid = String(t.uid || t.userId || t.id || "").trim();
        const tLinkedUid = String(t.linkedGoogleUid || "").trim();
        const tEmail = String(t.email || "").trim().toLowerCase();
        return (
          (tUid && tUid === caller.uid) ||
          (tLinkedUid && tLinkedUid === caller.uid) ||
          (caller.email && tEmail && tEmail === caller.email)
        );
      });
      if (matched) return rememberPositive();
    }
  } catch {}

  return false;
}

export async function isAuthorizedSchoolMember(
  caller: AuthenticatedCaller | null,
  targetSchoolId: string
): Promise<boolean> {
  if (!caller || caller.isAnonymous) return false;
  if (await isAuthorizedSchoolStaff(caller, targetSchoolId)) return true;

  const cleanSchoolId = String(targetSchoolId || "").trim();
  if (!cleanSchoolId) return false;
  if (caller.schoolId && caller.schoolId === cleanSchoolId) return true;

  try {
    const [schoolUser, userDoc, linkedBundle] = await Promise.all([
      getKvDocFromSupabase<any>(`school_users/${caller.uid}`).then(
        (v) => v || rtdbAdminFetch<any>(`school_users/${caller.uid}`)
      ),
      getKvDocFromSupabase<any>(`users/${caller.uid}`).then(
        (v) => v || rtdbAdminFetch<any>(`users/${caller.uid}`)
      ),
      getKvDocFromSupabase<any>(`users/${caller.uid}/linkedStudents`).then(
        (v) => v || rtdbAdminFetch<any>(`users/${caller.uid}/linkedStudents`)
      ),
    ]);

    for (const prof of [schoolUser, userDoc]) {
      if (prof && typeof prof === "object" && String(prof.schoolId || "").trim() === cleanSchoolId) {
        return true;
      }
    }

    if (linkedBundle && Array.isArray(linkedBundle.students)) {
      if (linkedBundle.students.some((s: any) => s && String(s.schoolId || "").trim() === cleanSchoolId)) {
        return true;
      }
    }

    const candidateStudentIds = Array.from(
      new Set<string>([
        ...(caller.studentId ? [String(caller.studentId).trim()] : []),
        ...(Array.isArray(caller.studentIds) ? caller.studentIds.map((x) => String(x || "").trim()) : []),
      ].filter(Boolean))
    ).slice(0, 10);

    for (const sid of candidateStudentIds) {
      const [stDocRaw, linkSlot] = await Promise.all([
        getKvDocFromSupabase<any>(`schools/${cleanSchoolId}/students/${sid}`)
          .then((v) => v || rtdbAdminFetch<any>(`schools/${cleanSchoolId}/students/${sid}`))
          .catch(() => null),
        rtdbAdminFetch<any>(`schools/${cleanSchoolId}/id_card_links/${sid}`)
          .then((v) => v || getKvDocFromSupabase<any>(`schools/${cleanSchoolId}/id_card_links/${sid}`))
          .catch(() => null),
      ]);
      const stDoc = stDocRaw ? await decryptSchoolRecordServer(cleanSchoolId, stDocRaw) : null;
      if (stDoc && stDoc.active !== false && stDoc.isDeleted !== true) {
        return true;
      }
      if (linkSlot && linkSlot.holderUid && String(linkSlot.holderUid) === caller.uid) {
        return true;
      }
    }
  } catch {}

  return false;
}

const portalAuthRateMap = new Map<string, { count: number; blockedUntil: number }>();

function checkPortalAuthRateLimit(ip: string): { ok: true } | { ok: false; retryMin: number } {
  const cleanIp = String(ip || "unknown").trim() || "unknown";
  const now = Date.now();
  if (portalAuthRateMap.size > 1000) {
    for (const [k, b] of portalAuthRateMap.entries()) {
      if (b.blockedUntil < now - 15 * 60 * 1000) portalAuthRateMap.delete(k);
    }
  }
  const bucket = portalAuthRateMap.get(cleanIp);
  if (bucket && bucket.blockedUntil > now) {
    return { ok: false, retryMin: Math.max(1, Math.ceil((bucket.blockedUntil - now) / 60000)) };
  }
  return { ok: true };
}

function recordPortalAuthFailure(ip: string): void {
  const cleanIp = String(ip || "unknown").trim() || "unknown";
  const now = Date.now();
  const prev = portalAuthRateMap.get(cleanIp);
  const nextCount = prev && prev.blockedUntil === 0 ? prev.count + 1 : 1;
  portalAuthRateMap.set(cleanIp, {
    count: nextCount,
    blockedUntil: nextCount >= 20 ? now + 10 * 60 * 1000 : 0,
  });
}

function normalizePhone10(val?: string | null): string {
  const d = String(val || "").replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : d;
}

export async function syncSchoolUserRecordServer(params: {
  uid: string;
  schoolId?: string;
  role: string;
  name?: string;
  email?: string;
  studentId?: string;
  teacherId?: string;
  driverId?: string;
}): Promise<void> {
  const cleanUid = String(params.uid || "").trim();
  const safeUid = cleanUid.replace(/[.#$[\]/]/g, "_");
  const cleanSchoolId = String(params.schoolId || "").trim();
  if (!safeUid || !cleanSchoolId) return;

  const upperRole = String(params.role || "STUDENT").trim().toUpperCase();
  if (upperRole === "SUPERADMIN") return;

  const suRole =
    upperRole === "STUDENT" ? "SCHOOL_STUDENT" : upperRole === "SCHOOL_ADMIN" ? "SCHOOL_ADMIN" : upperRole;
  const payload: Record<string, any> = {
    uid: cleanUid,
    schoolId: cleanSchoolId,
    role: suRole,
    ...(params.name ? { name: String(params.name).trim().slice(0, 120) } : {}),
    ...(params.email ? { email: String(params.email).trim().toLowerCase() } : {}),
    ...(params.studentId ? { studentRef: String(params.studentId).trim() } : {}),
    ...(params.teacherId ? { teacherRef: String(params.teacherId).trim() } : {}),
    ...(params.driverId ? { driverRef: String(params.driverId).trim() } : {}),
    updatedAt: new Date().toISOString(),
  };

  await Promise.allSettled([
    rtdbAdminPatch(`school_users/${safeUid}`, payload),
    upsertKvDocInSupabase(`school_users/${safeUid}`, payload, cleanSchoolId),
  ]);
}

export async function resolveVerifiedStudentIdsForCaller(
  uid: string,
  schoolId: string,
  requestedIds: string[],
  callerEmail?: string
): Promise<string[]> {
  const cleanUid = String(uid || "").trim();
  const cleanSchoolId = String(schoolId || "").trim();
  const cleanEmail = String(callerEmail || "").trim().toLowerCase();
  const verifiedSet = new Set<string>();

  try {
    const [linkedBundle, userRec, schoolUserRec] = await Promise.all([
      getKvDocFromSupabase<any>(`users/${cleanUid}/linkedStudents`)
        .then((v) => v || rtdbAdminFetch<any>(`users/${cleanUid}/linkedStudents`))
        .catch(() => null),
      getKvDocFromSupabase<any>(`users/${cleanUid}`)
        .then((v) => v || rtdbAdminFetch<any>(`users/${cleanUid}`))
        .catch(() => null),
      getKvDocFromSupabase<any>(`school_users/${cleanUid}`)
        .then((v) => v || rtdbAdminFetch<any>(`school_users/${cleanUid}`))
        .catch(() => null),
    ]);

    if (linkedBundle && Array.isArray(linkedBundle.students)) {
      linkedBundle.students.forEach((s: any) => {
        if (s?.id) verifiedSet.add(String(s.id).trim());
      });
    }
    for (const rec of [userRec, schoolUserRec]) {
      if (!rec || typeof rec !== "object") continue;
      if (rec.studentId) verifiedSet.add(String(rec.studentId).trim());
      if (rec.studentRef) verifiedSet.add(String(rec.studentRef).trim());
      if (Array.isArray(rec.studentIds)) {
        rec.studentIds.forEach((s: any) => s && verifiedSet.add(String(s).trim()));
      }
    }

    if (cleanSchoolId && Array.isArray(requestedIds) && requestedIds.length > 0) {
      for (const sidRaw of requestedIds.slice(0, 12)) {
        const sid = String(sidRaw || "").trim();
        if (!sid || verifiedSet.has(sid)) continue;
        const [linkSlot, stDocRaw] = await Promise.all([
          rtdbAdminFetch<any>(`schools/${cleanSchoolId}/id_card_links/${sid}`)
            .then((v) => v || getKvDocFromSupabase<any>(`schools/${cleanSchoolId}/id_card_links/${sid}`))
            .catch(() => null),
          getKvDocFromSupabase<any>(`schools/${cleanSchoolId}/students/${sid}`)
            .then((v) => v || rtdbAdminFetch<any>(`schools/${cleanSchoolId}/students/${sid}`))
            .catch(() => null),
        ]);
        const stDoc = stDocRaw ? await decryptSchoolRecordServer(cleanSchoolId, stDocRaw) : null;
        const holders: any[] = Array.isArray(linkSlot?.holders)
          ? linkSlot.holders
          : linkSlot?.holders && typeof linkSlot.holders === "object"
          ? Object.values(linkSlot.holders)
          : [];
        const ownsSlot =
          (linkSlot?.holderUid && String(linkSlot.holderUid) === cleanUid) ||
          holders.some(
            (h: any) =>
              h &&
              ((h.uid && String(h.uid) === cleanUid) ||
                (cleanEmail && h.holderLabel && String(h.holderLabel).toLowerCase() === cleanEmail))
          );
        const ownsStudent =
          stDoc &&
          ((stDoc.uid && String(stDoc.uid) === cleanUid) ||
            (stDoc.linkedGoogleUid && String(stDoc.linkedGoogleUid) === cleanUid) ||
            (cleanEmail && stDoc.email && String(stDoc.email).trim().toLowerCase() === cleanEmail));

        if (ownsSlot || ownsStudent || sid === cleanUid) {
          verifiedSet.add(sid);
        }
      }
    }
  } catch {}

  return Array.from(verifiedSet).filter(Boolean).slice(0, 20);
}

async function loadSchoolRosterEntries(schoolId: string, colName: string): Promise<any[]> {
  const colPath = `schools/${schoolId}/${colName}`;
  const [sbRows, rtdbVal] = await Promise.all([
    queryKvCollectionFromSupabase<any>(colPath, { schoolId, limit: 1200 }).catch(() => null),
    rtdbAdminFetch<any>(colPath).catch(() => null),
  ]);
  const shouldDecrypt =
    colName === "students" || colName === "teachers" || colName === "staff" || colName === "accountants";
  const byId = new Map<string, any>();
  if (Array.isArray(sbRows)) {
    const decSb = shouldDecrypt
      ? await Promise.all(sbRows.map((r) => (r?.data ? decryptSchoolRecordServer(schoolId, r.data) : null)))
      : sbRows.map((r) => r?.data || null);
    for (let i = 0; i < sbRows.length; i++) {
      const dec = decSb[i];
      const r = sbRows[i];
      if (dec && typeof dec === "object") {
        const id = String(r?.id || dec.id || "").trim();
        if (id) byId.set(id, { ...dec, id });
      }
    }
  }
  if (rtdbVal && typeof rtdbVal === "object") {
    const rawItems = Array.isArray(rtdbVal)
      ? rtdbVal.map((v: any) => [String(v?.id || ""), v] as const)
      : Object.entries(rtdbVal).map(([k, v]: [string, any]) => [String(v?.id || k), v] as const);
    const decRtdb = shouldDecrypt
      ? await Promise.all(rawItems.map(([, v]) => (v && typeof v === "object" ? decryptSchoolRecordServer(schoolId, v) : null)))
      : rawItems.map(([, v]) => (v && typeof v === "object" ? v : null));
    for (let i = 0; i < rawItems.length; i++) {
      const dec = decRtdb[i];
      const id = rawItems[i][0].trim();
      if (dec && typeof dec === "object" && id) {
        byId.set(id, { ...(byId.get(id) || {}), ...dec, id });
      }
    }
  }
  return Array.from(byId.values());
}

export async function portalSessionHandler(
  rawBody: Record<string, any>,
  caller: AuthenticatedCaller | null,
  clientIp = "unknown"
): Promise<{ status: number; body: Record<string, any> }> {
  const rate = checkPortalAuthRateLimit(clientIp);
  if (!rate.ok) {
    return {
      status: 429,
      body: { ok: false, error: `Bahut zyada koshish ki gayi. ${rate.retryMin} minute baad dobara try karein.` },
    };
  }

  const mode = String(rawBody?.mode || "claim_refresh").trim().toLowerCase();

  // 1. Refresh verified claims + mint appSessionToken for already-signed-in non-anonymous callers (Google Parents, Email/Password, Staff)
  if (mode === "claim_refresh") {
    if (!caller || caller.isAnonymous) {
      return { status: 401, body: { ok: false, error: "Authenticated account required" } };
    }
    const reqSchoolId = String(rawBody?.schoolId || caller.schoolId || "").trim();
    const reqStudentIds = Array.isArray(rawBody?.studentIds)
      ? rawBody.studentIds.map((x: any) => String(x || "").trim()).filter(Boolean)
      : [];

    const studentIds = await resolveVerifiedStudentIdsForCaller(
      caller.uid,
      reqSchoolId,
      reqStudentIds,
      caller.email
    );

    let resolvedRole = caller.role;
    let resolvedSchoolId = reqSchoolId || caller.schoolId;

    if (!caller.isSuperAdmin) {
      const [userRec, schoolUserRec] = await Promise.all([
        getKvDocFromSupabase<any>(`users/${caller.uid}`).then((v) => v || rtdbAdminFetch<any>(`users/${caller.uid}`)).catch(() => null),
        getKvDocFromSupabase<any>(`school_users/${caller.uid}`).then((v) => v || rtdbAdminFetch<any>(`school_users/${caller.uid}`)).catch(() => null),
      ]);
      for (const rec of [schoolUserRec, userRec]) {
        if (!rec || typeof rec !== "object") continue;
        const rRole = String(rec.role || rec.schoolRole || "").trim().toUpperCase();
        if (rRole && rRole !== "SUPERADMIN" && (resolvedRole === "STUDENT" || !resolvedRole)) {
          resolvedRole = rRole;
        }
        if (!resolvedSchoolId && rec.schoolId) {
          resolvedSchoolId = String(rec.schoolId).trim();
        }
      }
      if (resolvedSchoolId && (await isAuthorizedSchoolAdmin(caller, resolvedSchoolId))) {
        resolvedRole = "SCHOOL_ADMIN";
      } else if (resolvedSchoolId && (await isAuthorizedSchoolStaff(caller, resolvedSchoolId)) && resolvedRole === "STUDENT") {
        resolvedRole = "TEACHER";
      }
      if (resolvedSchoolId) {
        await syncSchoolUserRecordServer({
          uid: caller.uid,
          schoolId: resolvedSchoolId,
          role: resolvedRole || "STUDENT",
          email: caller.email,
          studentId: studentIds[0] || caller.studentId,
        });
      }
    }

    const appSessionToken = mintAppSessionToken({
      uid: caller.uid,
      email: caller.email,
      emailVerified: caller.emailVerified,
      role: resolvedRole || "STUDENT",
      schoolId: caller.isSuperAdmin ? "" : resolvedSchoolId,
      studentId: studentIds[0] || caller.studentId || "",
      studentIds,
      isAnonymous: false,
      provider: caller.signInProvider || "claim_refresh",
      scope: "portal",
    });

    const firebaseCustomToken =
      !caller.isSuperAdmin && (rawBody?.issueCustomToken === true || caller.signInProvider === "custom")
        ? mintFirebaseCustomToken(caller.uid, {
            role: resolvedRole || "STUDENT",
            ...(resolvedSchoolId ? { schoolId: resolvedSchoolId } : {}),
            ...(studentIds[0] || caller.studentId ? { studentId: studentIds[0] || caller.studentId } : {}),
            ...(studentIds.length > 0 ? { studentIds } : {}),
          })
        : null;

    return {
      status: 200,
      body: {
        ok: true,
        role: resolvedRole,
        schoolId: resolvedSchoolId,
        studentIds,
        ...(appSessionToken ? { appSessionToken } : {}),
        ...(firebaseCustomToken ? { firebaseCustomToken } : {}),
      },
    };
  }

  // 2. Active Student / Teacher / Staff Face ID Login verification
  if (mode === "face_id") {
    const schoolId = String(rawBody?.schoolId || "").trim();
    const studentId = String(rawBody?.studentId || "").trim();
    const teacherId = String(rawBody?.teacherId || "").trim();
    const admissionNo = String(rawBody?.admissionNo || "").trim().toLowerCase();
    const requestedRole = String(rawBody?.role || "").trim().toUpperCase();

    if (!schoolId || (!studentId && !teacherId)) {
      return { status: 400, body: { ok: false, error: "schoolId and studentId or teacherId required" } };
    }
    if (requestedRole === "ADMIN" || requestedRole === "SUPERADMIN" || requestedRole === "SCHOOL_ADMIN") {
      recordPortalAuthFailure(clientIp);
      return { status: 403, body: { ok: false, error: "Admin account cannot use passwordless face session" } };
    }

    if (teacherId && requestedRole === "TEACHER") {
      const teachers = await loadSchoolRosterEntries(schoolId, "teachers");
      const matchedT = teachers.find((t) => String(t.id || "").trim() === teacherId);
      if (!matchedT || matchedT.active === false || matchedT.isDeleted === true) {
        recordPortalAuthFailure(clientIp);
        return { status: 404, body: { ok: false, error: "Teacher record not active" } };
      }
      const uid = String(matchedT.uid || matchedT.id || teacherId).trim();
      await syncSchoolUserRecordServer({
        uid,
        schoolId,
        role: "TEACHER",
        name: matchedT.name,
        email: matchedT.email,
        teacherId: matchedT.id,
      });
      const firebaseCustomToken = mintFirebaseCustomToken(uid, { role: "TEACHER", schoolId });
      const appSessionToken = mintAppSessionToken({
        uid,
        email: matchedT.email || "",
        emailVerified: true,
        role: "TEACHER",
        schoolId,
        isAnonymous: false,
        provider: "face_recognition_login",
        scope: "portal",
      });
      return {
        status: 200,
        body: { ok: true, uid, role: "TEACHER", schoolId, ...(firebaseCustomToken ? { firebaseCustomToken } : {}), ...(appSessionToken ? { appSessionToken } : {}) },
      };
    }

    const [sbStRaw, rtdbStRaw] = await Promise.all([
      getKvDocFromSupabase<any>(`schools/${schoolId}/students/${studentId}`).catch(() => null),
      rtdbAdminFetch<any>(`schools/${schoolId}/students/${studentId}`).catch(() => null),
    ]);
    const stDoc =
      (sbStRaw ? await decryptSchoolRecordServer(schoolId, sbStRaw) : null) ||
      (rtdbStRaw ? await decryptSchoolRecordServer(schoolId, rtdbStRaw) : null);
    if (!stDoc || stDoc.active === false || stDoc.isDeleted === true || stDoc.status === "DELETED") {
      recordPortalAuthFailure(clientIp);
      return { status: 404, body: { ok: false, error: "Student record inactive or not found" } };
    }
    if (admissionNo && stDoc.admissionNo && String(stDoc.admissionNo).trim().toLowerCase() !== admissionNo) {
      recordPortalAuthFailure(clientIp);
      return { status: 403, body: { ok: false, error: "Student details mismatch" } };
    }

    const uid = String(rawBody?.preferredUid || stDoc.uid || studentId).trim();
    await syncSchoolUserRecordServer({
      uid,
      schoolId,
      role: "STUDENT",
      name: stDoc.name,
      email: stDoc.email,
      studentId,
    });
    const firebaseCustomToken = mintFirebaseCustomToken(uid, {
      role: "STUDENT",
      schoolId,
      studentId,
      studentIds: [studentId],
    });
    const appSessionToken = mintAppSessionToken({
      uid,
      email: stDoc.email || "",
      emailVerified: true,
      role: "STUDENT",
      schoolId,
      studentId,
      studentIds: [studentId],
      isAnonymous: false,
      provider: "face_recognition_login",
      scope: "portal",
    });

    return {
      status: 200,
      body: {
        ok: true,
        uid,
        role: "STUDENT",
        schoolId,
        studentIds: [studentId],
        ...(firebaseCustomToken ? { firebaseCustomToken } : {}),
        ...(appSessionToken ? { appSessionToken } : {}),
      },
    };
  }

  // 3. Static QR Teacher / Driver 2nd-Factor verification
  if (mode === "qr_staff") {
    const schoolId = String(rawBody?.schoolId || "").trim();
    const kind = String(rawBody?.kind || "").trim().toUpperCase();
    const targetId = String(rawBody?.targetId || "").trim();
    const factorDigits = normalizePhone10(rawBody?.factorValue);

    if (!schoolId || !targetId || factorDigits.length < 10) {
      return { status: 400, body: { ok: false, error: "Valid schoolId, targetId, and 10-digit phone required" } };
    }

    if (kind === "DRIVER") {
      const fleet = await loadSchoolRosterEntries(schoolId, "bus_fleet");
      const drv = fleet.find((b) => String(b.driverId || b.id || "").trim() === targetId || normalizePhone10(b.driverPhone) === factorDigits);
      const phones = [drv?.driverPhone, drv?.phone, drv?.mobile].map(normalizePhone10).filter((p) => p.length === 10);
      if (!drv || !phones.includes(factorDigits)) {
        recordPortalAuthFailure(clientIp);
        return { status: 401, body: { ok: false, error: "Driver phone verification failed" } };
      }
      const uid = `drv_${String(drv.driverId || drv.id || targetId).trim()}`;
      await syncSchoolUserRecordServer({ uid, schoolId, role: "DRIVER", name: drv.driverName, driverId: uid });
      const firebaseCustomToken = mintFirebaseCustomToken(uid, { role: "DRIVER", schoolId });
      const appSessionToken = mintAppSessionToken({
        uid,
        emailVerified: true,
        role: "DRIVER",
        schoolId,
        isAnonymous: false,
        provider: "qr_driver_id",
        scope: "portal",
      });
      return {
        status: 200,
        body: { ok: true, uid, role: "DRIVER", schoolId, ...(firebaseCustomToken ? { firebaseCustomToken } : {}), ...(appSessionToken ? { appSessionToken } : {}) },
      };
    }

    const teachers = await loadSchoolRosterEntries(schoolId, "teachers");
    const matchedT = teachers.find((t) => String(t.id || "").trim() === targetId);
    const phones = [matchedT?.phone, matchedT?.mobile].map(normalizePhone10).filter((p) => p.length === 10);
    if (!matchedT || matchedT.active === false || matchedT.isDeleted === true || !phones.includes(factorDigits)) {
      recordPortalAuthFailure(clientIp);
      return { status: 401, body: { ok: false, error: "Teacher phone verification failed" } };
    }
    const uid = String(matchedT.uid || matchedT.id || targetId).trim();
    await syncSchoolUserRecordServer({
      uid,
      schoolId,
      role: "TEACHER",
      name: matchedT.name,
      email: matchedT.email,
      teacherId: matchedT.id,
    });
    const firebaseCustomToken = mintFirebaseCustomToken(uid, { role: "TEACHER", schoolId });
    const appSessionToken = mintAppSessionToken({
      uid,
      email: matchedT.email || "",
      emailVerified: true,
      role: "TEACHER",
      schoolId,
      isAnonymous: false,
      provider: "qr_teacher_id",
      scope: "portal",
    });
    return {
      status: 200,
      body: { ok: true, uid, role: "TEACHER", schoolId, ...(firebaseCustomToken ? { firebaseCustomToken } : {}), ...(appSessionToken ? { appSessionToken } : {}) },
    };
  }

  // 4. Mobile / ID / Password / DB Fallback / Passkey verified portal session
  if (mode === "password_or_id" || mode === "passkey") {
    const identifier = String(rawBody?.identifier || rawBody?.uid || rawBody?.email || "").trim();
    const password = String(rawBody?.password || "").trim();
    const reqUid = String(rawBody?.uid || "").trim();
    const reqSchoolId = String(rawBody?.schoolId || "").trim();
    const reqStudentId = String(rawBody?.studentId || "").trim();
    const isPasskeyMode = mode === "passkey";

    if (!identifier && !reqUid) {
      return { status: 400, body: { ok: false, error: "Identifier or uid required" } };
    }
    if (!isPasskeyMode && !password) {
      return { status: 400, body: { ok: false, error: "Password required" } };
    }

    const cleanLower = identifier.toLowerCase();
    const cleanDigits = normalizePhone10(identifier);
    if (cleanLower === SUPERADMIN_EMAIL) {
      return { status: 403, body: { ok: false, error: "SuperAdmin must sign in with verified email credentials" } };
    }

    let matchedRecord: any = null;
    let resolvedRole = "";
    let resolvedSchoolId = reqSchoolId;
    let resolvedStudentId = reqStudentId;

    // Search primary users collection by uid or email first
    if (reqUid) {
      matchedRecord =
        (await getKvDocFromSupabase<any>(`users/${reqUid}`)) ||
        (await rtdbAdminFetch<any>(`users/${reqUid}`));
    }
    if (!matchedRecord && cleanLower.includes("@")) {
      matchedRecord =
        (await findSupabaseUserByEmailServer<any>(cleanLower).catch(() => null)) ||
        (await rtdbAdminFindUserByEmail<any>(cleanLower).catch(() => null));
    }

    if (matchedRecord) {
      const mRole = String(matchedRecord.role || "").trim().toUpperCase();
      if (mRole === "SUPERADMIN" || matchedRecord.isSuperAdmin === true || String(matchedRecord.email || "").toLowerCase() === SUPERADMIN_EMAIL) {
        return { status: 403, body: { ok: false, error: "SuperAdmin must use Firebase auth" } };
      }
      if (!isPasskeyMode) {
        const verifyScryptHash = (hashStr: string): boolean => {
          try {
            const parts = String(hashStr || "").split("$");
            if (parts.length !== 3 || parts[0] !== "scrypt") return false;
            const [, salt, hex] = parts;
            if (!salt || !hex) return false;
            const expected = Buffer.from(hex, "hex");
            const actual = crypto.scryptSync(password, salt, 64);
            return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
          } catch {
            return false;
          }
        };
        const h1 = String(matchedRecord.otpPasswordHash || matchedRecord.passwordHash || "").trim();
        const p1 = String(matchedRecord.password || "").trim();
        const p2 = String(matchedRecord.recoveryPassword || "").trim();
        const hasAnyCred = Boolean(h1 || p1 || p2);
        const hashMatch = h1 ? verifyScryptHash(h1) : false;
        const plainMatch = Boolean((p1 && password === p1) || (p2 && password === p2));
        if (hasAnyCred && !hashMatch && !plainMatch) {
          recordPortalAuthFailure(clientIp);
          return { status: 401, body: { ok: false, error: "Password galat hai" } };
        }
        if (!hasAnyCred && isSchoolAdminRoleValue(mRole)) {
          recordPortalAuthFailure(clientIp);
          return { status: 401, body: { ok: false, error: "Admin password required" } };
        }
      } else if (isSchoolAdminRoleValue(mRole)) {
        // Verify school admin status in DB before minting admin claims via passkey
        const schDoc = (resolvedSchoolId || matchedRecord.schoolId)
          ? (await getSchoolFromSupabase(String(resolvedSchoolId || matchedRecord.schoolId))) ||
            (await rtdbAdminFetch<any>(`schools_profiles/${String(resolvedSchoolId || matchedRecord.schoolId)}`))
          : null;
        const dbAdmEmail = String(schDoc?.adminEmail || schDoc?.email || "").trim().toLowerCase();
        const dbAdmUid = String(schDoc?.adminUid || "").trim();
        const recEmail = String(matchedRecord.email || "").trim().toLowerCase();
        const recUid = String(matchedRecord.uid || matchedRecord.id || "").trim();
        if (!((dbAdmUid && dbAdmUid === recUid) || (dbAdmEmail && recEmail && dbAdmEmail === recEmail))) {
          recordPortalAuthFailure(clientIp);
          return { status: 403, body: { ok: false, error: "Passkey school admin verification mismatch" } };
        }
      }
      resolvedRole = mRole || "STUDENT";
      resolvedSchoolId = resolvedSchoolId || String(matchedRecord.schoolId || "").trim();
      resolvedStudentId = resolvedStudentId || String(matchedRecord.studentId || "").trim();
    } else {
      // Search school rosters (students, teachers, accountants, staff, bus_fleet)
      const schoolIdsToScan: string[] = [];
      if (resolvedSchoolId) {
        schoolIdsToScan.push(resolvedSchoolId);
      } else {
        const sbSchools = await fetchAllSchoolsFromSupabase().catch(() => null);
        if (Array.isArray(sbSchools)) {
          sbSchools.slice(0, 25).forEach((s) => s?.id && schoolIdsToScan.push(String(s.id)));
        }
      }

      for (const sid of schoolIdsToScan) {
        // Check teachers / accountants / staff
        for (const col of ["teachers", "accountants", "staff"]) {
          const rows = await loadSchoolRosterEntries(sid, col);
          const hit = rows.find((r) => {
            if (!r || r.active === false || r.isDeleted === true) return false;
            const rid = String(r.id || r.uid || "").toLowerCase();
            const remp = String(r.employeeId || "").toLowerCase();
            const remail = String(r.email || "").toLowerCase();
            const rphone = normalizePhone10(r.phone || r.mobile);
            return (
              (rid && rid === cleanLower) ||
              (reqUid && rid === reqUid.toLowerCase()) ||
              (remp && remp === cleanLower) ||
              (remail && remail === cleanLower) ||
              (cleanDigits.length >= 10 && rphone === cleanDigits)
            );
          });
          if (hit) {
            if (!isPasskeyMode && (hit.password || hit.recoveryPassword)) {
              const p1 = String(hit.password || "").trim();
              const p2 = String(hit.recoveryPassword || "").trim();
              if (password !== p1 && password !== p2) {
                recordPortalAuthFailure(clientIp);
                return { status: 401, body: { ok: false, error: "Password galat hai" } };
              }
            }
            matchedRecord = hit;
            resolvedSchoolId = sid;
            resolvedRole = col === "accountants" ? "ACCOUNTANT" : "TEACHER";
            break;
          }
        }
        if (matchedRecord) break;

        // Check students
        const stuRows = await loadSchoolRosterEntries(sid, "students");
        const stHit = stuRows.find((s) => {
          if (!s || s.active === false || s.isDeleted === true) return false;
          const sidStr = String(s.id || "").toLowerCase();
          const adm = String(s.admissionNo || "").toLowerCase();
          const roll = String(s.rollNo || "").toLowerCase();
          const semail = String(s.email || "").toLowerCase();
          const sphone = normalizePhone10(s.phone || s.fatherPhone || s.mobile);
          return (
            (sidStr && (sidStr === cleanLower || sidStr === reqStudentId.toLowerCase() || sidStr === reqUid.toLowerCase())) ||
            (adm && adm === cleanLower) ||
            (roll && `roll-${roll}` === cleanLower) ||
            (semail && semail === cleanLower) ||
            (cleanDigits.length >= 10 && sphone === cleanDigits)
          );
        });
        if (stHit) {
          if (!isPasskeyMode && (stHit.password || stHit.recoveryPassword)) {
            const p1 = String(stHit.password || "").trim();
            const p2 = String(stHit.recoveryPassword || "").trim();
            if (password !== p1 && password !== p2) {
              recordPortalAuthFailure(clientIp);
              return { status: 401, body: { ok: false, error: "Password galat hai" } };
            }
          }
          matchedRecord = stHit;
          resolvedSchoolId = sid;
          resolvedRole = "STUDENT";
          resolvedStudentId = String(stHit.id || "").trim();
          break;
        }
      }
    }

    if (!matchedRecord) {
      recordPortalAuthFailure(clientIp);
      return { status: 404, body: { ok: false, error: "Account not found" } };
    }

    const uid = String(matchedRecord.uid || matchedRecord.id || reqUid || resolvedStudentId).trim();
    if (!uid) {
      return { status: 400, body: { ok: false, error: "Resolved user uid missing" } };
    }

    const studentIds = await resolveVerifiedStudentIdsForCaller(
      uid,
      resolvedSchoolId,
      resolvedStudentId ? [resolvedStudentId] : [],
      matchedRecord.email
    );
    if (resolvedStudentId && !studentIds.includes(resolvedStudentId)) {
      studentIds.unshift(resolvedStudentId);
    }

    if (resolvedSchoolId) {
      await syncSchoolUserRecordServer({
        uid,
        schoolId: resolvedSchoolId,
        role: resolvedRole || "STUDENT",
        name: matchedRecord.name,
        email: matchedRecord.email,
        studentId: resolvedStudentId || studentIds[0],
        teacherId: resolvedRole === "TEACHER" || resolvedRole === "ACCOUNTANT" ? uid : undefined,
      });
    }

    const claims: Record<string, any> = {
      role: resolvedRole || "STUDENT",
      ...(resolvedSchoolId ? { schoolId: resolvedSchoolId } : {}),
      ...(resolvedStudentId || studentIds[0] ? { studentId: resolvedStudentId || studentIds[0] } : {}),
      ...(studentIds.length > 0 ? { studentIds } : {}),
    };
    const firebaseCustomToken = mintFirebaseCustomToken(uid, claims);
    const appSessionToken = mintAppSessionToken({
      uid,
      email: String(matchedRecord.email || "").trim().toLowerCase(),
      emailVerified: true,
      role: resolvedRole || "STUDENT",
      schoolId: resolvedSchoolId,
      studentId: resolvedStudentId || studentIds[0] || "",
      studentIds,
      isAnonymous: false,
      provider: isPasskeyMode ? "passkey_login" : "portal_password_id",
      scope: "portal",
    });

    return {
      status: 200,
      body: {
        ok: true,
        uid,
        role: resolvedRole || "STUDENT",
        schoolId: resolvedSchoolId,
        studentIds,
        ...(firebaseCustomToken ? { firebaseCustomToken } : {}),
        ...(appSessionToken ? { appSessionToken } : {}),
      },
    };
  }

  return { status: 400, body: { ok: false, error: "Unsupported portal session mode" } };
}
