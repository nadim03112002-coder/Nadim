import crypto from "crypto";
import { resolveSchoolBranding } from "./_schoolBranding.js";
import {
  createSmtpTransport,
  resolveEffectiveSmtpForSchool,
  sanitizeHeaderValue,
} from "./_schoolSmtp.js";
import {
  SUPERADMIN_EMAIL,
  createFirebaseAuthUser,
  isSchoolAdminRoleValue,
  lookupFirebaseAuthUserByEmail,
  mintAppSessionToken,
  mintFirebaseCustomToken,
  rtdbAdminFetch,
  rtdbAdminFindAllUsersByEmail,
  rtdbAdminFindUserByEmail,
  rtdbAdminPut,
  updateFirebaseAuthUser,
} from "./_firebaseAdminAuth.js";
import {
  fetchAllSchoolsFromSupabase,
  findAllSupabaseUsersByEmailServer,
  findSupabaseUserByEmailServer,
  getServerSecretDoc,
  queryKvCollectionFromSupabase,
  upsertKvDocInSupabase,
  upsertServerSecretDoc,
  upsertSupabaseUserServer,
} from "./_supabaseServer.js";

const EPHEMERAL_OTP_SECRET = crypto.randomBytes(32).toString("hex");
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_RESEND_WAIT_STEPS_SEC = [10 * 60, 60 * 60, 24 * 60 * 60] as const; // 10 min -> 1 hour -> 24 hours
const OTP_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_OTP_SENDS_PER_DAY = OTP_RESEND_WAIT_STEPS_SEC.length;
const MAX_VERIFY_ATTEMPTS = 5;

const BLOCKED_DISPOSABLE_DOMAINS = new Set([
  "tempmail.com",
  "throwawaymail.com",
  "mailinator.com",
  "yopmail.com",
  "10minutemail.com",
  "guerrillamail.com",
  "sharklasers.com",
  "getairmail.com",
  "example.com",
  "demo-school.example",
]);

type OtpPurpose = "login" | "signup" | "recovery";

interface OtpChallengeRecord {
  cid: string;
  email: string;
  purpose: OtpPurpose;
  otpHash: string;
  expiresAt: number;
  attempts: number;
  used: boolean;
  createdAt: number;
}

interface OtpCooldownState {
  count: number;
  until: number;
  windowResetAt: number;
  lastSentAt: number;
}

const memoryChallenges = new Map<string, OtpChallengeRecord>();
const memoryCooldowns = new Map<string, OtpCooldownState>();

function getOtpSigningSecret(): string {
  return (
    process.env.OTP_SECRET ||
    process.env.QR_TOKEN_SECRET ||
    process.env.SESSION_SECRET ||
    EPHEMERAL_OTP_SECRET
  );
}

function getSmtpConfig() {
  const user = String(process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();
  const pass = String(process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || "")
    .replace(/\s+/g, "")
    .trim();
  const fromName = String(process.env.SMTP_FROM_NAME || "SCHOOL+ Digital Campus").trim();
  return { user, pass, fromName };
}

export function maskEmailAddress(email?: string | null): string {
  const clean = String(email || "").trim();
  const atIdx = clean.indexOf("@");
  if (atIdx <= 0) return "";
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  const visiblePrefix = local.slice(0, Math.min(2, local.length));
  return `${visiblePrefix}${"*".repeat(Math.max(4, Math.min(8, local.length - visiblePrefix.length + 4)))}@${domain}`;
}

function normalizeEmail(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .toLowerCase();
}

function normalizePurpose(raw: unknown): OtpPurpose {
  const val = String(raw ?? "").trim().toLowerCase();
  if (val === "signup") return "signup";
  if (val === "recovery" || val === "forgot_password" || val === "forgot-password" || val === "reset") {
    return "recovery";
  }
  return "login";
}

function formatOtpWaitHinglish(totalSeconds: number): string {
  const sec = Math.max(1, Math.ceil(totalSeconds));
  if (sec >= 3600) {
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs} hour${hrs > 1 ? "s" : ""}`;
  }
  if (sec >= 60) {
    const mins = Math.floor(sec / 60);
    const remSec = sec % 60;
    return remSec > 0 ? `${mins}m ${remSec}s` : `${mins} minute${mins > 1 ? "s" : ""}`;
  }
  return `${sec} second${sec > 1 ? "s" : ""}`;
}

function validateDeliverableEmail(email: string): { ok: true } | { ok: false; error: string } {
  if (!email || email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { ok: false, error: "Kripya valid Email / Gmail address daalein." };
  }
  const domain = email.split("@")[1] || "";
  if (
    BLOCKED_DISPOSABLE_DOMAINS.has(domain) ||
    domain.endsWith(".internal") ||
    domain.endsWith(".example") ||
    domain === "nsta.app" ||
    domain === "school.edu.in"
  ) {
    return { ok: false, error: "Yeh temporary ya internal email hai. Kripya apna real Gmail / Email ID daalein." };
  }
  return { ok: true };
}

function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatReadableBrandName(raw: string): string {
  const clean = sanitizeHeaderValue(raw);
  if (!clean) return "School Portal";
  const letters = clean.replace(/[^A-Za-z]/g, "");
  // Avoid ALL-CAPS shouting in From/Subject (major Gmail spam trigger)
  if (letters.length >= 4 && letters === letters.toUpperCase()) {
    return clean
      .toLowerCase()
      .replace(/\b([a-z])/g, (_, ch: string) => ch.toUpperCase());
  }
  return clean;
}

function hashOtpCode(cid: string, email: string, purpose: OtpPurpose, otp: string): string {
  return crypto
    .createHmac("sha256", getOtpSigningSecret())
    .update(`${cid}|${email}|${purpose}|${otp}`)
    .digest("hex");
}

function signChallengePayload(payload: {
  cid: string;
  email: string;
  purpose: OtpPurpose;
  otpHash: string;
  exp: number;
}): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getOtpSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyChallengeToken(
  token: string
): { cid: string; email: string; purpose: OtpPurpose; otpHash: string; exp: number } | null {
  try {
    const [encoded, sig] = String(token || "").split(".");
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac("sha256", getOtpSigningSecret())
      .update(encoded)
      .digest("base64url");
    const sigBuf = Buffer.from(sig, "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed?.cid || !parsed?.email || !parsed?.otpHash || !parsed?.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, "hex");
    const bufB = Buffer.from(b, "hex");
    if (bufA.length === 0 || bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function pruneExpiredMemoryState(now = Date.now()): void {
  if (memoryChallenges.size > 300) {
    for (const [key, rec] of memoryChallenges.entries()) {
      if (rec.expiresAt <= now || rec.used) memoryChallenges.delete(key);
    }
  }
  if (memoryCooldowns.size > 300) {
    for (const [key, state] of memoryCooldowns.entries()) {
      if ((state.until || 0) <= now && (state.windowResetAt || 0) <= now) {
        memoryCooldowns.delete(key);
      }
    }
  }
}

async function rtdbGetJson<T = any>(rtdbPath: string): Promise<T | null> {
  const sbSecret = await getServerSecretDoc<T>(rtdbPath);
  if (sbSecret !== null) return sbSecret;
  return rtdbAdminFetch<T>(rtdbPath);
}

async function rtdbPutJson(rtdbPath: string, payload: unknown): Promise<void> {
  if (payload && typeof payload === "object") {
    void upsertServerSecretDoc(rtdbPath, payload as Record<string, any>);
  }
  await rtdbAdminPut(rtdbPath, payload);
}

export async function getEmailOtpStatus(opts?: {
  schoolQuery?: string;
  origin?: string;
}): Promise<{
  ok: true;
  configured: boolean;
  enabled: boolean;
  maskedSender: string;
  fromName: string;
  source: "school" | "global" | "none";
  schoolId: string;
  cooldownSeconds: number;
  resendLadderSeconds: number[];
  expiryMinutes: number;
}> {
  const schoolQuery = String(opts?.schoolQuery || "").trim();
  const origin = String(opts?.origin || "").trim();
  let resolvedSchoolId = schoolQuery;
  let resolvedSchoolName = "";
  if (schoolQuery || origin) {
    const branding = await resolveSchoolBranding({
      origin: origin || "https://lmps27.vercel.app",
      schoolQuery,
    }).catch(() => null);
    if (branding?.matchedByDomain || branding?.matchedByQuery) {
      resolvedSchoolId = branding.school.id;
      resolvedSchoolName = branding.school.name || "";
    }
  }
  const effective = await resolveEffectiveSmtpForSchool(resolvedSchoolId);
  const configured = Boolean(effective.user && effective.pass);
  return {
    ok: true,
    configured,
    enabled: configured,
    maskedSender: configured ? maskEmailAddress(effective.user) : "",
    fromName: effective.fromName || resolvedSchoolName || "SCHOOL+ Digital Campus",
    source: effective.source,
    schoolId: resolvedSchoolId || "",
    cooldownSeconds: OTP_RESEND_WAIT_STEPS_SEC[0],
    resendLadderSeconds: [...OTP_RESEND_WAIT_STEPS_SEC],
    expiryMinutes: Math.round(OTP_EXPIRY_MS / 60000),
  };
}

export async function sendEmailOtpHandler(
  rawBody: any,
  requestOrigin?: string
): Promise<{ status: number; body: any }> {
  pruneExpiredMemoryState();
  const email = normalizeEmail(rawBody?.email);
  const purpose = normalizePurpose(rawBody?.purpose);

  if (purpose === "login") {
    return {
      status: 400,
      body: {
        ok: false,
        error: "OTP login band kar diya gaya hai. Kripya Email aur Password se login karein. OTP sirf Create Account aur Forgot Password par available hai.",
      },
    };
  }

  const validEmail = validateDeliverableEmail(email);
  if (!validEmail.ok) {
    return { status: 400, body: { ok: false, error: validEmail.error } };
  }

  const publicOrigin = (
    requestOrigin ||
    process.env.PUBLIC_APP_ORIGIN ||
    "https://lmps27.vercel.app"
  ).replace(/\/+$/, "");
  const schoolQuery = String(rawBody?.schoolId || rawBody?.school || "").trim();
  const branding = await resolveSchoolBranding({
    origin: publicOrigin,
    schoolQuery,
    forceRefresh: Boolean(schoolQuery || requestOrigin),
  }).catch(() => null);

  const resolvedSchoolId =
    branding?.matchedByDomain || branding?.matchedByQuery || schoolQuery
      ? branding?.school?.id || schoolQuery
      : "";
  const effectiveSmtp = await resolveEffectiveSmtpForSchool(resolvedSchoolId);
  const { user, pass, host, port, fromEmail } = effectiveSmtp;
  const fromName =
    effectiveSmtp.source === "school"
      ? effectiveSmtp.fromName || branding?.school?.name || "School Digital Campus"
      : effectiveSmtp.fromName || getSmtpConfig().fromName;

  if (!user || !pass) {
    return {
      status: 503,
      body: {
        ok: false,
        configured: false,
        error: "Email OTP service abhi configure nahi hai. Kripya School Admin / Super Admin settings me Gmail SMTP key daalein.",
      },
    };
  }

  const emailHash = crypto.createHash("sha256").update(email).digest("hex").slice(0, 24);
  const now = Date.now();
  const memState = memoryCooldowns.get(emailHash) || null;
  const remoteState = await rtdbGetJson<OtpCooldownState>(`system_otp_cooldowns/${emailHash}`);
  let cooldownState: OtpCooldownState | null = null;
  if (memState && remoteState) {
    cooldownState = (remoteState.lastSentAt || 0) > (memState.lastSentAt || 0) ? remoteState : memState;
  } else {
    cooldownState = remoteState || memState;
  }

  if (
    cooldownState &&
    (now >= Number(cooldownState.windowResetAt || 0) ||
      (Number(cooldownState.count || 0) >= MAX_OTP_SENDS_PER_DAY && now >= Number(cooldownState.until || 0)))
  ) {
    cooldownState = null;
  }

  if (cooldownState && Number(cooldownState.until || 0) > now) {
    const retryAfter = Math.max(1, Math.ceil((Number(cooldownState.until) - now) / 1000));
    const sendCount = Math.max(1, Number(cooldownState.count || 1));
    const waitLabel = formatOtpWaitHinglish(retryAfter);
    return {
      status: 429,
      body: {
        ok: false,
        retryAfter,
        sendCount,
        maxSends: MAX_OTP_SENDS_PER_DAY,
        cooldownUntil: Number(cooldownState.until),
        error:
          sendCount >= MAX_OTP_SENDS_PER_DAY
            ? `Aaj ke ${MAX_OTP_SENDS_PER_DAY} OTP bheje ja chuke hain. Suraksha ke liye agla OTP ${waitLabel} baad bhej sakte hain.`
            : `Kripya ${waitLabel} baad dubara OTP bhejein.`,
      },
    };
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const cid = crypto.randomBytes(12).toString("hex");
  const expiresAt = now + OTP_EXPIRY_MS;
  const otpHash = hashOtpCode(cid, email, purpose, otp);
  const challengeToken = signChallengePayload({
    cid,
    email,
    purpose,
    otpHash,
    exp: expiresAt,
  });

  const record: OtpChallengeRecord = {
    cid,
    email,
    purpose,
    otpHash,
    expiresAt,
    attempts: 0,
    used: false,
    createdAt: now,
  };

  const schoolMeta = branding?.school;
  const rawSchoolName = String(schoolMeta?.name || fromName || "Life Maker Public School").trim();
  const displaySchoolName = formatReadableBrandName(rawSchoolName);
  const cleanFromDisplayName = formatReadableBrandName(fromName || rawSchoolName);
  const displayAddress = sanitizeHeaderValue(
    schoolMeta?.address || "Dharaka Market, Affour, Nagra, Saran"
  );
  const displayHelpline = sanitizeHeaderValue(schoolMeta?.phone || "9525400122, 9835763641");

  const senderAddress = fromEmail || user;
  const purposeLabel =
    purpose === "signup"
      ? "Account Registration"
      : purpose === "recovery"
      ? "Password Reset"
      : "Account Verification";

  const subjectLine =
    purpose === "signup"
      ? `${otp} is your ${displaySchoolName} registration code`
      : purpose === "recovery"
      ? `${otp} is your ${displaySchoolName} password reset code`
      : `${otp} is your ${displaySchoolName} verification code`;

  const actionIntroText =
    purpose === "signup"
      ? `Use the verification code below to complete your new account registration on ${displaySchoolName}:`
      : purpose === "recovery"
      ? `Use the verification code below to reset your password for ${displaySchoolName}:`
      : `Use the verification code below to verify your account on ${displaySchoolName}:`;

  const safeSchoolName = escapeHtml(displaySchoolName);
  const safePurposeLabel = escapeHtml(purposeLabel);
  const safeAddress = escapeHtml(displayAddress);
  const safeHelpline = escapeHtml(displayHelpline);
  const safeActionIntro = escapeHtml(actionIntroText);

  const plainTextBody = [
    `Hello,`,
    ``,
    actionIntroText,
    ``,
    `Verification Code: ${otp}`,
    ``,
    `This code is valid for 10 minutes and can only be used once.`,
    `For your security, do not share this code with anyone.`,
    ``,
    `If you did not request this code, you can safely ignore this email.`,
    ``,
    `Regards,`,
    displaySchoolName,
    ...(displayAddress ? [displayAddress] : []),
    ...(displayHelpline ? [`Helpline: ${displayHelpline}`] : []),
  ].join("\n");

  // Clean, lightweight, light-mode transactional HTML with zero binary attachments
  // and zero external promotional/social links for maximum Primary Inbox placement.
  const htmlBody = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subjectLine)}</title>
</head>
<body style="margin: 0; padding: 24px 12px; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1f2937;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width: 520px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px;">
    <tr>
      <td style="padding: 24px 28px 16px; border-bottom: 1px solid #f1f5f9;">
        <div style="font-size: 16px; font-weight: 700; color: #111827; line-height: 1.3;">${safeSchoolName}</div>
        <div style="font-size: 12px; color: #6b7280; margin-top: 2px;">${safePurposeLabel}</div>
      </td>
    </tr>
    <tr>
      <td style="padding: 24px 28px;">
        <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.6; color: #111827;">Hello,</p>
        <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #374151;">${safeActionIntro}</p>
        <div style="margin: 0 0 20px; padding: 16px 20px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; text-align: center;">
          <div style="font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #0f172a; font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;">${otp}</div>
        </div>
        <p style="margin: 0 0 10px; font-size: 13px; line-height: 1.6; color: #4b5563;">
          This code expires in <strong>10 minutes</strong> and can only be used once. Do not share this code with anyone.
        </p>
        <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #6b7280;">
          If you did not request this code, you can safely ignore this message.
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding: 16px 28px 22px; border-top: 1px solid #f1f5f9; font-size: 12px; line-height: 1.5; color: #6b7280;">
        <div style="font-weight: 600; color: #374151;">${safeSchoolName}</div>
        ${safeAddress ? `<div>${safeAddress}</div>` : ""}
        ${safeHelpline ? `<div>Helpline: ${safeHelpline}</div>` : ""}
      </td>
    </tr>
  </table>
</body>
</html>`;

  const transporter = createSmtpTransport({ user, pass, host, port });

  try {
    await transporter.sendMail({
      from: `"${cleanFromDisplayName}" <${senderAddress}>`,
      replyTo: senderAddress,
      to: email,
      subject: subjectLine,
      text: plainTextBody,
      html: htmlBody,
      headers: {
        "Auto-Submitted": "auto-generated",
        "X-Auto-Response-Suppress": "OOF, AutoReply",
      },
    });
  } catch (err: any) {
    const rawMsg = String(err?.message || "");
    const isAuthFail =
      err?.code === "EAUTH" ||
      err?.responseCode === 535 ||
      rawMsg.includes("535") ||
      rawMsg.toLowerCase().includes("username and password not accepted") ||
      rawMsg.toLowerCase().includes("invalid login");

    if (isAuthFail) {
      return {
        status: 502,
        body: {
          ok: false,
          error: `Gmail App Password reject ho gaya (${maskEmailAddress(user)}, ${pass.length} chars). Check karein ki 16-digit App Password usi Gmail account (${maskEmailAddress(user)}) ka ho jisme 2-Step Verification ON ho, aur change karne ke baad server/Vercel Redeploy karein.`,
        },
      };
    }

    return {
      status: 502,
      body: {
        ok: false,
        error: "Email OTP bhejne me network/SMTP samasya aayi. Kripya kuch der baad dubara koshish karein.",
      },
    };
  }

  const prevCount =
    cooldownState && now < Number(cooldownState.windowResetAt || 0)
      ? Math.max(0, Number(cooldownState.count || 0))
      : 0;
  const nextCount = Math.min(MAX_OTP_SENDS_PER_DAY, prevCount + 1);
  const nextCooldownSec =
    OTP_RESEND_WAIT_STEPS_SEC[Math.min(prevCount, OTP_RESEND_WAIT_STEPS_SEC.length - 1)];
  const nextCooldownUntil = now + nextCooldownSec * 1000;
  const nextWindowResetAt =
    prevCount === 0 || !cooldownState?.windowResetAt || now >= Number(cooldownState.windowResetAt)
      ? Math.max(now + OTP_WINDOW_MS, nextCooldownUntil)
      : Math.max(Number(cooldownState.windowResetAt), nextCooldownUntil);

  const nextCooldownState: OtpCooldownState = {
    count: nextCount,
    until: nextCooldownUntil,
    windowResetAt: nextWindowResetAt,
    lastSentAt: now,
  };

  memoryChallenges.set(cid, record);
  memoryCooldowns.set(emailHash, nextCooldownState);

  await Promise.allSettled([
    rtdbPutJson(`system_email_otps/${cid}`, record),
    rtdbPutJson(`system_otp_cooldowns/${emailHash}`, nextCooldownState),
  ]);

  return {
    status: 200,
    body: {
      ok: true,
      email,
      maskedEmail: maskEmailAddress(email),
      purpose,
      challengeToken,
      cooldownSeconds: nextCooldownSec,
      cooldownUntil: nextCooldownUntil,
      sendCount: nextCount,
      maxSends: MAX_OTP_SENDS_PER_DAY,
      nextWaitLabel: formatOtpWaitHinglish(nextCooldownSec),
      expiresAt,
    },
  };
}

export async function verifyEmailOtpHandler(rawBody: any): Promise<{ status: number; body: any }> {
  pruneExpiredMemoryState();
  const email = normalizeEmail(rawBody?.email);
  const purpose = normalizePurpose(rawBody?.purpose);
  const otp = String(rawBody?.otp ?? "")
    .replace(/\D/g, "")
    .trim();
  const challengeToken = String(rawBody?.challengeToken ?? "").trim();

  if (purpose === "login") {
    return {
      status: 400,
      body: { ok: false, verified: false, error: "OTP sirf Create Account aur Forgot Password ke liye hai." },
    };
  }

  const validEmail = validateDeliverableEmail(email);
  if (!validEmail.ok) {
    return { status: 400, body: { ok: false, verified: false, error: validEmail.error } };
  }

  if (otp.length !== 6) {
    return { status: 400, body: { ok: false, verified: false, error: "Kripya 6-digit OTP daalein." } };
  }

  const tokenPayload = verifyChallengeToken(challengeToken);
  if (!tokenPayload) {
    return {
      status: 400,
      body: { ok: false, verified: false, error: "OTP session expire ya invalid ho gaya hai. Kripya naya OTP mangwayein." },
    };
  }

  if (tokenPayload.email !== email || tokenPayload.purpose !== purpose) {
    return {
      status: 400,
      body: { ok: false, verified: false, error: "Email ya OTP session match nahi kar raha. Naya OTP bhejein." },
    };
  }

  const now = Date.now();
  if (now > Number(tokenPayload.exp)) {
    return {
      status: 400,
      body: { ok: false, verified: false, error: "OTP expire ho chuka hai. Kripya naya OTP mangwayein." },
    };
  }

  let stored = memoryChallenges.get(tokenPayload.cid) || null;
  if (!stored) {
    stored = await rtdbGetJson<OtpChallengeRecord>(`system_email_otps/${tokenPayload.cid}`);
  }

  if (stored?.used) {
    return {
      status: 400,
      body: { ok: false, verified: false, error: "Yeh OTP pehle hi use ho chuka hai. Naya OTP bhejein." },
    };
  }

  const currentAttempts = Number(stored?.attempts || 0);
  if (currentAttempts >= MAX_VERIFY_ATTEMPTS) {
    return {
      status: 429,
      body: { ok: false, verified: false, error: "Bahut baar galat OTP daala gaya. Kripya naya OTP bhejein." },
    };
  }

  const candidateHash = hashOtpCode(tokenPayload.cid, email, purpose, otp);
  const expectedHash = stored?.otpHash || tokenPayload.otpHash;
  const matches = safeEqualHex(candidateHash, expectedHash);

  if (!matches) {
    const updatedRecord: OtpChallengeRecord = stored
      ? { ...stored, attempts: currentAttempts + 1 }
      : {
          cid: tokenPayload.cid,
          email,
          purpose,
          otpHash: tokenPayload.otpHash,
          expiresAt: tokenPayload.exp,
          attempts: currentAttempts + 1,
          used: false,
          createdAt: now,
        };
    memoryChallenges.set(tokenPayload.cid, updatedRecord);
    void rtdbPutJson(`system_email_otps/${tokenPayload.cid}`, updatedRecord);
    const remaining = Math.max(0, MAX_VERIFY_ATTEMPTS - updatedRecord.attempts);
    return {
      status: 400,
      body: {
        ok: false,
        verified: false,
        error:
          remaining > 0
            ? `OTP galat hai. (${remaining} chance bacha hai)`
            : "Bahut baar galat OTP daala gaya. Kripya naya OTP bhejein.",
      },
    };
  }

  const consumedRecord: OtpChallengeRecord = {
    cid: tokenPayload.cid,
    email,
    purpose,
    otpHash: expectedHash,
    expiresAt: tokenPayload.exp,
    attempts: currentAttempts,
    used: true,
    createdAt: stored?.createdAt || now,
  };
  memoryChallenges.set(tokenPayload.cid, consumedRecord);
  await rtdbPutJson(`system_email_otps/${tokenPayload.cid}`, consumedRecord);

  const verificationToken = signChallengePayload({
    cid: `verified_${tokenPayload.cid}`,
    email,
    purpose,
    otpHash: expectedHash,
    exp: now + 15 * 60 * 1000,
  });

  return {
    status: 200,
    body: {
      ok: true,
      verified: true,
      email,
      maskedEmail: maskEmailAddress(email),
      purpose,
      verificationToken,
    },
  };
}

const legacyLoginFailures = new Map<string, { count: number; blockedUntil: number }>();

interface ResetCredentialRecord {
  uid: string;
  email: string;
  passwordHash: string;
  role: string;
  schoolId: string;
  schoolRole?: string;
  displayName: string;
  passwordUpdatedAt: string;
  updatedAtMs: number;
  otpVerified: boolean;
  profile: Record<string, any>;
}

const memoryResetCredentials = new Map<string, ResetCredentialRecord>();

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function verifyPasswordScrypt(password: string, storedHash?: string | null): boolean {
  try {
    const parts = String(storedHash || "").split("$");
    if (parts.length !== 3 || parts[0] !== "scrypt") return false;
    const [, salt, hex] = parts;
    if (!salt || !hex) return false;
    const expected = Buffer.from(hex, "hex");
    const actual = crypto.scryptSync(password, salt, 64);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function getRecordTimestampMs(rec: any): number {
  const fields = [rec?.passwordUpdatedAt, rec?.otpResetVerifiedAt, rec?.updatedAt, rec?.recoveryUpdatedAt, rec?.createdAt];
  let best = 0;
  for (const val of fields) {
    if (!val) continue;
    const ms = Date.parse(String(val));
    if (Number.isFinite(ms) && ms > best) best = ms;
  }
  return best;
}

function getResetCredVaultKey(cleanEmail: string): string {
  const emailHash = crypto.createHash("sha256").update(cleanEmail).digest("hex");
  return `password_reset_creds/${emailHash}`;
}

async function savePasswordResetCredentialServer(cleanEmail: string, rec: ResetCredentialRecord): Promise<boolean> {
  memoryResetCredentials.set(cleanEmail, rec);
  const vaultKey = getResetCredVaultKey(cleanEmail);
  const [sbOk, rtdbOk] = await Promise.all([
    upsertServerSecretDoc(vaultKey, rec).catch(() => false),
    rtdbAdminPut(vaultKey, rec).catch(() => false),
  ]);
  return Boolean(sbOk || rtdbOk);
}

async function loadPasswordResetCredentialServer(cleanEmail: string): Promise<ResetCredentialRecord | null> {
  const vaultKey = getResetCredVaultKey(cleanEmail);
  const mem = memoryResetCredentials.get(cleanEmail) || null;
  const [sbRec, rtdbRec] = await Promise.all([
    getServerSecretDoc<ResetCredentialRecord>(vaultKey).catch(() => null),
    rtdbAdminFetch<ResetCredentialRecord>(vaultKey).catch(() => null),
  ]);
  const candidates = [mem, sbRec, rtdbRec].filter(
    (c): c is ResetCredentialRecord => Boolean(c && c.email === cleanEmail && c.passwordHash)
  );
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => Number(b.updatedAtMs || 0) - Number(a.updatedAtMs || 0));
  return candidates[0];
}

function sanitizeUserProfileForClient(profile: Record<string, any>): Record<string, any> {
  const copy = { ...(profile || {}) };
  delete copy.password;
  delete copy.recoveryPassword;
  delete copy.passwordHash;
  delete copy.otpPasswordHash;
  return copy;
}

async function findSchoolAdminAssignmentByEmail(
  cleanEmail: string
): Promise<{ schoolId: string; schoolName: string } | null> {
  try {
    const sbSchools = await fetchAllSchoolsFromSupabase().catch(() => null);
    if (Array.isArray(sbSchools)) {
      for (const sch of sbSchools) {
        if (!sch || typeof sch !== "object") continue;
        const em = String(sch.adminEmail || sch.email || "").trim().toLowerCase();
        if (em === cleanEmail && sch.id) {
          return { schoolId: String(sch.id), schoolName: String(sch.name || "School") };
        }
      }
    }
  } catch {}
  try {
    const kvSchools = await queryKvCollectionFromSupabase<Record<string, any>>("schools", { limit: 500 }).catch(() => null);
    if (Array.isArray(kvSchools)) {
      for (const row of kvSchools) {
        const sch = row?.data;
        if (!sch || typeof sch !== "object") continue;
        const em = String(sch.adminEmail || sch.email || "").trim().toLowerCase();
        if (em === cleanEmail) {
          return { schoolId: String(sch.id || row.id), schoolName: String(sch.name || "School") };
        }
      }
    }
  } catch {}
  try {
    const profiles = await rtdbAdminFetch<Record<string, any>>("schools_profiles");
    if (profiles && typeof profiles === "object") {
      for (const [sid, prof] of Object.entries(profiles)) {
        if (!prof || typeof prof !== "object") continue;
        const em = String(prof.adminEmail || prof.email || "").trim().toLowerCase();
        if (em === cleanEmail) {
          return { schoolId: String(prof.id || sid), schoolName: String(prof.name || "School") };
        }
      }
    }
  } catch {}
  if (cleanEmail === "n@gmail.com") {
    try {
      const [sbDefault, kvDefault, rtdbDefault] = await Promise.all([
        getSchoolFromSupabase("MySyHGP5AguNdisdPKRu").catch(() => null),
        getKvDocFromSupabase<Record<string, any>>("schools/MySyHGP5AguNdisdPKRu").catch(() => null),
        rtdbAdminFetch<Record<string, any>>("schools_profiles/MySyHGP5AguNdisdPKRu").catch(() => null),
      ]);
      const candidates = [sbDefault, kvDefault, rtdbDefault].filter(
        (rec): rec is Record<string, any> => Boolean(rec && typeof rec === "object")
      );
      const assignedElsewhere = candidates.some((rec) => {
        const adm = String(rec.adminEmail || "").trim().toLowerCase();
        const em = String(rec.email || "").trim().toLowerCase();
        return (adm && adm !== "n@gmail.com") || (em && em !== "n@gmail.com");
      });
      if (!assignedElsewhere) {
        return { schoolId: "MySyHGP5AguNdisdPKRu", schoolName: "LIFE MAKER PUBLIC SCHOOL" };
      }
    } catch {
      return { schoolId: "MySyHGP5AguNdisdPKRu", schoolName: "LIFE MAKER PUBLIC SCHOOL" };
    }
  }
  return null;
}

async function resolveUserRecordByEmailServer(cleanEmail: string): Promise<{
  fbAuthUser: Awaited<ReturnType<typeof lookupFirebaseAuthUserByEmail>>;
  dbUser: Record<string, any> | null;
  schoolAssignment: { schoolId: string; schoolName: string } | null;
  resetCred: ResetCredentialRecord | null;
}> {
  const [fbAuthUser, sbUser, rtdbUser, schoolAssignment, resetCred] = await Promise.all([
    lookupFirebaseAuthUserByEmail(cleanEmail).catch(() => null),
    findSupabaseUserByEmailServer<Record<string, any>>(cleanEmail).catch(() => null),
    rtdbAdminFindUserByEmail<Record<string, any>>(cleanEmail).catch(() => null),
    findSchoolAdminAssignmentByEmail(cleanEmail).catch(() => null),
    loadPasswordResetCredentialServer(cleanEmail).catch(() => null),
  ]);
  const dbCandidates = [sbUser, rtdbUser].filter(
    (u): u is Record<string, any> => Boolean(u && (!u.email || String(u.email).trim().toLowerCase() === cleanEmail))
  );
  dbCandidates.sort((a, b) => getRecordTimestampMs(b) - getRecordTimestampMs(a));
  const dbUser = dbCandidates[0] || (resetCred?.profile ? { ...resetCred.profile } : null);
  return { fbAuthUser, dbUser, schoolAssignment, resetCred };
}

export async function checkRecoveryAccountHandler(rawBody: any): Promise<{ status: number; body: any }> {
  const email = normalizeEmail(rawBody?.email);
  const valid = validateDeliverableEmail(email);
  if (!valid.ok) {
    return { status: 400, body: { ok: false, exists: false, error: valid.error } };
  }

  if (email === SUPERADMIN_EMAIL) {
    return {
      status: 200,
      body: { ok: true, exists: true, maskedEmail: maskEmailAddress(email) },
    };
  }

  const { fbAuthUser, dbUser, schoolAssignment, resetCred } = await resolveUserRecordByEmailServer(email);
  const exists = Boolean(fbAuthUser || dbUser || schoolAssignment || resetCred);
  return {
    status: 200,
    body: {
      ok: true,
      exists,
      ...(exists ? { maskedEmail: maskEmailAddress(email) } : {}),
    },
  };
}

export async function completePasswordResetHandler(rawBody: any): Promise<{ status: number; body: any }> {
  const email = normalizeEmail(rawBody?.email);
  const newPassword = String(rawBody?.newPassword ?? "").trim();
  const verificationToken = String(rawBody?.verificationToken ?? "").trim();

  const validEmail = validateDeliverableEmail(email);
  if (!validEmail.ok) {
    return { status: 400, body: { ok: false, error: validEmail.error } };
  }
  if (newPassword.length < 6) {
    return { status: 400, body: { ok: false, error: "Naya password kam se kam 6 characters ka hona chahiye." } };
  }

  const tokenPayload = verifyChallengeToken(verificationToken);
  if (
    !tokenPayload ||
    tokenPayload.email !== email ||
    tokenPayload.purpose !== "recovery" ||
    !String(tokenPayload.cid || "").startsWith("verified_") ||
    Date.now() > Number(tokenPayload.exp)
  ) {
    return {
      status: 400,
      body: { ok: false, error: "OTP verification session expire ya invalid ho gayi hai. Kripya dubara OTP verify karein." },
    };
  }

  const existingUsed =
    memoryChallenges.get(tokenPayload.cid) ||
    (await rtdbGetJson<OtpChallengeRecord>(`system_email_otps/${tokenPayload.cid}`));
  if (existingUsed?.used) {
    return {
      status: 400,
      body: { ok: false, error: "Yeh password reset session pehle hi use ho chuka hai." },
    };
  }

  const { fbAuthUser, dbUser, schoolAssignment, resetCred } = await resolveUserRecordByEmailServer(email);
  const isSuperAdm = email === SUPERADMIN_EMAIL;
  if (!isSuperAdm && !fbAuthUser && !dbUser && !schoolAssignment && !resetCred) {
    return {
      status: 404,
      body: { ok: false, error: "Yeh Email kisi bhi account se registered nahi hai." },
    };
  }

  const consumedProof: OtpChallengeRecord = {
    cid: tokenPayload.cid,
    email,
    purpose: "recovery",
    otpHash: tokenPayload.otpHash,
    expiresAt: tokenPayload.exp,
    attempts: 0,
    used: true,
    createdAt: Date.now(),
  };
  memoryChallenges.set(tokenPayload.cid, consumedProof);
  await rtdbPutJson(`system_email_otps/${tokenPayload.cid}`, consumedProof);

  let targetUid = fbAuthUser?.localId || String(dbUser?.uid || dbUser?.id || resetCred?.uid || "").trim();
  const displayName =
    String(
      dbUser?.name ||
        resetCred?.displayName ||
        fbAuthUser?.displayName ||
        (isSuperAdm ? "Nadim Anwar (Super Admin)" : schoolAssignment ? `${schoolAssignment.schoolName} Admin` : email.split("@")[0])
    ).trim();

  let firebaseAuthUpdated = false;
  if (fbAuthUser?.localId) {
    firebaseAuthUpdated = await updateFirebaseAuthUser(fbAuthUser.localId, {
      password: newPassword,
      emailVerified: true,
      ...(displayName && !fbAuthUser.displayName ? { displayName } : {}),
    }).catch(() => false);
    targetUid = fbAuthUser.localId;
  } else {
    const createdAuth = await createFirebaseAuthUser(email, newPassword, displayName).catch(() => null);
    if (createdAuth?.localId) {
      targetUid = createdAuth.localId;
      firebaseAuthUpdated = true;
    } else if (!targetUid) {
      targetUid = `user_${crypto.createHash("sha256").update(email).digest("hex").slice(0, 16)}`;
    }
  }

  const rawRole = String(dbUser?.role || resetCred?.role || "").trim().toUpperCase();
  const isDbSchoolAdmin = isSchoolAdminRoleValue(rawRole);
  const resolvedRole = isSuperAdm
    ? "SUPERADMIN"
    : schoolAssignment
    ? "SCHOOL_ADMIN"
    : isDbSchoolAdmin && rawRole !== "ADMIN"
    ? rawRole
    : rawRole && rawRole !== "SUPERADMIN"
    ? rawRole
    : "STUDENT";

  const resolvedSchoolId = isSuperAdm
    ? ""
    : String(schoolAssignment?.schoolId || dbUser?.schoolId || resetCred?.schoolId || "").trim();

  const passwordHash = hashPasswordScrypt(newPassword);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const baseProfile: Record<string, any> = {
    ...(dbUser || resetCred?.profile || {}),
    id: targetUid,
    uid: targetUid,
    linkedGoogleUid: targetUid,
    email,
    name: displayName,
    passwordHash,
    otpPasswordHash: passwordHash,
    otpResetVerifiedAt: nowIso,
    passwordUpdatedAt: nowIso,
    emailVerified: true,
    role: resolvedRole,
    ...(resolvedSchoolId ? { schoolId: resolvedSchoolId } : {}),
    ...(resolvedRole === "SCHOOL_ADMIN" ? { schoolRole: "SCHOOL_ADMIN" } : {}),
    ...(isSuperAdm ? { isAdmin: true, isSuperAdmin: true, displayId: "SUPERADMIN", credits: 99999, diamonds: 99999 } : {}),
    provider: dbUser?.provider || (isSuperAdm ? "superadmin_login" : "firebase_auth"),
    profileCompleted: true,
  };
  // Strip stale plaintext password fields from DB record so old plaintext never overrides passwordHash
  delete baseProfile.password;
  delete baseProfile.recoveryPassword;

  const resetRecord: ResetCredentialRecord = {
    uid: targetUid,
    email,
    passwordHash,
    role: resolvedRole,
    schoolId: resolvedSchoolId,
    ...(resolvedRole === "SCHOOL_ADMIN" ? { schoolRole: "SCHOOL_ADMIN" } : {}),
    displayName,
    passwordUpdatedAt: nowIso,
    updatedAtMs: nowMs,
    otpVerified: true,
    profile: sanitizeUserProfileForClient(baseProfile),
  };

  // Update ALL matching user records for this email across Supabase & RTDB so stale rows never shadow the new password
  const [allSbRows, allRtdbRows] = await Promise.all([
    findAllSupabaseUsersByEmailServer<Record<string, any>>(email).catch(() => []),
    rtdbAdminFindAllUsersByEmail<Record<string, any>>(email).catch(() => []),
  ]);

  const dbWriteTasks: Promise<boolean>[] = [
    savePasswordResetCredentialServer(email, resetRecord),
    rtdbAdminPut(`users/${targetUid}`, baseProfile),
    upsertSupabaseUserServer(baseProfile),
  ];

  for (const row of allSbRows) {
    const rowId = String(row?.id || row?.uid || "").trim();
    if (!rowId || rowId === targetUid) continue;
    const syncedRow = { ...row, ...baseProfile, id: rowId, uid: String(row?.uid || rowId) };
    delete syncedRow.password;
    delete syncedRow.recoveryPassword;
    dbWriteTasks.push(upsertSupabaseUserServer(syncedRow));
  }
  for (const item of allRtdbRows) {
    if (!item.key || item.key === targetUid) continue;
    const syncedRow = { ...item.data, ...baseProfile, id: item.data?.id || item.key, uid: item.data?.uid || item.key };
    delete syncedRow.password;
    delete syncedRow.recoveryPassword;
    dbWriteTasks.push(rtdbAdminPut(`users/${item.key}`, syncedRow));
  }

  if (resolvedSchoolId && !isSuperAdm) {
    const schoolUserPayload = {
      uid: targetUid,
      schoolId: resolvedSchoolId,
      role: resolvedRole,
      name: displayName,
      email,
    };
    dbWriteTasks.push(
      rtdbAdminPut(`school_users/${targetUid}`, schoolUserPayload),
      upsertKvDocInSupabase(`school_users/${targetUid}`, schoolUserPayload, resolvedSchoolId)
    );
  }

  const writeResults = await Promise.allSettled(dbWriteTasks);
  const dbPersisted = writeResults.some((r) => r.status === "fulfilled" && r.value === true);

  const firebaseCustomToken = mintFirebaseCustomToken(targetUid, {
    email,
    email_verified: true,
    role: resolvedRole,
    ...(resolvedSchoolId ? { schoolId: resolvedSchoolId } : {}),
  });
  const appSessionToken = mintAppSessionToken({
    uid: targetUid,
    email,
    emailVerified: true,
    role: resolvedRole,
    schoolId: resolvedSchoolId,
    isAnonymous: false,
    provider: "password_reset",
    scope: "portal",
  });

  return {
    status: 200,
    body: {
      ok: true,
      uid: targetUid,
      email,
      firebaseAuthUpdated,
      serverPersisted: Boolean(firebaseAuthUpdated || dbPersisted),
      userProfile: sanitizeUserProfileForClient(baseProfile),
      ...(firebaseCustomToken ? { firebaseCustomToken } : {}),
      ...(appSessionToken ? { appSessionToken } : {}),
    },
  };
}

export async function legacyEmailLoginHandler(
  rawBody: any,
  clientIp = "unknown"
): Promise<{ status: number; body: any }> {
  const email = normalizeEmail(rawBody?.email);
  const password = String(rawBody?.password ?? "").trim();

  if (!email || !password) {
    return { status: 400, body: { ok: false, error: "Email aur Password dono zaroori hain." } };
  }

  const rateKey = `${email}:${clientIp}`;
  const now = Date.now();
  const failState = legacyLoginFailures.get(rateKey);
  if (failState && failState.blockedUntil > now) {
    const mins = Math.max(1, Math.ceil((failState.blockedUntil - now) / 60000));
    return {
      status: 429,
      body: { ok: false, error: `Bahut baar galat password daala gaya. ${mins} minute baad try karein.` },
    };
  }

  const { fbAuthUser, dbUser, schoolAssignment, resetCred } = await resolveUserRecordByEmailServer(email);
  const isSuperAdm = email === SUPERADMIN_EMAIL;

  // SuperAdmin never uses legacy unhashed DB plaintext passwords — ONLY Gmail-OTP-verified scrypt hash
  if (isSuperAdm) {
    const otpHash = String(resetCred?.passwordHash || dbUser?.otpPasswordHash || "").trim();
    if (!otpHash) {
      return {
        status: 403,
        body: {
          ok: false,
          error: "SuperAdmin account ke liye Firebase password ya Forgot Password (Gmail OTP) se login karein.",
        },
      };
    }
    const otpMatches = verifyPasswordScrypt(password, otpHash);
    if (!otpMatches) {
      const nextCount = (failState?.count || 0) + 1;
      legacyLoginFailures.set(rateKey, {
        count: nextCount,
        blockedUntil: nextCount >= 5 ? now + 15 * 60 * 1000 : 0,
      });
      return { status: 401, body: { ok: false, error: "Email ya Password galat hai." } };
    }

    legacyLoginFailures.delete(rateKey);
    const targetUid = fbAuthUser?.localId || resetCred?.uid || String(dbUser?.uid || dbUser?.id || "").trim() || `user_${crypto.createHash("sha256").update(email).digest("hex").slice(0, 16)}`;
    if (!fbAuthUser) {
      await createFirebaseAuthUser(email, password, "Nadim Anwar (Super Admin)").catch(() => null);
    } else {
      await updateFirebaseAuthUser(fbAuthUser.localId, { password, emailVerified: true }).catch(() => false);
    }

    const superProfile: Record<string, any> = sanitizeUserProfileForClient({
      ...(dbUser || resetCred?.profile || {}),
      id: targetUid,
      uid: targetUid,
      email,
      name: dbUser?.name || resetCred?.displayName || "Nadim Anwar (Super Admin)",
      role: "SUPERADMIN",
      schoolId: "",
      isAdmin: true,
      isSuperAdmin: true,
      emailVerified: true,
      displayId: "SUPERADMIN",
      credits: 99999,
      diamonds: 99999,
      provider: "superadmin_login",
    });

    const firebaseCustomToken = mintFirebaseCustomToken(targetUid, {
      email,
      email_verified: true,
      role: "SUPERADMIN",
    });
    const appSessionToken = mintAppSessionToken({
      uid: targetUid,
      email,
      emailVerified: true,
      role: "SUPERADMIN",
      schoolId: "",
      isAnonymous: false,
      provider: "superadmin_otp_password",
      scope: "portal",
    });

    return {
      status: 200,
      body: {
        ok: true,
        userProfile: superProfile,
        ...(firebaseCustomToken ? { firebaseCustomToken } : {}),
        ...(appSessionToken ? { appSessionToken } : {}),
      },
    };
  }

  if (!dbUser && !resetCred) {
    return { status: 404, body: { ok: false, error: "Account database me nahi mila." } };
  }

  // Pick freshest credential: resetCred (from OTP verification) vs dbUser
  const resetMs = Number(resetCred?.updatedAtMs || 0);
  const dbMs = getRecordTimestampMs(dbUser);
  const useResetFirst = Boolean(resetCred?.passwordHash && resetMs >= dbMs);

  let matches = false;
  if (useResetFirst) {
    matches = verifyPasswordScrypt(password, resetCred!.passwordHash);
  } else {
    const dbHash = String(dbUser?.otpPasswordHash || dbUser?.passwordHash || "").trim();
    if (dbHash) {
      matches = verifyPasswordScrypt(password, dbHash);
    }
    if (!matches) {
      const savedPass = String(dbUser?.password || "").trim();
      const savedRecPass = String(dbUser?.recoveryPassword || "").trim();
      matches = Boolean((savedPass && savedPass === password) || (savedRecPass && savedRecPass === password));
    }
    if (!matches && resetCred?.passwordHash) {
      matches = verifyPasswordScrypt(password, resetCred.passwordHash);
    }
  }

  if (!matches) {
    const nextCount = (failState?.count || 0) + 1;
    legacyLoginFailures.set(rateKey, {
      count: nextCount,
      blockedUntil: nextCount >= 5 ? now + 15 * 60 * 1000 : 0,
    });
    return { status: 401, body: { ok: false, error: "Email ya Password galat hai." } };
  }

  legacyLoginFailures.delete(rateKey);

  const sourceUser = dbUser || resetCred?.profile || {};
  let targetUid = fbAuthUser?.localId || String(sourceUser.uid || sourceUser.id || resetCred?.uid || "").trim();
  if (!fbAuthUser) {
    const createdAuth = await createFirebaseAuthUser(email, password, sourceUser.name || resetCred?.displayName || undefined).catch(() => null);
    if (createdAuth?.localId) {
      targetUid = createdAuth.localId;
    }
  } else if (sourceUser.passwordUpdatedAt || resetCred?.passwordUpdatedAt) {
    await updateFirebaseAuthUser(fbAuthUser.localId, { password, emailVerified: true }).catch(() => false);
  }

  const rawRole = String(sourceUser.role || resetCred?.role || "").trim().toUpperCase();
  const resolvedRole = schoolAssignment
    ? "SCHOOL_ADMIN"
    : rawRole && rawRole !== "STUDENT" && rawRole !== "SUPERADMIN"
    ? rawRole
    : rawRole || "STUDENT";
  const resolvedSchoolId = String(schoolAssignment?.schoolId || sourceUser.schoolId || resetCred?.schoolId || "").trim();

  const mergedProfile: Record<string, any> = sanitizeUserProfileForClient({
    ...sourceUser,
    id: targetUid || sourceUser.id,
    uid: targetUid || sourceUser.uid || sourceUser.id,
    email,
    name: sourceUser.name || resetCred?.displayName || (schoolAssignment ? `${schoolAssignment.schoolName} Admin` : email.split("@")[0]),
    role: resolvedRole,
    ...(resolvedSchoolId ? { schoolId: resolvedSchoolId } : {}),
    ...(resolvedRole === "SCHOOL_ADMIN" ? { schoolRole: "SCHOOL_ADMIN" } : {}),
    emailVerified: true,
  });

  const firebaseCustomToken = targetUid
    ? mintFirebaseCustomToken(targetUid, {
        email,
        email_verified: true,
        role: resolvedRole,
        ...(resolvedSchoolId ? { schoolId: resolvedSchoolId } : {}),
      })
    : null;
  const appSessionToken = targetUid
    ? mintAppSessionToken({
        uid: targetUid,
        email,
        emailVerified: true,
        role: resolvedRole,
        schoolId: resolvedSchoolId,
        studentId: String(sourceUser.studentId || "").trim(),
        isAnonymous: false,
        provider: "legacy_email",
        scope: "portal",
      })
    : null;

  return {
    status: 200,
    body: {
      ok: true,
      userProfile: mergedProfile,
      ...(firebaseCustomToken ? { firebaseCustomToken } : {}),
      ...(appSessionToken ? { appSessionToken } : {}),
    },
  };
}
