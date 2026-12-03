import crypto from "crypto";
import fs from "fs";
import path from "path";
import nodemailer from "nodemailer";
import { resolveSchoolAssetPayload, resolveSchoolBranding } from "./_schoolBranding.js";
import { resolveEffectiveSmtpForSchool } from "./_schoolSmtp.js";
import {
  SUPERADMIN_EMAIL,
  createFirebaseAuthUser,
  isSchoolAdminRoleValue,
  lookupFirebaseAuthUserByEmail,
  mintAppSessionToken,
  mintFirebaseCustomToken,
  rtdbAdminFetch,
  rtdbAdminFindUserByEmail,
  rtdbAdminPut,
  updateFirebaseAuthUser,
} from "./_firebaseAdminAuth.js";
import {
  findSupabaseUserByEmailServer,
  getServerSecretDoc,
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
  const [branding, logoAsset] = await Promise.all([
    resolveSchoolBranding({
      origin: publicOrigin,
      schoolQuery,
      forceRefresh: Boolean(schoolQuery || requestOrigin),
    }).catch(() => null),
    resolveSchoolAssetPayload({
      schoolQuery,
      origin: publicOrigin,
      type: "icon",
    }).catch(() => null),
  ]);

  const resolvedSchoolId =
    branding?.matchedByDomain || branding?.matchedByQuery || schoolQuery
      ? branding?.school?.id || schoolQuery
      : "";
  const effectiveSmtp = await resolveEffectiveSmtpForSchool(resolvedSchoolId);
  const { user, pass } = effectiveSmtp;
  const fromName =
    effectiveSmtp.source === "school"
      ? effectiveSmtp.fromName || branding?.school?.name || "SCHOOL+ Digital Campus"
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

  const normalizeSocialUrlServer = (
    raw: unknown,
    platform: "facebook" | "instagram" | "youtube"
  ): string => {
    const trimmed = String(raw || "").trim();
    if (!trimmed || /^(javascript|data|vbscript):/i.test(trimmed)) return "";
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith("@")) {
      const handle = trimmed.slice(1).trim();
      if (!handle) return "";
      if (platform === "instagram") return `https://instagram.com/${handle}`;
      if (platform === "youtube") return `https://youtube.com/@${handle}`;
      return `https://facebook.com/${handle}`;
    }
    return `https://${trimmed.replace(/^\/+/, "")}`;
  };

  const schoolMeta = branding?.school;
  const displaySchoolName = String(schoolMeta?.name || fromName || "LIFE MAKER PUBLIC SCHOOL").trim();
  const displayTagline = String(schoolMeta?.tagline || "Bright Future... Together").trim();
  const displayAddress = String(schoolMeta?.address || "DHARAKA MARKET AFFOUR NAGRA SARAN").trim();
  const displayHelpline = String(schoolMeta?.phone || "9525400122,9835763641").trim();

  const websiteUrl = branding?.matchedByDomain
    ? publicOrigin
    : branding?.matchedByQuery && branding?.queryKey
    ? `${publicOrigin}/?school=${encodeURIComponent(branding.queryKey)}`
    : publicOrigin;
  const websiteDisplayLabel = websiteUrl.replace(/^https?:\/\//i, "").replace(/\/+$/, "");

  const isDefaultSchool =
    !schoolMeta ||
    schoolMeta.isDefaultPublicWebsite === true ||
    schoolMeta.id === "MySyHGP5AguNdisdPKRu" ||
    (schoolMeta.code || "").toUpperCase() === "LMPS" ||
    displaySchoolName.toLowerCase().includes("life maker");

  const facebookUrl =
    normalizeSocialUrlServer(schoolMeta?.websiteConfig?.facebookUrl, "facebook") ||
    (isDefaultSchool ? "https://www.facebook.com/share/1CJQaSqUYB/" : "");
  const instagramUrl =
    normalizeSocialUrlServer(schoolMeta?.websiteConfig?.instagramUrl, "instagram") ||
    (isDefaultSchool ? "https://www.instagram.com/lmpsaffour?obrf=Z3hxbXE2dnZ3c3g3" : "");
  const youtubeUrl =
    normalizeSocialUrlServer(schoolMeta?.websiteConfig?.youtubeUrl, "youtube") ||
    (isDefaultSchool ? "https://youtube.com/@lmps_affour?si=s7uW_2wSYdZO2tIx" : "");

  let logoBuffer: Buffer | null = null;
  let logoContentType = "image/png";
  if (logoAsset && "buffer" in logoAsset && logoAsset.buffer?.length) {
    logoBuffer = logoAsset.buffer;
    logoContentType = logoAsset.contentType || "image/png";
  } else {
    try {
      const fallbackPath = path.resolve(process.cwd(), "public", "icons", "icon-512.png");
      if (fs.existsSync(fallbackPath)) {
        logoBuffer = fs.readFileSync(fallbackPath);
        logoContentType = "image/png";
      }
    } catch {}
  }
  const logoExt = logoContentType.includes("jpeg") || logoContentType.includes("jpg")
    ? "jpg"
    : logoContentType.includes("webp")
    ? "webp"
    : "png";
  const logoCid = "school-logo@lifemaker";

  const purposeTitle =
    purpose === "signup"
      ? "ACCOUNT REGISTRATION OTP"
      : purpose === "recovery"
      ? "ACCOUNT RECOVERY OTP"
      : "SECURE LOGIN VERIFICATION OTP";

  const safeSchoolName = escapeHtml(displaySchoolName);
  const safeTagline = escapeHtml(displayTagline);
  const safeAddress = escapeHtml(displayAddress);
  const safeHelpline = escapeHtml(displayHelpline);
  const safePurposeTitle = escapeHtml(purposeTitle);
  const safeWebsiteUrl = escapeHtml(websiteUrl);
  const safeWebsiteLabel = escapeHtml(websiteDisplayLabel);

  const purposeMessageHtml =
    purpose === "signup"
      ? `Aapke <strong style="color: #ffffff;">${safeSchoolName}</strong> me naye account registration ko surakshit tarike se verify karne ke liye neeche diya gaya 6-digit One-Time Password (OTP) darj karein:`
      : purpose === "recovery"
      ? `Aapke <strong style="color: #ffffff;">${safeSchoolName}</strong> portal password reset ko surakshit tarike se verify karne ke liye neeche diya gaya 6-digit One-Time Password (OTP) darj karein:`
      : `Aapke <strong style="color: #ffffff;">${safeSchoolName}</strong> portal ko surakshit tarike se verify karne ke liye neeche diya gaya 6-digit One-Time Password (OTP) darj karein:`;

  const otpDigitsHtml = otp
    .split("")
    .map(
      (d) =>
        `<td style="padding: 0 3px;"><div style="width: 42px; height: 52px; line-height: 52px; text-align: center; background: #131b2e; border: 1px solid #334155; border-bottom: 2.5px solid #60a5fa; border-radius: 12px; font-size: 23px; font-weight: 800; color: #ffffff; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, monospace;">${d}</div></td>`
    )
    .join("");

  const socialButtonsList: Array<{ label: string; url: string; badgeBgCss: string; badgeGlyph: string }> = [
    ...(facebookUrl
      ? [{ label: "Facebook", url: facebookUrl, badgeBgCss: "background-color: #1877F2;", badgeGlyph: "f" }]
      : []),
    ...(instagramUrl
      ? [
          {
            label: "Instagram",
            url: instagramUrl,
            badgeBgCss:
              "background-color: #E1306C; background-image: linear-gradient(135deg, #f59e0b 0%, #ec4899 55%, #8b5cf6 100%);",
            badgeGlyph: "IG",
          },
        ]
      : []),
    ...(youtubeUrl
      ? [{ label: "YouTube", url: youtubeUrl, badgeBgCss: "background-color: #FF0000;", badgeGlyph: "&#9654;" }]
      : []),
  ];

  const socialButtonsHtml =
    socialButtonsList.length > 0
      ? `
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 14px auto 0;">
                <tr>
                  ${socialButtonsList
                    .map(
                      (item) => `
                  <td style="padding: 0 4px;">
                    <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; text-decoration: none; background-color: #111827; border: 1px solid #2b3548; border-radius: 10px; padding: 8px 11px; color: #f8fafc; font-size: 11.5px; font-weight: 700; white-space: nowrap;">
                      <span style="display: inline-block; width: 18px; height: 18px; line-height: 18px; text-align: center; border-radius: 5px; ${item.badgeBgCss} color: #ffffff; font-size: 9.5px; font-weight: 800; vertical-align: middle; margin-right: 5px;">${item.badgeGlyph}</span><span style="vertical-align: middle; color: #f1f5f9;">${item.label}</span>
                    </a>
                  </td>`
                    )
                    .join("")}
                </tr>
              </table>`
      : "";

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user,
      pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 12000,
  });

  try {
    await transporter.sendMail({
      from: `"${fromName.replace(/["\r\n]/g, "")}" <${user}>`,
      to: email,
      subject: `${otp} - ${displaySchoolName} Verification OTP`,
      text: `${displaySchoolName} (${displayTagline})\n${purposeTitle}\n\nDear Student / Parent,\n\nYour 6-digit verification OTP is: ${otp}\n\nYeh OTP 10 minutes ke liye valid hai. Apna OTP kisi ke saath share na karein.\n\nOfficial Website: ${websiteUrl}${facebookUrl ? `\nFacebook: ${facebookUrl}` : ""}${instagramUrl ? `\nInstagram: ${instagramUrl}` : ""}${youtubeUrl ? `\nYouTube: ${youtubeUrl}` : ""}${displayAddress ? `\nAddress: ${displayAddress}` : ""}${displayHelpline ? `\nHelpline: ${displayHelpline}` : ""}`,
      attachments: logoBuffer
        ? [
            {
              filename: `school-logo.${logoExt}`,
              content: logoBuffer,
              contentType: logoContentType,
              cid: logoCid,
            },
          ]
        : [],
      html: `
        <div style="background: #070b14; padding: 26px 12px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
          <div style="max-width: 500px; margin: 0 auto; background: #0f1420; border-radius: 22px; overflow: hidden; border: 1px solid #1e293b; box-shadow: 0 24px 48px rgba(0, 0, 0, 0.55);">
            <div style="height: 4px; background: linear-gradient(90deg, #2563eb 0%, #f59e0b 52%, #10b981 100%);"></div>

            <div style="background: linear-gradient(180deg, #081229 0%, #102454 100%); padding: 28px 20px 24px; text-align: center; border-bottom: 1px solid rgba(148, 163, 184, 0.16);">
              ${
                logoBuffer
                  ? `<div style="margin: 0 auto 14px; width: 78px; height: 78px; border-radius: 20px; background: #091020; padding: 6px; display: inline-block; border: 1.5px solid rgba(255,255,255,0.22);"><img src="cid:${logoCid}" alt="${safeSchoolName}" width="64" height="64" style="display: block; width: 64px; height: 64px; border-radius: 14px; object-fit: cover;" /></div>`
                  : ""
              }
              <div style="font-size: 10px; font-weight: 800; letter-spacing: 2.2px; color: #fbbf24; text-transform: uppercase; margin-bottom: 5px;">OFFICIAL DIGITAL CAMPUS</div>
              <div style="font-size: 20px; font-weight: 800; color: #ffffff; letter-spacing: 0.4px; line-height: 1.25;">${safeSchoolName}</div>
              ${safeTagline ? `<div style="font-size: 12.5px; color: #cbd5e1; margin-top: 5px; letter-spacing: 0.2px;">${safeTagline}</div>` : ""}
            </div>

            <div style="padding: 26px 20px 22px; background: #0f1420; color: #e2e8f0;">
              <div style="display: inline-block; padding: 4px 10px; border-radius: 999px; background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.28); font-size: 10px; font-weight: 800; letter-spacing: 1.3px; color: #34d399; text-transform: uppercase;">&#9679;&nbsp; ${safePurposeTitle}</div>

              <div style="font-size: 21px; font-weight: 800; color: #ffffff; margin: 12px 0 10px; letter-spacing: -0.2px;">Dear Student / Parent,</div>

              <p style="margin: 0 0 22px; font-size: 13.5px; line-height: 1.65; color: #cbd5e1;">
                ${purposeMessageHtml}
              </p>

              <div style="background: #090e18; border: 1px solid #1e293b; border-radius: 16px; padding: 18px 10px 16px; margin-bottom: 18px; text-align: center;">
                <div style="font-size: 10px; font-weight: 700; letter-spacing: 1.8px; color: #94a3b8; text-transform: uppercase; margin-bottom: 12px;">6-Digit One-Time Password</div>
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto;">
                  <tr>${otpDigitsHtml}</tr>
                </table>
                <div style="font-size: 12px; color: #94a3b8; margin-top: 14px;">
                  Valid for <strong style="color: #f8fafc;">10 minutes</strong> only &nbsp;&bull;&nbsp; Single-use code
                </div>
              </div>

              <div style="background: rgba(245, 158, 11, 0.09); border: 1px solid rgba(245, 158, 11, 0.28); border-left: 3px solid #f59e0b; border-radius: 12px; padding: 12px 14px; font-size: 12px; line-height: 1.6; color: #fcd34d;">
                <strong style="color: #fde68a;">Suraksha Suchna:</strong> Apna OTP kisi bhi anjaan vyakti ya caller ke saath share na karein. Agar aapne yeh request nahi bheji hai, to is email ko ignore karein.
              </div>
            </div>

            <div style="padding: 20px 20px 22px; border-top: 1px solid #1e293b; text-align: center; background: #0b101b;">
              <div style="font-size: 10px; font-weight: 800; letter-spacing: 1.7px; color: #94a3b8; text-transform: uppercase; margin-bottom: 12px;">School Portal &amp; Social Connect</div>

              <a href="${safeWebsiteUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background: #1d4ed8; border: 1px solid #3b82f6; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 800; letter-spacing: 0.3px; padding: 11px 24px; border-radius: 12px;">
                Visit Official Website &nbsp;&rarr;
              </a>
              <div style="margin-top: 8px; font-size: 11.5px;">
                <a href="${safeWebsiteUrl}" target="_blank" rel="noopener noreferrer" style="color: #93c5fd; text-decoration: underline;">${safeWebsiteLabel}</a>
              </div>

              ${socialButtonsHtml}

              <div style="margin-top: 18px; padding-top: 16px; border-top: 1px solid #1a2334;">
                <div style="font-size: 12.5px; font-weight: 800; color: #f8fafc; letter-spacing: 0.2px;">${safeSchoolName}</div>
                ${safeAddress ? `<div style="font-size: 11px; color: #94a3b8; margin-top: 4px; line-height: 1.45;">${safeAddress}</div>` : ""}
                ${safeHelpline ? `<div style="font-size: 11px; color: #cbd5e1; margin-top: 4px;">Helpline: <strong style="color: #ffffff;">${safeHelpline}</strong></div>` : ""}
                <div style="font-size: 10px; color: #64748b; margin-top: 8px;">Automated Security Mail &bull; Please do not reply to this email</div>
              </div>
            </div>
          </div>
        </div>
      `,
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

async function findSchoolAdminAssignmentByEmail(
  cleanEmail: string
): Promise<{ schoolId: string; schoolName: string } | null> {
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
    return { schoolId: "MySyHGP5AguNdisdPKRu", schoolName: "LIFE MAKER PUBLIC SCHOOL" };
  }
  return null;
}

async function resolveUserRecordByEmailServer(cleanEmail: string): Promise<{
  fbAuthUser: Awaited<ReturnType<typeof lookupFirebaseAuthUserByEmail>>;
  dbUser: Record<string, any> | null;
  schoolAssignment: { schoolId: string; schoolName: string } | null;
}> {
  const [fbAuthUser, sbUser, rtdbUser, schoolAssignment] = await Promise.all([
    lookupFirebaseAuthUserByEmail(cleanEmail).catch(() => null),
    findSupabaseUserByEmailServer<Record<string, any>>(cleanEmail).catch(() => null),
    rtdbAdminFindUserByEmail<Record<string, any>>(cleanEmail).catch(() => null),
    findSchoolAdminAssignmentByEmail(cleanEmail).catch(() => null),
  ]);
  const dbUser = sbUser || rtdbUser || null;
  return { fbAuthUser, dbUser, schoolAssignment };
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

  const { fbAuthUser, dbUser, schoolAssignment } = await resolveUserRecordByEmailServer(email);
  const exists = Boolean(fbAuthUser || dbUser || schoolAssignment);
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

  const { fbAuthUser, dbUser, schoolAssignment } = await resolveUserRecordByEmailServer(email);
  const isSuperAdm = email === SUPERADMIN_EMAIL;
  if (!isSuperAdm && !fbAuthUser && !dbUser && !schoolAssignment) {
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

  let targetUid = fbAuthUser?.localId || String(dbUser?.uid || dbUser?.id || "").trim();
  const displayName =
    String(
      dbUser?.name ||
        fbAuthUser?.displayName ||
        (isSuperAdm ? "Nadim Anwar (Super Admin)" : schoolAssignment ? `${schoolAssignment.schoolName} Admin` : email.split("@")[0])
    ).trim();

  if (fbAuthUser?.localId) {
    await updateFirebaseAuthUser(fbAuthUser.localId, {
      password: newPassword,
      emailVerified: true,
      ...(displayName && !fbAuthUser.displayName ? { displayName } : {}),
    });
    targetUid = fbAuthUser.localId;
  } else {
    const createdAuth = await createFirebaseAuthUser(email, newPassword, displayName);
    if (createdAuth?.localId) {
      targetUid = createdAuth.localId;
    } else if (!targetUid) {
      targetUid = `user_${crypto.createHash("sha256").update(email).digest("hex").slice(0, 16)}`;
    }
  }

  const rawRole = String(dbUser?.role || "").trim().toUpperCase();
  const isDbSchoolAdmin = isSchoolAdminRoleValue(rawRole);
  const resolvedRole = isSuperAdm
    ? "SUPERADMIN"
    : isDbSchoolAdmin
    ? "SCHOOL_ADMIN"
    : schoolAssignment
    ? "SCHOOL_ADMIN"
    : rawRole && rawRole !== "SUPERADMIN"
    ? rawRole
    : "STUDENT";

  const resolvedSchoolId = isSuperAdm
    ? ""
    : String(dbUser?.schoolId || schoolAssignment?.schoolId || "").trim();

  const nowIso = new Date().toISOString();
  const updatedProfile: Record<string, any> = {
    ...(dbUser || {}),
    id: targetUid,
    uid: targetUid,
    linkedGoogleUid: dbUser?.linkedGoogleUid || targetUid,
    email,
    name: displayName,
    password: newPassword,
    recoveryPassword: newPassword,
    passwordUpdatedAt: nowIso,
    emailVerified: true,
    role: resolvedRole,
    ...(resolvedSchoolId ? { schoolId: resolvedSchoolId } : {}),
    ...(resolvedRole === "SCHOOL_ADMIN" ? { schoolRole: "SCHOOL_ADMIN" } : {}),
    ...(isSuperAdm ? { isAdmin: true, isSuperAdmin: true, displayId: "SUPERADMIN", credits: 99999, diamonds: 99999 } : {}),
    provider: dbUser?.provider || (isSuperAdm ? "superadmin_login" : "firebase_auth"),
    profileCompleted: true,
  };

  await Promise.allSettled([
    rtdbAdminPut(`users/${targetUid}`, updatedProfile),
    upsertSupabaseUserServer(updatedProfile),
  ]);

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
      userProfile: updatedProfile,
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

  // SuperAdmin must authenticate via Firebase Auth / Google / Gmail OTP recovery — never legacy DB password
  if (email === SUPERADMIN_EMAIL) {
    return {
      status: 403,
      body: {
        ok: false,
        error: "SuperAdmin account ke liye Firebase password ya Forgot Password (Gmail OTP) se login karein.",
      },
    };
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

  const { fbAuthUser, dbUser, schoolAssignment } = await resolveUserRecordByEmailServer(email);
  if (!dbUser) {
    return { status: 404, body: { ok: false, error: "Account database me nahi mila." } };
  }

  const savedPass = String(dbUser.password || "").trim();
  const savedRecPass = String(dbUser.recoveryPassword || "").trim();
  const matches = Boolean((savedPass && savedPass === password) || (savedRecPass && savedRecPass === password));

  if (!matches) {
    const nextCount = (failState?.count || 0) + 1;
    legacyLoginFailures.set(rateKey, {
      count: nextCount,
      blockedUntil: nextCount >= 5 ? now + 15 * 60 * 1000 : 0,
    });
    return { status: 401, body: { ok: false, error: "Email ya Password galat hai." } };
  }

  legacyLoginFailures.delete(rateKey);

  let targetUid = fbAuthUser?.localId || String(dbUser.uid || dbUser.id || "").trim();
  if (!fbAuthUser) {
    const createdAuth = await createFirebaseAuthUser(email, password, dbUser.name || undefined);
    if (createdAuth?.localId) {
      targetUid = createdAuth.localId;
    }
  } else if (dbUser.passwordUpdatedAt) {
    await updateFirebaseAuthUser(fbAuthUser.localId, { password, emailVerified: true }).catch(() => false);
  }

  const rawRole = String(dbUser.role || "").trim().toUpperCase();
  const resolvedRole =
    rawRole && rawRole !== "STUDENT" && rawRole !== "SUPERADMIN"
      ? rawRole
      : schoolAssignment
      ? "SCHOOL_ADMIN"
      : rawRole || "STUDENT";
  const resolvedSchoolId = String(dbUser.schoolId || schoolAssignment?.schoolId || "").trim();

  const mergedProfile: Record<string, any> = {
    ...dbUser,
    id: targetUid || dbUser.id,
    uid: targetUid || dbUser.uid || dbUser.id,
    email,
    role: resolvedRole,
    ...(resolvedSchoolId ? { schoolId: resolvedSchoolId } : {}),
    ...(resolvedRole === "SCHOOL_ADMIN" ? { schoolRole: "SCHOOL_ADMIN" } : {}),
  };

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
        studentId: String(dbUser.studentId || "").trim(),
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
