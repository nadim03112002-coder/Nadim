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
  host?: string;
  port?: number;
  fromEmail?: string;
  updatedAt: string;
  updatedBy?: string;
}

interface EncryptedSmtpEnvelope {
  v: 1;
  schoolId: string;
  enabled: boolean;
  user: string;
  fromName: string;
  host?: string;
  port?: number;
  fromEmail?: string;
  iv: string;
  tag: string;
  ciphertext: string;
  updatedAt: string;
  updatedBy?: string;
}

const ALLOWED_SMTP_PORTS = new Set([465, 587, 2525]);

export function sanitizeHeaderValue(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[\r\n<>"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function validatePublicSmtpHost(raw: unknown): { ok: true; host: string } | { ok: false; error: string } {
  const host = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (!host) return { ok: true, host: "smtp.gmail.com" };
  if (host.length > 180 || !/^[a-z0-9.-]+$/.test(host) || !host.includes(".") || host.startsWith(".") || host.endsWith(".")) {
    return { ok: false, error: "Valid public SMTP host daalein (jaise smtp.gmail.com ya smtp-relay.brevo.com)." };
  }
  // Reject raw IPv4/IPv6 or local/private hosts to prevent SSRF
  if (
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".lan")
  ) {
    return { ok: false, error: "Private ya local SMTP host allowed nahi hai." };
  }
  return { ok: true, host };
}

export function normalizeSmtpPort(raw: unknown, host = "smtp.gmail.com"): number {
  const parsed = Number(raw);
  if (Number.isInteger(parsed) && ALLOWED_SMTP_PORTS.has(parsed)) {
    return parsed;
  }
  return host === "smtp.gmail.com" ? 465 : 587;
}

export function createSmtpTransport(cfg: {
  user: string;
  pass: string;
  host?: string;
  port?: number;
}) {
  const hostCheck = validatePublicSmtpHost(cfg.host);
  const host = hostCheck.ok ? hostCheck.host : "smtp.gmail.com";
  const port = normalizeSmtpPort(cfg.port, host);
  const secure = port === 465;
  return nodemailer.createTransport({
    host,
    port,
    secure,
    ...(port === 587 ? { requireTLS: true } : {}),
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 12000,
  });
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

export function getGlobalFallbackSmtp(): {
  user: string;
  pass: string;
  fromName: string;
  host: string;
  port: number;
  fromEmail: string;
} {
  const user = String(process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();
  const pass = String(process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || "")
    .replace(/\s+/g, "")
    .trim();
  const fromName = String(process.env.SMTP_FROM_NAME || "School Digital Campus").trim();
  const hostCheck = validatePublicSmtpHost(process.env.SMTP_HOST);
  const host = hostCheck.ok ? hostCheck.host : "smtp.gmail.com";
  const port = normalizeSmtpPort(process.env.SMTP_PORT, host);
  const rawFromEmail = String(process.env.SMTP_FROM_EMAIL || "").trim().toLowerCase();
  const fromEmail =
    host !== "smtp.gmail.com" && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawFromEmail)
      ? rawFromEmail
      : user;
  return { user, pass, fromName, host, port, fromEmail };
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
        host: rtdbEnc.host,
        port: rtdbEnc.port,
        fromEmail: rtdbEnc.fromEmail,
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
  host: string;
  port: number;
  fromEmail: string;
  source: "school" | "global" | "none";
}> {
  const cleanId = String(schoolId || "").trim();
  if (cleanId) {
    const schoolCfg = await getSchoolSmtpConfigRaw(cleanId);
    if (schoolCfg?.enabled && schoolCfg.user && schoolCfg.pass) {
      const hostCheck = validatePublicSmtpHost(schoolCfg.host);
      const host = hostCheck.ok ? hostCheck.host : "smtp.gmail.com";
      const port = normalizeSmtpPort(schoolCfg.port, host);
      const rawFrom = String(schoolCfg.fromEmail || "").trim().toLowerCase();
      const fromEmail =
        host !== "smtp.gmail.com" && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawFrom)
          ? rawFrom
          : schoolCfg.user;
      return {
        user: schoolCfg.user,
        pass: schoolCfg.pass,
        fromName: schoolCfg.fromName || "",
        host,
        port,
        fromEmail,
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
      host: globalCfg.host,
      port: globalCfg.port,
      fromEmail: globalCfg.fromEmail,
      source: "global",
    };
  }
  return {
    user: "",
    pass: "",
    fromName: "School Digital Campus",
    host: "smtp.gmail.com",
    port: 465,
    fromEmail: "",
    source: "none",
  };
}

export async function getSchoolSmtpPublicConfig(schoolId: string) {
  const cleanId = String(schoolId || "").trim();
  if (!cleanId) {
    return { status: 400, body: { ok: false, error: "schoolId is required" } };
  }
  const cfg = await getSchoolSmtpConfigRaw(cleanId);
  const globalCfg = getGlobalFallbackSmtp();
  const host = cfg?.host || "smtp.gmail.com";
  const port = normalizeSmtpPort(cfg?.port, host);
  return {
    status: 200,
    body: {
      ok: true,
      schoolId: cleanId,
      enabled: Boolean(cfg?.enabled && cfg?.user && cfg?.pass),
      email: cfg?.user || "",
      maskedEmail: cfg?.user ? maskEmailSafe(cfg.user) : "",
      fromName: cfg?.fromName || "",
      host,
      port,
      fromEmail: cfg?.fromEmail || "",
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
  host?: string;
  port?: number | string;
  fromEmail?: string;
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
  const rawNewPass = String(input.appPassword || "").trim();
  const hostInput = input.host !== undefined ? input.host : existing?.host;
  const hostCheck = validatePublicSmtpHost(hostInput);
  if (!hostCheck.ok) {
    return { status: 400, body: { ok: false, error: hostCheck.error } };
  }
  const nextHost = hostCheck.host;
  const nextPort = normalizeSmtpPort(
    input.port !== undefined && String(input.port).trim() !== "" ? input.port : existing?.port,
    nextHost
  );
  const nextPass =
    (nextHost === "smtp.gmail.com" ? rawNewPass.replace(/\s+/g, "") : rawNewPass) ||
    String(existing?.pass || "").trim();
  const nextFromName = sanitizeHeaderValue(
    input.fromName !== undefined ? input.fromName : existing?.fromName || ""
  );
  const rawFromEmail =
    input.fromEmail !== undefined
      ? String(input.fromEmail || "").trim().toLowerCase()
      : String(existing?.fromEmail || "").trim().toLowerCase();
  if (rawFromEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawFromEmail)) {
    return { status: 400, body: { ok: false, error: "Kripya valid Sender From Email address daalein." } };
  }
  const nextFromEmail = nextHost === "smtp.gmail.com" ? "" : rawFromEmail;
  const enabled = typeof input.enabled === "boolean" ? input.enabled : Boolean(nextEmail && nextPass);

  if (enabled) {
    if (!nextEmail) {
      return {
        status: 400,
        body: { ok: false, error: "Kripya valid SMTP Login / Gmail ID daalein." },
      };
    }
    if (nextHost === "smtp.gmail.com" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nextEmail)) {
      return {
        status: 400,
        body: { ok: false, error: "Kripya valid Gmail / Email address daalein." },
      };
    }
    if (!nextPass || (nextHost === "smtp.gmail.com" && nextPass.length < 12)) {
      return {
        status: 400,
        body: {
          ok: false,
          error:
            nextHost === "smtp.gmail.com"
              ? "16-digit Google App Password daalein (spaces bina bhi chalega)."
              : "Valid SMTP Password / API Key daalein.",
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
    host: nextHost,
    port: nextPort,
    ...(nextFromEmail ? { fromEmail: nextFromEmail } : {}),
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
    host: nextHost,
    port: nextPort,
    ...(nextFromEmail ? { fromEmail: nextFromEmail } : {}),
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
    smtpMaskedEmail: enabled && (nextFromEmail || nextEmail) ? maskEmailSafe(nextFromEmail || nextEmail) : "",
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
      host: nextHost,
      port: nextPort,
      fromEmail: nextFromEmail,
      hasAppPassword: Boolean(nextPass),
      updatedAt: nowIso,
    },
  };
}

export async function testSchoolSmtpConnection(input: {
  schoolId: string;
  email?: string;
  appPassword?: string;
  host?: string;
  port?: number | string;
}) {
  const cleanId = String(input.schoolId || "").trim();
  const existing = cleanId ? await getSchoolSmtpConfigRaw(cleanId) : null;
  const hostCheck = validatePublicSmtpHost(input.host !== undefined ? input.host : existing?.host);
  if (!hostCheck.ok) {
    return { status: 400, body: { ok: false, verified: false, error: hostCheck.error } };
  }
  const host = hostCheck.host;
  const port = normalizeSmtpPort(
    input.port !== undefined && String(input.port).trim() !== "" ? input.port : existing?.port,
    host
  );
  const user = String(input.email || existing?.user || "").trim().toLowerCase();
  const rawPass = String(input.appPassword || existing?.pass || "").trim();
  const pass = host === "smtp.gmail.com" ? rawPass.replace(/\s+/g, "") : rawPass;

  if (!user || !pass) {
    return {
      status: 400,
      body: { ok: false, error: "Test karne ke liye SMTP / Gmail ID aur Password daalein." },
    };
  }

  const transporter = createSmtpTransport({ user, pass, host, port });

  try {
    await transporter.verify();
    return {
      status: 200,
      body: {
        ok: true,
        verified: true,
        message: `✅ ${maskEmailSafe(user)} (${host}:${port}) ka SMTP connection bilkul sahi kaam kar raha hai!`,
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
          ? host === "smtp.gmail.com"
            ? `Gmail App Password reject hua (${maskEmailSafe(user)}). Check karein ki 2-Step Verification ON ho aur usi account ka 16-digit App Password dala gaya ho.`
            : `SMTP login/password reject hua (${host}). Credentials verify karein.`
          : `SMTP connection error (${host}:${port}): ${rawMsg || "Network timeout"}`,
      },
    };
  }
}
