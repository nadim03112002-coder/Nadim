import crypto from "crypto";
import dns from "dns";
import net from "net";
import {
  mintAppSessionToken,
  mintFirebaseCustomToken,
  rtdbAdminFetch,
  rtdbAdminPut,
} from "./_firebaseAdminAuth.js";
import {
  getKvDocFromSupabase,
  getSchoolFromSupabase,
  queryKvCollectionFromSupabase,
} from "./_supabaseServer.js";
import { decryptSchoolRecordServer } from "./_schoolCrypto.js";

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString("hex");

function getSigningSecret(): string {
  return (
    process.env.QR_TOKEN_SECRET ||
    process.env.SESSION_SECRET ||
    EPHEMERAL_FALLBACK_KEY
  );
}

const usedLoginNonces = new Map<string, number>();
const secondFactorFailures = new Map<string, { count: number; blockedUntil: number }>();

function pruneNonceCache(now = Date.now()) {
  if (usedLoginNonces.size < 500) return;
  for (const [k, exp] of usedLoginNonces.entries()) {
    if (exp <= now) usedLoginNonces.delete(k);
  }
}

function cleanPart(val: unknown): string {
  return String(val ?? "")
    .replace(/[\r\n]+/g, " ")
    .trim();
}

export function maskAdmissionNumber(adm?: string | null): string {
  const s = String(adm || "").trim();
  if (!s) return "";
  if (s.length <= 4) return s;
  return `${"*".repeat(Math.min(6, Math.max(2, s.length - 4)))}${s.slice(-4)}`;
}

export function maskPhoneNumber(phone?: string | null): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 4) return "";
  return `${"*".repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

export function buildDeterministicVerificationToken(input: {
  schoolId?: string;
  studentId?: string;
  admissionNo?: string;
  issuedAt?: string;
  expiresAt?: string;
}): { token: string; issuedAt: string; expiresAt: string } {
  const issuedAt = cleanPart(input.issuedAt) || new Date().toISOString();
  const defaultExpMs = (Date.parse(issuedAt) || Date.now()) + 365 * 24 * 60 * 60 * 1000;
  const expiresAt = cleanPart(input.expiresAt) || new Date(defaultExpMs).toISOString();
  const rawSeed = [
    cleanPart(input.schoolId || "school"),
    cleanPart(input.studentId || "std"),
    cleanPart(input.admissionNo || ""),
    issuedAt.slice(0, 10),
    expiresAt.slice(0, 10),
  ].join("|");

  const hmacHex = crypto
    .createHmac("sha256", getSigningSecret())
    .update(rawSeed)
    .digest("hex")
    .slice(0, 14)
    .toUpperCase();
  return { token: `VT3-${hmacHex}`, issuedAt, expiresAt };
}

function buildLegacyClientToken(input: {
  schoolId?: string;
  studentId?: string;
  admissionNo?: string;
  issuedAt?: string;
  expiresAt?: string;
}): string {
  const issuedAt = cleanPart(input.issuedAt) || new Date().toISOString();
  const defaultExpMs = (Date.parse(issuedAt) || Date.now()) + 365 * 24 * 60 * 60 * 1000;
  const expiresAt = cleanPart(input.expiresAt) || new Date(defaultExpMs).toISOString();
  const rawSeed = [
    cleanPart(input.schoolId || "school"),
    cleanPart(input.studentId || "std"),
    cleanPart(input.admissionNo || ""),
    issuedAt.slice(0, 10),
    expiresAt.slice(0, 10),
  ].join("|");
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < rawSeed.length; i++) {
    const ch = rawSeed.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `VT2-${(h1 >>> 0).toString(36).toUpperCase().padStart(6, "0")}${(h2 >>> 0)
    .toString(36)
    .toUpperCase()
    .padStart(6, "0")}`;
}

/**
 * Checks whether a provided VT2-... token cryptographically matches this student record:
 * 1) Using the student's stored qrIssuedAt / createdAt / updatedAt
 * 2) Using any calendar date in the past 90 days (recovers ID cards printed/downloaded
 *    when qrIssuedAt wasn't forwarded to buildStudentIdCardQrUrl).
 */
function matchesLegacyStudentVt2Token(params: {
  providedToken: string;
  schoolId: string;
  studentId: string;
  admissionNo?: string;
  qrIssuedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  qrExpiresAt?: string;
  providedExp?: string;
}): boolean {
  const token = cleanPart(params.providedToken);
  if (!token || !token.startsWith("VT2-") || !params.studentId) return false;

  const admCandidates = Array.from(
    new Set([cleanPart(params.admissionNo), ""])
  );
  const explicitDates = [
    params.qrIssuedAt,
    params.createdAt,
    params.updatedAt,
  ].filter(Boolean) as string[];

  for (const adm of admCandidates) {
    for (const dt of explicitDates) {
      if (
        token ===
        buildLegacyClientToken({
          schoolId: params.schoolId,
          studentId: params.studentId,
          admissionNo: adm,
          issuedAt: dt,
          expiresAt: params.providedExp || params.qrExpiresAt || undefined,
        })
      ) {
        return true;
      }
      if (
        params.qrExpiresAt &&
        token ===
          buildLegacyClientToken({
            schoolId: params.schoolId,
            studentId: params.studentId,
            admissionNo: adm,
            issuedAt: dt,
          })
      ) {
        return true;
      }
    }

    // Rolling 90-day window (+1 day for timezone drift) for cards generated without qrIssuedAt
    const nowMs = Date.now();
    for (let offsetDays = -1; offsetDays <= 90; offsetDays++) {
      const dayIso = new Date(nowMs - offsetDays * 86_400_000).toISOString();
      if (
        token ===
        buildLegacyClientToken({
          schoolId: params.schoolId,
          studentId: params.studentId,
          admissionNo: adm,
          issuedAt: dayIso,
        })
      ) {
        return true;
      }
    }
  }
  return false;
}

export function createServerSignedProof(payload: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("hex")
    .slice(0, 24);
}

async function rtdbFetchJson<T = any>(rtdbPath: string): Promise<T | null> {
  return rtdbAdminFetch<T>(rtdbPath);
}

async function rtdbPutJson(rtdbPath: string, payload: unknown): Promise<void> {
  await rtdbAdminPut(rtdbPath, payload);
}

function isStudentActiveRecord(rec: any): boolean {
  if (!rec || typeof rec !== "object") return false;
  if (rec.active === false || rec.isDeleted === true || rec.tcIssued === true) return false;
  const st = String(rec.status || "").trim().toLowerCase();
  if (st === "deleted" || st === "disabled" || st === "inactive" || st === "revoked") return false;
  if (String(rec.qrStatus || "").trim().toUpperCase() === "REVOKED") return false;
  return true;
}

function parseDateIso(val?: string | null): number {
  if (!val) return NaN;
  const s = String(val).trim();
  const parsed = Date.parse(s.length === 10 ? `${s}T23:59:59.999Z` : s);
  return parsed;
}

function normalizeDobDigits(dob?: string | null): string {
  const s = String(dob || "").trim();
  if (!s) return "";
  const parts = s.split(/[-/]/).map((p) => p.trim());
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      return `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
    }
    if (parts[2].length === 4) {
      return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
    }
  }
  return s.replace(/\D/g, "");
}

export async function verifyStudentIdServer(body: any): Promise<{
  status: number;
  body: Record<string, any>;
}> {
  const schoolId = cleanPart(body?.schoolId || body?.s);
  let studentId = cleanPart(body?.studentId || body?.u);
  const admissionNo = cleanPart(body?.admissionNo);
  const providedToken = cleanPart(body?.t || body?.verificationToken || body?.vt);
  const providedExp = cleanPart(body?.expiresAt || body?.exp);

  if (!schoolId && !studentId && !providedToken) {
    return {
      status: 400,
      body: { ok: false, verified: false, status: "INVALID", reason: "Missing verification parameters" },
    };
  }

  const expTs = parseDateIso(providedExp);
  if (Number.isFinite(expTs) && Date.now() > expTs) {
    return {
      status: 200,
      body: {
        ok: true,
        verified: false,
        status: "EXPIRED",
        reason: "QR Verification Card has expired. Please reissue from school office.",
        qrExpiresAt: providedExp,
      },
    };
  }

  // Step 1: Opaque token registry check (RTDB + Supabase KV fallback)
  const safeTokenPath = providedToken ? providedToken.replace(/[.#$[\]/]/g, "_") : "";
  const [rtdbTokenRec, sbTokenRec] =
    schoolId && safeTokenPath
      ? await Promise.all([
          rtdbFetchJson<any>(`schools/${schoolId}/qr_tokens/${safeTokenPath}`),
          getKvDocFromSupabase<any>(`schools/${schoolId}/qr_tokens/${safeTokenPath}`).catch(() => null),
        ])
      : [null, null];
  const tokenRec = rtdbTokenRec || sbTokenRec;

  if (tokenRec) {
    if (String(tokenRec.status || "").toUpperCase() === "REVOKED") {
      return {
        status: 200,
        body: {
          ok: true,
          verified: false,
          status: "REVOKED",
          reason:
            tokenRec.revokedReason === "SESSION_RENEWED_OR_ROTATED"
              ? "Old session QR token has been invalidated after session renewal. Please scan the new session ID card."
              : "This QR verification token has been revoked by school administration.",
        },
      };
    }
    if (!studentId && tokenRec.studentId) {
      studentId = cleanPart(tokenRec.studentId);
    }
  }

  // Step 2: Roster scan across BOTH RTDB AND Supabase KV when studentId isn't known yet
  // (Supports VTR- random tokens, VT3- HMAC tokens, VT2- deterministic/printed cards, and admissionNo)
  let matchedRosterRec: any = null;
  if (!studentId && schoolId && (providedToken || admissionNo)) {
    const [allVerifications, allRtdbStudents, sbStudentsRows] = await Promise.all([
      rtdbFetchJson<Record<string, any>>(`schools/${schoolId}/qr_verifications`),
      rtdbFetchJson<Record<string, any>>(`schools/${schoolId}/students`),
      queryKvCollectionFromSupabase<any>(`schools/${schoolId}/students`, { schoolId, limit: 3000 }).catch(() => null),
    ]);

    const mergedStudents = new Map<string, any>();
    if (Array.isArray(sbStudentsRows)) {
      const decSbRows = await Promise.all(
        sbStudentsRows.map((row) =>
          row?.data && typeof row.data === "object" ? decryptSchoolRecordServer(schoolId, row.data) : null
        )
      );
      for (let i = 0; i < sbStudentsRows.length; i++) {
        const row = sbStudentsRows[i];
        const decData = decSbRows[i];
        const sid = cleanPart(decData?.id || row?.data?.id || row?.id);
        if (sid && decData && typeof decData === "object") {
          mergedStudents.set(sid, { ...decData, id: sid });
        }
      }
    }
    if (allRtdbStudents && typeof allRtdbStudents === "object") {
      const rtdbEntries = Object.entries(allRtdbStudents);
      const decRtdbVals = await Promise.all(
        rtdbEntries.map(([, rec]) =>
          rec && typeof rec === "object" ? decryptSchoolRecordServer(schoolId, rec) : null
        )
      );
      for (let i = 0; i < rtdbEntries.length; i++) {
        const [k] = rtdbEntries[i];
        const rec = decRtdbVals[i];
        if (!rec || typeof rec !== "object") continue;
        const sid = cleanPart(rec.id || k);
        if (!sid) continue;
        const prev = mergedStudents.get(sid);
        mergedStudents.set(sid, prev ? { ...prev, ...rec, id: sid } : { ...rec, id: sid });
      }
    }
    if (allVerifications && typeof allVerifications === "object") {
      for (const [k, rec] of Object.entries(allVerifications)) {
        if (!rec || typeof rec !== "object") continue;
        const sid = cleanPart(rec.studentId || k);
        if (!sid) continue;
        const prev = mergedStudents.get(sid);
        mergedStudents.set(sid, prev ? { ...rec, ...prev, id: sid } : { ...rec, id: sid });
      }
    }

    // 2A. Exact stored verificationToken match
    if (providedToken) {
      for (const [sid, rec] of mergedStudents.entries()) {
        if (cleanPart(rec.verificationToken) === providedToken) {
          studentId = sid;
          matchedRosterRec = rec;
          break;
        }
      }
    }

    // 2B. Exact admissionNo match (if provided alongside QR)
    if (!studentId && admissionNo) {
      const admLower = admissionNo.toLowerCase();
      for (const [sid, rec] of mergedStudents.entries()) {
        if (cleanPart(rec.admissionNo).toLowerCase() === admLower) {
          studentId = sid;
          matchedRosterRec = rec;
          break;
        }
      }
    }

    // 2C. Deterministic VT3- / VT2- token matching (recovers printed & gallery ID cards)
    if (!studentId && providedToken) {
      for (const [sid, rec] of mergedStudents.entries()) {
        if (providedToken.startsWith("VT3-")) {
          const det = buildDeterministicVerificationToken({
            schoolId,
            studentId: sid,
            admissionNo: rec.admissionNo,
            issuedAt: rec.qrIssuedAt || rec.createdAt,
            expiresAt: providedExp || rec.qrExpiresAt || undefined,
          }).token;
          if (det === providedToken) {
            studentId = sid;
            matchedRosterRec = rec;
            break;
          }
        } else if (
          providedToken.startsWith("VT2-") &&
          matchesLegacyStudentVt2Token({
            providedToken,
            schoolId,
            studentId: sid,
            admissionNo: rec.admissionNo,
            qrIssuedAt: rec.qrIssuedAt,
            createdAt: rec.createdAt,
            updatedAt: rec.updatedAt,
            qrExpiresAt: rec.qrExpiresAt,
            providedExp,
          })
        ) {
          studentId = sid;
          matchedRosterRec = rec;
          break;
        }
      }
    }

    // 2D. Check revoked previousVerificationTokens so revoked tokens return REVOKED instead of NOT_FOUND
    if (!studentId && providedToken) {
      for (const [sid, rec] of mergedStudents.entries()) {
        if (Array.isArray(rec.previousVerificationTokens) && rec.previousVerificationTokens.includes(providedToken)) {
          studentId = sid;
          matchedRosterRec = rec;
          break;
        }
      }
    }
  }

  const [qrRegistry, rtdbStudentRaw, sbStudentRaw, rtdbSchoolRec, sbSchoolRec] = await Promise.all([
    schoolId && studentId ? rtdbFetchJson<any>(`schools/${schoolId}/qr_verifications/${studentId}`) : null,
    schoolId && studentId ? rtdbFetchJson<any>(`schools/${schoolId}/students/${studentId}`) : null,
    schoolId && studentId
      ? getKvDocFromSupabase<any>(`schools/${schoolId}/students/${studentId}`).catch(() => null)
      : null,
    schoolId ? rtdbFetchJson<any>(`schools/${schoolId}/info`) : null,
    schoolId ? getSchoolFromSupabase(schoolId).catch(() => null) : null,
  ]);

  const [rtdbStudentRec, sbStudentRec] = await Promise.all([
    rtdbStudentRaw && schoolId ? decryptSchoolRecordServer(schoolId, rtdbStudentRaw) : rtdbStudentRaw,
    sbStudentRaw && schoolId ? decryptSchoolRecordServer(schoolId, sbStudentRaw) : sbStudentRaw,
  ]);

  const studentRec =
    rtdbStudentRec && sbStudentRec
      ? { ...sbStudentRec, ...rtdbStudentRec }
      : rtdbStudentRec || sbStudentRec || matchedRosterRec;
  const schoolRec =
    rtdbSchoolRec && sbSchoolRec
      ? { ...sbSchoolRec, ...rtdbSchoolRec }
      : rtdbSchoolRec || sbSchoolRec;

  const effectiveRec = studentRec || qrRegistry;

  if (effectiveRec) {
    if (!isStudentActiveRecord(effectiveRec) || (qrRegistry && String(qrRegistry.qrStatus || "").toUpperCase() === "REVOKED")) {
      return {
        status: 200,
        body: {
          ok: true,
          verified: false,
          status: "REVOKED",
          reason: "This Student Digital ID is inactive or revoked by school administration.",
        },
      };
    }

    const dbExp = cleanPart(effectiveRec.qrExpiresAt || qrRegistry?.qrExpiresAt || tokenRec?.expiresAt || providedExp);
    const dbExpTs = parseDateIso(dbExp);
    if (Number.isFinite(dbExpTs) && Date.now() > dbExpTs) {
      return {
        status: 200,
        body: {
          ok: true,
          verified: false,
          status: "EXPIRED",
          reason: "Student Digital ID validity period has expired.",
          qrExpiresAt: dbExp,
        },
      };
    }

    const storedExpectedToken = cleanPart(
      effectiveRec.verificationToken || qrRegistry?.verificationToken || tokenRec?.token
    );
    const expectedToken =
      storedExpectedToken ||
      buildDeterministicVerificationToken({
        schoolId,
        studentId,
        admissionNo: effectiveRec.admissionNo || admissionNo,
        issuedAt: effectiveRec.qrIssuedAt || effectiveRec.createdAt,
        expiresAt: dbExp || undefined,
      }).token;

    if (providedToken && expectedToken && providedToken !== expectedToken) {
      const prevTokens: string[] = Array.isArray(effectiveRec.previousVerificationTokens)
        ? effectiveRec.previousVerificationTokens
        : [];
      if (prevTokens.includes(providedToken)) {
        return {
          status: 200,
          body: {
            ok: true,
            verified: false,
            status: "REVOKED",
            reason: "This previous-session QR token has been invalidated. Please use the renewed ID card.",
          },
        };
      }
      const recomputedHmac = buildDeterministicVerificationToken({
        schoolId,
        studentId,
        admissionNo: effectiveRec.admissionNo || admissionNo,
        issuedAt: effectiveRec.qrIssuedAt || effectiveRec.createdAt,
        expiresAt: providedExp || dbExp || undefined,
      }).token;
      const legacyMatch = matchesLegacyStudentVt2Token({
        providedToken,
        schoolId,
        studentId,
        admissionNo: effectiveRec.admissionNo || admissionNo,
        qrIssuedAt: effectiveRec.qrIssuedAt,
        createdAt: effectiveRec.createdAt,
        updatedAt: effectiveRec.updatedAt,
        qrExpiresAt: dbExp || undefined,
        providedExp,
      });
      if (providedToken !== recomputedHmac && !legacyMatch) {
        return {
          status: 200,
          body: {
            ok: true,
            verified: false,
            status: "TOKEN_MISMATCH",
            reason: "Verification token mismatch or superseded. Please scan the latest official ID card.",
          },
        };
      }
    }

    // Return ONLY non-sensitive public verification metadata (mask admission no & phone; omit DOB/address/fees)
    return {
      status: 200,
      body: {
        ok: true,
        verified: true,
        status: "ACTIVE",
        source: rtdbStudentRec ? "server_rtdb" : "server_supabase",
        schoolId,
        schoolName: cleanPart(schoolRec?.name || effectiveRec.schoolName || ""),
        studentId,
        studentName: cleanPart(effectiveRec.name || effectiveRec.studentName || ""),
        admissionNo: maskAdmissionNumber(effectiveRec.admissionNo || admissionNo),
        maskedAdmissionNo: maskAdmissionNumber(effectiveRec.admissionNo || admissionNo),
        rollNo: cleanPart(effectiveRec.rollNo || ""),
        classId: cleanPart(effectiveRec.classId || ""),
        className: cleanPart(effectiveRec.className || ""),
        session: cleanPart(effectiveRec.sessionId || schoolRec?.session || ""),
        verificationToken: expectedToken,
        qrIssuedAt: cleanPart(effectiveRec.qrIssuedAt || qrRegistry?.qrIssuedAt || tokenRec?.issuedAt || effectiveRec.createdAt || ""),
        qrExpiresAt: dbExp,
        welcomeAcknowledgedAt: cleanPart(effectiveRec.welcomeAcknowledgedAt || qrRegistry?.welcomeAcknowledgedAt || ""),
        welcomeAcknowledgedBy: cleanPart(effectiveRec.welcomeAcknowledgedBy || qrRegistry?.welcomeAcknowledgedBy || ""),
        activationHistory: Array.isArray(effectiveRec.activationHistory)
          ? effectiveRec.activationHistory
          : Array.isArray(qrRegistry?.activationHistory)
          ? qrRegistry.activationHistory
          : [],
        maskedPhone: maskPhoneNumber(effectiveRec.phone || effectiveRec.whatsappNo),
        requiresSecondFactorForLogin: true,
      },
    };
  }

  return {
    status: 200,
    body: {
      ok: true,
      verified: false,
      status: "NOT_FOUND",
      reason: "Student record not found in central registry.",
      requiresSecondFactorForLogin: true,
    },
  };
}

export async function validateLoginQrServer(body: any): Promise<{
  status: number;
  body: Record<string, any>;
}> {
  const uid = cleanPart(body?.uid);
  const ts = Number(body?.ts || 0);
  const exp = Number(body?.exp || 0);
  const nonce = cleanPart(body?.nonce);
  const now = Date.now();

  if (!uid || !exp || !Number.isFinite(exp) || !nonce || nonce.length < 6) {
    return {
      status: 400,
      body: { ok: false, valid: false, status: "INVALID_NONCE", reason: "Missing uid, nonce, or expiration timestamp in login QR." },
    };
  }

  // Reject expired tokens (with small 30s clock tolerance)
  if (now > exp + 30_000) {
    return {
      status: 200,
      body: { ok: true, valid: false, status: "EXPIRED", reason: "Login QR code has expired. Generate a fresh QR code." },
    };
  }

  // Enforce max 24h TTL on dynamic session login QRs
  if (ts > 0 && exp - ts > 24 * 60 * 60 * 1000 + 60_000) {
    return {
      status: 200,
      body: { ok: true, valid: false, status: "INVALID_TTL", reason: "Login QR expiry window exceeds maximum allowed duration." },
    };
  }

  pruneNonceCache(now);
  const replayKey = `${uid}_${nonce}`;
  if (usedLoginNonces.has(replayKey)) {
    return {
      status: 200,
      body: { ok: true, valid: false, status: "REPLAYED", reason: "This one-time login QR was already used. Generate a new QR." },
    };
  }
  const safeNonceKey = replayKey.replace(/[.#$[\]/]/g, "_");
  const remoteUsed = await rtdbFetchJson<any>(`qr_login_nonces/${safeNonceKey}`);
  if (remoteUsed && remoteUsed.usedAt) {
    return {
      status: 200,
      body: { ok: true, valid: false, status: "REPLAYED", reason: "This one-time login QR was already used. Generate a new QR." },
    };
  }
  usedLoginNonces.set(replayKey, exp + 60_000);
  await rtdbPutJson(`qr_login_nonces/${safeNonceKey}`, {
    uid,
    usedAt: new Date().toISOString(),
    exp,
  });

  const userRec = await rtdbFetchJson<any>(`users/${uid.replace(/[.#$[\]/]/g, "_")}`);
  const customClaims: Record<string, any> = {};
  if (userRec?.role) customClaims.role = String(userRec.role).toUpperCase();
  if (userRec?.schoolId) customClaims.schoolId = String(userRec.schoolId);
  if (userRec?.studentId) customClaims.studentId = String(userRec.studentId);
  const firebaseCustomToken = userRec ? mintFirebaseCustomToken(uid, customClaims) : null;
  const appSessionToken = userRec
    ? mintAppSessionToken({
        uid,
        email: String(userRec.email || "").trim().toLowerCase(),
        emailVerified: Boolean(userRec.emailVerified),
        role: customClaims.role || "STUDENT",
        schoolId: customClaims.schoolId || "",
        studentId: customClaims.studentId || "",
        isAnonymous: false,
        provider: "qr_login",
        scope: "portal",
      })
    : null;

  const sessionProof = createServerSignedProof(`${uid}:${ts}:${exp}:${nonce}`);
  return {
    status: 200,
    body: {
      ok: true,
      valid: true,
      status: "VALID",
      uid,
      sessionProof,
      ...(firebaseCustomToken ? { firebaseCustomToken } : {}),
      ...(appSessionToken ? { appSessionToken } : {}),
      expiresAt: new Date(exp).toISOString(),
    },
  };
}

export async function verifyStudentSecondFactorServer(
  body: any,
  clientIp = "unknown"
): Promise<{
  status: number;
  body: Record<string, any>;
}> {
  const schoolId = cleanPart(body?.schoolId);
  const studentId = cleanPart(body?.studentId);
  const factorValue = cleanPart(body?.factorValue);
  const deviceId = cleanPart(body?.deviceId);

  if (!factorValue) {
    return {
      status: 400,
      body: { ok: false, verified: false, reason: "Verification code (Full 10-digit Mobile or DOB) is required." },
    };
  }

  if (!schoolId || !studentId) {
    return {
      status: 400,
      body: { ok: false, verified: false, reason: "Missing schoolId or studentId." },
    };
  }

  const rateKey = `${schoolId}:${studentId}:${String(clientIp || "unknown")}`;
  const now = Date.now();
  const failState = secondFactorFailures.get(rateKey);
  if (failState && failState.blockedUntil > now) {
    const retrySec = Math.ceil((failState.blockedUntil - now) / 1000);
    return {
      status: 429,
      body: {
        ok: false,
        verified: false,
        reason: `Bahut baar galat jankari daali gayi. Kripya ${Math.ceil(retrySec / 60)} minute baad koshish karein.`,
      },
    };
  }

  const [rtdbStRaw, sbStRaw] = await Promise.all([
    rtdbFetchJson<any>(`schools/${schoolId}/students/${studentId}`),
    getKvDocFromSupabase<any>(`schools/${schoolId}/students/${studentId}`).catch(() => null),
  ]);
  const [rtdbSt, sbSt] = await Promise.all([
    rtdbStRaw ? decryptSchoolRecordServer(schoolId, rtdbStRaw) : null,
    sbStRaw ? decryptSchoolRecordServer(schoolId, sbStRaw) : null,
  ]);
  const studentRec = rtdbSt && sbSt ? { ...sbSt, ...rtdbSt } : rtdbSt || sbSt;
  if (!studentRec) {
    return {
      status: 404,
      body: { ok: false, verified: false, reason: "Student record central registry me nahi mila." },
    };
  }

  if (!isStudentActiveRecord(studentRec)) {
    return {
      status: 200,
      body: {
        ok: true,
        verified: false,
        status: "REVOKED",
        reason: "Student ID is inactive or revoked.",
      },
    };
  }

  const factorDigits = factorValue.replace(/\D/g, "");
  const candidatePhones = [
    studentRec.phone,
    studentRec.whatsappNo,
    studentRec.fatherPhone,
    studentRec.motherPhone,
    studentRec.emergencyPhone,
  ]
    .map((p) => String(p || "").replace(/\D/g, ""))
    .filter((p) => p.length >= 10);

  const phoneMatched =
    factorDigits.length >= 10 &&
    candidatePhones.some((p) => p.slice(-10) === factorDigits.slice(-10));

  const normalizedFactorDob = normalizeDobDigits(factorValue);
  const studentDob = normalizeDobDigits(studentRec.dateOfBirth || studentRec.dob);
  const dobMatched = Boolean(normalizedFactorDob && studentDob && normalizedFactorDob === studentDob);

  if (!phoneMatched && !dobMatched) {
    const nextCount = (failState?.count || 0) + 1;
    secondFactorFailures.set(rateKey, {
      count: nextCount,
      blockedUntil: nextCount >= 5 ? now + 15 * 60 * 1000 : 0,
    });
    return {
      status: 200,
      body: {
        ok: true,
        verified: false,
        reason: "Poora 10-digit mobile number ya janmtithi (DOB) record se match nahi hui.",
      },
    };
  }

  secondFactorFailures.delete(rateKey);
  const firebaseCustomToken = mintFirebaseCustomToken(`qr_student_${studentId}`, {
    role: "STUDENT",
    schoolId,
    studentId,
  });
  const appSessionToken = mintAppSessionToken({
    uid: `qr_student_${studentId}`,
    role: "STUDENT",
    schoolId,
    studentId,
    isAnonymous: false,
    provider: "qr_second_factor",
    scope: "portal",
  });
  const deviceChallengeToken = createServerSignedProof(`${schoolId}:${studentId}:${deviceId || "web"}:${Date.now()}`);
  return {
    status: 200,
    body: {
      ok: true,
      verified: true,
      method: phoneMatched ? "mobile" : "dob",
      deviceChallengeToken,
      ...(firebaseCustomToken ? { firebaseCustomToken } : {}),
      ...(appSessionToken ? { appSessionToken } : {}),
    },
  };
}

function isDisallowedIpAddress(ip: string): boolean {
  const cleanIp = ip.trim().toLowerCase().split("%")[0];
  const version = net.isIP(cleanIp);
  if (version === 4) {
    const parts = cleanIp.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    if (cleanIp === "::1" || cleanIp === "::" || cleanIp.startsWith("fc") || cleanIp.startsWith("fd") || cleanIp.startsWith("fe80")) {
      return true;
    }
    if (cleanIp.startsWith("::ffff:")) {
      return isDisallowedIpAddress(cleanIp.slice(7));
    }
    return false;
  }
  return true;
}

export async function fetchSafeRemoteImage(rawUrl: string): Promise<{
  status: number;
  contentType?: string;
  buffer?: Buffer;
  error?: string;
}> {
  let parsed: URL;
  try {
    parsed = new URL(String(rawUrl || "").trim());
  } catch {
    return { status: 400, error: "Invalid URL" };
  }

  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    return { status: 400, error: "Only clean HTTPS URLs are supported" };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return { status: 403, error: "Restricted host" };
  }

  if (net.isIP(host) && isDisallowedIpAddress(host)) {
    return { status: 403, error: "Restricted IP address" };
  }

  try {
    const resolved = await dns.promises.lookup(host, { all: true });
    if (!Array.isArray(resolved) || resolved.length === 0 || resolved.some((r) => isDisallowedIpAddress(r.address))) {
      return { status: 403, error: "Host resolves to non-public address" };
    }
  } catch {
    return { status: 400, error: "Unable to resolve host" };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const upstream = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "error",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!upstream.ok) {
      return { status: 404, error: "Image unavailable" };
    }

    const ct = String(upstream.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!ct.startsWith("image/") || ct === "image/svg+xml") {
      return { status: 415, error: "Unsupported image content type" };
    }

    const arrBuf = await upstream.arrayBuffer();
    if (arrBuf.byteLength > 2.5 * 1024 * 1024) {
      return { status: 413, error: "Image exceeds maximum allowed size" };
    }

    return {
      status: 200,
      contentType: ct,
      buffer: Buffer.from(arrBuf),
    };
  } catch {
    return { status: 502, error: "Failed to fetch image" };
  }
}
