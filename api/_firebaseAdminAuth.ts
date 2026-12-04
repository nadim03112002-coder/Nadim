import crypto from "crypto";
import {
  getKvDocFromSupabase,
  getSchoolFromSupabase,
  queryKvCollectionFromSupabase,
} from "./_supabaseServer.js";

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

export async function rtdbAdminFindUserByEmail<T = any>(email: string): Promise<T | null> {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail) return null;
  const token = await getFirebaseAdminRtdbToken();
  const authPrefix = token ? `access_token=${encodeURIComponent(token)}&` : "";
  for (const field of ["email", "recoveryEmail"]) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const q = `${authPrefix}orderBy=${encodeURIComponent(JSON.stringify(field))}&equalTo=${encodeURIComponent(JSON.stringify(cleanEmail))}&limitToFirst=1`;
      const res = await fetch(`${RTDB_BASE_URL}/users.json?${q}`, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) continue;
      const val = (await res.json().catch(() => null)) as Record<string, any> | null;
      if (val && typeof val === "object") {
        const entries = Object.values(val);
        if (entries.length > 0 && entries[0]) return entries[0] as T;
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

  const payload = {
    v: 1,
    uid: cleanUid,
    email: String(input.email || "").trim().toLowerCase(),
    emailVerified: Boolean(input.emailVerified),
    role: String(input.role || (isAnonymous ? "ANONYMOUS" : "STUDENT")).trim().toUpperCase(),
    schoolId: String(input.schoolId || "").trim(),
    studentId: String(input.studentId || "").trim(),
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

    return {
      uid: String(payload.uid).trim(),
      email,
      emailVerified,
      isAnonymous,
      signInProvider: String(payload.provider || "app_session").trim().toLowerCase(),
      claims: payload,
      role: resolvedRole,
      schoolId: String(payload.schoolId || "").trim(),
      studentId: String(payload.studentId || "").trim(),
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

    let resolvedRole = claimRole;
    let resolvedSchoolId = claimSchoolId;
    let resolvedStudentId = claimStudentId;
    const isSuperAdmin = Boolean(
      !isAnonymous && emailVerified && email === SUPERADMIN_EMAIL
    );

    if (isSuperAdmin) {
      resolvedRole = "SUPERADMIN";
    } else if (!isAnonymous && (!resolvedRole || !resolvedSchoolId)) {
      const userRecord =
        (await getKvDocFromSupabase<any>(`users/${uid}`)) ||
        (await rtdbAdminFetch<any>(`users/${uid}`));
      if (userRecord && typeof userRecord === "object") {
        if (!resolvedRole && userRecord.role) {
          resolvedRole = String(userRecord.role).trim().toUpperCase();
        }
        if (!resolvedSchoolId && userRecord.schoolId) {
          resolvedSchoolId = String(userRecord.schoolId).trim();
        }
        if (!resolvedStudentId && userRecord.studentId) {
          resolvedStudentId = String(userRecord.studentId).trim();
        }
      }
    }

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
  return r === "TEACHER" || r === "ACCOUNTANT" || r === "STAFF";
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

export async function isAuthorizedSchoolStaff(
  caller: AuthenticatedCaller | null,
  targetSchoolId: string
): Promise<boolean> {
  if (!caller || caller.isAnonymous) return false;
  if (caller.isSuperAdmin) return true;
  if (await isAuthorizedSchoolAdmin(caller, targetSchoolId)) return true;

  const cleanSchoolId = String(targetSchoolId || "").trim();
  if (!cleanSchoolId) return false;
  if (isSchoolStaffRoleValue(caller.role) && caller.schoolId === cleanSchoolId) {
    return true;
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
          return true;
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
      const entries: any[] = [];
      if (Array.isArray(sbRows)) sbRows.forEach((r) => r?.data && entries.push(r.data));
      if (rtdbVal && typeof rtdbVal === "object") {
        (Array.isArray(rtdbVal) ? rtdbVal : Object.values(rtdbVal)).forEach((v) => v && entries.push(v));
      }
      const matched = entries.some((t: any) => {
        if (!t || typeof t !== "object" || t.active === false || t.isDeleted === true) return false;
        const tUid = String(t.uid || t.userId || t.id || "").trim();
        const tEmail = String(t.email || "").trim().toLowerCase();
        return (tUid && tUid === caller.uid) || (caller.email && tEmail && tEmail === caller.email);
      });
      if (matched) return true;
    }
  } catch {}

  return false;
}
