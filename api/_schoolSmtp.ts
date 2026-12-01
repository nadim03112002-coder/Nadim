import crypto from "crypto";
import nodemailer from "nodemailer";
import { rtdbAdminFetch, rtdbAdminPut } from "./_firebaseAdminAuth.js";
import { getServerSecretDoc, upsertServerSecretDoc } from "./_supabaseServer.js";

const EPHEMERAL_SMTP_ENC_SECRET = crypto.randomBytes(32).toString("hex");

export interface SchoolSmtpConfigRaw {
  schoolId: string;
  enabled: boolean;
  user: string;
  pass: string;
  fromName: string;
  updatedAt: string;
  updatedBy?: string;
}

interface EncryptedSmtpEnvelope {
  v: 1;
  schoolId: string;
  enabled: boolean;
  user: string;
  fromName: string;
  iv: string;
  tag: string;
  ciphertext: string;
  updatedAt: string;
  updatedBy?: string;
}

function cleanRtdbKey(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/[.#$\[\]/]/g, "_");
}

function getSmtpCipherKey(): Buffer {
  const base =
    process.env.OTP_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.QR_TOKEN_SECRET ||
    process.env.FIREBASE_PRIVATE_KEY ||
    EPHEMERAL_SMTP_ENC_SECRET;
  return crypto.createHash("sha256").update(`school_smtp_v1:${base}`).digest();
}

function encryptPassword(plainText: string): { iv: string; tag: string; ciphertext: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getSmtpCipherKey(), iv);
  const enc = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString("base64url"),
    tag: tag.toString("base64url"),
    ciphertext: enc.toString("base64url"),
  };
}

function decryptPassword(env: { iv?: string; tag?: string; ciphertext?: string }): string {
  try {
    if (!env?.iv || !env?.tag || !env?.ciphertext) return "";
    const iv = Buffer.from(env.iv, "base64url");
    const tag = Buffer.from(env.tag, "base64url");
    const ciphertext = Buffer.from(env.ciphertext, "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", getSmtpCipherKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

export function maskEmailSafe(email?: string | null): string {
  const clean = String(email || "").trim();
  const atIdx = clean.indexOf("@");
  if (atIdx <= 0) return "";
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${"*".repeat(Math.max(4, Math.min(8, local.length - visible.length + 4)))}@${domain}`;
}

export function getGlobalFallbackSmtp(): { user: string; pass: string; fromName: string } {
  const user = String(process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();
  const pass = String(process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || "")
    .replace(/\s+/g, "")
    .trim();
  const fromName = String(process.env.SMTP_FROM_NAME || "SCHOOL+ Digital Campus").trim();
  return { user, pass, fromName };
}

export async function getSchoolSmtpConfigRaw(
  schoolId: string
): Promise<SchoolSmtpConfigRaw | null> {
  const cleanId = String(schoolId || "").trim();
  if (!cleanId) return null;
  const safeId = cleanRtdbKey(cleanId);

  const sbDoc = await getServerSecretDoc<SchoolSmtpConfigRaw>(`school_smtp_configs/${safeId}`).catch(() => null);
  if (sbDoc && sbDoc.user && sbDoc.pass) {
    return sbDoc;
  }

  const rtdbEnc = await rtdbAdminFetch<EncryptedSmtpEnvelope>(`school_smtp_configs_enc/${safeId}`).catch(
    () => null
  );
  if (rtdbEnc && rtdbEnc.user && rtdbEnc.ciphertext) {
    const plainPass = decryptPassword(rtdbEnc);
    if (plainPass) {
      return {
        schoolId: rtdbEnc.schoolId || cleanId,
        enabled: rtdbEnc.enabled !== false,
        user: rtdbEnc.user,
        pass: plainPass,
        fromName: rtdbEnc.fromName || "",
        updatedAt: rtdbEnc.updatedAt || "",
        updatedBy: rtdbEnc.updatedBy,
      };
    }
  }

  return null;
}

export async function resolveEffectiveSmtpForSchool(schoolId?: string | null): Promise<{
  user: string;
  pass: string;
  fromName: string;
  source: "school" | "global" | "none";
}> {
  const cleanId = String(schoolId || "").trim();
  if (cleanId) {
    const schoolCfg = await getSchoolSmtpConfigRaw(cleanId);
    if (schoolCfg?.enabled && schoolCfg.user && schoolCfg.pass) {
      return {
        user: schoolCfg.user,
        pass: schoolCfg.pass,
        fromName: schoolCfg.fromName || "",
        source: "school",
      };
    }
  }
  const globalCfg = getGlobalFallbackSmtp();
  if (globalCfg.user && globalCfg.pass) {
    return {
      user: globalCfg.user,
      pass: globalCfg.pass,
      fromName: globalCfg.fromName,
      source: "global",
    };
  }
  return { user: "", pass: "", fromName: "SCHOOL+ Digital Campus", source: "none" };
}

export async function getSchoolSmtpPublicConfig(schoolId: string) {
  const cleanId = String(schoolId || "").trim();
  if (!cleanId) {
    return { status: 400, body: { ok: false, error: "schoolId is required" } };
  }
  const cfg = await getSchoolSmtpConfigRaw(cleanId);
  const globalCfg = getGlobalFallbackSmtp();
  return {
    status: 200,
    body: {
      ok: true,
      schoolId: cleanId,
      enabled: Boolean(cfg?.enabled && cfg?.user && cfg?.pass),
      email: cfg?.user || "",
      maskedEmail: cfg?.user ? maskEmailSafe(cfg.user) : "",
      fromName: cfg?.fromName || "",
      hasAppPassword: Boolean(cfg?.pass),
      globalFallbackConfigured: Boolean(globalCfg.user && globalCfg.pass),
      globalFallbackMasked: globalCfg.user ? maskEmailSafe(globalCfg.user) : "",
      updatedAt: cfg?.updatedAt || null,
    },
  };
}

export async function saveSchoolSmtpConfig(input: {
  schoolId: string;
  enabled?: boolean;
  email?: string;
  appPassword?: string;
  fromName?: string;
  updatedBy?: string;
}) {
  const cleanId = String(input.schoolId || "").trim();
  if (!cleanId) {
    return { status: 400, body: { ok: false, error: "schoolId is required" } };
  }
  const safeId = cleanRtdbKey(cleanId);
  const existing = await getSchoolSmtpConfigRaw(cleanId);

  const nextEmail =
    input.email !== undefined
      ? String(input.email || "").trim().toLowerCase()
      : String(existing?.user || "").trim().toLowerCase();
  const rawNewPass = String(input.appPassword || "").replace(/\s+/g, "").trim();
  const nextPass = rawNewPass || String(existing?.pass || "").trim();
  const nextFromName =
    input.fromName !== undefined
      ? String(input.fromName || "").trim()
      : String(existing?.fromName || "").trim();
  const enabled = typeof input.enabled === "boolean" ? input.enabled : Boolean(nextEmail && nextPass);

  if (enabled) {
    if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nextEmail)) {
      return {
        status: 400,
        body: { ok: false, error: "Kripya valid Gmail / Email address daalein." },
      };
    }
    if (!nextPass || nextPass.length < 12) {
      return {
        status: 400,
        body: {
          ok: false,
          error: "16-digit Google App Password daalein (spaces bina bhi chalega).",
        },
      };
    }
  }

  const nowIso = new Date().toISOString();
  const rawPayload: SchoolSmtpConfigRaw = {
    schoolId: cleanId,
    enabled,
    user: nextEmail,
    pass: nextPass,
    fromName: nextFromName,
    updatedAt: nowIso,
    updatedBy: input.updatedBy || "school_admin",
  };

  const enc = encryptPassword(nextPass || "disabled");
  const encEnvelope: EncryptedSmtpEnvelope = {
    v: 1,
    schoolId: cleanId,
    enabled,
    user: nextEmail,
    fromName: nextFromName,
    iv: enc.iv,
    tag: enc.tag,
    ciphertext: enc.ciphertext,
    updatedAt: nowIso,
    updatedBy: input.updatedBy || "school_admin",
  };

  const [sbOk, rtdbOk] = await Promise.all([
    upsertServerSecretDoc(`school_smtp_configs/${safeId}`, rawPayload).catch(() => false),
    rtdbAdminPut(`school_smtp_configs_enc/${safeId}`, encEnvelope).catch(() => false),
  ]);

  if (!sbOk && !rtdbOk) {
    return {
      status: 500,
      body: { ok: false, error: "School SMTP config database me save nahi ho paya." },
    };
  }

  // Save safe non-secret indicator flags on school profile
  const publicPatch = {
    smtpConfigured: Boolean(enabled && nextEmail && nextPass),
    smtpMaskedEmail: enabled && nextEmail ? maskEmailSafe(nextEmail) : "",
  };
  await Promise.allSettled([
    rtdbAdminPut(`schools/${cleanId}/smtpConfigured`, publicPatch.smtpConfigured),
    rtdbAdminPut(`schools/${cleanId}/smtpMaskedEmail`, publicPatch.smtpMaskedEmail),
    rtdbAdminPut(`schools_profiles/${cleanId}/smtpConfigured`, publicPatch.smtpConfigured),
    rtdbAdminPut(`schools_profiles/${cleanId}/smtpMaskedEmail`, publicPatch.smtpMaskedEmail),
  ]);

  return {
    status: 200,
    body: {
      ok: true,
      schoolId: cleanId,
      enabled: publicPatch.smtpConfigured,
      email: nextEmail,
      maskedEmail: publicPatch.smtpMaskedEmail,
      fromName: nextFromName,
      hasAppPassword: Boolean(nextPass),
      updatedAt: nowIso,
    },
  };
}

export async function testSchoolSmtpConnection(input: {
  schoolId: string;
  email?: string;
  appPassword?: string;
}) {
  const cleanId = String(input.schoolId || "").trim();
  const existing = cleanId ? await getSchoolSmtpConfigRaw(cleanId) : null;
  const user = String(input.email || existing?.user || "").trim().toLowerCase();
  const pass = String(input.appPassword || existing?.pass || "")
    .replace(/\s+/g, "")
    .trim();

  if (!user || !pass) {
    return {
      status: 400,
      body: { ok: false, error: "Test karne ke liye Gmail ID aur 16-digit App Password daalein." },
    };
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 9000,
    greetingTimeout: 9000,
    socketTimeout: 10000,
  });

  try {
    await transporter.verify();
    return {
      status: 200,
      body: {
        ok: true,
        verified: true,
        message: `✅ ${maskEmailSafe(user)} ka Gmail SMTP connection bilkul sahi kaam kar raha hai!`,
      },
    };
  } catch (err: any) {
    const rawMsg = String(err?.message || "");
    const isAuthFail =
      err?.code === "EAUTH" ||
      err?.responseCode === 535 ||
      rawMsg.includes("535") ||
      rawMsg.toLowerCase().includes("username and password not accepted") ||
      rawMsg.toLowerCase().includes("invalid login");

    return {
      status: 400,
      body: {
        ok: false,
        verified: false,
        error: isAuthFail
          ? `Gmail App Password reject hua (${maskEmailSafe(user)}). Check karein ki 2-Step Verification ON ho aur usi account ka 16-digit App Password dala gaya ho.`
          : `SMTP connection error: ${rawMsg || "Network timeout"}`,
      },
    };
  }
}
