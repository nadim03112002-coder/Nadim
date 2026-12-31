import crypto from "crypto";
import dns from "dns";
import fs from "fs";
import path from "path";
import webpush from "web-push";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {}
import {
  getPublicRazorpayConfig,
  saveSchoolRazorpayConfig,
  testSchoolRazorpayConnection,
  createSchoolRazorpayOrder,
  verifySchoolRazorpayCheckout,
  handleSchoolRazorpayWebhook,
} from "./_razorpay.js";
import {
  resolveSchoolBranding,
  buildSchoolWebManifest,
  injectSchoolBrandingIntoHtml,
  resolveSchoolAssetPayload,
} from "./_schoolBranding.js";
import {
  resolveSchoolApkInfo,
  handleSchoolApkDownload,
} from "./_schoolApk.js";
import { updateSchoolEmailServer } from "./_schoolEmailUpdate.js";
import {
  resolveTelegramBotToken,
  getTelegramTokenDiagnostics,
  getConfiguredTelegramStorageChatId,
  getTelegramBotHealth,
  noteTelegramFloodWait,
  telegramBotApiRequest,
  resolveTelegramFilePath,
  resolveTelegramStorageChatId,
  discoverTelegramStorageChats,
  readUploadPayloadFromRequest,
  uploadBufferToTelegram,
  invalidateTelegramFilePathCache,
  isSafeTelegramFilePath,
  detectMimeType,
  TELEGRAM_MAX_PLAYABLE_BYTES,
} from "./_telegramProxy.js";
import {
  deleteFcmTokenFromSupabase,
  deleteWebpushSubFromSupabase,
  fetchFcmTokensFromSupabase,
  fetchWebpushDuesFromSupabase,
  fetchWebpushSubsFromSupabase,
  getServerSecretDoc,
  getWebpushSubFromSupabase,
  isSupabaseServiceRoleConfigured,
  isValidTelegramStageId,
  purgeTelegramStaging,
  readMediaVaultSlice,
  readTelegramStagingChunks,
  saveTelegramStagingChunk,
  supabaseServerKeepalive,
  uploadWhatsAppTempPdfToSupabase,
  upsertFcmTokenInSupabase,
  upsertServerSecretDoc,
  upsertWebpushDueInSupabase,
  upsertWebpushSubInSupabase,
} from "./_supabaseServer.js";
import {
  authenticateRequest,
  isAuthorizedSchoolAdmin,
  isAuthorizedSchoolMember,
  isAuthorizedSchoolStaff,
  isSchoolStaffRoleValue,
  issueUploadSessionHandler,
  normalizeFirebaseServiceAccount,
  portalSessionHandler,
  resolveVerifiedStudentIdsForCaller,
  rtdbAdminDelete,
  rtdbAdminFetch,
  rtdbAdminPut,
} from "./_firebaseAdminAuth.js";
import {
  buildCleanStandalonePrintDocument,
  getStoredPrintDocument,
  parsePrintPayloadBody,
  storePrintDocument,
} from "./_printDocument.js";
import {
  verifyStudentIdServer,
  validateLoginQrServer,
  verifyStudentSecondFactorServer,
  fetchSafeRemoteImage,
} from "./_qrSecurity.js";
import {
  checkRecoveryAccountHandler,
  completePasswordResetHandler,
  getEmailOtpStatus,
  legacyEmailLoginHandler,
  sendEmailOtpHandler,
  verifyEmailOtpHandler,
} from "./_emailOtp.js";
import {
  getSchoolSmtpPublicConfig,
  saveSchoolSmtpConfig,
  testSchoolSmtpConnection,
} from "./_schoolSmtp.js";
import {
  getApkBuilderStatus,
  handleApkBuildWebhook,
  saveApkBuilderConfig,
  saveSchoolApkDeveloperName,
  syncApkWorkflowToGithub,
  syncSchoolApkBuildStatus,
  triggerSchoolApkBuild,
} from "./_apkBuilder.js";
import { getLatestApkWorkflowYaml } from "./_apkWorkflowTemplate.js";
import { handleAdminFeeRegisterScan, handleAdminFaceVerify } from "./_adminGeminiAi.js";
import {
  bindDeviceSessionHandler,
  clearSchoolDeviceAlertsHandler,
  listSchoolDeviceAlertsHandler,
  logSchoolDeviceAlert,
  reportDeviceAlertsHandler,
  restoreDeviceSessionHandler,
  revokeDeviceSessionHandler,
} from "./_deviceSession.js";
import { handleGetObjectiveBook, handleExpandObjectiveBook } from "./_boardObjectiveBook.js";
import {
  DEFAULT_RULES,
  authorizeRuleStaffOrAdmin,
  executeRuleForSchool,
  isValidCronRequest,
  resolveRules,
  runAllSchoolsCron,
  type SchoolNotificationRuleKey,
  type ServerPushDispatcher,
} from "./_schoolAutomation.js";
import { handleSchoolKvSync, handleSchoolKvQuery } from "./_schoolSync.js";
import { handleGetSchoolCryptoKey } from "./_schoolCrypto.js";
import {
  getGroqKeysStatus,
  saveGroqKeysPool,
  testGroqKeyPool,
} from "./_groqKeys.js";
import {
  handleNstaAiChat,
  handleNstaAiTranscribe,
} from "./_nstaAiEngine.js";
import {
  handleGatePassSchoolInfo,
  handleGatePassPhoto,
  handleGatePassRequest,
  handleGatePassEscalate,
  handleGatePassStatus,
  handleGatePassRespond,
  type GatePassPushBridge,
} from "./_gatePassPortal.js";

function sanitizePushUrl(raw?: unknown): string {
  const s = String(raw || "/").trim();
  if (!s || s.startsWith("//") || /^(javascript|data|vbscript|file):/i.test(s)) {
    return "/";
  }
  if (s.startsWith("/")) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {}
  return "/";
}

let cachedBuiltHtmlTemplate: string | null = null;

function getRequestOrigin(req: any): string {
  const proto = String(req.headers?.["x-forwarded-proto"] || "https").split(",")[0].trim() || "https";
  const host = String(req.headers?.["x-forwarded-host"] || req.headers?.host || "").split(",")[0].trim();
  return host ? `${proto}://${host}` : "https://lmps27.vercel.app";
}

async function loadBaseHtmlTemplate(origin: string): Promise<string | null> {
  if (cachedBuiltHtmlTemplate) return cachedBuiltHtmlTemplate;
  const candidates = [
    path.join(process.cwd(), "dist", "index.html"),
    path.join(process.cwd(), "index.html"),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, "utf8");
        if (content && content.includes("<head")) {
          cachedBuiltHtmlTemplate = content;
          return content;
        }
      }
    } catch {}
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${origin}/index.html`, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const content = await res.text();
      if (content && content.includes("<head")) {
        cachedBuiltHtmlTemplate = content;
        return content;
      }
    }
  } catch {}
  return null;
}

const RTDB_BASE_URL =
  process.env.FIREBASE_DATABASE_URL ||
  "https://nst2512-6a2e4-default-rtdb.asia-southeast1.firebasedatabase.app";
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "nst2512-6a2e4";

interface LinkedStudentPushMeta {
  id: string;
  schoolId: string;
  schoolName?: string;
  classId?: string;
  className?: string;
  name: string;
  rollNo?: string;
  admissionNo?: string;
  pendingDues?: number;
  monthlyFee?: number;
}

interface StoredPushSubscription {
  id: string;
  userId: string;
  schoolId?: string;
  deviceId?: string;
  subscription: webpush.PushSubscription;
  students: LinkedStudentPushMeta[];
  autoMonthlyEnabled: boolean;
  notifiedMonthsByStudent: Record<string, string>;
  updatedAt: string;
}

function normalizeClassToken(val?: string): string {
  return String(val || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function stripClassPrefixToken(norm: string): string {
  return norm.replace(/^(cls|class|std|grade)/, "");
}

function doesClassMatch(
  candidateClassId?: string,
  candidateClassName?: string,
  targetClassId?: string,
  targetClassName?: string
): boolean {
  const cTokens = [normalizeClassToken(candidateClassId), normalizeClassToken(candidateClassName)].filter(Boolean);
  const tTokens = [normalizeClassToken(targetClassId), normalizeClassToken(targetClassName)].filter(Boolean);
  if (tTokens.length === 0) return true;
  if (cTokens.length === 0) return false;
  for (const c of cTokens) {
    const cs = stripClassPrefixToken(c);
    for (const t of tTokens) {
      const ts = stripClassPrefixToken(t);
      if (c === t || (cs && ts && cs === ts) || c.includes(t) || t.includes(c)) {
        return true;
      }
    }
  }
  return false;
}

interface StudentDueSnapshot {
  studentId: string;
  schoolId: string;
  schoolName?: string;
  studentName?: string;
  classId?: string;
  className?: string;
  rollNo?: string;
  pendingDues: number;
  monthlyFee?: number;
  updatedAt: string;
}

let cachedVapid: { publicKey: string; privateKey: string } | null = null;
let cachedFcmAccessToken: { token: string; expiresAt: number } | null = null;

function hashEndpoint(endpoint: string): string {
  return crypto.createHash("sha256").update(endpoint).digest("hex").slice(0, 28);
}

function getCurrentMonthCode(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

async function rtdbGet<T = any>(rtdbPath: string): Promise<T | null> {
  if (rtdbPath.startsWith("system_config/")) {
    const secretVal = await getServerSecretDoc<T>(rtdbPath);
    if (secretVal !== null) return secretVal;
    const adminVal = await rtdbAdminFetch<T>(rtdbPath);
    if (adminVal && typeof adminVal === "object") {
      void upsertServerSecretDoc(rtdbPath, adminVal as Record<string, any>);
    }
    return adminVal;
  }
  if (rtdbPath === "school_webpush_subs") {
    const sbSubs = await fetchWebpushSubsFromSupabase();
    if (sbSubs && Object.keys(sbSubs).length > 0) return sbSubs as T;
  } else if (rtdbPath.startsWith("school_webpush_subs/")) {
    const subId = rtdbPath.slice("school_webpush_subs/".length);
    const sbSub = await getWebpushSubFromSupabase(subId);
    if (sbSub) return sbSub as T;
  } else if (rtdbPath === "school_webpush_dues") {
    const sbDues = await fetchWebpushDuesFromSupabase();
    if (sbDues && Object.keys(sbDues).length > 0) return sbDues as T;
  }

  const val = await rtdbAdminFetch<T>(rtdbPath);
  if (val && typeof val === "object") {
    if (rtdbPath === "school_webpush_subs") {
      Object.entries(val as Record<string, any>).forEach(([k, rec]) => {
        if (rec?.subscription?.endpoint) void upsertWebpushSubInSupabase({ ...rec, id: k });
      });
    } else if (rtdbPath === "school_webpush_dues") {
      Object.entries(val as Record<string, any>).forEach(([k, due]) => {
        if (due?.studentId) void upsertWebpushDueInSupabase(k, due);
      });
    }
  }
  return val;
}

async function rtdbPut(rtdbPath: string, payload: unknown): Promise<void> {
  if (rtdbPath.startsWith("system_config/") && payload && typeof payload === "object") {
    await upsertServerSecretDoc(rtdbPath, payload as Record<string, any>).catch(() => {});
  } else if (rtdbPath.startsWith("school_webpush_subs/") && payload && typeof payload === "object") {
    const subId = rtdbPath.slice("school_webpush_subs/".length);
    await upsertWebpushSubInSupabase({ ...(payload as Record<string, any>), id: subId }).catch(() => {});
  } else if (rtdbPath.startsWith("school_webpush_dues/") && payload && typeof payload === "object") {
    const dKey = rtdbPath.slice("school_webpush_dues/".length);
    await upsertWebpushDueInSupabase(dKey, payload).catch(() => {});
  }
  await rtdbAdminPut(rtdbPath, payload);
}

async function rtdbDelete(rtdbPath: string): Promise<void> {
  if (rtdbPath.startsWith("school_webpush_subs/")) {
    const subId = rtdbPath.slice("school_webpush_subs/".length);
    await deleteWebpushSubFromSupabase(subId).catch(() => {});
  }
  await rtdbAdminDelete(rtdbPath);
}

async function ensureVapidConfigured(): Promise<{ publicKey: string; privateKey: string }> {
  if (cachedVapid) return cachedVapid;

  let publicKey = process.env.VAPID_PUBLIC_KEY || "";
  let privateKey = process.env.VAPID_PRIVATE_KEY || "";

  if (!publicKey || !privateKey) {
    const remoteKeys = await rtdbGet<{ publicKey?: string; privateKey?: string }>(
      "system_config/school_webpush_vapid"
    );
    if (remoteKeys?.publicKey && remoteKeys?.privateKey) {
      publicKey = remoteKeys.publicKey;
      privateKey = remoteKeys.privateKey;
    }
  }

  if (!publicKey || !privateKey) {
    const generated = webpush.generateVAPIDKeys();
    publicKey = generated.publicKey;
    privateKey = generated.privateKey;
    await rtdbPut("system_config/school_webpush_vapid", { publicKey, privateKey });
  }

  const subject = process.env.VAPID_SUBJECT || "mailto:support@nsta.app";
  webpush.setVapidDetails(subject, publicKey, privateKey);
  cachedVapid = { publicKey, privateKey };
  return cachedVapid;
}

async function dispatchWebPush(
  record: StoredPushSubscription,
  payload: {
    id?: string;
    title: string;
    body: string;
    type?: string;
    threadType?: string;
    voiceSpeak?: boolean | string;
    url?: string;
    studentId?: string;
    schoolId?: string;
    urgent?: boolean;
    icon?: string;
    senderPhoto?: string;
    extraData?: Record<string, string>;
  }
): Promise<boolean> {
  try {
    await ensureVapidConfigured();
    const effectiveIcon = payload.icon || payload.senderPhoto || "/icons/icon-512.png?v=4";
    const notifTypeUp = String(payload.type || "SCHOOL_ALERT").toUpperCase();
    const isControlSilent =
      notifTypeUp === "CALL_CANCELLED" ||
      notifTypeUp === "CALL_ENDED" ||
      notifTypeUp === "CALL_ACCEPTED" ||
      notifTypeUp === "UPI_PROOF_RESOLVED";
    const suppressVoice =
      isControlSilent ||
      payload.voiceSpeak === false ||
      payload.voiceSpeak === "0" ||
      String(payload.voiceSpeak ?? "").toLowerCase() === "false";
    const sanitizedExtra: Record<string, string> = {};
    if (payload.extraData && typeof payload.extraData === "object") {
      for (const [ek, ev] of Object.entries(payload.extraData)) {
        if (ek && ev !== undefined && ev !== null) {
          sanitizedExtra[String(ek).slice(0, 64)] = String(ev).slice(0, 600);
        }
      }
    }
    const callTag =
      sanitizedExtra.callId && notifTypeUp === "CALL_INCOMING"
        ? `nsta-call-${sanitizedExtra.callId}`
        : `nsta-alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await webpush.sendNotification(
      record.subscription,
      JSON.stringify({
        notification: {
          title: payload.title,
          body: payload.body,
          icon: effectiveIcon,
          badge: "/icons/badge-monochrome.png?v=5",
          silent: false,
          renotify: true,
          requireInteraction: true,
          vibrate: [300, 150, 300, 150, 300],
          tag: callTag,
        },
        data: {
          ...sanitizedExtra,
          id: payload.id || "",
          title: payload.title,
          body: payload.body,
          type: payload.type || "SCHOOL_ALERT",
          threadType: payload.threadType || "",
          voiceSpeak: suppressVoice ? "0" : "1",
          url: payload.url || "/",
          studentId: payload.studentId || "",
          schoolId: payload.schoolId || "",
          icon: effectiveIcon,
          senderPhoto: effectiveIcon,
          urgent: payload.urgent !== false ? "1" : "0",
        },
      }),
      {
        TTL: 60 * 60 * 24 * 7,
        urgency: "high",
      }
    );
    return true;
  } catch (err: any) {
    if (err?.statusCode === 404 || err?.statusCode === 410) {
      await rtdbDelete(`school_webpush_subs/${record.id}`);
    } else {
      console.warn("[Vercel WebPush] Send warning:", err?.statusCode || "", err?.body || err?.message || err);
    }
    return false;
  }
}

function normalizeServiceAccount(
  rawEmail?: string,
  rawKey?: string
): { clientEmail: string; privateKey: string } | null {
  if (!rawEmail || !rawKey) return null;
  const match = rawEmail.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const clientEmail = match ? match[0] : rawEmail.trim().replace(/^["']+|["',\s]+$/g, "");

  let key = rawKey.replace(/\\n/g, "\n").trim();
  if (key.startsWith("nMI")) {
    key = key.slice(1);
  }
  if (!key.includes("-----BEGIN PRIVATE KEY-----")) {
    key = `-----BEGIN PRIVATE KEY-----\n${key}\n-----END PRIVATE KEY-----`;
  }
  return { clientEmail, privateKey: key };
}

async function getFcmAccessToken(): Promise<string | null> {
  const normalized = normalizeFirebaseServiceAccount();
  if (!normalized) return null;

  if (cachedFcmAccessToken && Date.now() < cachedFcmAccessToken.expiresAt - 60_000) {
    return cachedFcmAccessToken.token;
  }

  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const b64url = (input: string | Buffer) =>
      Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");

    const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claim = b64url(
      JSON.stringify({
        iss: normalized.clientEmail,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: "https://oauth2.googleapis.com/token",
        iat: nowSec,
        exp: nowSec + 3600,
      })
    );
    const unsignedJwt = `${header}.${claim}`;
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(unsignedJwt);
    signer.end();
    const signature = b64url(signer.sign(normalized.privateKey));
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

    cachedFcmAccessToken = {
      token: tokenJson.access_token,
      expiresAt: Date.now() + Number(tokenJson.expires_in || 3600) * 1000,
    };
    return tokenJson.access_token;
  } catch (err) {
    console.warn("[FCM] Access token generation error:", err);
    return null;
  }
}

async function dispatchFcmToUsers(
  recipientIds: string[],
  broadcast: boolean,
  payload: { id?: string; title: string; body: string; type?: string; threadType?: string; voiceSpeak?: boolean | string; url?: string; icon?: string; senderId?: string; senderDeviceId?: string; walkieSpeechText?: string; walkieMimeType?: string; extraData?: Record<string, string> },
  filter?: { schoolId?: string; classId?: string; className?: string },
  exclude?: { senderIds?: string[]; senderFcmToken?: string; senderDeviceId?: string }
): Promise<number> {
  const accessToken = await getFcmAccessToken();
  if (!accessToken) return 0;

  const [sbTokens, rtdbTokens] = await Promise.all([
    fetchFcmTokensFromSupabase(),
    rtdbGet<Record<string, any>>("fcm_tokens"),
  ]);
  const allTokens: Record<string, any> = {};
  const allKeys = new Set<string>([
    ...Object.keys(rtdbTokens && typeof rtdbTokens === "object" ? rtdbTokens : {}),
    ...Object.keys(sbTokens && typeof sbTokens === "object" ? sbTokens : {}),
  ]);
  for (const k of allKeys) {
    const r = rtdbTokens?.[k];
    const s = sbTokens?.[k];
    if (!r && !s) continue;
    if (r && !s) {
      allTokens[k] = r;
      continue;
    }
    if (s && !r) {
      allTokens[k] = s;
      continue;
    }
    const rTs = Date.parse(String(r.updatedAt || "")) || 0;
    const sTs = Date.parse(String(s.updatedAt || "")) || 0;
    const primary = sTs > rTs ? s : r;
    const mergedStudentIds = Array.from(
      new Set<string>([
        ...(Array.isArray(r.studentIds) ? r.studentIds.map((x: any) => String(x || "").trim()) : []),
        ...(Array.isArray(s.studentIds) ? s.studentIds.map((x: any) => String(x || "").trim()) : []),
        ...(r.studentId ? [String(r.studentId).trim()] : []),
        ...(s.studentId ? [String(s.studentId).trim()] : []),
      ].filter(Boolean))
    );
    const rSchool = String(r.schoolId || "").trim();
    const sSchool = String(s.schoolId || "").trim();
    const resolvedSchool =
      primary.schoolId && primary.schoolId !== "default"
        ? String(primary.schoolId).trim()
        : (rSchool && rSchool !== "default" ? rSchool : sSchool && sSchool !== "default" ? sSchool : String(primary.schoolId || "").trim());
    allTokens[k] = {
      ...r,
      ...s,
      ...primary,
      ...(resolvedSchool ? { schoolId: resolvedSchool } : {}),
      ...(mergedStudentIds.length > 0 ? { studentIds: mergedStudentIds } : {}),
    };
  }
  if (Object.keys(allTokens).length === 0) return 0;

  const cleanSet = new Set(recipientIds.map((id) => String(id).trim().replace(/[.#$[\]/]/g, "_")));
  const rawSet = new Set(recipientIds.map((id) => String(id).trim()));

  const excludeRawSet = new Set((exclude?.senderIds || []).map((id) => String(id).trim()).filter(Boolean));
  const excludeCleanSet = new Set(Array.from(excludeRawSet).map((id) => id.replace(/[.#$[\]/]/g, "_")));
  const excludedToken = exclude?.senderFcmToken ? String(exclude.senderFcmToken).trim() : "";
  const excludedDeviceId = exclude?.senderDeviceId ? String(exclude.senderDeviceId).trim() : "";

  const tokenTargets = new Map<
    string,
    { keys: string[]; platform: string; studentId?: string; schoolId?: string; userId?: string; deviceId?: string }
  >();
  for (const [key, entry] of Object.entries(allTokens)) {
    if (!entry?.token) continue;
    const entrySchool = String(entry.schoolId || "").trim();
    if (filter?.schoolId && entrySchool && entrySchool !== "default" && entrySchool !== filter.schoolId) continue;

    const entryUserId = entry.userId ? String(entry.userId).trim() : "";
    const entryStudentId = entry.studentId ? String(entry.studentId).trim() : "";
    const entryDeviceId = entry.deviceId ? String(entry.deviceId).trim() : "";

    if (excludedToken && String(entry.token).trim() === excludedToken) continue;
    if (excludedDeviceId && entryDeviceId && entryDeviceId === excludedDeviceId) continue;
    if (excludeCleanSet.has(key) || excludeRawSet.has(key)) continue;
    if (entryUserId && (excludeRawSet.has(entryUserId) || excludeCleanSet.has(entryUserId.replace(/[.#$[\]/]/g, "_")))) continue;
    if (entryStudentId && (excludeRawSet.has(entryStudentId) || excludeCleanSet.has(entryStudentId.replace(/[.#$[\]/]/g, "_")))) continue;

    let baseKey = key.endsWith("__android") ? key.slice(0, -"__android".length) : key;
    const devIdx = baseKey.indexOf("__dev_");
    if (devIdx > 0) baseKey = baseKey.slice(0, devIdx);

    const entryStudentIdsList = Array.isArray(entry.studentIds) ? entry.studentIds.map((x: any) => String(x || "").trim()).filter(Boolean) : [];
    const explicitIdMatch =
      cleanSet.has(key) ||
      cleanSet.has(baseKey) ||
      (entryUserId && (rawSet.has(entryUserId) || cleanSet.has(entryUserId.replace(/[.#$[\]/]/g, "_")))) ||
      (entryStudentId && (rawSet.has(entryStudentId) || cleanSet.has(entryStudentId.replace(/[.#$[\]/]/g, "_")))) ||
      entryStudentIdsList.some((sid: string) => rawSet.has(sid) || cleanSet.has(sid.replace(/[.#$[\]/]/g, "_")));

    if (!explicitIdMatch && filter?.schoolId && entrySchool === "default") {
      continue;
    }

    if (!explicitIdMatch && (filter?.classId || filter?.className)) {
      if (!doesClassMatch(entry.classId, entry.className, filter.classId, filter.className)) {
        continue;
      }
    }

    const isMatch =
      (broadcast && !filter?.classId && !filter?.className) ||
      (broadcast && (filter?.classId || filter?.className) && doesClassMatch(entry.classId, entry.className, filter.classId, filter.className)) ||
      (cleanSet.size === 0 && broadcast) ||
      explicitIdMatch;

    if (isMatch) {
      const existingTarget = tokenTargets.get(entry.token);
      if (existingTarget) {
        existingTarget.keys.push(key);
        if (entry.platform === "android_native") {
          existingTarget.platform = "android_native";
        }
        if (!existingTarget.studentId && entryStudentId) existingTarget.studentId = entryStudentId;
        if (!existingTarget.schoolId && entry.schoolId) existingTarget.schoolId = String(entry.schoolId);
        if (!existingTarget.userId && entryUserId) existingTarget.userId = entryUserId;
        if (!existingTarget.deviceId && entryDeviceId) existingTarget.deviceId = entryDeviceId;
      } else {
        tokenTargets.set(entry.token, {
          keys: [key],
          platform: String(entry.platform || "pwa"),
          studentId: entryStudentId || undefined,
          schoolId: entry.schoolId ? String(entry.schoolId) : undefined,
          userId: entryUserId || undefined,
          deviceId: entryDeviceId || undefined,
        });
      }
    }
  }

  let sent = 0;
  await Promise.allSettled(
    Array.from(tokenTargets.entries()).map(async ([fcmToken, target]) => {
      const keys = target.keys;
      const isNativeAndroid = target.platform === "android_native";
      const notifTypeUpper = String(payload.type || "DEFAULT").trim().toUpperCase();
      const isControlSilent =
        notifTypeUpper === "CALL_CANCELLED" ||
        notifTypeUpper === "CALL_ENDED" ||
        notifTypeUpper === "CALL_ACCEPTED" ||
        notifTypeUpper === "UPI_PROOF_RESOLVED";
      const suppressVoice =
        isControlSilent ||
        payload.voiceSpeak === false ||
        payload.voiceSpeak === "0" ||
        String(payload.voiceSpeak ?? "").toLowerCase() === "false";
      const sanitizedExtra: Record<string, string> = {};
      if (payload.extraData && typeof payload.extraData === "object") {
        for (const [ek, ev] of Object.entries(payload.extraData)) {
          if (ek && ev !== undefined && ev !== null) {
            sanitizedExtra[String(ek).slice(0, 64)] = String(ev).slice(0, 600);
          }
        }
      }
      const dataPayload: Record<string, string> = {
        ...sanitizedExtra,
        id: String(payload.id || ""),
        title: payload.title,
        body: payload.body,
        type: String(payload.type || "DEFAULT"),
        threadType: String(payload.threadType || ""),
        url: String(payload.url || "/"),
        icon: String(payload.icon || "/icons/icon-512.png?v=4"),
        senderId: String(payload.senderId || ""),
        senderDeviceId: String(payload.senderDeviceId || ""),
        studentId: String(target.studentId || ""),
        schoolId: String(filter?.schoolId || target.schoolId || ""),
        voiceSpeak: suppressVoice ? "0" : "1",
        urgent: "1",
        ...(payload.walkieSpeechText
          ? { walkieSpeechText: String(payload.walkieSpeechText).slice(0, 300) }
          : {}),
        ...(payload.walkieMimeType
          ? { walkieMimeType: String(payload.walkieMimeType).slice(0, 80) }
          : {}),
      };

      const isSilentControl =
        notifTypeUpper === "CALL_CANCELLED" ||
        notifTypeUpper === "CALL_ENDED" ||
        notifTypeUpper === "CALL_ACCEPTED" ||
        notifTypeUpper === "UPI_PROOF_RESOLVED";

      const fcmMessage = isNativeAndroid || isSilentControl
        ? {
            token: fcmToken,
            data: dataPayload,
            android: {
              priority: "HIGH",
            },
          }
        : {
            token: fcmToken,
            notification: {
              title: payload.title,
              body: payload.body,
            },
            data: dataPayload,
            android: {
              priority: "HIGH",
              notification: {
                channel_id: "high_importance_channel",
                notification_priority: "PRIORITY_MAX",
                default_sound: true,
                default_vibrate_timings: true,
                visibility: "PUBLIC",
              },
            },
            webpush: {
              headers: {
                Urgency: "high",
                TTL: "604800",
              },
              notification: {
                title: payload.title,
                body: payload.body,
                icon: payload.icon || "/icons/icon-512.png?v=4",
                badge: "/icons/badge-monochrome.png?v=5",
                requireInteraction: true,
                silent: false,
                vibrate: [300, 150, 300, 150, 300],
                renotify: true,
              },
              fcm_options: {
                link: payload.url || "/",
              },
            },
          };

      try {
        const res = await fetch(
          `https://fcm.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/messages:send`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ message: fcmMessage }),
          }
        );
        if (res.ok) {
          sent++;
        } else {
          const errText = await res.text().catch(() => "");
          const isDeadToken =
            res.status === 404 ||
            res.status === 410 ||
            res.status === 403 ||
            res.status === 400 ||
            errText.includes("UNREGISTERED") ||
            errText.includes("THIRD_PARTY_PERMISSION_DENIED") ||
            errText.includes("SENDER_ID_MISMATCH") ||
            errText.includes("INVALID_ARGUMENT") ||
            errText.includes("NOT_FOUND") ||
            errText.includes("Device unregistered") ||
            errText.includes("NotRegistered");

          if (isDeadToken) {
            // Automatically prune dead/unregistered/rejected tokens from Supabase & RTDB
            console.info("[FCM] Auto-pruning invalid token for keys:", keys);
            const alertTasks: Promise<any>[] = [];
            const alertSchoolId = String(filter?.schoolId || target.schoolId || "").trim();
            if (alertSchoolId && target.platform === "android_native") {
              alertTasks.push(
                logSchoolDeviceAlert({
                  schoolId: alertSchoolId,
                  type: "FCM_UNREGISTERED",
                  severity: "high",
                  title: "Possible App Uninstall / Token Invalidated",
                  message: `Android device notification token unregistered/inactive (${target.userId || keys[0]}). App uninstall ya data reset ho sakta hai.`,
                  deviceId: target.deviceId,
                  userId: target.userId || keys[0],
                  studentId: target.studentId,
                  platform: target.platform,
                })
              );
            }
            await Promise.allSettled([
              ...keys.map((k) => rtdbDelete(`fcm_tokens/${k}`)),
              ...keys.map((k) => deleteFcmTokenFromSupabase(k)),
              ...alertTasks,
            ]);
          } else {
            console.warn("[FCM Send Error]", res.status, errText);
          }
        }
      } catch (err) {
        // Suppress transient network fetch error
      }
    })
  );
  return sent;
}

async function readJsonObjectFromRequest(req: any): Promise<Record<string, any>> {
  if (req?.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req?.body === "string" && req.body.trim()) {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  if (Buffer.isBuffer(req?.body) && req.body.length > 0) {
    try {
      const parsed = JSON.parse(req.body.toString("utf8"));
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  try {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > 1024 * 1024) break;
      chunks.push(buf);
    }
    const raw = Buffer.concat(chunks).toString("utf8").trim();
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export default async function handler(req: any, res: any) {
  const rawPathParam = Array.isArray(req.query?.__path)
    ? req.query.__path.filter(Boolean).join("/")
    : req.query?.__path;
  const rawPath = String(rawPathParam || req.url || "")
    .split("?")[0]
    .replace(/^\/?api\//, "")
    .replace(/^\/+|\/+$/g, "");
  const method = String(req.method || "GET").toUpperCase();

  try {
    if (rawPath === "print-document") {
      if (method === "POST") {
        const payload = parsePrintPayloadBody(req.body);
        if (!payload) {
          return res.status(400).json({ ok: false, error: "Invalid print document payload" });
        }
        const contentType = String(req.headers?.["content-type"] || "").toLowerCase();
        const isDirectHtmlForm =
          contentType.includes("application/x-www-form-urlencoded") ||
          String(req.query?.direct || "") === "1";

        if (isDirectHtmlForm) {
          const built = buildCleanStandalonePrintDocument(payload);
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader(
            "Content-Security-Policy",
            `default-src 'self' https: data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' https: data: blob:; script-src 'nonce-${built.nonce}';`
          );
          return res.status(200).send(built.html);
        }

        const { id } = await storePrintDocument(payload);
        return res.status(200).json({
          ok: true,
          id,
          url: `/api/print-document?id=${encodeURIComponent(id)}&openInChrome=1`,
        });
      }

      if (method === "GET") {
        const id = String(req.query?.id || "").trim();
        const doc = await getStoredPrintDocument(id);
        if (!doc) {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          return res
            .status(404)
            .send("<!DOCTYPE html><html><body style='font-family:sans-serif;padding:32px;text-align:center;'><h2>Print Session Expired</h2><p>कृपया App में वापस जाकर दोबारा Print / Open in Chrome बटन दबाएँ।</p></body></html>");
        }
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader(
          "Content-Security-Policy",
          `default-src 'self' https: data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' https: data: blob:; script-src 'nonce-${doc.nonce}';`
        );
        return res.status(200).send(doc.html);
      }
    }

    if (rawPath === "board-practice/objective-book") {
      if (method === "GET") return await handleGetObjectiveBook(req, res);
      if (method === "POST") return await handleExpandObjectiveBook(req, res);
    }

    if (method === "GET" && rawPath === "download-whatsapp-bot-zip") {
      try {
        const botDir = path.join(process.cwd(), "whatsapp-bot");
        if (fs.existsSync(botDir)) {
          const { default: JSZip } = await import("jszip");
          const zip = new JSZip();
          const addDirToZip = (dirPath: string, zipFolder: any) => {
            for (const entry of fs.readdirSync(dirPath)) {
              if (
                entry === "node_modules" ||
                entry === ".git" ||
                entry === ".env" ||
                entry.startsWith("auth_info")
              ) {
                continue;
              }
              const fullPath = path.join(dirPath, entry);
              const stat = fs.statSync(fullPath);
              if (stat.isDirectory()) {
                addDirToZip(fullPath, zipFolder.folder(entry));
              } else if (stat.isFile()) {
                zipFolder.file(entry, fs.readFileSync(fullPath));
              }
            }
          };
          addDirToZip(botDir, zip);
          const buf = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
          res.setHeader("Content-Type", "application/zip");
          res.setHeader("Content-Disposition", 'attachment; filename="lmps-whatsapp-bot.zip"');
          res.setHeader("Cache-Control", "no-store");
          return res.status(200).send(buf);
        }
        const staticZipPath = path.join(process.cwd(), "public", "lmps-whatsapp-bot.zip");
        if (fs.existsSync(staticZipPath)) {
          res.setHeader("Content-Type", "application/zip");
          res.setHeader("Content-Disposition", 'attachment; filename="lmps-whatsapp-bot.zip"');
          res.setHeader("Cache-Control", "no-store");
          return res.status(200).send(fs.readFileSync(staticZipPath));
        }
        return res.redirect(302, "/lmps-whatsapp-bot.zip");
      } catch (err: any) {
        return res.status(500).type("text/plain").send(err?.message || "Failed to bundle bot ZIP");
      }
    }

    if (method === "POST" && rawPath === "whatsapp-bot/status-proxy") {
      try {
        const caller = await authenticateRequest(req);
        if (!caller || caller.isAnonymous) {
          return res.status(401).json({ ok: false, error: "Authentication required" });
        }
        const rawUrl = String(req.body?.url || "").trim();
        const normalized = rawUrl && !/^https?:\/\//i.test(rawUrl) ? `https://${rawUrl}` : rawUrl.replace(/^http:\/\//i, "https://");
        let parsed: URL;
        try {
          parsed = new URL(normalized);
        } catch {
          return res.status(400).json({ ok: false, error: "Invalid bot server URL" });
        }
        const host = parsed.hostname.toLowerCase();
        if (
          parsed.protocol !== "https:" ||
          !host ||
          host === "localhost" ||
          host.endsWith(".local") ||
          host.endsWith(".internal") ||
          /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[::1\])/.test(host)
        ) {
          return res.status(400).json({ ok: false, error: "Only public HTTPS bot URLs are allowed" });
        }
        const upstream = await fetch(`${parsed.origin}/`, {
          method: "GET",
          signal: AbortSignal.timeout(45000),
        });
        const text = await upstream.text();
        let data: any = null;
        try {
          data = JSON.parse(text);
        } catch {
          return res.status(502).json({ ok: false, error: `Bot server returned non-JSON (HTTP ${upstream.status})` });
        }
        return res.status(upstream.ok ? 200 : upstream.status).json(data);
      } catch (err: any) {
        return res.status(502).json({ ok: false, error: err?.message || "Failed to reach hosted bot server" });
      }
    }

    if (method === "POST" && rawPath === "whatsapp-bot/upload-temp-pdf") {
      try {
        const caller = await authenticateRequest(req);
        if (!caller || caller.isAnonymous) {
          return res.status(401).json({ ok: false, error: "Authentication required" });
        }
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const schoolId = String(body.schoolId || caller.schoolId || "").trim();
        const storagePath = String(body.storagePath || "").trim().replace(/^\/+/, "");
        const pdfBase64 = String(body.pdfBase64 || "").trim();
        if (!schoolId || !storagePath || !pdfBase64) {
          return res.status(400).json({ ok: false, error: "schoolId, storagePath, pdfBase64 required" });
        }
        if (!(await isAuthorizedSchoolMember(caller, schoolId))) {
          return res.status(403).json({ ok: false, error: "Not authorized for school" });
        }
        const buf = Buffer.from(pdfBase64, "base64");
        if (buf.length > 4 * 1024 * 1024) {
          return res.status(413).json({ ok: false, error: "PDF too large" });
        }
        const up = await uploadWhatsAppTempPdfToSupabase(storagePath, buf);
        if (!up.ok) {
          return res.status(502).json({ ok: false, error: up.error || "Temp PDF upload failed" });
        }
        return res.status(200).json({ ok: true, bucket: up.bucket, path: up.path });
      } catch (err: any) {
        return res.status(500).json({ ok: false, error: err?.message || "Temp PDF upload error" });
      }
    }

    if (method === "GET" && rawPath === "supabase-keepalive") {
      const ping = await supabaseServerKeepalive();
      return res.status(ping.ok ? 200 : 200).json({ ok: ping.ok, status: ping.status, service: "supabase-keepalive" });
    }

    if (method === "POST" && rawPath === "fcm/register-token") {
      const caller = await authenticateRequest(req);
      if (!caller) {
        return res.status(401).json({ error: "Authentication required" });
      }
      const { userId, token, platform = "pwa", studentId, studentIds, schoolId, classId, className, deviceId } = req.body || {};
      if (!userId || !token) {
        return res.status(400).json({ error: "userId and token are required" });
      }
      const reqUserId = String(userId).trim();
      const rawSchoolId = String(schoolId || "").trim();
      const effectiveSchoolId =
        rawSchoolId && rawSchoolId !== "default" ? rawSchoolId : String(caller.schoolId || "").trim();

      const reqStudentList = Array.from(
        new Set<string>([
          ...(studentId ? [String(studentId).trim()] : []),
          ...(Array.isArray(studentIds) ? studentIds.map((x: any) => String(x || "").trim()) : []),
        ].filter(Boolean))
      );

      const staffOk =
        !caller.isAnonymous &&
        (caller.isSuperAdmin || (effectiveSchoolId ? await isAuthorizedSchoolStaff(caller, effectiveSchoolId) : isSchoolStaffRoleValue(caller.role)));

      const verifiedCallerStudentIds = !caller.isAnonymous
        ? await resolveVerifiedStudentIdsForCaller(caller.uid, effectiveSchoolId, reqStudentList, caller.email)
        : [];
      const verifiedSet = new Set<string>([
        ...(caller.studentId ? [caller.studentId] : []),
        ...(Array.isArray(caller.studentIds) ? caller.studentIds : []),
        ...verifiedCallerStudentIds,
      ]);

      const ownsTarget =
        reqUserId === caller.uid ||
        reqUserId === "guest" ||
        verifiedSet.has(reqUserId) ||
        staffOk;

      if (!ownsTarget) {
        return res.status(403).json({ error: "Not authorized to register token for this userId" });
      }

      const safeRole = caller.isAnonymous ? "GUEST" : caller.role;
      const safeId = reqUserId.replace(/[.#$[\]/]/g, "_");
      const suffix = platform === "android_native" ? "__android" : "";
      const safeDev = deviceId ? String(deviceId).trim().replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 48) : "";
      const tokenKey = `${safeId}${suffix}`;
      const aliasStudentIds = staffOk
        ? reqStudentList
        : reqStudentList.filter((sid) => verifiedSet.has(sid) || sid === reqUserId);

      const targets = new Map<string, string>();
      const primarySid = aliasStudentIds[0] || (studentId && (staffOk || verifiedSet.has(String(studentId).trim())) ? String(studentId).trim() : "");
      targets.set(tokenKey, primarySid);
      if (safeDev) {
        targets.set(`${safeId}__dev_${safeDev}${suffix}`, primarySid);
      }
      for (const sid of aliasStudentIds) {
        const safeSid = sid.replace(/[.#$[\]/]/g, "_");
        if (safeSid) {
          targets.set(`${safeSid}${suffix}`, sid);
          if (safeDev) {
            targets.set(`${safeSid}__dev_${safeDev}${suffix}`, sid);
          }
        }
      }

      const nowIso = new Date().toISOString();
      const writes: Promise<any>[] = [];
      for (const [k, resolvedSid] of targets.entries()) {
        const recordObj = {
          token: String(token),
          userId: reqUserId,
          platform: String(platform),
          ...(resolvedSid ? { studentId: resolvedSid } : {}),
          ...(aliasStudentIds.length > 0 ? { studentIds: aliasStudentIds } : {}),
          ...(effectiveSchoolId ? { schoolId: effectiveSchoolId } : {}),
          ...(classId ? { classId: String(classId) } : {}),
          ...(className ? { className: String(className) } : {}),
          ...(deviceId ? { deviceId: String(deviceId) } : {}),
          updatedAt: nowIso,
        };
        writes.push(
          upsertFcmTokenInSupabase({
            tokenKey: k,
            userId: reqUserId,
            studentId: resolvedSid,
            schoolId: effectiveSchoolId || "",
            classId: classId ? String(classId) : "",
            className: className ? String(className) : "",
            role: safeRole,
            platform: String(platform),
            token: String(token),
            deviceId: deviceId ? String(deviceId) : "",
          }),
          rtdbPut(`fcm_tokens/${k}`, recordObj)
        );
      }
      await Promise.allSettled(writes);
      return res.status(200).json({ ok: true, tokenKey, aliasesSynced: targets.size });
    }

    if (method === "GET" && rawPath === "manifest") {
      const origin = getRequestOrigin(req);
      const schoolQuery = String(req.query?.school || req.query?.schoolId || req.query?.s || "").trim();
      const branding = await resolveSchoolBranding({ origin, pathname: "/", schoolQuery });
      const manifest = buildSchoolWebManifest(branding);
      res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      return res.status(200).send(JSON.stringify(manifest, null, 2));
    }

    if (method === "GET" && rawPath === "school-asset") {
      const origin = getRequestOrigin(req);
      const schoolQuery = String(req.query?.school || req.query?.schoolId || req.query?.s || "").trim();
      const jobId = String(req.query?.jobId || "").trim();
      const strict = String(req.query?.strict || "") === "1";
      const rawType = String(req.query?.type || "icon").trim();
      const type =
        rawType === "og"
          ? "og"
          : rawType === "boot_video_first"
          ? "boot_video_first"
          : rawType === "boot_video_repeat"
          ? "boot_video_repeat"
          : "icon";
      const rangeHeader = req.headers?.range ? String(req.headers.range) : undefined;
      const asset = await resolveSchoolAssetPayload({
        schoolQuery,
        origin,
        type,
        jobId,
        strict,
        rangeHeader,
        isServerless: true,
      });
      if ("notFound" in asset) {
        return res.status(404).json({ ok: false, error: "School asset unavailable" });
      }
      if ("redirectUrl" in asset) {
        res.setHeader("Cache-Control", "public, max-age=300");
        return res.redirect(302, asset.redirectUrl);
      }
      res.setHeader("Content-Type", asset.contentType);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Length", String(asset.buffer.length));
      if (
        asset.isPartial &&
        typeof asset.start === "number" &&
        typeof asset.end === "number" &&
        typeof asset.totalSize === "number"
      ) {
        res.setHeader("Content-Range", `bytes ${asset.start}-${asset.end}/${asset.totalSize}`);
      }
      res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
      return res.status(asset.isPartial ? 206 : 200).send(asset.buffer);
    }

    if (method === "GET" && rawPath === "school-apk-info") {
      const origin = getRequestOrigin(req);
      const schoolQuery = String(req.query?.school || req.query?.schoolId || req.query?.s || "").trim();
      const { info } = await resolveSchoolApkInfo({ schoolQuery, origin });
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json({ ok: true, ...info });
    }

    if ((method === "GET" || method === "HEAD") && rawPath === "school-apk") {
      const origin = getRequestOrigin(req);
      const schoolQuery = String(req.query?.school || req.query?.schoolId || req.query?.s || "").trim();
      return await handleSchoolApkDownload({
        req,
        res,
        schoolQuery,
        origin,
        isHead: method === "HEAD",
        isServerless: true,
      });
    }

    if (method === "GET" && rawPath === "school-smtp-config") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "School Admin authentication required" });
      }
      const schoolId = String(req.query?.schoolId || "").trim();
      if (!(await isAuthorizedSchoolAdmin(caller, schoolId))) {
        return res.status(403).json({ ok: false, error: "Only authorized School Admin can view Gmail SMTP config" });
      }
      const result = await getSchoolSmtpPublicConfig(schoolId);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "school-smtp-config") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "School Admin authentication required" });
      }
      const schoolId = String(req.body?.schoolId || "").trim();
      if (!(await isAuthorizedSchoolAdmin(caller, schoolId))) {
        return res.status(403).json({ ok: false, error: "Only authorized School Admin can update Gmail SMTP config" });
      }
      const result = await saveSchoolSmtpConfig({
        ...(req.body || {}),
        schoolId,
        updatedBy: caller.email || caller.uid,
      });
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "school-smtp-config/test") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "School Admin authentication required" });
      }
      const schoolId = String(req.body?.schoolId || req.query?.schoolId || "").trim();
      if (!(await isAuthorizedSchoolAdmin(caller, schoolId))) {
        return res.status(403).json({ ok: false, error: "Only authorized School Admin can test Gmail SMTP config" });
      }
      const result = await testSchoolSmtpConnection({
        schoolId,
        email: req.body?.email,
        appPassword: req.body?.appPassword,
        host: req.body?.host,
        port: req.body?.port,
      });
      return res.status(result.status).json(result.body);
    }

    if (method === "GET" && rawPath === "school-apk/builder-status") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "Authentication required" });
      }
      const schoolId = String(req.query?.schoolId || "").trim();
      const allowed =
        caller.isSuperAdmin ||
        (schoolId ? await isAuthorizedSchoolAdmin(caller, schoolId) : isSchoolStaffRoleValue(caller.role));
      if (!allowed) {
        return res.status(403).json({ ok: false, error: "Only School Admin or Super Admin can inspect APK builder" });
      }
      return res.status(200).json(await getApkBuilderStatus());
    }

    if (method === "POST" && rawPath === "school-apk/builder-config") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous || !caller.isSuperAdmin) {
        return res.status(403).json({ ok: false, error: "Only Super Admin can configure GitHub APK Builder" });
      }
      const result = await saveApkBuilderConfig({
        token: req.body?.token,
        repo: req.body?.repo,
        branch: req.body?.branch,
        updatedBy: caller.email || caller.uid,
      });
      return res.status(result.status).json(result.body);
    }

    if (method === "GET" && rawPath === "school-apk/workflow-file") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous || !caller.isSuperAdmin) {
        return res.status(403).json({ ok: false, error: "Only Super Admin can access workflow YAML" });
      }
      const yaml = getLatestApkWorkflowYaml();
      if (req.query?.format === "json") {
        return res.status(200).json({
          ok: true,
          fileName: "build-android-apk.yml",
          targetPath: ".github/workflows/build-android-apk.yml",
          yaml,
        });
      }
      res.setHeader("Content-Type", "application/x-yaml; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="build-android-apk.yml"');
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).send(yaml);
    }

    if (method === "POST" && rawPath === "school-apk/sync-workflow") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous || !caller.isSuperAdmin) {
        return res.status(403).json({ ok: false, error: "Only Super Admin can push workflow to GitHub" });
      }
      const result = await syncApkWorkflowToGithub({
        token: req.body?.token,
        repo: req.body?.repo,
        branch: req.body?.branch,
        triggerBuild: Boolean(req.body?.triggerBuild),
      });
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "school-apk/trigger-build") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "School Admin authentication required" });
      }
      const schoolId = String(req.body?.schoolId || "").trim();
      if (!(await isAuthorizedSchoolAdmin(caller, schoolId))) {
        return res.status(403).json({ ok: false, error: "Only authorized School Admin or Super Admin can build APK" });
      }
      const origin = getRequestOrigin(req);
      const result = await triggerSchoolApkBuild({
        ...(req.body || {}),
        schoolId,
        origin,
        isSuperAdminCaller: caller.isSuperAdmin,
      });
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "school-apk/developer-name") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "School Admin authentication required" });
      }
      const schoolId = String(req.body?.schoolId || "").trim();
      if (!(await isAuthorizedSchoolAdmin(caller, schoolId))) {
        return res.status(403).json({ ok: false, error: "Only authorized School Admin or Super Admin can update developer name" });
      }
      const result = await saveSchoolApkDeveloperName({
        schoolId,
        developerName: req.body?.developerName,
        isSuperAdminCaller: caller.isSuperAdmin,
      });
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "school-apk/sync-status") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "School Admin authentication required" });
      }
      const schoolId = String(req.body?.schoolId || req.query?.schoolId || "").trim();
      if (!(await isAuthorizedSchoolAdmin(caller, schoolId))) {
        return res.status(403).json({ ok: false, error: "Only authorized School Admin or Super Admin can sync APK status" });
      }
      const result = await syncSchoolApkBuildStatus(schoolId);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "school-apk/build-webhook") {
      const result = await handleApkBuildWebhook(req);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "super-admin/update-school-email") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "Super Admin authentication required" });
      }
      const result = await updateSchoolEmailServer(caller, req.body || {});
      return res.status(result.status).json(result.body);
    }

    if (method === "GET" && rawPath === "render-page") {
      const origin = getRequestOrigin(req);
      const routePath = String(req.query?.__route || "/").trim() || "/";
      const schoolQuery = String(req.query?.school || req.query?.schoolId || req.query?.s || "").trim();
      const [template, branding] = await Promise.all([
        loadBaseHtmlTemplate(origin),
        resolveSchoolBranding({ origin, pathname: routePath, schoolQuery }),
      ]);
      if (!template) {
        return res.redirect(302, "/index.html");
      }
      const html = injectSchoolBrandingIntoHtml(template, branding);
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
      return res.status(200).send(html);
    }

    if (method === "GET" && rawPath === "school-push/vapid-public-key") {
      const { publicKey } = await ensureVapidConfigured();
      return res.status(200).json({ publicKey });
    }

    if (method === "POST" && rawPath === "school-push/subscribe") {
      const caller = await authenticateRequest(req);
      if (!caller) {
        return res.status(401).json({ error: "Authentication required" });
      }
      const { userId, schoolId, deviceId, subscription, students, autoMonthlyEnabled = true, replaceStudents } = req.body || {};
      if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
        return res.status(400).json({ error: "Invalid Web Push subscription payload" });
      }
      const requestedUid = String(userId || caller.uid || "guest").trim();
      const validUid =
        requestedUid === caller.uid ||
        requestedUid === "guest" ||
        (caller.studentId && requestedUid === caller.studentId) ||
        (Array.isArray(caller.studentIds) && caller.studentIds.includes(requestedUid)) ||
        caller.isSuperAdmin
          ? requestedUid
          : caller.uid;

      const subId = hashEndpoint(subscription.endpoint);
      const existing = await rtdbGet<StoredPushSubscription>(`school_webpush_subs/${subId}`);
      const incomingStudents: LinkedStudentPushMeta[] = Array.isArray(students) ? students : [];
      const mergedMap = new Map<string, LinkedStudentPushMeta>();

      for (const prev of existing?.students || []) {
        if (prev?.id) mergedMap.set(prev.id, prev);
      }
      for (const next of incomingStudents) {
        if (next?.id) {
          const prev = mergedMap.get(next.id);
          mergedMap.set(next.id, { ...(prev || {}), ...next });
        }
      }

      const finalStudents = replaceStudents === true ? incomingStudents : Array.from(mergedMap.values());
      const resolvedSchoolId = String(
        schoolId || finalStudents?.[0]?.schoolId || existing?.schoolId || ""
      ).trim();

      const cleanDeviceId = String(deviceId || existing?.deviceId || "").trim().slice(0, 80);
      const record: StoredPushSubscription = {
        id: subId,
        userId: validUid || existing?.userId || "guest",
        ...(resolvedSchoolId ? { schoolId: resolvedSchoolId } : {}),
        ...(cleanDeviceId ? { deviceId: cleanDeviceId } : {}),
        subscription,
        students: finalStudents,
        autoMonthlyEnabled: Boolean(autoMonthlyEnabled),
        notifiedMonthsByStudent: existing?.notifiedMonthsByStudent || {},
        updatedAt: new Date().toISOString(),
      };
      await rtdbPut(`school_webpush_subs/${subId}`, record);
      return res.status(200).json({ ok: true, subId, linkedCount: finalStudents.length });
    }

    if (method === "POST" && rawPath === "school-push/unsubscribe") {
      const caller = await authenticateRequest(req);
      if (!caller) {
        return res.status(401).json({ error: "Authentication required" });
      }
      const endpoint = req.body?.endpoint;
      if (endpoint) {
        const subId = hashEndpoint(String(endpoint));
        const existing = await rtdbGet<StoredPushSubscription>(`school_webpush_subs/${subId}`);
        if (
          existing &&
          existing.userId &&
          existing.userId !== "guest" &&
          existing.userId !== caller.uid &&
          existing.userId !== caller.studentId &&
          !caller.isSuperAdmin
        ) {
          return res.status(403).json({ error: "Forbidden subscription modification" });
        }
        await rtdbDelete(`school_webpush_subs/${subId}`);
      }
      return res.status(200).json({ ok: true });
    }

    if ((method === "GET" || method === "POST") && rawPath === "school-push/installed-students") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ error: "Authenticated school staff session required" });
      }
      const cleanSid = String(req.query?.schoolId || req.body?.schoolId || "").trim();
      if (!cleanSid) {
        return res.status(400).json({ error: "schoolId is required" });
      }
      if (!(await isAuthorizedSchoolStaff(caller, cleanSid))) {
        return res.status(403).json({ error: "Only authorized school staff can inspect NSTA installed students" });
      }

      const installedSet = new Set<string>();
      const [subsObj, fcmObj, linksObj] = await Promise.all([
        rtdbGet<Record<string, StoredPushSubscription>>("school_webpush_subs").catch(() => null),
        rtdbGet<Record<string, any>>("fcm_tokens").catch(() => null),
        rtdbAdminFetch<Record<string, any>>(`schools/${cleanSid}/id_card_links`).catch(() => null),
      ]);

      if (subsObj && typeof subsObj === "object") {
        for (const sub of Object.values(subsObj)) {
          if (!sub?.subscription?.endpoint) continue;
          const studentsArr = Array.isArray(sub.students) ? sub.students : [];
          for (const st of studentsArr) {
            if (!st?.id) continue;
            if (st.schoolId && st.schoolId !== cleanSid) continue;
            if (!st.schoolId && sub.schoolId && sub.schoolId !== cleanSid) continue;
            installedSet.add(String(st.id));
          }
          if (sub.schoolId === cleanSid && sub.userId && sub.userId !== "guest") {
            installedSet.add(String(sub.userId));
          }
        }
      }

      if (fcmObj && typeof fcmObj === "object") {
        for (const entry of Object.values(fcmObj)) {
          if (!entry || typeof entry !== "object") continue;
          if (entry.schoolId && entry.schoolId !== cleanSid) continue;
          if (entry.studentId) installedSet.add(String(entry.studentId));
          if (Array.isArray(entry.studentIds)) {
            for (const sid of entry.studentIds) {
              if (sid) installedSet.add(String(sid));
            }
          }
        }
      }

      if (linksObj && typeof linksObj === "object") {
        for (const [stuKey, slot] of Object.entries(linksObj)) {
          if (!slot || typeof slot !== "object") continue;
          const hasHolder = Boolean(
            slot.holderUid ||
              (Array.isArray(slot.holders) && slot.holders.length > 0) ||
              (slot.holders && typeof slot.holders === "object" && Object.keys(slot.holders).length > 0)
          );
          if (hasHolder && stuKey) {
            installedSet.add(String(stuKey));
          }
        }
      }

      return res.status(200).json({
        ok: true,
        schoolId: cleanSid,
        installedStudentIds: Array.from(installedSet),
        count: installedSet.size,
      });
    }

    if (method === "POST" && rawPath === "school-push/sync-dues") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ error: "Authenticated school staff session required" });
      }
      const items = Array.isArray(req.body?.items) ? req.body.items : req.body?.studentId ? [req.body] : [];
      const firstSchoolId = String(req.body?.schoolId || items[0]?.schoolId || "").trim();
      if (!(await isAuthorizedSchoolStaff(caller, firstSchoolId))) {
        return res.status(403).json({ error: "Only authorized school staff can sync dues" });
      }
      for (const item of items) {
        if (!item?.studentId || !item?.schoolId) continue;
        const itemSchool = String(item.schoolId).trim();
        if (itemSchool !== firstSchoolId && !caller.isSuperAdmin) continue;
        const dKey = `${itemSchool}__${item.studentId}`;
        await rtdbPut(`school_webpush_dues/${dKey}`, {
          studentId: String(item.studentId),
          schoolId: itemSchool,
          schoolName: item.schoolName || "",
          studentName: item.studentName || "",
          classId: item.classId || "",
          className: item.className || "",
          rollNo: item.rollNo || "",
          pendingDues: Math.max(0, Number(item.pendingDues || 0)),
          monthlyFee: Number(item.monthlyFee || 0),
          updatedAt: new Date().toISOString(),
        });
      }
      return res.status(200).json({ ok: true, count: items.length });
    }

    if (method === "POST" && rawPath === "school-push/billing-config") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ error: "Authenticated school staff session required" });
      }
      const sid = String(req.body?.schoolId || "").trim();
      if (!sid || !(await isAuthorizedSchoolStaff(caller, sid))) {
        return res.status(403).json({ error: "Only authorized school staff can update billing schedule" });
      }
      const cfg = {
        schoolId: sid,
        schoolOpeningDate: String(req.body?.schoolOpeningDate || "").trim(),
        classesStartDate: String(req.body?.classesStartDate || "").trim(),
        monthlyFeeBillingMode: String(req.body?.monthlyFeeBillingMode || "POST_STUDY_NEXT_MONTH").trim(),
        monthlyFeeStartMonth: String(req.body?.monthlyFeeStartMonth || "").trim(),
        monthlyFeeSlipStartDate: String(req.body?.monthlyFeeSlipStartDate || "").trim(),
        holdFeeSlipsUntilOpening: req.body?.holdFeeSlipsUntilOpening !== false,
        updatedAt: new Date().toISOString(),
      };
      await rtdbPut(`school_webpush_billing/${sid}`, cfg);
      return res.status(200).json({ ok: true, config: cfg });
    }

    if (method === "POST" && rawPath === "school-push/send") {
      const caller = await authenticateRequest(req);
      if (!caller) {
        return res.status(401).json({ error: "Authentication required" });
      }
      const {
        notifId,
        schoolId,
        classId,
        className,
        studentIds,
        targetUserIds,
        userId,
        classBroadcast,
        schoolBroadcast,
        senderId,
        senderIds,
        senderDeviceId,
        senderEndpoint,
        senderFcmToken,
        allowSelf,
        title,
        body,
        type = "SCHOOL_NOTICE",
        threadType = "",
        voiceSpeak,
        url: rawUrl = "/?schoolPortal=1",
        urgent = true,
        icon,
        senderPhoto,
        walkieSpeechText,
        walkieMimeType,
        extraData,
      } = req.body || {};

      if (!title || !body) {
        return res.status(400).json({ error: "title and body are required" });
      }
      const url = sanitizePushUrl(rawUrl);
      const upperType = String(type || "SCHOOL_NOTICE").trim().toUpperCase();
      const hasExplicitRecipient =
        (Array.isArray(targetUserIds) && targetUserIds.length > 0) ||
        (Array.isArray(studentIds) && studentIds.length > 0 && !studentIds.includes("all")) ||
        Boolean(userId);
      const isBroadcastRequest = Boolean(schoolBroadcast) || Boolean(classBroadcast) || !hasExplicitRecipient;
      const isStaffBroadcastType =
        upperType === "MONTHLY_FEE" ||
        upperType === "FEE_RECEIPT" ||
        upperType === "STORE_RECEIPT" ||
        upperType === "SCHOOL_HOLIDAY" ||
        upperType === "HOMEWORK" ||
        (upperType === "SCHOOL_NOTICE" && isBroadcastRequest);

      if (isBroadcastRequest || isStaffBroadcastType) {
        const cleanSid = String(schoolId || "").trim();
        const isDriverOrStaff =
          !caller.isAnonymous &&
          (caller.isSuperAdmin ||
            (cleanSid ? await isAuthorizedSchoolStaff(caller, cleanSid) : isSchoolStaffRoleValue(caller.role)) ||
            (caller.role === "DRIVER" && (!cleanSid || caller.schoolId === cleanSid)));
        if (!isDriverOrStaff) {
          return res.status(403).json({ error: "Only authorized school staff can dispatch broadcast or notice pushes" });
        }
      } else {
        const cleanSid = String(schoolId || "").trim();
        const hasVerifiedId = Boolean(
          !caller.isAnonymous ||
            caller.studentId ||
            (Array.isArray(caller.studentIds) && caller.studentIds.length > 0)
        );
        const memberOk = hasVerifiedId && (!cleanSid || (await isAuthorizedSchoolMember(caller, cleanSid)));
        const hasAnyStudentId = Boolean(caller.studentId || (Array.isArray(caller.studentIds) && caller.studentIds.length > 0));
        if (!memberOk && caller.isAnonymous && !hasAnyStudentId) {
          return res.status(403).json({ error: "Authenticated account required to send direct alerts" });
        }
      }

      const isSelfAllowed = Boolean(allowSelf);
      const excludedIdSet = new Set<string>();
      if (!isSelfAllowed) {
        if (senderId && String(senderId).trim()) excludedIdSet.add(String(senderId).trim());
        if (Array.isArray(senderIds)) {
          senderIds.forEach((id: any) => {
            if (id && String(id).trim()) excludedIdSet.add(String(id).trim());
          });
        }
      }
      const cleanSenderEndpoint = !isSelfAllowed && senderEndpoint ? String(senderEndpoint).trim() : "";
      const cleanSenderDeviceId = !isSelfAllowed && senderDeviceId ? String(senderDeviceId).trim() : "";
      const cleanSenderFcmToken = !isSelfAllowed && senderFcmToken ? String(senderFcmToken).trim() : "";

      const subsObj = (await rtdbGet<Record<string, StoredPushSubscription>>("school_webpush_subs")) || {};
      const targetUserSet =
        Array.isArray(targetUserIds) && targetUserIds.length > 0
          ? new Set(targetUserIds.map(String).filter((id) => isSelfAllowed || !excludedIdSet.has(id)))
          : null;
      const targetStudentSet =
        Array.isArray(studentIds) && studentIds.length > 0
          ? new Set(studentIds.map(String).filter((id) => isSelfAllowed || !excludedIdSet.has(id)))
          : null;

      let delivered = 0;
      let matchedDevices = 0;
      const effectiveIcon = icon || senderPhoto || "/icons/icon-512.png?v=4";

      for (const [id, record] of Object.entries(subsObj)) {
        if (!record?.subscription?.endpoint) continue;
        record.id = id;

        if (!isSelfAllowed) {
          if (cleanSenderEndpoint && record.subscription.endpoint === cleanSenderEndpoint) continue;
          if (cleanSenderDeviceId && record.deviceId && record.deviceId === cleanSenderDeviceId) continue;
          if (record.userId && excludedIdSet.has(String(record.userId).trim())) continue;
        }

        let matchedStudent: LinkedStudentPushMeta | undefined;

        if (targetUserSet && targetUserSet.size > 0) {
          if (schoolId && record.schoolId && record.schoolId !== schoolId) continue;
          const matchedEntry = (record.students || []).find((s) => targetUserSet.has(String(s.id)));
          if (matchedEntry || (record.userId && targetUserSet.has(String(record.userId)))) {
            matchedStudent = matchedEntry || ({ id: String(record.userId || "staff"), schoolId: schoolId || "" } as any);
          }
        }
        if (!matchedStudent && userId && (record.userId === String(userId) || (record.students || []).some((s) => String(s.id) === String(userId)))) {
          matchedStudent = record.students?.[0] || ({ id: String(userId), schoolId: schoolId || "" } as any);
        }
        if (!matchedStudent && !targetUserSet && targetStudentSet) {
          matchedStudent = (record.students || []).find((s) => targetStudentSet.has(String(s.id)));
          if (!matchedStudent && targetStudentSet.has(String(record.userId))) {
            matchedStudent = record.students?.[0] || ({ id: String(record.userId), schoolId: schoolId || "" } as any);
          }
        }
        if (!matchedStudent && !targetUserSet && (classId || className) && (classBroadcast || !targetStudentSet)) {
          matchedStudent = (record.students || []).find((s) => {
            if (schoolId && s.schoolId && s.schoolId !== schoolId) return false;
            return doesClassMatch(s.classId, s.className, classId, className);
          });
        }
        if (!matchedStudent && !targetUserSet && (schoolBroadcast || (!targetStudentSet && !userId && !classId && !className))) {
          if (schoolId) {
            const schoolMatched = (record.students || []).find((s) => !s.schoolId || s.schoolId === schoolId);
            if (schoolMatched) {
              matchedStudent = schoolMatched;
            } else if (record.schoolId === schoolId || (!record.schoolId && (!record.students || record.students.length === 0))) {
              matchedStudent = record.students?.[0] || ({ id: "all", schoolId } as any);
            }
          } else {
            matchedStudent = record.students?.[0] || ({ id: "all", schoolId: "" } as any);
          }
        }

        if (!matchedStudent) continue;
        matchedDevices++;

        const targetUrl =
          matchedStudent?.id && matchedStudent.id !== "all" && !url.includes("studentId=")
            ? `${url}${url.includes("?") ? "&" : "?"}studentId=${encodeURIComponent(matchedStudent.id)}`
            : url;

        const ok = await dispatchWebPush(record, {
          id: notifId,
          title,
          body,
          type,
          threadType,
          voiceSpeak,
          url: targetUrl,
          studentId: matchedStudent?.id,
          schoolId: matchedStudent?.schoolId || schoolId,
          urgent,
          icon: effectiveIcon,
          senderPhoto: effectiveIcon,
          extraData: extraData && typeof extraData === "object" ? extraData : undefined,
        });
        if (ok) delivered++;
      }

      // Also dispatch FCM push + linked parent RTDB user_notifications to all matching devices
      const fcmRecipientSet = new Set<string>(
        targetUserSet && targetUserSet.size > 0
          ? Array.from(targetUserSet)
          : [
              ...(userId ? [String(userId)] : []),
              ...(Array.isArray(studentIds) ? studentIds.map(String) : []),
            ].filter(Boolean)
      );

      const resolvedParentUserIds = new Set<string>();
      const cleanStudentIds = Array.isArray(studentIds)
        ? studentIds.map((x: any) => String(x || "").trim()).filter((x) => x && x !== "all")
        : [];

      if (cleanStudentIds.length > 0) {
        const studentIdSet = new Set(cleanStudentIds);
        for (const sub of Object.values(subsObj)) {
          const hasStudent = (sub.students || []).some((s) => studentIdSet.has(String(s.id)));
          if (hasStudent && sub.userId && sub.userId !== "guest") {
            fcmRecipientSet.add(String(sub.userId));
            resolvedParentUserIds.add(String(sub.userId));
          }
        }

        // Also check RTDB fcm_tokens + schools/{schoolId}/id_card_links for Google parent UIDs
        const cleanSchoolForLinks = String(schoolId || "").trim();
        const [rtdbFcmMap, ...linkSlotDocs] = await Promise.all([
          rtdbGet<Record<string, any>>("fcm_tokens").catch(() => null),
          ...(cleanSchoolForLinks
            ? cleanStudentIds.slice(0, 20).map((sid) =>
                rtdbAdminFetch<any>(`schools/${cleanSchoolForLinks}/id_card_links/${sid}`).catch(() => null)
              )
            : []),
        ]);

        if (rtdbFcmMap && typeof rtdbFcmMap === "object") {
          for (const entry of Object.values(rtdbFcmMap)) {
            if (!entry || typeof entry !== "object") continue;
            const entrySid = String(entry.studentId || "").trim();
            const entrySids = Array.isArray(entry.studentIds)
              ? entry.studentIds.map((x: any) => String(x || "").trim())
              : [];
            const matchesStudent =
              (entrySid && studentIdSet.has(entrySid)) ||
              entrySids.some((s: string) => studentIdSet.has(s));
            if (matchesStudent && entry.userId && entry.userId !== "guest") {
              fcmRecipientSet.add(String(entry.userId));
              resolvedParentUserIds.add(String(entry.userId));
            }
          }
        }

        for (const slot of linkSlotDocs) {
          if (!slot || typeof slot !== "object") continue;
          if (slot.holderUid) {
            const hUid = String(slot.holderUid).trim();
            if (hUid) {
              fcmRecipientSet.add(hUid);
              resolvedParentUserIds.add(hUid);
            }
          }
          const holders = Array.isArray(slot.holders)
            ? slot.holders
            : slot.holders && typeof slot.holders === "object"
            ? Object.values(slot.holders)
            : [];
          for (const h of holders as any[]) {
            if (h?.uid) {
              const hUid = String(h.uid).trim();
              if (hUid) {
                fcmRecipientSet.add(hUid);
                resolvedParentUserIds.add(hUid);
              }
            }
          }
        }
      }

      // Mirror notification to linked parent UIDs in RTDB user_notifications/{uid} so Google Parents get instant chime/voice
      if (resolvedParentUserIds.size > 0) {
        const resolvedNotifId = String(notifId || `school_srv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).replace(/[.#$[\]/]/g, "_");
        const isControlSilent =
          upperType === "CALL_CANCELLED" ||
          upperType === "CALL_ENDED" ||
          upperType === "CALL_ACCEPTED" ||
          upperType === "UPI_PROOF_RESOLVED";
        const shouldVoice =
          !isControlSilent &&
          voiceSpeak !== false &&
          voiceSpeak !== "0" &&
          String(voiceSpeak ?? "").toLowerCase() !== "false";
        const rtdbNotifPayload = {
          id: resolvedNotifId,
          type: type || "SCHOOL_NOTICE",
          ...(threadType ? { threadType } : {}),
          voiceSpeak: shouldVoice,
          title,
          body,
          url,
          icon: effectiveIcon,
          senderPhoto: effectiveIcon,
          senderId: senderId ? String(senderId) : "",
          senderIds: Array.from(excludedIdSet),
          senderDeviceId: cleanSenderDeviceId,
          ...(allowSelf ? { allowSelf: true } : {}),
          timestamp: Date.now(),
          status: "UNREAD",
          urgent: urgent !== false,
          schoolId: schoolId || "",
          classId: classId || "",
          className: className || "",
          ...(cleanStudentIds.length > 0 ? { studentIds: cleanStudentIds } : {}),
          ...(extraData && typeof extraData === "object" ? { extraData } : {}),
        };
        const parentRtdbWrites = Array.from(resolvedParentUserIds)
          .filter((pUid) => isSelfAllowed || !excludedIdSet.has(pUid))
          .map((pUid) => pUid.replace(/[.#$[\]/]/g, "_"))
          .filter(Boolean)
          .map((safeParentUid) => rtdbPut(`user_notifications/${safeParentUid}/${resolvedNotifId}`, rtdbNotifPayload).catch(() => false));
        if (parentRtdbWrites.length > 0) {
          await Promise.allSettled(parentRtdbWrites);
        }
      }

      const fcmRecipients = Array.from(fcmRecipientSet);
      const isFcmBroadcast =
        (!targetUserSet || targetUserSet.size === 0) &&
        (Boolean(schoolBroadcast) ||
          Boolean(classBroadcast) ||
          (!userId && (!studentIds || studentIds.length === 0 || studentIds.includes("all"))));
      const fcmDelivered = await dispatchFcmToUsers(
        fcmRecipients,
        isFcmBroadcast,
        {
          id: notifId,
          title,
          body,
          type,
          threadType,
          voiceSpeak,
          url,
          icon: effectiveIcon,
          senderId: senderId ? String(senderId) : "",
          senderDeviceId: cleanSenderDeviceId,
          walkieSpeechText: walkieSpeechText ? String(walkieSpeechText).slice(0, 300) : undefined,
          walkieMimeType: walkieMimeType ? String(walkieMimeType).slice(0, 80) : undefined,
          extraData: extraData && typeof extraData === "object" ? extraData : undefined,
        },
        { schoolId, classId, className },
        isSelfAllowed
          ? undefined
          : {
              senderIds: Array.from(excludedIdSet),
              senderFcmToken: cleanSenderFcmToken,
              senderDeviceId: cleanSenderDeviceId,
            }
      );
      delivered += fcmDelivered;

      return res.status(200).json({ ok: true, matchedDevices, delivered });
    }

    if (method === "POST" && rawPath === "school-push/trigger-monthly") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ error: "Authenticated school admin/staff session required" });
      }
      const { schoolId, schoolName, monthLabel, duesList } = req.body || {};
      const cleanSid = String(schoolId || "").trim();
      if (cleanSid ? !(await isAuthorizedSchoolStaff(caller, cleanSid)) : !caller.isSuperAdmin) {
        return res.status(403).json({ error: "Not authorized to trigger monthly fee reminders" });
      }
      const subsObj = (await rtdbGet<Record<string, StoredPushSubscription>>("school_webpush_subs")) || {};
      const mCode = getCurrentMonthCode();
      let delivered = 0;
      let matchedStudents = 0;

      if (Array.isArray(duesList) && duesList.length > 0) {
        const dueLookup = new Map<string, any>();
        for (const item of duesList) {
          if (!item?.studentId) continue;
          const sid = String(schoolId || item.schoolId || "");
          const lookupKey = sid ? `${sid}__${item.studentId}` : String(item.studentId);
          dueLookup.set(lookupKey, item);
          if (sid) {
            await rtdbPut(`school_webpush_dues/${sid}__${item.studentId}`, {
              studentId: String(item.studentId),
              schoolId: sid,
              schoolName: schoolName || item.schoolName || "",
              studentName: item.studentName || "",
              classId: item.classId || "",
              className: item.className || "",
              rollNo: item.rollNo || "",
              pendingDues: Math.max(0, Number(item.pendingDues || 0)),
              monthlyFee: Number(item.monthlyFee || 0),
              updatedAt: new Date().toISOString(),
            });
          }
        }

        for (const [id, record] of Object.entries(subsObj)) {
          if (!record?.subscription?.endpoint) continue;
          record.id = id;
          for (const st of record.students || []) {
            const targetSchoolId = String(st.schoolId || schoolId || "");
            const compositeKey = targetSchoolId ? `${targetSchoolId}__${st.id}` : String(st.id);
            const dueItem =
              dueLookup.get(compositeKey) ||
              (!schoolId || st.schoolId === schoolId ? dueLookup.get(String(st.id)) : undefined);
            if (!dueItem || Number(dueItem.pendingDues || 0) <= 0) continue;
            matchedStudents++;
            const amt = Number(dueItem.pendingDues);
            const sName = dueItem.studentName || st.name || "Student";
            const cName = dueItem.className || st.className || "";
            const schTitle = schoolName || dueItem.schoolName || st.schoolName || "School";

            const ok = await dispatchWebPush(record, {
              title: `🏫 ${schTitle} • मासिक शुल्क सूचना`,
              body: `${sName}${cName ? ` (${cName})` : ""} का ${monthLabel || mCode} तक कुल देय शुल्क ₹${amt.toLocaleString("en-IN")} बकाया है। विवरण देखने के लिए टैप करें।`,
              type: "MONTHLY_FEE",
              studentId: st.id,
              schoolId: targetSchoolId,
              url: `/?schoolPortal=1&schoolId=${encodeURIComponent(targetSchoolId)}&studentId=${encodeURIComponent(st.id)}&schoolTab=fees`,
              urgent: true,
              extraData: {
                monthLabel: monthLabel || mCode || "",
                dueDate: "5 तारीख तक",
                slipType: "A6_DEMAND_SLIP",
              },
            });
            if (ok) {
              delivered++;
              record.notifiedMonthsByStudent = {
                ...(record.notifiedMonthsByStudent || {}),
                [compositeKey]: mCode,
              };
              await rtdbPut(`school_webpush_subs/${id}`, record);
            }
          }
        }
        return res.status(200).json({ ok: true, matchedStudents, delivered });
      }

      const duesObj = (await rtdbGet<Record<string, StudentDueSnapshot>>("school_webpush_dues")) || {};
      const billingObj = (await rtdbGet<Record<string, any>>("school_webpush_billing")) || {};
      const istNow = new Date(Date.now() + 330 * 60 * 1000);
      const istYmd = `${istNow.getUTCFullYear()}-${String(istNow.getUTCMonth() + 1).padStart(2, "0")}-${String(istNow.getUTCDate()).padStart(2, "0")}`;
      const istMonth = istYmd.slice(0, 7);
      const autoMonthLabel = new Date(`${mCode}-01T00:00:00`).toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric",
      });

      for (const [id, record] of Object.entries(subsObj)) {
        if (!record?.subscription?.endpoint || record.autoMonthlyEnabled === false) continue;
        record.id = id;
        let changed = false;
        for (const st of record.students || []) {
          if (!st?.id) continue;
          const bCfg = billingObj[String(st.schoolId || record.schoolId || "")];
          if (bCfg && bCfg.holdFeeSlipsUntilOpening !== false) {
            if (bCfg.monthlyFeeSlipStartDate && /^\d{4}-\d{2}-\d{2}$/.test(bCfg.monthlyFeeSlipStartDate) && istYmd < bCfg.monthlyFeeSlipStartDate) continue;
            const gateDate = bCfg.classesStartDate && /^\d{4}-\d{2}-\d{2}$/.test(bCfg.classesStartDate) ? bCfg.classesStartDate : bCfg.schoolOpeningDate;
            if (gateDate && /^\d{4}-\d{2}-\d{2}$/.test(gateDate) && istYmd < gateDate) continue;
            if (bCfg.monthlyFeeStartMonth && /^\d{4}-\d{2}$/.test(bCfg.monthlyFeeStartMonth) && istMonth < bCfg.monthlyFeeStartMonth) continue;
          }
          const dueKey = `${st.schoolId}__${st.id}`;
          const latestSnap = duesObj[dueKey];
          const pendingDues =
            latestSnap !== undefined ? Number(latestSnap.pendingDues || 0) : Number(st.pendingDues || 0);
          if (pendingDues <= 0 || record.notifiedMonthsByStudent?.[st.id] === mCode) continue;

          const sName = latestSnap?.studentName || st.name || "Student";
          const clsLabel = latestSnap?.className || st.className || "";
          const schName = latestSnap?.schoolName || st.schoolName || "School";

          const ok = await dispatchWebPush(record, {
            title: `🏫 ${schName} • मासिक शुल्क अनुस्मारक`,
            body: `${sName}${clsLabel ? ` (${clsLabel})` : ""} का ${autoMonthLabel} तक कुल देय शुल्क ₹${pendingDues.toLocaleString("en-IN")} जमा करना बाकी है। पासबुक देखने के लिए टैप करें।`,
            type: "MONTHLY_FEE",
            studentId: st.id,
            schoolId: st.schoolId,
            url: `/?schoolPortal=1&studentId=${encodeURIComponent(st.id)}&schoolTab=fees`,
            urgent: true,
            extraData: {
              monthLabel: autoMonthLabel || mCode || "",
              dueDate: "5 तारीख तक",
              slipType: "A6_DEMAND_SLIP",
            },
          });
          if (ok) {
            record.notifiedMonthsByStudent = {
              ...(record.notifiedMonthsByStudent || {}),
              [st.id]: mCode,
            };
            changed = true;
            delivered++;
          }
        }
        if (changed) {
          record.updatedAt = new Date().toISOString();
          await rtdbPut(`school_webpush_subs/${id}`, record);
        }
      }
      return res.status(200).json({ ok: true, delivered });
    }

    if (method === "POST" && rawPath === "notifications/push") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous || (!caller.isSuperAdmin && !isSchoolStaffRoleValue(caller.role))) {
        return res.status(403).json({ error: "Only authenticated school staff or admin can send bulk notifications" });
      }
      const { recipientIds = [], broadcast = false, title, body, url: rawUrl, type, threadType, voiceSpeak, icon } = req.body || {};
      const url = sanitizePushUrl(rawUrl);
      let delivered = 0;
      if (title && body) {
        const subsObj = (await rtdbGet<Record<string, StoredPushSubscription>>("school_webpush_subs")) || {};
        for (const [id, record] of Object.entries(subsObj)) {
          if (!record?.subscription?.endpoint) continue;
          record.id = id;
          if (
            broadcast ||
            !Array.isArray(recipientIds) ||
            recipientIds.length === 0 ||
            recipientIds.includes(record.userId) ||
            (record.students || []).some((s) => recipientIds.includes(s.id))
          ) {
            const ok = await dispatchWebPush(record, { title, body, type, threadType, voiceSpeak, url, urgent: true });
            if (ok) delivered++;
          }
        }
        delivered += await dispatchFcmToUsers(
          Array.isArray(recipientIds) ? recipientIds : [],
          Boolean(broadcast),
          { title, body, type, threadType, voiceSpeak, url, icon }
        );
      }
      return res.status(200).json({ ok: true, delivered });
    }

    if (method === "GET" && rawPath === "telegram/health") {
      const token = resolveTelegramBotToken();
      if (!token) {
        const diag = getTelegramTokenDiagnostics();
        return res.status(503).json({
          ok: false,
          configured: false,
          envPresent: diag.envPresent,
          reason: diag.reason,
          ...(diag.hint ? { hint: diag.hint } : {}),
          error:
            diag.reason === "invalid_token_format"
              ? "TELEGRAM_BOT_TOKEN format galat hai (expected 123456789:AAH...). Vercel me BotFather token bina extra text ke dalein aur Redeploy karein."
              : "Server par TELEGRAM_BOT_TOKEN set nahi hai. Vercel Environment Variables me Production ke liye TELEGRAM_BOT_TOKEN add karke Redeploy karein.",
        });
      }
      const health = await getTelegramBotHealth(token);
      return res.status(health.status).json(health.body);
    }

    if (method === "POST" && rawPath === "telegram/upload") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req, { allowUploadScope: true });
      if (!caller) {
        return res.status(401).json({ ok: false, error: "Authentication required for upload" });
      }
      const parsed = await readUploadPayloadFromRequest(req);
      if ("error" in parsed) {
        return res.status(parsed.status).json({ ok: false, error: parsed.error });
      }
      const result = await uploadBufferToTelegram(parsed);
      return res.status(result.ok ? 200 : result.status).json(result);
    }

    if (method === "POST" && rawPath === "telegram/stage-chunk") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req, { allowUploadScope: true });
      if (!caller) {
        return res.status(401).json({ ok: false, error: "Authentication required for chunked upload" });
      }
      const uploadId = String(req.headers?.["x-upload-id"] || req.query?.uploadId || "").trim();
      const chunkIndex = Number(req.headers?.["x-chunk-index"] ?? req.query?.chunkIndex);
      if (!isValidTelegramStageId(uploadId)) {
        return res.status(400).json({ ok: false, error: "Invalid uploadId" });
      }
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= 64) {
        return res.status(400).json({ ok: false, error: "Invalid chunkIndex" });
      }
      const parsed = await readUploadPayloadFromRequest(req);
      if ("error" in parsed) {
        return res.status(parsed.status).json({ ok: false, error: parsed.error });
      }
      if (parsed.buffer.length > Math.floor(2.6 * 1024 * 1024)) {
        return res.status(413).json({ ok: false, error: "Chunk size too large" });
      }
      const saved = await saveTelegramStagingChunk({
        uploadId,
        chunkIndex,
        buffer: parsed.buffer,
      });
      if (!saved) {
        const missingServiceRole = !isSupabaseServiceRoleConfigured();
        return res.status(missingServiceRole ? 503 : 502).json({
          ok: false,
          error: missingServiceRole
            ? "Server par SUPABASE_SERVICE_ROLE_KEY set nahi hai — Vercel Environment Variables check karein."
            : "Failed to stage Telegram upload chunk",
        });
      }
      return res.status(200).json({ ok: true, uploadId, chunkIndex, size: parsed.buffer.length });
    }

    if (method === "POST" && rawPath === "telegram/stage-commit") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req, { allowUploadScope: true });
      if (!caller) {
        return res.status(401).json({ ok: false, error: "Authentication required for upload commit" });
      }
      const body = await readJsonObjectFromRequest(req);
      const uploadId = String(body.uploadId || "").trim();
      const chunkCount = Number(body.chunkCount || 0);
      if (!isValidTelegramStageId(uploadId)) {
        return res.status(400).json({ ok: false, error: "Invalid uploadId" });
      }
      try {
        const assembled = await readTelegramStagingChunks({
          uploadId,
          chunkCount,
          maxBytes: TELEGRAM_MAX_PLAYABLE_BYTES,
        });
        if ("error" in assembled) {
          return res.status(assembled.status).json({ ok: false, error: assembled.error });
        }
        const fallbackChatIds = Array.isArray(body.fallbackChatIds)
          ? body.fallbackChatIds.map((s: any) => String(s || "").trim()).filter(Boolean)
          : undefined;
        const result = await uploadBufferToTelegram({
          buffer: assembled.buffer,
          fileName: String(body.fileName || `video_${Date.now()}.mp4`),
          mimeType: body.mimeType ? String(body.mimeType) : undefined,
          caption: body.caption ? String(body.caption) : undefined,
          chatId: body.chatId ? String(body.chatId).trim() : undefined,
          fallbackChatIds,
          schoolId: body.schoolId ? String(body.schoolId).trim() : undefined,
          allowVaultFallback: body.allowVaultFallback !== false,
        });
        return res.status(result.ok ? 200 : result.status).json(result);
      } finally {
        await purgeTelegramStaging(uploadId);
      }
    }

    if (method === "POST" && rawPath === "telegram/sendMessage") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous || (!caller.isSuperAdmin && !isSchoolStaffRoleValue(caller.role))) {
        return res.status(403).json({ ok: false, error: "Authorized staff or admin session required" });
      }
      const token = resolveTelegramBotToken();
      if (!token) {
        return res.status(503).json({ ok: false, error: "TELEGRAM_BOT_TOKEN not configured on server" });
      }
      const { text, chat_id, reply_to_message_id, parse_mode = "HTML" } = req.body || {};
      const safeText =
        parse_mode === "HTML"
          ? String(text || "").replace(/<(?!\/?(?:b|i|u|s|code|pre|a)\b)[^>]*>/gi, "")
          : String(text || "");
      const targetChatId = await resolveTelegramStorageChatId(token, chat_id);
      if (!targetChatId) {
        return res.status(400).json({ ok: false, error: "TELEGRAM_STORAGE_CHAT_ID / TELEGRAM_CHAT_CHANNEL_ID not configured" });
      }
      try {
        const { status: tgStatus, ok: tgOk, json } = await telegramBotApiRequest<any>({
          token,
          methodPath: "sendMessage",
          httpMethod: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: targetChatId,
            text: safeText,
            reply_to_message_id,
            parse_mode,
          }),
          timeoutMs: 12000,
        });
        if (tgStatus === 429) {
          noteTelegramFloodWait(Number(json?.parameters?.retry_after || 10));
        }
        return res.status(tgOk ? 200 : tgStatus === 429 ? 429 : 502).json(json || { ok: false });
      } catch (err: any) {
        const isAbort = err?.name === "AbortError" || /abort/i.test(String(err?.message || ""));
        return res.status(isAbort ? 504 : 502).json({
          ok: false,
          error: isAbort ? "Telegram sendMessage timeout" : err?.message || "Telegram sendMessage failed",
        });
      }
    }

    if (method === "OPTIONS" && rawPath === "telegram/file") {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Range, Content-Type");
      return res.status(204).end();
    }

    if ((method === "GET" || method === "HEAD") && rawPath === "telegram/file") {
      const mediaId = String(req.query?.mediaId || "").trim();
      const fileId = String(req.query?.fileId || req.query?.file_id || "").trim();
      let filePath = String(req.query?.path || "").trim();
      const fileName = String(req.query?.name || "").trim();

      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Expose-Headers", "Content-Range, Content-Length, Accept-Ranges, Content-Type");

      if (mediaId) {
        const vaultRes = await readMediaVaultSlice({
          mediaId,
          rangeHeader: req.headers?.range ? String(req.headers.range) : undefined,
        });
        if ("error" in vaultRes) {
          res.setHeader("Cache-Control", "no-store");
          return res.status(vaultRes.status).json({ error: vaultRes.error });
        }
        const contentType = detectMimeType({
          fileName: fileName || vaultRes.fileName,
          headerContentType: vaultRes.mimeType,
          sampleBytes: vaultRes.buffer,
        });
        res.setHeader("Content-Type", contentType);
        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("Content-Length", String(vaultRes.buffer.length));
        if (vaultRes.isPartial) {
          res.setHeader("Content-Range", `bytes ${vaultRes.start}-${vaultRes.end}/${vaultRes.totalSize}`);
        }
        const outName = (fileName || vaultRes.fileName || "").replace(/["\r\n]/g, "");
        if (outName) {
          res.setHeader("Content-Disposition", `inline; filename="${outName}"`);
        }
        res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
        if (method === "HEAD") {
          return res.status(vaultRes.isPartial ? 206 : 200).end();
        }
        return res.status(vaultRes.isPartial ? 206 : 200).send(vaultRes.buffer);
      }

      const token = resolveTelegramBotToken();

      if (!token) {
        res.setHeader("Cache-Control", "no-store");
        return res.status(503).json({ error: "TELEGRAM_BOT_TOKEN is not configured on the server" });
      }

      let knownFileSize: number | undefined;
      if (fileId) {
        const resolved = await resolveTelegramFilePath(fileId, token);
        if ("error" in resolved) {
          res.setHeader("Cache-Control", "no-store");
          return res.status(resolved.status).json({ error: resolved.error });
        }
        filePath = resolved.filePath;
        knownFileSize = resolved.fileSize;
      }

      if (!isSafeTelegramFilePath(filePath)) {
        res.setHeader("Cache-Control", "no-store");
        return res.status(400).json({ error: "Missing or invalid path" });
      }

      const SERVERLESS_STREAM_SLICE_BYTES = 2 * 1024 * 1024;
      const clampRangeHeader = (rawRange: string | undefined, totalKnown?: number): string | undefined => {
        if (rawRange && rawRange.startsWith("bytes=")) {
          const spec = rawRange.slice(6).split(",")[0].trim();
          const [rawStart, rawEnd] = spec.split("-");
          if (rawStart !== "") {
            const start = Number(rawStart);
            if (Number.isFinite(start) && start >= 0) {
              const maxEnd = start + SERVERLESS_STREAM_SLICE_BYTES - 1;
              const requestedEnd = rawEnd ? Number(rawEnd) : maxEnd;
              const boundedEnd = Number.isFinite(requestedEnd)
                ? Math.min(requestedEnd, maxEnd)
                : maxEnd;
              const finalEnd =
                typeof totalKnown === "number" && totalKnown > 0
                  ? Math.min(totalKnown - 1, boundedEnd)
                  : boundedEnd;
              return `bytes=${start}-${Math.max(start, finalEnd)}`;
            }
          }
          return rawRange;
        }
        if (typeof totalKnown === "number" && totalKnown > 3.2 * 1024 * 1024) {
          return `bytes=0-${Math.min(totalKnown - 1, SERVERLESS_STREAM_SLICE_BYTES - 1)}`;
        }
        return undefined;
      };

      const incomingRange = req.headers?.range ? String(req.headers.range) : undefined;

      try {
        const fetchTarget = async (targetPath: string, totalKnown?: number) => {
          const headers: Record<string, string> = {};
          const effectiveRange = clampRangeHeader(incomingRange, totalKnown);
          if (effectiveRange) {
            headers["Range"] = effectiveRange;
          }
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 12000);
          try {
            const r = await fetch(`https://api.telegram.org/file/bot${token}/${targetPath}`, {
              headers,
              signal: controller.signal,
            });
            clearTimeout(timer);
            return r;
          } catch (err) {
            clearTimeout(timer);
            throw err;
          }
        };

        let tgFileRes = await fetchTarget(filePath, knownFileSize);
        if (!tgFileRes.ok && tgFileRes.status !== 206 && fileId) {
          invalidateTelegramFilePathCache(fileId, token);
          const refreshed = await resolveTelegramFilePath(fileId, token, true);
          if (!("error" in refreshed)) {
            filePath = refreshed.filePath;
            knownFileSize = refreshed.fileSize;
            tgFileRes = await fetchTarget(filePath, knownFileSize);
          }
        }

        if (!tgFileRes.ok && tgFileRes.status !== 206) {
          res.setHeader("Cache-Control", "no-store");
          return res.status(tgFileRes.status || 404).json({ error: "Telegram file unavailable" });
        }

        // If Telegram ignored Range or returned >3.5MB without knownFileSize, re-fetch a safe 2MB slice
        const contentLenHeader = Number(tgFileRes.headers.get("content-length") || 0);
        if (contentLenHeader > 3.5 * 1024 * 1024) {
          try { await tgFileRes.body?.cancel(); } catch {}
          tgFileRes = await fetchTarget(filePath, contentLenHeader);
        }

        const buf = Buffer.from(await tgFileRes.arrayBuffer());
        const contentType = detectMimeType({
          fileName,
          filePath,
          headerContentType: tgFileRes.headers.get("content-type"),
          sampleBytes: buf,
        });

        res.setHeader("Content-Type", contentType);
        res.setHeader("Accept-Ranges", tgFileRes.headers.get("accept-ranges") || "bytes");
        res.setHeader("Content-Length", String(buf.length));
        const contentRange = tgFileRes.headers.get("content-range");
        if (contentRange) res.setHeader("Content-Range", contentRange);
        if (fileName) {
          const safeName = fileName.replace(/["\r\n]/g, "");
          res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
        }
        res.setHeader(
          "Cache-Control",
          fileId ? "public, max-age=86400, stale-while-revalidate=604800" : "public, max-age=300"
        );
        const outStatus = tgFileRes.status === 206 ? 206 : 200;
        if (method === "HEAD") {
          return res.status(outStatus).end();
        }
        return res.status(outStatus).send(buf);
      } catch (err: any) {
        res.setHeader("Cache-Control", "no-store");
        return res.status(502).json({ error: err?.message || "Failed to stream Telegram media" });
      }
    }

    // ── PER-SCHOOL RAZORPAY ONLINE FEE & AUTO-WEBHOOK ROUTES ──────────────
    const notifyRazorpayReceipt = async (info: {
      schoolId: string;
      studentId: string;
      studentName: string;
      amount: number;
      monthLabel: string;
      receiptNo: string;
      purpose?: "admission_fee" | "fee_payment" | "store_order";
    }) => {
      const isStore = info.purpose === "store_order";
      const title = isStore
        ? `🛍️ स्कूल स्टोर रसीद • ₹${info.amount.toLocaleString("en-IN")} प्राप्त`
        : `✅ शुल्क रसीद • ₹${info.amount.toLocaleString("en-IN")} प्राप्त`;
      const body = isStore
        ? `${info.studentName} का स्कूल स्टोर ऑर्डर ₹${info.amount.toLocaleString("en-IN")} NSTA Online से जमा हो गया है। रसीद: ${info.receiptNo}`
        : `${info.studentName} (${info.monthLabel}) का ऑनलाइन शुल्क ₹${info.amount.toLocaleString("en-IN")} सफलतापूर्वक जमा हो गया है। रसीद: ${info.receiptNo}`;
      const url = `/?schoolPortal=1&schoolId=${encodeURIComponent(info.schoolId)}&studentId=${encodeURIComponent(info.studentId)}&schoolTab=${isStore ? "store" : "fees"}`;

      const subsObj = (await rtdbGet<Record<string, StoredPushSubscription>>("school_webpush_subs")) || {};
      for (const [id, record] of Object.entries(subsObj)) {
        if (!record?.subscription?.endpoint) continue;
        record.id = id;
        const hasStudent = (record.students || []).some(
          (s) => s.id === info.studentId && (!s.schoolId || s.schoolId === info.schoolId)
        );
        if (hasStudent) {
          await dispatchWebPush(record, {
            title,
            body,
            type: isStore ? "STORE_RECEIPT" : "FEE_RECEIPT",
            studentId: info.studentId,
            schoolId: info.schoolId,
            url,
            urgent: true,
          });
        }
      }
      await dispatchFcmToUsers(
        [info.studentId],
        false,
        { title, body, type: isStore ? "STORE_RECEIPT" : "FEE_RECEIPT", url },
        { schoolId: info.schoolId }
      );
    };

    if (method === "GET" && rawPath === "razorpay/config") {
      const schoolId = String(req.query?.schoolId || "").trim();
      if (!schoolId) return res.status(400).json({ ok: false, error: "schoolId is required" });
      const proto = String(req.headers?.["x-forwarded-proto"] || "https").split(",")[0].trim();
      const host = String(req.headers?.["x-forwarded-host"] || req.headers?.host || "");
      const originBase = host ? `${proto}://${host}` : "";
      const data = await getPublicRazorpayConfig(schoolId, originBase);
      return res.status(200).json(data);
    }

    if (method === "POST" && rawPath === "razorpay/config") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "School Admin authentication required" });
      }
      const schoolId = String(req.body?.schoolId || "").trim();
      if (!(await isAuthorizedSchoolAdmin(caller, schoolId))) {
        return res.status(403).json({ ok: false, error: "Only authorized School Admin can modify Razorpay credentials" });
      }
      const result = await saveSchoolRazorpayConfig({
        ...(req.body || {}),
        updatedBy: caller.email || caller.uid,
      });
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "razorpay/test") {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "School Admin authentication required" });
      }
      const schoolId = String(req.body?.schoolId || req.query?.schoolId || "").trim();
      if (!(await isAuthorizedSchoolAdmin(caller, schoolId))) {
        return res.status(403).json({ ok: false, error: "Only authorized School Admin can test Razorpay credentials" });
      }
      const result = await testSchoolRazorpayConnection(schoolId);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "razorpay/create-order") {
      const caller = await authenticateRequest(req);
      if (!caller) {
        return res.status(401).json({ ok: false, error: "Authentication session required" });
      }
      const purpose = String(req.body?.purpose || "fee_payment");
      if (purpose !== "admission_fee" && caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "Authenticated parent/student/staff session required for payment" });
      }
      const result = await createSchoolRazorpayOrder(req.body || {});
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "razorpay/verify-payment") {
      const caller = await authenticateRequest(req);
      if (!caller) {
        return res.status(401).json({ ok: false, error: "Authentication session required" });
      }
      const result = await verifySchoolRazorpayCheckout(req.body || {}, notifyRazorpayReceipt);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "razorpay/webhook") {
      const signature = String(req.headers?.["x-razorpay-signature"] || "");
      const querySchoolId = String(req.query?.schoolId || "");
      const rawBody =
        typeof req.rawBody === "string"
          ? req.rawBody
          : typeof req.body === "string"
          ? req.body
          : "";
      const parsedBody =
        typeof req.body === "string"
          ? JSON.parse(req.body || "{}")
          : req.body || {};
      const result = await handleSchoolRazorpayWebhook({
        rawBody,
        parsedBody,
        signature,
        querySchoolId,
        onNotify: notifyRazorpayReceipt,
      });
      return res.status(result.status).json(result.body);
    }

    if (method === "GET" && rawPath === "webrtc/ice-servers") {
      const stunServers = [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun.cloudflare.com:3478" },
      ];
      const iceServers: any[] = [...stunServers];
      let hasTurn = false;

      const meteredDomain = String(process.env.METERED_DOMAIN || "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
      const meteredApiKey = String(process.env.METERED_API_KEY || "").trim();
      if (meteredDomain && meteredApiKey) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3500);
          const turnRes = await fetch(
            `https://${meteredDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredApiKey)}`,
            { signal: controller.signal }
          );
          clearTimeout(timer);
          if (turnRes.ok) {
            const list = await turnRes.json();
            if (Array.isArray(list) && list.length > 0) {
              iceServers.push(...list);
              hasTurn = true;
            }
          }
        } catch {}
      }

      const customTurnUrls = String(process.env.TURN_URLS || process.env.TURN_URL || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const customTurnUser = String(process.env.TURN_USERNAME || "").trim();
      const customTurnCred = String(process.env.TURN_CREDENTIAL || "").trim();
      if (customTurnUrls.length > 0) {
        iceServers.push({
          urls: customTurnUrls.length === 1 ? customTurnUrls[0] : customTurnUrls,
          ...(customTurnUser ? { username: customTurnUser } : {}),
          ...(customTurnCred ? { credential: customTurnCred } : {}),
        });
        hasTurn = true;
      }

      res.setHeader("Cache-Control", "private, max-age=300");
      return res.status(200).json({ ok: true, iceServers, hasTurn });
    }

    if (method === "POST" && rawPath === "qr/verify-id") {
      res.setHeader("Cache-Control", "no-store");
      const result = await verifyStudentIdServer(req.body || {});
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "qr/login-validate") {
      res.setHeader("Cache-Control", "no-store");
      const result = await validateLoginQrServer(req.body || {});
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "qr/verify-second-factor") {
      res.setHeader("Cache-Control", "no-store");
      const clientIp = String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
      const result = await verifyStudentSecondFactorServer(req.body || {}, clientIp);
      return res.status(result.status).json(result.body);
    }

    if (method === "GET" && rawPath === "auth/email-otp-status") {
      res.setHeader("Cache-Control", "no-store");
      const origin = getRequestOrigin(req);
      const schoolQuery = String(req.query?.schoolId || req.query?.school || "").trim();
      const status = await getEmailOtpStatus({ schoolQuery, origin });
      return res.status(200).json(status);
    }

    if (method === "POST" && rawPath === "auth/send-email-otp") {
      res.setHeader("Cache-Control", "no-store");
      const origin = getRequestOrigin(req);
      const result = await sendEmailOtpHandler(req.body || {}, origin);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "auth/verify-email-otp") {
      res.setHeader("Cache-Control", "no-store");
      const result = await verifyEmailOtpHandler(req.body || {});
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "auth/check-recovery-account") {
      res.setHeader("Cache-Control", "no-store");
      const result = await checkRecoveryAccountHandler(req.body || {});
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "auth/complete-password-reset") {
      res.setHeader("Cache-Control", "no-store");
      const result = await completePasswordResetHandler(req.body || {});
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "auth/legacy-email-login") {
      res.setHeader("Cache-Control", "no-store");
      const clientIp = String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
      const result = await legacyEmailLoginHandler(req.body || {}, clientIp);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "auth/upload-session") {
      res.setHeader("Cache-Control", "no-store");
      const clientIp = String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
      const body = await readJsonObjectFromRequest(req).catch(() => ({}));
      const result = await issueUploadSessionHandler(body, clientIp);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "auth/portal-session") {
      res.setHeader("Cache-Control", "no-store");
      const clientIp = String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
      const body = await readJsonObjectFromRequest(req).catch(() => ({}));
      const caller = req.headers?.authorization ? await authenticateRequest(req) : null;
      const result = await portalSessionHandler(body, caller, clientIp);
      return res.status(result.status).json(result.body);
    }

    if (method === "GET" && rawPath === "image-proxy") {
      const rawUrl = String(req.query?.url || "");
      const img = await fetchSafeRemoteImage(rawUrl);
      if (!img.buffer || img.status !== 200) {
        return res.status(img.status || 400).json({ error: img.error || "Image proxy error" });
      }
      res.setHeader("Content-Type", img.contentType || "image/png");
      res.setHeader("Cache-Control", "public, max-age=3600");
      return res.status(200).send(img.buffer);
    }

    if (method === "POST" && rawPath === "device-session/bind") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const body = await readJsonObjectFromRequest(req);
      const result = await bindDeviceSessionHandler(body, caller);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "device-session/restore") {
      res.setHeader("Cache-Control", "no-store");
      const clientIp = String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
      const body = await readJsonObjectFromRequest(req);
      const result = await restoreDeviceSessionHandler(body, clientIp);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "device-session/revoke") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const body = await readJsonObjectFromRequest(req);
      const result = await revokeDeviceSessionHandler(body, caller);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "device-alerts/report") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const body = await readJsonObjectFromRequest(req);
      const result = await reportDeviceAlertsHandler(body, caller);
      return res.status(result.status).json(result.body);
    }

    if (method === "GET" && rawPath === "device-alerts") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const schoolId = String(req.query?.schoolId || req.query?.school || "").trim();
      const result = await listSchoolDeviceAlertsHandler(schoolId, caller);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "device-alerts/clear") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const body = await readJsonObjectFromRequest(req);
      const schoolId = String(body?.schoolId || req.query?.schoolId || "").trim();
      const result = await clearSchoolDeviceAlertsHandler(schoolId, caller);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "school/kv-sync") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const body = await readJsonObjectFromRequest(req).catch(() => ({}));
      const result = await handleSchoolKvSync(body, caller);
      return res.status(result.status).json(result.body);
    }

    if (method === "POST" && rawPath === "school/kv-query") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const body = await readJsonObjectFromRequest(req).catch(() => ({}));
      const result = await handleSchoolKvQuery(body, caller);
      return res.status(result.status).json(result.body);
    }

    if ((method === "GET" || method === "POST") && rawPath === "school-crypto/key") {
      if (method === "POST" && (!req.body || typeof req.body !== "object")) {
        req.body = await readJsonObjectFromRequest(req).catch(() => ({}));
      }
      return await handleGetSchoolCryptoKey(req, res);
    }

    const buildAutomationDispatcher = (): ServerPushDispatcher => {
      return async (input) => {
        const cleanUrl = sanitizePushUrl(input.url);
        const subsObj = (await rtdbGet<Record<string, StoredPushSubscription>>("school_webpush_subs")) || {};
        const targetUsers = new Set((input.targetUserIds || []).map(String).filter(Boolean));
        const targetStudents = new Set((input.studentIds || []).map(String).filter(Boolean));
        let delivered = 0;
        const notifId = `auto_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

        for (const [id, record] of Object.entries(subsObj)) {
          if (!record?.subscription?.endpoint) continue;
          record.id = id;
          let matchedStudentId = "";
          if (targetUsers.size > 0) {
            if (input.schoolId && record.schoolId && record.schoolId !== input.schoolId) continue;
            if (record.userId && targetUsers.has(String(record.userId))) {
              matchedStudentId = String(record.userId);
            }
          } else if (targetStudents.size > 0) {
            if (input.schoolId && record.schoolId && record.schoolId !== input.schoolId) continue;
            const m = (record.students || []).find(
              (s) => targetStudents.has(String(s.id)) && (!input.schoolId || !s.schoolId || s.schoolId === input.schoolId)
            );
            if (m) matchedStudentId = String(m.id);
          } else if (input.schoolBroadcast && input.schoolId) {
            const m = (record.students || []).find((s) => !s.schoolId || s.schoolId === input.schoolId);
            if (m || record.schoolId === input.schoolId) {
              matchedStudentId = m?.id || "all";
            }
          }
          if (!matchedStudentId) continue;
          const ok = await dispatchWebPush(record, {
            id: notifId,
            title: input.title,
            body: input.body,
            type: input.type,
            voiceSpeak: input.voiceSpeak,
            url: cleanUrl,
            studentId: matchedStudentId,
            schoolId: input.schoolId,
            urgent: input.urgent ?? true,
            extraData: input.extraData,
          });
          if (ok) delivered++;
        }

        const fcmRecipients = Array.from(
          new Set<string>([
            ...(input.targetUserIds || []).map(String),
            ...(input.studentIds || []).map(String),
          ].filter(Boolean))
        );
        if (targetStudents.size > 0) {
          for (const sub of Object.values(subsObj)) {
            if (sub?.userId && (sub.students || []).some((s) => targetStudents.has(String(s.id)))) {
              fcmRecipients.push(String(sub.userId));
            }
          }
        }
        const fcmCount = await dispatchFcmToUsers(
          fcmRecipients,
          Boolean(input.schoolBroadcast),
          {
            id: notifId,
            title: input.title,
            body: input.body,
            type: input.type,
            voiceSpeak: input.voiceSpeak,
            url: cleanUrl,
            extraData: input.extraData,
          },
          { schoolId: input.schoolId, classId: input.classId, className: input.className }
        );
        return delivered + fcmCount;
      };
    };

    if (method === "GET" && rawPath === "school-automation/rules") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const schoolId = String(req.query?.schoolId || "").trim();
      if (/[.#$[\]/]/.test(schoolId)) return res.status(400).json({ ok: false, error: "Invalid schoolId" });
      const gate = await authorizeRuleStaffOrAdmin(caller, schoolId, false);
      if (gate.status !== 200) return res.status(gate.status).json({ ok: false, error: gate.error });
      const stored = await rtdbAdminFetch<any>(`school_automation_rules/${schoolId}/rules`);
      return res.status(200).json({ ok: true, rules: resolveRules(stored) });
    }

    if (method === "POST" && rawPath === "school-automation/rules") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const body = await readJsonObjectFromRequest(req);
      const schoolId = String(body?.schoolId || "").trim();
      if (/[.#$[\]/]/.test(schoolId)) return res.status(400).json({ ok: false, error: "Invalid schoolId" });
      const gate = await authorizeRuleStaffOrAdmin(caller, schoolId, true);
      if (gate.status !== 200) return res.status(gate.status).json({ ok: false, error: gate.error });
      const resolved = resolveRules(body?.rules);
      await rtdbAdminPut(`school_automation_rules/${schoolId}`, {
        schoolId,
        rules: resolved,
        updatedAt: new Date().toISOString(),
        updatedBy: caller?.email || caller?.uid || "",
      });
      return res.status(200).json({ ok: true, rules: resolved });
    }

    if (method === "POST" && rawPath === "school-automation/run-rule") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const body = await readJsonObjectFromRequest(req);
      const schoolId = String(body?.schoolId || "").trim();
      if (/[.#$[\]/]/.test(schoolId)) return res.status(400).json({ ok: false, error: "Invalid schoolId" });
      const ruleKey = String(body?.ruleKey || "").trim() as SchoolNotificationRuleKey;
      const gate = await authorizeRuleStaffOrAdmin(caller, schoolId, false);
      if (gate.status !== 200) return res.status(gate.status).json({ ok: false, error: gate.error });
      if (!ruleKey || !Object.prototype.hasOwnProperty.call(DEFAULT_RULES, ruleKey)) {
        return res.status(400).json({ ok: false, error: "Invalid ruleKey" });
      }
      const force = Boolean(body?.force);
      const result = await executeRuleForSchool({
        schoolId,
        ruleKey,
        dispatchPush: buildAutomationDispatcher(),
        force,
      });
      return res.status(200).json({ ok: true, ...result });
    }

    if ((method === "GET" || method === "POST") && rawPath === "school-automation/run-cron") {
      res.setHeader("Cache-Control", "no-store");
      const cronAllowed = isValidCronRequest(req);
      if (!cronAllowed) {
        const caller = await authenticateRequest(req);
        const body = method === "POST" ? await readJsonObjectFromRequest(req).catch(() => ({})) : {};
        const schoolId = String(req.query?.schoolId || (body as any)?.schoolId || "").trim();
        const isAllowedAdmin =
          caller &&
          !caller.isAnonymous &&
          (caller.isSuperAdmin || (schoolId ? await isAuthorizedSchoolAdmin(caller, schoolId) : false));
        if (!isAllowedAdmin) {
          return res.status(401).json({ ok: false, error: "Valid CRON_SECRET or School Admin session required" });
        }
        if (schoolId) {
          const rulesToCheck: SchoolNotificationRuleKey[] = [
            "admitExamReminder",
            "absent3Day",
            "discountLastDay",
            "promisedFeeReminder",
            "homeworkEveningSummary",
            "principalNightSummary",
          ];
          const results = [];
          const dispatcher = buildAutomationDispatcher();
          for (const rk of rulesToCheck) {
            results.push(await executeRuleForSchool({ schoolId, ruleKey: rk, dispatchPush: dispatcher, force: false }));
          }
          return res.status(200).json({ ok: true, schoolId, results });
        }
      }
      const summary = await runAllSchoolsCron(buildAutomationDispatcher());
      return res.status(200).json(summary);
    }

    // ── NSTA AI (GROQ + ZERO-API HYBRID) & SUPERADMIN GROQ KEY POOL ──────────
    if (method === "POST" && rawPath === "nsta-ai/chat") {
      res.setHeader("Cache-Control", "no-store");
      if (!req.body || typeof req.body !== "object" || Buffer.isBuffer(req.body)) {
        req.body = await readJsonObjectFromRequest(req).catch(() => ({}));
      }
      return handleNstaAiChat(req, res);
    }

    if (method === "POST" && rawPath === "nsta-ai/transcribe") {
      res.setHeader("Cache-Control", "no-store");
      if (!req.body || typeof req.body !== "object" || Buffer.isBuffer(req.body)) {
        req.body = await readJsonObjectFromRequest(req).catch(() => ({}));
      }
      return handleNstaAiTranscribe(req, res);
    }

    // ── ADMIN GEMINI AI (FEE REGISTER OCR & FACE ATTENDANCE VERIFY) ──────────
    if (method === "POST" && rawPath === "admin-ai/fee-register-scan") {
      res.setHeader("Cache-Control", "no-store");
      if (!req.body || typeof req.body !== "object" || Buffer.isBuffer(req.body)) {
        req.body = await readJsonObjectFromRequest(req).catch(() => ({}));
      }
      return handleAdminFeeRegisterScan(req, res);
    }

    if (method === "POST" && rawPath === "admin-ai/face-verify") {
      res.setHeader("Cache-Control", "no-store");
      if (!req.body || typeof req.body !== "object" || Buffer.isBuffer(req.body)) {
        req.body = await readJsonObjectFromRequest(req).catch(() => ({}));
      }
      return handleAdminFaceVerify(req, res);
    }

    if (method === "GET" && rawPath === "nsta-ai/keys") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous || !caller.isSuperAdmin) {
        return res.status(403).json({ ok: false, error: "Super Admin access required" });
      }
      const statuses = await getGroqKeysStatus(true);
      return res.status(200).json({ ok: true, totalKeys: statuses.length, keys: statuses });
    }

    if (method === "POST" && rawPath === "nsta-ai/keys") {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous || !caller.isSuperAdmin) {
        return res.status(403).json({ ok: false, error: "Super Admin access required" });
      }
      const body = await readJsonObjectFromRequest(req);
      const action = String(body?.action || "save").trim().toLowerCase();
      if (action === "test") {
        const testRes = await testGroqKeyPool();
        const statuses = await getGroqKeysStatus(true);
        return res.status(testRes.ok ? 200 : 502).json({
          ...testRes,
          totalKeys: statuses.length,
          keys: statuses,
        });
      }
      const result = await saveGroqKeysPool(
        body?.keys ?? body?.rawKeys ?? "",
        caller.email || caller.uid
      );
      return res.status(200).json({
        ok: true,
        savedCount: result.savedCount,
        totalKeys: result.statuses.length,
        keys: result.statuses,
      });
    }

    // ── GATE PASS QR PORTAL & NSTA CALL VERIFICATION ─────────────────────────
    const buildGatePassBridge = (): GatePassPushBridge => ({
      dispatchFcmToUsers: async (recipientIds, broadcast, payload, filter) =>
        dispatchFcmToUsers(recipientIds, broadcast, payload, filter),
      dispatchWebPush: async (record, payload) => dispatchWebPush(record, payload),
      getAllWebpushSubs: async () =>
        ((await rtdbGet<Record<string, StoredPushSubscription>>("school_webpush_subs")) || {}) as Record<string, any>,
      getOrigin: (rq: any) => getRequestOrigin(rq),
    });

    if (method === "GET" && rawPath === "gate-pass/school-info") {
      return await handleGatePassSchoolInfo(req, res);
    }
    if (method === "GET" && rawPath === "gate-pass/photo") {
      return await handleGatePassPhoto(req, res);
    }
    if (method === "POST" && rawPath === "gate-pass/request") {
      if (!req.body || typeof req.body !== "object") {
        req.body = await readJsonObjectFromRequest(req).catch(() => ({}));
      }
      return await handleGatePassRequest(req, res, buildGatePassBridge());
    }
    if (method === "POST" && rawPath === "gate-pass/escalate") {
      if (!req.body || typeof req.body !== "object") {
        req.body = await readJsonObjectFromRequest(req).catch(() => ({}));
      }
      return await handleGatePassEscalate(req, res, buildGatePassBridge());
    }
    if (method === "GET" && rawPath === "gate-pass/status") {
      return await handleGatePassStatus(req, res);
    }
    if (method === "POST" && rawPath === "gate-pass/respond") {
      if (!req.body || typeof req.body !== "object") {
        req.body = await readJsonObjectFromRequest(req).catch(() => ({}));
      }
      return await handleGatePassRespond(req, res, buildGatePassBridge());
    }

    return res.status(404).json({ error: `Unknown push endpoint: ${rawPath}` });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Serverless push handler error" });
  }
}
