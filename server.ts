import express from "express";
import dns from "dns";
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import webpush from "web-push";
import JSZip from "jszip";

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
} from "./api/_razorpay.js";
import { Readable } from "stream";
import {
  resolveSchoolBranding,
  buildSchoolWebManifest,
  injectSchoolBrandingIntoHtml,
  resolveSchoolAssetPayload,
} from "./api/_schoolBranding.js";
import {
  resolveSchoolApkInfo,
  handleSchoolApkDownload,
} from "./api/_schoolApk.js";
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
} from "./api/_telegramProxy.js";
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
  upsertFcmTokenInSupabase,
  upsertServerSecretDoc,
  upsertWebpushDueInSupabase,
  upsertWebpushSubInSupabase,
} from "./api/_supabaseServer.js";
import {
  authenticateRequest,
  isAuthorizedSchoolAdmin,
  isAuthorizedSchoolStaff,
  isSchoolStaffRoleValue,
  issueUploadSessionHandler,
  normalizeFirebaseServiceAccount,
  rtdbAdminDelete,
  rtdbAdminFetch,
  rtdbAdminPut,
} from "./api/_firebaseAdminAuth.js";
import {
  buildCleanStandalonePrintDocument,
  getStoredPrintDocument,
  parsePrintPayloadBody,
  storePrintDocument,
} from "./api/_printDocument.js";
import {
  verifyStudentIdServer,
  validateLoginQrServer,
  verifyStudentSecondFactorServer,
  fetchSafeRemoteImage,
} from "./api/_qrSecurity.js";
import {
  checkRecoveryAccountHandler,
  completePasswordResetHandler,
  getEmailOtpStatus,
  legacyEmailLoginHandler,
  sendEmailOtpHandler,
  verifyEmailOtpHandler,
} from "./api/_emailOtp.js";
import {
  getSchoolSmtpPublicConfig,
  saveSchoolSmtpConfig,
  testSchoolSmtpConnection,
} from "./api/_schoolSmtp.js";
import {
  getApkBuilderStatus,
  handleApkBuildWebhook,
  saveApkBuilderConfig,
  saveSchoolApkDeveloperName,
  syncApkWorkflowToGithub,
  syncSchoolApkBuildStatus,
  triggerSchoolApkBuild,
} from "./api/_apkBuilder.js";
import { updateSchoolEmailServer } from "./api/_schoolEmailUpdate.js";
import { getLatestApkWorkflowYaml } from "./api/_apkWorkflowTemplate.js";
import {
  bindDeviceSessionHandler,
  clearSchoolDeviceAlertsHandler,
  listSchoolDeviceAlertsHandler,
  logSchoolDeviceAlert,
  reportDeviceAlertsHandler,
  restoreDeviceSessionHandler,
  revokeDeviceSessionHandler,
} from "./api/_deviceSession.js";
import { handleSchoolKvSync, handleSchoolKvQuery } from "./api/_schoolSync.js";
import { handleGetSchoolCryptoKey } from "./api/_schoolCrypto.js";
import { handleGetObjectiveBook, handleExpandObjectiveBook } from "./api/_boardObjectiveBook.js";
import { handleAnalyzeNstaAgentRecording } from "./api/_nstaAgentAnalyze.js";
import { getGroqKeysStatus, saveGroqKeysPool, testGroqKeyPool } from "./api/_groqKeys.js";
import { handleNstaAiChat, handleNstaAiTranscribe } from "./api/_nstaAiEngine.js";
import { handleAdminFeeRegisterScan, handleAdminFaceVerify } from "./api/_adminGeminiAi.js";
import {
  handleGatePassSchoolInfo,
  handleGatePassPhoto,
  handleGatePassRequest,
  handleGatePassEscalate,
  handleGatePassStatus,
  handleGatePassRespond,
  type GatePassPushBridge,
} from "./api/_gatePassPortal.js";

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

// Prevent transient socket resets (e.g. pre-warmer closing connections early)
// or background async errors from terminating the dev/prod server process.
process.on("uncaughtException", (err: any) => {
  if (
    err?.code === "EPIPE" ||
    err?.code === "ECONNRESET" ||
    err?.code === "EADDRINUSE" ||
    String(err?.message || "").includes("24678") ||
    String(err?.message || "").includes("WebSocket") ||
    String(err?.message || "").includes("EADDRINUSE")
  ) {
    console.warn("[Server] Suppressed transient socket/port notice:", err?.message || err);
    return;
  }
  console.error("[Server] Uncaught exception:", err?.message || err);
});

process.on("unhandledRejection", (reason: any) => {
  console.warn("[Server] Unhandled rejection notice:", reason?.message || reason);
});

function resolvePort(): number {
  const portFlagIdx = process.argv.indexOf("--port");
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const parsed = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const equalFlag = process.argv.find((a) => a.startsWith("--port="));
  if (equalFlag) {
    const parsed = Number(equalFlag.split("=")[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const envPort = Number(process.env.PORT || 0);
  const nginxPort = Number(process.env.NGINX_PORT || 0);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT || 3000);
  // In container dev environments PORT is often set to NGINX_PORT (8080) while the app must bind port 3000
  if (process.env.NODE_ENV !== "production" && envPort && nginxPort && envPort === nginxPort) {
    return Number.isFinite(defaultAppPort) && defaultAppPort > 0 ? defaultAppPort : 3000;
  }
  if (Number.isFinite(envPort) && envPort > 0) return envPort;
  return Number.isFinite(defaultAppPort) && defaultAppPort > 0 ? defaultAppPort : 3000;
}

const PORT = resolvePort();
const isProduction = process.env.NODE_ENV === "production";
const ROOT_DIR = process.cwd();
const TMP_DIR = os.tmpdir();
const VAPID_FILE = path.join(TMP_DIR, "nsta-vapid-keys.json");
const LEGACY_VAPID_FILE = path.join(ROOT_DIR, ".vapid-keys.json");
const SUBS_FILE = path.join(TMP_DIR, "nsta-push-subscriptions.json");
const LEGACY_SUBS_FILE = path.join(ROOT_DIR, ".push-subscriptions.json");
const RTDB_BASE_URL = process.env.FIREBASE_DATABASE_URL || "https://nst2512-6a2e4-default-rtdb.asia-southeast1.firebasedatabase.app";
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "nst2512-6a2e4";

let activeVapidKeys: { publicKey: string; privateKey: string } = { publicKey: "", privateKey: "" };

let cachedFcmAccessToken: { token: string; expiresAt: number } | null = null;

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
    console.warn("[Server FCM] Access token generation error:", err);
    return null;
  }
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

let cachedFcmTokens: Record<string, any> | null = null;
let lastFcmTokensFetchMs = 0;
let activeFcmTokensPromise: Promise<Record<string, any> | null> | null = null;

async function getCachedFcmTokens(): Promise<Record<string, any> | null> {
  const now = Date.now();
  if (cachedFcmTokens && now - lastFcmTokensFetchMs < 3 * 60 * 1000) {
    return cachedFcmTokens;
  }
  if (!activeFcmTokensPromise) {
    activeFcmTokensPromise = Promise.all([
      fetchFcmTokensFromSupabase(),
      rtdbGet<Record<string, any>>("fcm_tokens"),
    ])
      .then(([sbRes, rtdbRes]) => {
        const merged = {
          ...(rtdbRes && typeof rtdbRes === "object" ? rtdbRes : {}),
          ...(sbRes && typeof sbRes === "object" ? sbRes : {}),
        };
        if (Object.keys(merged).length > 0) {
          cachedFcmTokens = merged;
          lastFcmTokensFetchMs = Date.now();
        }
        return cachedFcmTokens;
      })
      .finally(() => {
        activeFcmTokensPromise = null;
      });
  }
  return activeFcmTokensPromise;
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

  const allTokens = await getCachedFcmTokens();
  if (!allTokens || typeof allTokens !== "object") return 0;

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
    if (filter?.schoolId && entry.schoolId && entry.schoolId !== filter.schoolId) continue;

    const entryUserId = entry.userId ? String(entry.userId).trim() : "";
    const entryStudentId = entry.studentId ? String(entry.studentId).trim() : "";
    const entryDeviceId = entry.deviceId ? String(entry.deviceId).trim() : "";

    // Never echo FCM push notification back to the sender's device or user identity
    if (excludedToken && String(entry.token).trim() === excludedToken) continue;
    if (excludedDeviceId && entryDeviceId && entryDeviceId === excludedDeviceId) continue;
    if (excludeCleanSet.has(key) || excludeRawSet.has(key)) continue;
    if (entryUserId && (excludeRawSet.has(entryUserId) || excludeCleanSet.has(entryUserId.replace(/[.#$[\]/]/g, "_")))) continue;
    if (entryStudentId && (excludeRawSet.has(entryStudentId) || excludeCleanSet.has(entryStudentId.replace(/[.#$[\]/]/g, "_")))) continue;

    const baseKey = key.endsWith("__android") ? key.slice(0, -"__android".length) : key;
    const entryStudentIdsList = Array.isArray(entry.studentIds) ? entry.studentIds.map((x: any) => String(x || "").trim()).filter(Boolean) : [];
    const explicitIdMatch =
      cleanSet.has(key) ||
      cleanSet.has(baseKey) ||
      (entryUserId && (rawSet.has(entryUserId) || cleanSet.has(entryUserId.replace(/[.#$[\]/]/g, "_")))) ||
      (entryStudentId && (rawSet.has(entryStudentId) || cleanSet.has(entryStudentId.replace(/[.#$[\]/]/g, "_")))) ||
      entryStudentIdsList.some((sid: string) => rawSet.has(sid) || cleanSet.has(sid.replace(/[.#$[\]/]/g, "_")));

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
                channel_id: "default",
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
                vibrate: [500, 200, 500, 200, 500],
                renotify: true,
                tag: `nsta-alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                timestamp: Date.now(),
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
            // Automatically prune dead/unregistered/expired tokens from Supabase & RTDB
            console.info("[Server FCM] Auto-pruning invalid/unregistered token for keys:", keys);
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
              ...keys.flatMap((k) => {
                if (cachedFcmTokens) delete cachedFcmTokens[k];
                return [rtdbDelete(`fcm_tokens/${k}`), deleteFcmTokenFromSupabase(k)];
              }),
              ...alertTasks,
            ]);
          } else {
            console.warn("[Server FCM Send Error]", res.status, errText);
          }
        }
      } catch (err) {
        console.info("[Server FCM Dispatch Warning]", err);
      }
    })
  );
  return sent;
}

export interface LinkedStudentPushMeta {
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

export interface StoredPushSubscription {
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

interface SchoolBillingGateConfig {
  schoolId: string;
  schoolOpeningDate?: string;
  classesStartDate?: string;
  monthlyFeeBillingMode?: string;
  monthlyFeeStartMonth?: string;
  monthlyFeeSlipStartDate?: string;
  holdFeeSlipsUntilOpening?: boolean;
  updatedAt?: string;
}

const subscriptionsMap = new Map<string, StoredPushSubscription>();
const studentDuesMap = new Map<string, StudentDueSnapshot>();
const schoolBillingConfigMap = new Map<string, SchoolBillingGateConfig>();

function getCurrentIstDateParts(): { ymd: string; monthCode: string } {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  return { ymd: `${y}-${m}-${d}`, monthCode: `${y}-${m}` };
}

function getCurrentMonthCode(): string {
  return getCurrentIstDateParts().monthCode;
}

function isSchoolAutoMonthlyBlocked(schoolId?: string): boolean {
  const sid = String(schoolId || "").trim();
  if (!sid) return false;
  const cfg = schoolBillingConfigMap.get(sid);
  if (!cfg || cfg.holdFeeSlipsUntilOpening === false) return false;
  const { ymd, monthCode } = getCurrentIstDateParts();
  if (cfg.monthlyFeeSlipStartDate && /^\d{4}-\d{2}-\d{2}$/.test(cfg.monthlyFeeSlipStartDate)) {
    if (ymd < cfg.monthlyFeeSlipStartDate) return true;
  }
  const gateDate =
    cfg.classesStartDate && /^\d{4}-\d{2}-\d{2}$/.test(cfg.classesStartDate)
      ? cfg.classesStartDate
      : cfg.schoolOpeningDate;
  if (gateDate && /^\d{4}-\d{2}-\d{2}$/.test(gateDate) && ymd < gateDate) {
    return true;
  }
  if (cfg.monthlyFeeStartMonth && /^\d{4}-\d{2}$/.test(cfg.monthlyFeeStartMonth) && monthCode < cfg.monthlyFeeStartMonth) {
    return true;
  }
  return false;
}

function hashEndpoint(endpoint: string): string {
  return crypto.createHash("sha256").update(endpoint).digest("hex").slice(0, 28);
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

function saveLocalSubscriptions(): void {
  try {
    const obj = {
      subscriptions: Array.from(subscriptionsMap.values()),
      dues: Array.from(studentDuesMap.values()),
      billingConfigs: Array.from(schoolBillingConfigMap.values()),
    };
    fs.writeFileSync(SUBS_FILE, JSON.stringify(obj, null, 2), "utf8");
  } catch {
    // Ignore write failure on read-only fs
  }
}

function applyVapidDetailsSafe(publicKey: string, privateKey: string): { publicKey: string; privateKey: string } {
  const rawSubject = (process.env.VAPID_SUBJECT || "mailto:support@nsta.app").trim();
  const subject =
    rawSubject.startsWith("mailto:") || rawSubject.startsWith("https://")
      ? rawSubject
      : "mailto:support@nsta.app";
  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    activeVapidKeys = { publicKey, privateKey };
    return activeVapidKeys;
  } catch {
    const generated = webpush.generateVAPIDKeys();
    webpush.setVapidDetails("mailto:support@nsta.app", generated.publicKey, generated.privateKey);
    activeVapidKeys = { publicKey: generated.publicKey, privateKey: generated.privateKey };
    return activeVapidKeys;
  }
}

function initPushEngineSync(): { publicKey: string; privateKey: string } {
  let publicKey = (process.env.VAPID_PUBLIC_KEY || "").trim();
  let privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();

  if (!publicKey || !privateKey) {
    for (const candidate of [VAPID_FILE, LEGACY_VAPID_FILE]) {
      try {
        if (fs.existsSync(candidate)) {
          const saved = JSON.parse(fs.readFileSync(candidate, "utf8"));
          if (saved?.publicKey && saved?.privateKey) {
            publicKey = saved.publicKey;
            privateKey = saved.privateKey;
            break;
          }
        }
      } catch {}
    }
  }

  if (!publicKey || !privateKey) {
    const generated = webpush.generateVAPIDKeys();
    publicKey = generated.publicKey;
    privateKey = generated.privateKey;
    try {
      fs.writeFileSync(VAPID_FILE, JSON.stringify({ publicKey, privateKey }, null, 2), "utf8");
    } catch {}
  }

  const keys = applyVapidDetailsSafe(publicKey, privateKey);

  // Hydrate local disk subscriptions immediately without blocking on network
  for (const candidate of [SUBS_FILE, LEGACY_SUBS_FILE]) {
    try {
      if (fs.existsSync(candidate)) {
        const parsed = JSON.parse(fs.readFileSync(candidate, "utf8"));
        if (Array.isArray(parsed?.subscriptions)) {
          for (const sub of parsed.subscriptions) {
            if (sub?.id && sub?.subscription?.endpoint) {
              subscriptionsMap.set(sub.id, sub);
            }
          }
        }
        if (Array.isArray(parsed?.dues)) {
          for (const d of parsed.dues) {
            if (d?.schoolId && d?.studentId) {
              studentDuesMap.set(`${d.schoolId}__${d.studentId}`, d);
            }
          }
        }
        if (Array.isArray(parsed?.billingConfigs)) {
          for (const cfg of parsed.billingConfigs) {
            if (cfg?.schoolId) {
              schoolBillingConfigMap.set(String(cfg.schoolId), cfg);
            }
          }
        }
      }
    } catch {}
  }

  return keys;
}

async function hydrateRemotePushEngine(): Promise<void> {
  try {
    if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
      const remoteKeys = await rtdbGet<{ publicKey?: string; privateKey?: string }>("system_config/school_webpush_vapid");
      if (remoteKeys?.publicKey && remoteKeys?.privateKey) {
        const applied = applyVapidDetailsSafe(remoteKeys.publicKey, remoteKeys.privateKey);
        try {
          fs.writeFileSync(VAPID_FILE, JSON.stringify(applied, null, 2), "utf8");
        } catch {}
      } else if (activeVapidKeys.publicKey && activeVapidKeys.privateKey) {
        await rtdbPut("system_config/school_webpush_vapid", activeVapidKeys);
      }
    }

    const [remoteSubs, remoteDues, remoteBilling] = await Promise.all([
      rtdbGet<Record<string, StoredPushSubscription>>("school_webpush_subs"),
      rtdbGet<Record<string, StudentDueSnapshot>>("school_webpush_dues"),
      rtdbGet<Record<string, SchoolBillingGateConfig>>("school_webpush_billing"),
    ]);

    if (remoteSubs && typeof remoteSubs === "object") {
      for (const [id, sub] of Object.entries(remoteSubs)) {
        if (sub && sub.subscription?.endpoint) {
          subscriptionsMap.set(id, {
            ...sub,
            id,
            students: Array.isArray(sub.students) ? sub.students : [],
            notifiedMonthsByStudent: sub.notifiedMonthsByStudent || {},
          });
        }
      }
    }

    if (remoteDues && typeof remoteDues === "object") {
      for (const [key, snap] of Object.entries(remoteDues)) {
        if (snap && snap.studentId) {
          studentDuesMap.set(key, snap);
        }
      }
    }

    if (remoteBilling && typeof remoteBilling === "object") {
      for (const [sid, cfg] of Object.entries(remoteBilling)) {
        if (cfg && sid) {
          schoolBillingConfigMap.set(sid, { ...cfg, schoolId: cfg.schoolId || sid });
        }
      }
    }

    saveLocalSubscriptions();
  } catch (err: any) {
    console.warn("[Server] Remote push hydration skipped:", err?.message || err);
  }
}

let lastRemotePushSyncMs = 0;
let activePushSyncPromise: Promise<void> | null = null;

async function ensureFreshPushSubscriptions(force = false): Promise<void> {
  const now = Date.now();
  if (!force && subscriptionsMap.size > 0 && now - lastRemotePushSyncMs < 10 * 60 * 1000) {
    return;
  }
  if (!activePushSyncPromise) {
    activePushSyncPromise = hydrateRemotePushEngine()
      .then(() => {
        lastRemotePushSyncMs = Date.now();
      })
      .finally(() => {
        activePushSyncPromise = null;
      });
  }
  await activePushSyncPromise;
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
          vibrate: [500, 200, 500, 200, 500],
          tag: callTag,
          timestamp: Date.now(),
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
        TTL: 60 * 60 * 24 * 7, // Hold up to 7 days if phone is switched off / offline
        urgency: "high",
      }
    );
    return true;
  } catch (err: any) {
    if (err?.statusCode === 404 || err?.statusCode === 410) {
      subscriptionsMap.delete(record.id);
      saveLocalSubscriptions();
      void rtdbDelete(`school_webpush_subs/${record.id}`);
    } else {
      console.warn("[Server WebPush] Send warning:", err?.statusCode || "", err?.body || err?.message || err);
    }
    return false;
  }
}

async function runMonthlyAutoFeeNotifier(): Promise<number> {
  const monthCode = getCurrentMonthCode();
  const monthLabel = new Date(`${monthCode}-01T00:00:00`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
  let sentCount = 0;

  for (const record of subscriptionsMap.values()) {
    if (record.autoMonthlyEnabled === false) continue;
    let changed = false;

    for (const st of record.students || []) {
      if (!st?.id) continue;
      if (isSchoolAutoMonthlyBlocked(st.schoolId || record.schoolId)) continue;
      const dueKey = `${st.schoolId}__${st.id}`;
      const latestSnap = studentDuesMap.get(dueKey);
      const pendingDues =
        latestSnap !== undefined
          ? Number(latestSnap.pendingDues || 0)
          : Number(st.pendingDues || 0);

      if (pendingDues <= 0) continue;
      if (record.notifiedMonthsByStudent?.[st.id] === monthCode) continue;

      const sName = latestSnap?.studentName || st.name || "Student";
      const clsLabel = latestSnap?.className || st.className || "";
      const schName = latestSnap?.schoolName || st.schoolName || "School";

      const ok = await dispatchWebPush(record, {
        title: `🏫 ${schName} • मासिक शुल्क अनुस्मारक`,
        body: `${sName}${clsLabel ? ` (${clsLabel})` : ""} का ${monthLabel} तक कुल देय शुल्क ₹${pendingDues.toLocaleString("en-IN")} जमा करना बाकी है। पासबुक देखने के लिए टैप करें।`,
        type: "MONTHLY_FEE",
        studentId: st.id,
        schoolId: st.schoolId,
        url: `/?schoolPortal=1&studentId=${encodeURIComponent(st.id)}&schoolTab=fees`,
        urgent: true,
        extraData: {
          monthLabel: monthLabel || monthCode || "",
          dueDate: "5 तारीख तक",
          slipType: "A6_DEMAND_SLIP",
        },
      });

      if (ok) {
        record.notifiedMonthsByStudent = {
          ...(record.notifiedMonthsByStudent || {}),
          [st.id]: monthCode,
        };
        changed = true;
        sentCount++;
      }
    }

    if (changed) {
      record.updatedAt = new Date().toISOString();
      subscriptionsMap.set(record.id, record);
      void rtdbPut(`school_webpush_subs/${record.id}`, record);
    }
  }

  if (sentCount > 0) {
    saveLocalSubscriptions();
  }
  return sentCount;
}

async function startServer() {
  initPushEngineSync();
  const app = express();

  app.use(
    express.json({
      limit: "25mb",
      verify: (req: any, _res, buf) => {
        if (req.originalUrl?.includes("/api/razorpay/webhook")) {
          req.rawBody = buf.toString("utf8");
        }
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: "25mb" }));

  app.post("/api/print-document", async (req, res) => {
    try {
      const payload = parsePrintPayloadBody(req.body);
      if (!payload) {
        return res.status(400).json({ ok: false, error: "Invalid print document payload" });
      }
      const isDirectHtmlForm =
        String(req.headers["content-type"] || "").toLowerCase().includes("application/x-www-form-urlencoded") ||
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to prepare print document" });
    }
  });

  app.get("/api/print-document", async (req, res) => {
    try {
      const id = String(req.query?.id || "").trim();
      const doc = await getStoredPrintDocument(id);
      if (!doc) {
        return res
          .status(404)
          .setHeader("Content-Type", "text/html; charset=utf-8")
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to load print document" });
    }
  });

  // 1. Public VAPID key for browser PushManager.subscribe()
  app.get("/api/board-practice/objective-book", handleGetObjectiveBook);
  app.post("/api/board-practice/objective-book", handleExpandObjectiveBook);

  app.get("/api/supabase-keepalive", async (_req, res) => {
    const ping = await supabaseServerKeepalive();
    res.status(200).json({ ok: ping.ok, status: ping.status, service: "supabase-keepalive" });
  });

  app.post("/api/fcm/register-token", async (req, res) => {
    const caller = await authenticateRequest(req);
    if (!caller) {
      return res.status(401).json({ error: "Authentication required" });
    }
    const { userId, token, platform = "pwa", studentId, studentIds, schoolId, classId, className, deviceId } = req.body || {};
    if (!userId || !token) {
      res.status(400).json({ error: "userId and token are required" });
      return;
    }
    const reqUserId = String(userId).trim();
    const ownsTarget =
      reqUserId === caller.uid ||
      reqUserId === "guest" ||
      (caller.studentId && reqUserId === caller.studentId) ||
      (Array.isArray(caller.studentIds) && caller.studentIds.includes(reqUserId));
    if (!ownsTarget) {
      const staffOk =
        !caller.isAnonymous &&
        (caller.isSuperAdmin || (schoolId ? await isAuthorizedSchoolStaff(caller, String(schoolId)) : false));
      if (!staffOk) {
        return res.status(403).json({ error: "Not authorized to register token for this userId" });
      }
    }
    const safeRole = caller.isAnonymous ? "GUEST" : caller.role;
    const safeId = reqUserId.replace(/[.#$[\]/]/g, "_");
    const suffix = platform === "android_native" ? "__android" : "";
    const tokenKey = `${safeId}${suffix}`;
    const aliasStudentIds = Array.from(
      new Set<string>([
        ...(studentId ? [String(studentId).trim()] : []),
        ...(Array.isArray(studentIds) ? studentIds.map((x: any) => String(x || "").trim()) : []),
      ].filter(Boolean))
    );

    const targets = new Map<string, string>();
    targets.set(tokenKey, aliasStudentIds[0] || (studentId ? String(studentId) : ""));
    for (const sid of aliasStudentIds) {
      const safeSid = sid.replace(/[.#$[\]/]/g, "_");
      if (safeSid) targets.set(`${safeSid}${suffix}`, sid);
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
        ...(schoolId ? { schoolId: String(schoolId) } : {}),
        ...(classId ? { classId: String(classId) } : {}),
        ...(className ? { className: String(className) } : {}),
        ...(deviceId ? { deviceId: String(deviceId) } : {}),
        updatedAt: nowIso,
      };
      if (cachedFcmTokens) {
        cachedFcmTokens[k] = recordObj;
      }
      writes.push(
        upsertFcmTokenInSupabase({
          tokenKey: k,
          userId: reqUserId,
          studentId: resolvedSid,
          schoolId: schoolId ? String(schoolId) : "",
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
    res.json({ ok: true, tokenKey, aliasesSynced: targets.size });
  });

  app.get("/api/school-push/vapid-public-key", (_req, res) => {
    res.json({ publicKey: activeVapidKeys.publicKey });
  });

  // Public Google Maps JS API key lookup (supports per-school server env overrides by schoolId or schoolCode + default fallback)
  app.get("/api/public-config/maps-key", (req, res) => {
    const rawSchoolId = typeof req.query?.schoolId === "string" ? req.query.schoolId.trim() : "";
    const rawSchoolCode = typeof req.query?.schoolCode === "string" ? req.query.schoolCode.trim() : "";
    const candidates = [rawSchoolId, rawSchoolCode].filter(Boolean);
    let schoolKey = "";

    let parsedJsonMap: Record<string, unknown> | null = null;
    if (candidates.length > 0 && process.env.SCHOOL_MAPS_API_KEYS_JSON) {
      try {
        const parsed = JSON.parse(process.env.SCHOOL_MAPS_API_KEYS_JSON);
        if (parsed && typeof parsed === "object") {
          parsedJsonMap = parsed as Record<string, unknown>;
        }
      } catch {
        // Ignore malformed SCHOOL_MAPS_API_KEYS_JSON and fall back to default key
      }
    }

    for (const candidate of candidates) {
      const normalizedEnvSuffix = candidate.toUpperCase().replace(/[^A-Z0-9]/g, "_");
      const perSchoolEnvVal = process.env[`GOOGLE_MAPS_API_KEY_${normalizedEnvSuffix}`];
      if (typeof perSchoolEnvVal === "string" && perSchoolEnvVal.trim()) {
        schoolKey = perSchoolEnvVal.trim();
        break;
      }

      if (parsedJsonMap) {
        const matched =
          parsedJsonMap[candidate] ??
          parsedJsonMap[candidate.toLowerCase()] ??
          parsedJsonMap[candidate.toUpperCase()] ??
          parsedJsonMap[normalizedEnvSuffix];
        if (typeof matched === "string" && matched.trim()) {
          schoolKey = matched.trim();
          break;
        }
      }
    }

    const defaultKey = (
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      ""
    ).trim();

    const apiKey = schoolKey || defaultKey;
    res.json({
      apiKey,
      scope: schoolKey ? "school" : "default",
    });
  });

  // Resolve shortened Google Maps links (e.g. https://maps.app.goo.gl/...) to coordinates
  const handleResolveMapsLink = async (rawUrl: string) => {
    const trimmed = String(rawUrl || "").trim();
    if (!trimmed) return { ok: false, error: "Empty URL" };

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(trimmed);
    } catch {
      return { ok: false, error: "Invalid URL format" };
    }

    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      return { ok: false, error: "Unsupported protocol" };
    }

    const host = parsedUrl.hostname.toLowerCase();
    const isAllowedHost =
      host === "maps.app.goo.gl" ||
      host === "goo.gl" ||
      host === "g.co" ||
      host === "maps.google.com" ||
      host === "google.com" ||
      host === "www.google.com" ||
      /^(maps\.)?google\.[a-z.]{2,6}$/i.test(host);

    if (!isAllowedHost) {
      return { ok: false, error: "Only Google Maps URLs are supported" };
    }

    const extractCoordsFromText = (text: string): { lat: number; lng: number } | null => {
      if (!text) return null;
      const normalized = text.replace(/%2C/gi, ",").replace(/\\u0026/gi, "&").replace(/&amp;/gi, "&");
      const patterns = [
        /@(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i,
        /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/i,
        /[?&](?:q|query|ll|center|sll|destination|daddr)=(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i,
        /\/(?:search|place|dir)\/[^/?#]*?(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/i,
        /center=(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/i,
        /\[null,null,(-?\d{1,2}\.\d{4,}),(-?\d{1,3}\.\d{4,})\]/,
      ];
      for (const re of patterns) {
        const m = normalized.match(re);
        if (m) {
          const lat = Number(m[1]);
          const lng = Number(m[2]);
          if (
            Number.isFinite(lat) &&
            Number.isFinite(lng) &&
            lat >= -90 &&
            lat <= 90 &&
            lng >= -180 &&
            lng <= 180 &&
            (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001)
          ) {
            return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
          }
        }
      }
      return null;
    };

    const direct = extractCoordsFromText(trimmed);
    if (direct) return { ok: true, ...direct, resolvedUrl: trimmed };

    try {
      const resp = await fetch(trimmed, {
        method: "GET",
        redirect: "follow",
        headers: {
          "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
        },
        signal: AbortSignal.timeout(7000),
      });

      const finalUrl = resp.url || trimmed;
      const fromFinalUrl = extractCoordsFromText(finalUrl);
      if (fromFinalUrl) {
        return { ok: true, ...fromFinalUrl, resolvedUrl: finalUrl };
      }

      const body = await resp.text();
      const fromBody = extractCoordsFromText(body.slice(0, 200000));
      if (fromBody) {
        return { ok: true, ...fromBody, resolvedUrl: finalUrl };
      }

      return { ok: false, error: "Could not find coordinates in link", resolvedUrl: finalUrl };
    } catch (err: any) {
      return { ok: false, error: err?.message || "Failed to resolve Google Maps link" };
    }
  };

  app.post("/api/resolve-maps-link", async (req, res) => {
    const url = typeof req.body?.url === "string" ? req.body.url : "";
    const result = await handleResolveMapsLink(url);
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.get("/api/resolve-maps-link", async (req, res) => {
    const url = typeof req.query?.url === "string" ? req.query.url : "";
    const result = await handleResolveMapsLink(url);
    res.status(result.ok ? 200 : 400).json(result);
  });

  // 2. Subscribe or update linked students for a device (supports Multi-Student under 1 User ID)
  app.post("/api/school-push/subscribe", async (req, res) => {
    try {
      const caller = await authenticateRequest(req);
      if (!caller) {
        return res.status(401).json({ error: "Authentication required" });
      }
      const { userId, schoolId, deviceId, subscription, students, autoMonthlyEnabled = true } = req.body || {};
      if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
        return res.status(400).json({ error: "Invalid Web Push subscription payload" });
      }
      const requestedUid = String(userId || caller.uid || "guest").trim();
      const validUid =
        requestedUid === caller.uid ||
        requestedUid === "guest" ||
        (caller.studentId && requestedUid === caller.studentId) ||
        caller.isSuperAdmin
          ? requestedUid
          : caller.uid;

      const subId = hashEndpoint(subscription.endpoint);
      const existing = subscriptionsMap.get(subId);

      // Merge student list cleanly so multiple QR-scanned children stay registered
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

      // If caller explicitly sent replaceStudents: true, use exact incoming list
      const finalStudents =
        req.body?.replaceStudents === true ? incomingStudents : Array.from(mergedMap.values());

      const resolvedSchoolId = String(
        schoolId || finalStudents?.[0]?.schoolId || existing?.schoolId || ""
      ).trim();

      const resolvedDeviceId = String(deviceId || existing?.deviceId || "").trim();

      const record: StoredPushSubscription = {
        id: subId,
        userId: validUid || existing?.userId || "guest",
        ...(resolvedSchoolId ? { schoolId: resolvedSchoolId } : {}),
        ...(resolvedDeviceId ? { deviceId: resolvedDeviceId } : {}),
        subscription,
        students: finalStudents,
        autoMonthlyEnabled: Boolean(autoMonthlyEnabled),
        notifiedMonthsByStudent: existing?.notifiedMonthsByStudent || {},
        updatedAt: new Date().toISOString(),
      };

      subscriptionsMap.set(subId, record);
      saveLocalSubscriptions();
      await rtdbPut(`school_webpush_subs/${subId}`, record);

      // Trigger monthly check asynchronously so newly opted-in parents get this month's pending due summary if unpaid
      setTimeout(() => {
        void runMonthlyAutoFeeNotifier();
      }, 1500);

      return res.json({ ok: true, subId, linkedCount: finalStudents.length });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to save subscription" });
    }
  });

  // 3. Unsubscribe device
  app.post("/api/school-push/unsubscribe", async (req, res) => {
    const caller = await authenticateRequest(req);
    if (!caller) {
      return res.status(401).json({ error: "Authentication required" });
    }
    const endpoint = req.body?.endpoint;
    if (endpoint) {
      const subId = hashEndpoint(String(endpoint));
      const existing = subscriptionsMap.get(subId);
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
      subscriptionsMap.delete(subId);
      saveLocalSubscriptions();
      await rtdbDelete(`school_webpush_subs/${subId}`);
    }
    res.json({ ok: true });
  });

  // 4. Sync latest pending dues for a student (from Admin Fee Manager or Student Ledger)
  app.post("/api/school-push/sync-dues", async (req, res) => {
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
      const snap: StudentDueSnapshot = {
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
      };
      studentDuesMap.set(dKey, snap);
      void rtdbPut(`school_webpush_dues/${dKey}`, snap);
    }
    saveLocalSubscriptions();
    res.json({ ok: true, count: items.length });
  });

  app.post("/api/school-push/billing-config", async (req, res) => {
    const caller = await authenticateRequest(req);
    if (!caller || caller.isAnonymous) {
      return res.status(401).json({ error: "Authenticated school staff session required" });
    }
    const sid = String(req.body?.schoolId || "").trim();
    if (!sid || !(await isAuthorizedSchoolStaff(caller, sid))) {
      return res.status(403).json({ error: "Only authorized school staff can update billing schedule" });
    }
    const cfg: SchoolBillingGateConfig = {
      schoolId: sid,
      schoolOpeningDate: String(req.body?.schoolOpeningDate || "").trim(),
      classesStartDate: String(req.body?.classesStartDate || "").trim(),
      monthlyFeeBillingMode: String(req.body?.monthlyFeeBillingMode || "POST_STUDY_NEXT_MONTH").trim(),
      monthlyFeeStartMonth: String(req.body?.monthlyFeeStartMonth || "").trim(),
      monthlyFeeSlipStartDate: String(req.body?.monthlyFeeSlipStartDate || "").trim(),
      holdFeeSlipsUntilOpening: req.body?.holdFeeSlipsUntilOpening !== false,
      updatedAt: new Date().toISOString(),
    };
    schoolBillingConfigMap.set(sid, cfg);
    saveLocalSubscriptions();
    void rtdbPut(`school_webpush_billing/${sid}`, cfg);
    res.json({ ok: true, config: cfg });
  });

  // 5. Send instant Lock Screen Push Notification (Notices, Holidays, Fee Receipts, Homework, or Test)
  app.post("/api/school-push/send", async (req, res) => {
    try {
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
      await ensureFreshPushSubscriptions();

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
        upperType === "SCHOOL_NOTICE" ||
        upperType === "SCHOOL_HOLIDAY" ||
        upperType === "HOMEWORK";

      const cleanSid = String(schoolId || "").trim();
      if (isBroadcastRequest || isStaffBroadcastType) {
        const isDriverOrStaff =
          !caller.isAnonymous &&
          (caller.isSuperAdmin ||
            (cleanSid ? await isAuthorizedSchoolStaff(caller, cleanSid) : isSchoolStaffRoleValue(caller.role)) ||
            (caller.role === "DRIVER" && (!cleanSid || caller.schoolId === cleanSid)));
        if (!isDriverOrStaff) {
          return res.status(403).json({ error: "Only authorized school staff can dispatch broadcast or notice pushes" });
        }
      } else {
        const hasRegisteredStudentSub = Array.from(subscriptionsMap.values()).some(
          (rec) =>
            rec.userId === caller.uid &&
            Array.isArray(rec.students) &&
            rec.students.length > 0 &&
            (!cleanSid || rec.schoolId === cleanSid || rec.students.some((s) => !s.schoolId || s.schoolId === cleanSid))
        );
        if (
          caller.isAnonymous &&
          !caller.studentId &&
          !(Array.isArray(caller.studentIds) && caller.studentIds.length > 0) &&
          !hasRegisteredStudentSub
        ) {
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

      const targetUserSet = Array.isArray(targetUserIds) && targetUserIds.length > 0
        ? new Set(targetUserIds.map(String).filter((id) => isSelfAllowed || !excludedIdSet.has(id)))
        : null;
      const targetStudentSet = Array.isArray(studentIds) && studentIds.length > 0
        ? new Set(studentIds.map(String).filter((id) => isSelfAllowed || !excludedIdSet.has(id)))
        : null;

      let delivered = 0;
      let matchedDevices = 0;
      const effectiveIcon = icon || senderPhoto || "/icons/icon-512.png?v=4";

      for (const record of subscriptionsMap.values()) {
        // Strictly avoid echoing push notifications back to the sender's own device or user identity
        if (!isSelfAllowed) {
          if (cleanSenderEndpoint && record.subscription?.endpoint === cleanSenderEndpoint) {
            continue;
          }
          if (cleanSenderDeviceId && record.deviceId && record.deviceId === cleanSenderDeviceId) {
            continue;
          }
          if (record.userId && excludedIdSet.has(String(record.userId).trim())) {
            continue;
          }
        }

        const eligibleStudents = (record.students || []).filter(
          (s) => s && (isSelfAllowed || !excludedIdSet.has(String(s.id).trim()))
        );

        let matchedStudent: LinkedStudentPushMeta | undefined;

        if (
          targetUserSet &&
          targetUserSet.size > 0
        ) {
          if (schoolId && record.schoolId && record.schoolId !== schoolId) {
            continue;
          }
          const matchedEntry = eligibleStudents.find((s) => targetUserSet.has(String(s.id)));
          if (matchedEntry || (record.userId && targetUserSet.has(String(record.userId)))) {
            matchedStudent = matchedEntry || ({ id: String(record.userId || "staff"), schoolId: schoolId || "" } as any);
          }
        }

        if (
          !matchedStudent &&
          userId &&
          (isSelfAllowed || !excludedIdSet.has(String(userId).trim())) &&
          (record.userId === String(userId) || eligibleStudents.some((s) => String(s.id) === String(userId)))
        ) {
          matchedStudent = eligibleStudents[0] || ({ id: String(userId), schoolId: schoolId || "" } as any);
        }

        if (!matchedStudent && !targetUserSet && targetStudentSet && targetStudentSet.size > 0) {
          matchedStudent = eligibleStudents.find((s) => targetStudentSet.has(String(s.id)));
          if (!matchedStudent && targetStudentSet.has(String(record.userId))) {
            matchedStudent = eligibleStudents[0] || ({ id: String(record.userId), schoolId: schoolId || "" } as any);
          }
        }

        if (!matchedStudent && !targetUserSet && (classId || className) && (classBroadcast || !targetStudentSet)) {
          matchedStudent = eligibleStudents.find((s) => {
            if (schoolId && s.schoolId && s.schoolId !== schoolId) return false;
            return doesClassMatch(s.classId, s.className, classId, className);
          });
        }

        if (!matchedStudent && !targetUserSet && (schoolBroadcast || (!targetStudentSet && !userId && !classId && !className))) {
          if (schoolId) {
            const schoolMatched = eligibleStudents.find((s) => !s.schoolId || s.schoolId === schoolId);
            if (schoolMatched) {
              matchedStudent = schoolMatched;
            } else if (
              (record.schoolId === schoolId || (!record.schoolId && (!record.students || record.students.length === 0))) &&
              (!record.students || record.students.length === 0 || eligibleStudents.length > 0)
            ) {
              matchedStudent = eligibleStudents[0] || ({ id: "all", schoolId } as any);
            }
          } else if (!record.students || record.students.length === 0 || eligibleStudents.length > 0) {
            matchedStudent = eligibleStudents[0] || ({ id: "all", schoolId: "" } as any);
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

      // Also dispatch FCM push to all matching recipient devices (excluding sender)
      const fcmRecipientSet = new Set<string>();
      if (targetUserSet && targetUserSet.size > 0) {
        for (const uid of targetUserSet) {
          fcmRecipientSet.add(uid);
        }
      } else {
        if (userId && (isSelfAllowed || !excludedIdSet.has(String(userId).trim()))) {
          fcmRecipientSet.add(String(userId));
        }
        if (Array.isArray(studentIds)) {
          for (const sid of studentIds) {
            const s = String(sid);
            if (s && (isSelfAllowed || !excludedIdSet.has(s))) {
              fcmRecipientSet.add(s);
            }
          }
        }

        // Add linked parent userIds for targeted students (skipping sender's own device/userId)
        if (Array.isArray(studentIds) && studentIds.length > 0) {
          const studentIdSet = new Set(studentIds.map(String));
          for (const sub of subscriptionsMap.values()) {
            if (!isSelfAllowed) {
              if (cleanSenderEndpoint && sub.subscription?.endpoint === cleanSenderEndpoint) continue;
              if (cleanSenderDeviceId && sub.deviceId && sub.deviceId === cleanSenderDeviceId) continue;
              if (sub.userId && excludedIdSet.has(String(sub.userId).trim())) continue;
            }
            const hasStudent = (sub.students || []).some((s) => studentIdSet.has(String(s.id)));
            if (hasStudent && sub.userId && (isSelfAllowed || !excludedIdSet.has(String(sub.userId).trim()))) {
              fcmRecipientSet.add(String(sub.userId));
            }
          }
        }
      }

      const isFcmBroadcast =
        (!targetUserSet || targetUserSet.size === 0) &&
        (Boolean(schoolBroadcast) ||
          Boolean(classBroadcast) ||
          (!userId && (!studentIds || studentIds.length === 0 || studentIds.includes("all"))));
      const fcmDelivered = await dispatchFcmToUsers(
        Array.from(fcmRecipientSet),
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

      return res.json({ ok: true, matchedDevices, delivered });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Push send failed" });
    }
  });

  // 6. Trigger Monthly Fee Due Push Notifications (manual 1-click from Admin OR automated)
  app.post("/api/school-push/trigger-monthly", async (req, res) => {
    try {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ error: "Authenticated school admin/staff session required" });
      }
      const { schoolId, schoolName, monthLabel, duesList } = req.body || {};
      const cleanSid = String(schoolId || "").trim();
      if (cleanSid ? !(await isAuthorizedSchoolStaff(caller, cleanSid)) : !caller.isSuperAdmin) {
        return res.status(403).json({ error: "Not authorized to trigger monthly fee reminders" });
      }
      await ensureFreshPushSubscriptions();
      // If Admin passed explicit live duesList from FeeManager, update snapshots & push customized per-student amounts
      if (Array.isArray(duesList) && duesList.length > 0) {
        let delivered = 0;
        let matchedStudents = 0;
        const dueLookup = new Map<string, any>();

        for (const item of duesList) {
          if (!item?.studentId) continue;
          const sid = String(schoolId || item.schoolId || "");
          const lookupKey = sid ? `${sid}__${item.studentId}` : String(item.studentId);
          dueLookup.set(lookupKey, item);
          if (sid) {
            const dKey = `${sid}__${item.studentId}`;
            const snap: StudentDueSnapshot = {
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
            };
            studentDuesMap.set(dKey, snap);
            void rtdbPut(`school_webpush_dues/${dKey}`, snap);
          }
        }
        saveLocalSubscriptions();

        const mCode = getCurrentMonthCode();
        for (const record of subscriptionsMap.values()) {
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
              subscriptionsMap.set(record.id, record);
              void rtdbPut(`school_webpush_subs/${record.id}`, record);
            }
          }
        }
        saveLocalSubscriptions();
        return res.json({ ok: true, matchedStudents, delivered });
      }

      const autoSent = await runMonthlyAutoFeeNotifier();
      return res.json({ ok: true, delivered: autoSent });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Monthly trigger failed" });
    }
  });

  // Also handle /api/notifications/push via both Web Push and FCM HTTP v1
  app.post("/api/notifications/push", async (req, res) => {
    const caller = await authenticateRequest(req);
    if (!caller || caller.isAnonymous || (!caller.isSuperAdmin && !isSchoolStaffRoleValue(caller.role))) {
      return res.status(403).json({ error: "Only authenticated school staff or admin can send bulk notifications" });
    }
    const { recipientIds = [], broadcast = false, title, body, url: rawUrl, type, threadType, voiceSpeak, icon } = req.body || {};
    const url = sanitizePushUrl(rawUrl);
    let delivered = 0;
    if (title && body) {
      await ensureFreshPushSubscriptions();
      for (const record of subscriptionsMap.values()) {
        if (
          broadcast ||
          !Array.isArray(recipientIds) ||
          recipientIds.length === 0 ||
          recipientIds.includes(record.userId) ||
          record.students.some((s) => recipientIds.includes(s.id))
        ) {
          const ok = await dispatchWebPush(record, { title, body, type, threadType, voiceSpeak, url, urgent: true });
          if (ok) delivered++;
        }
      }
      const fcmDelivered = await dispatchFcmToUsers(
        Array.isArray(recipientIds) ? recipientIds : [],
        Boolean(broadcast),
        { title, body, type, threadType, voiceSpeak, url, icon }
      );
      delivered += fcmDelivered;
    }
    res.json({ ok: true, delivered });
  });

  // Dedicated Background Test endpoint that schedules push from server after delaySeconds
  // This ensures that when the user switches to another app or locks the phone,
  // the push is sent by the server over the internet, waking up Android OS over other apps.
  app.post("/api/notifications/test-background", async (req, res) => {
    const caller = await authenticateRequest(req);
    if (!caller || caller.isAnonymous) {
      return res.status(401).json({ error: "Authenticated user session required" });
    }
    const { delaySeconds = 5, userId, title, body } = req.body || {};
    const requestedTarget = userId ? String(userId).trim() : caller.uid;
    const effectiveTarget =
      caller.isSuperAdmin || requestedTarget === caller.uid ? requestedTarget : caller.uid;
    const delay = Math.max(1, Math.min(60, Number(delaySeconds) || 5));
    const testTitle = title || "🔔 NSTA Background Notification Test";
    const testBody = body || "Aap doosra app chala rahe the tab bhi notification screen par pop-up hua! (Test Successful)";

    res.json({ ok: true, scheduledInSeconds: delay, message: `Server will push in ${delay} seconds.` });

    setTimeout(async () => {
      let delivered = 0;
      const targetUserId = effectiveTarget;

      // Ensure remote subscriptions are freshly loaded
      await ensureFreshPushSubscriptions(true).catch(() => {});

      for (const record of subscriptionsMap.values()) {
        const isMatch =
          !targetUserId ||
          targetUserId === "all" ||
          targetUserId === "guest" ||
          record.userId === targetUserId ||
          record.id === targetUserId ||
          (record.students || []).some((s) => s.id === targetUserId);

        if (isMatch) {
          const ok = await dispatchWebPush(record, {
            title: testTitle,
            body: testBody,
            type: "TEST",
            url: "/",
            urgent: true,
          });
          if (ok) delivered++;
        }
      }

      // If targeted user had no exact match, broadcast test push to all known active subscriptions
      if (delivered === 0 && subscriptionsMap.size > 0) {
        for (const record of subscriptionsMap.values()) {
          const ok = await dispatchWebPush(record, {
            title: testTitle,
            body: testBody,
            type: "TEST",
            url: "/",
            urgent: true,
          });
          if (ok) delivered++;
        }
      }

      const fcmDelivered = await dispatchFcmToUsers(
        targetUserId ? [targetUserId] : [],
        !targetUserId || delivered === 0,
        {
          title: testTitle,
          body: testBody,
          type: "TEST",
          url: "/",
        }
      );
      delivered += fcmDelivered;
      console.log(`[Server] Background test push delivered to ${delivered} endpoints after ${delay}s.`);
    }, delay * 1000);
  });

  // Unified Service Worker endpoint for PWA & Web Push (guarantees proper mime type & headers)
  app.get(["/sw.js", "/firebase-messaging-sw.js"], (req, res) => {
    res.setHeader("Content-Type", "application/javascript");
    res.setHeader("Service-Worker-Allowed", "/");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const isFcmLegacy = req.path.endsWith("firebase-messaging-sw.js");
    const requestedFile = isFcmLegacy ? "firebase-messaging-sw.js" : "sw.js";
    // In production, always prefer the VitePWA Workbox-compiled dist/sw.js (with full offline precache manifest)
    if (isProduction && !isFcmLegacy) {
      const builtSwPath = path.join(ROOT_DIR, "dist", "sw.js");
      if (fs.existsSync(builtSwPath)) {
        return res.sendFile(builtSwPath);
      }
    }
    const primaryPath = path.join(ROOT_DIR, "public", requestedFile);
    if (fs.existsSync(primaryPath)) {
      return res.sendFile(primaryPath);
    }
    const fallbackPath = path.join(ROOT_DIR, "public", "firebase-messaging-sw.js");
    if (fs.existsSync(fallbackPath)) {
      return res.sendFile(fallbackPath);
    }
    res.status(404).send("// Service worker not found");
  });

  // Digital Asset Links for Android App / Trusted Web Activity (TWA) verification
  app.get("/.well-known/assetlinks.json", (_req, res) => {
    res.setHeader("Content-Type", "application/json");
    const assetlinksPath = path.join(ROOT_DIR, "public", ".well-known", "assetlinks.json");
    if (fs.existsSync(assetlinksPath)) {
      res.sendFile(assetlinksPath);
    } else {
      res.json([
        {
          relation: ["delegate_permission/common.handle_all_urls"],
          target: {
            namespace: "android_app",
            package_name: "app.lifemaker.school",
            sha256_cert_fingerprints: [
              "6A:E1:82:0D:45:BB:8F:02:B9:D6:E4:6A:70:8E:20:83:2F:9D:7A:0C:88:2E:36:77:96:80:97:D7:35:84:2A:1D"
            ]
          }
        },
        {
          relation: ["delegate_permission/common.handle_all_urls"],
          target: {
            namespace: "android_app",
            package_name: "app.vercel.sms2027.twa",
            sha256_cert_fingerprints: [
              "6A:E1:82:0D:45:BB:8F:02:B9:D6:E4:6A:70:8E:20:83:2F:9D:7A:0C:88:2E:36:77:96:80:97:D7:35:84:2A:1D"
            ]
          }
        }
      ]);
    }
  });

  // Telegram helper proxy routes (parity with serverless api/push-router.ts)
  app.get("/api/telegram/health", async (_req, res) => {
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
            ? "TELEGRAM_BOT_TOKEN format galat hai (expected 123456789:AAH...)."
            : "Server par TELEGRAM_BOT_TOKEN set nahi hai. Settings -> Secrets me TELEGRAM_BOT_TOKEN add karein.",
      });
    }
    const health = await getTelegramBotHealth(token);
    return res.status(health.status).json(health.body);
  });

  app.post(
    "/api/telegram/upload",
    express.raw({ type: () => true, limit: "21mb" }),
    async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      try {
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
      } catch (err: any) {
        return res.status(500).json({ ok: false, error: err?.message || "Telegram upload error" });
      }
    }
  );

  app.post(
    "/api/telegram/stage-chunk",
    express.raw({ type: () => true, limit: "3mb" }),
    async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      try {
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
              ? "Server par SUPABASE_SERVICE_ROLE_KEY set nahi hai."
              : "Failed to stage Telegram upload chunk",
          });
        }
        return res.status(200).json({ ok: true, uploadId, chunkIndex, size: parsed.buffer.length });
      } catch (err: any) {
        return res.status(500).json({ ok: false, error: err?.message || "Stage chunk error" });
      }
    }
  );

  app.post("/api/telegram/stage-commit", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const caller = await authenticateRequest(req, { allowUploadScope: true });
    if (!caller) {
      return res.status(401).json({ ok: false, error: "Authentication required for upload commit" });
    }
    let body: Record<string, any> = {};
    if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
      body = req.body;
    } else if (typeof req.body === "string" && req.body.trim()) {
      try {
        const parsed = JSON.parse(req.body);
        if (parsed && typeof parsed === "object") body = parsed;
      } catch {}
    }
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Stage commit error" });
    } finally {
      await purgeTelegramStaging(uploadId);
    }
  });

  app.post("/api/telegram/sendMessage", async (req, res) => {
    const caller = await authenticateRequest(req);
    if (!caller || caller.isAnonymous || (!caller.isSuperAdmin && !isSchoolStaffRoleValue(caller.role))) {
      return res.status(403).json({ ok: false, error: "Authorized staff or admin session required" });
    }
    const token = resolveTelegramBotToken();
    if (!token) {
      return res.status(503).json({ ok: false, error: "TELEGRAM_BOT_TOKEN not configured on server" });
    }
    try {
      const { text, chat_id, reply_to_message_id, parse_mode = "HTML" } = req.body || {};
      const safeText =
        parse_mode === "HTML"
          ? String(text || "").replace(/<(?!\/?(?:b|i|u|s|code|pre|a)\b)[^>]*>/gi, "")
          : String(text || "");
      const targetChatId = await resolveTelegramStorageChatId(token, chat_id);
      if (!targetChatId) {
        return res.status(400).json({ ok: false, error: "TELEGRAM_STORAGE_CHAT_ID / TELEGRAM_CHAT_CHANNEL_ID not configured" });
      }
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
  });

  app.options("/api/telegram/file", (_req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Range, Content-Type");
    return res.status(204).end();
  });

  app.get("/api/telegram/file", async (req, res) => {
    const mediaId = String(req.query?.mediaId || "").trim();
    const fileId = String(req.query?.fileId || req.query?.file_id || "").trim();
    const rawFilePath = String(req.query?.path || "").trim();
    const fileName = String(req.query?.name || "").trim();

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Expose-Headers", "Content-Range, Content-Length, Accept-Ranges, Content-Type");

    if (mediaId) {
      const vaultRes = await readMediaVaultSlice({
        mediaId,
        rangeHeader: req.headers.range ? String(req.headers.range) : undefined,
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
      if (req.method === "HEAD") {
        return res.status(vaultRes.isPartial ? 206 : 200).end();
      }
      return res.status(vaultRes.isPartial ? 206 : 200).send(vaultRes.buffer);
    }

    const token = resolveTelegramBotToken();

    if (!token) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(503).json({ error: "TELEGRAM_BOT_TOKEN is not configured on the server" });
    }

    let resolvedPath = rawFilePath;
    if (fileId) {
      const resolved = await resolveTelegramFilePath(fileId, token);
      if ("error" in resolved) {
        res.setHeader("Cache-Control", "no-store");
        return res.status(resolved.status).json({ error: resolved.error });
      }
      resolvedPath = resolved.filePath;
    }

    if (!isSafeTelegramFilePath(resolvedPath)) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(400).json({ error: "Missing or invalid file path" });
    }

    const fetchFromTelegram = async (targetPath: string) => {
      const headers: Record<string, string> = {};
      if (req.headers.range) {
        headers["Range"] = String(req.headers.range);
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      try {
        const tgRes = await fetch(`https://api.telegram.org/file/bot${token}/${targetPath}`, {
          headers,
          signal: controller.signal,
        });
        clearTimeout(timer);
        return tgRes;
      } catch (err) {
        clearTimeout(timer);
        throw err;
      }
    };

    try {
      let tgRes = await fetchFromTelegram(resolvedPath);

      // Self-healing: if cached Telegram file_path expired/rotated, refresh getFile once
      if (!tgRes.ok && fileId) {
        invalidateTelegramFilePathCache(fileId, token);
        const refreshed = await resolveTelegramFilePath(fileId, token, true);
        if (!("error" in refreshed)) {
          resolvedPath = refreshed.filePath;
          tgRes = await fetchFromTelegram(resolvedPath);
        }
      }

      if (!tgRes.ok && tgRes.status !== 206) {
        res.setHeader("Cache-Control", "no-store");
        return res.status(tgRes.status || 404).json({ error: "Telegram file unavailable" });
      }

      let contentType = detectMimeType({
        fileName,
        filePath: resolvedPath,
        headerContentType: tgRes.headers.get("content-type"),
      });

      const contentLenStr = tgRes.headers.get("content-length");
      const contentLenNum = Number(contentLenStr || 0);
      const needsMagicSniff =
        req.method !== "HEAD" &&
        contentType === "application/octet-stream" &&
        (!contentLenNum || contentLenNum <= 3.5 * 1024 * 1024);

      if (needsMagicSniff) {
        const buf = Buffer.from(await tgRes.arrayBuffer());
        contentType = detectMimeType({
          fileName,
          filePath: resolvedPath,
          headerContentType: tgRes.headers.get("content-type"),
          sampleBytes: buf,
        });
        res.status(tgRes.status);
        res.setHeader("Content-Type", contentType);
        res.setHeader("Accept-Ranges", tgRes.headers.get("accept-ranges") || "bytes");
        res.setHeader("Content-Length", String(buf.length));
        const contentRange = tgRes.headers.get("content-range");
        if (contentRange) res.setHeader("Content-Range", contentRange);
        if (fileName) {
          const safeName = fileName.replace(/["\r\n]/g, "");
          res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
        }
        res.setHeader(
          "Cache-Control",
          fileId
            ? "public, max-age=86400, stale-while-revalidate=604800"
            : "public, max-age=300"
        );
        return res.send(buf);
      }

      res.status(tgRes.status);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Accept-Ranges", tgRes.headers.get("accept-ranges") || "bytes");
      if (contentLenStr) res.setHeader("Content-Length", contentLenStr);
      const contentRange = tgRes.headers.get("content-range");
      if (contentRange) res.setHeader("Content-Range", contentRange);
      if (fileName) {
        const safeName = fileName.replace(/["\r\n]/g, "");
        res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
      }
      res.setHeader(
        "Cache-Control",
        fileId
          ? "public, max-age=86400, stale-while-revalidate=604800"
          : "public, max-age=300"
      );

      if (req.method === "HEAD") {
        try {
          await tgRes.body?.cancel();
        } catch {}
        return res.end();
      }

      if (tgRes.body) {
        const nodeStream = Readable.fromWeb(tgRes.body as any);
        nodeStream.on("error", () => {
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        return nodeStream.pipe(res);
      }

      const buf = Buffer.from(await tgRes.arrayBuffer());
      return res.send(buf);
    } catch (err: any) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(502).json({ error: err?.message || "Failed to stream Telegram media" });
    }
  });

  // ── PER-SCHOOL RAZORPAY ONLINE FEE & AUTO-WEBHOOK ENDPOINTS ──────────────
  const notifyRazorpayFeeReceipt = async (info: {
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

    for (const record of subscriptionsMap.values()) {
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

  app.get("/api/webrtc/ice-servers", async (_req, res) => {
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
    return res.json({ ok: true, iceServers, hasTurn });
  });

  app.get("/api/razorpay/config", async (req, res) => {
    try {
      const schoolId = String(req.query?.schoolId || "").trim();
      if (!schoolId) return res.status(400).json({ ok: false, error: "schoolId is required" });
      const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
      const host = String(req.headers["x-forwarded-host"] || req.get("host") || "");
      const originBase = host ? `${proto}://${host}` : "";
      const data = await getPublicRazorpayConfig(schoolId, originBase);
      return res.json(data);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to load Razorpay config" });
    }
  });

  app.post("/api/razorpay/config", async (req, res) => {
    try {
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to save Razorpay config" });
    }
  });

  app.post("/api/razorpay/test", async (req, res) => {
    try {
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Razorpay test failed" });
    }
  });

  app.post("/api/razorpay/create-order", async (req, res) => {
    try {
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Order creation failed" });
    }
  });

  app.post("/api/razorpay/verify-payment", async (req, res) => {
    try {
      const caller = await authenticateRequest(req);
      if (!caller) {
        return res.status(401).json({ ok: false, error: "Authentication session required" });
      }
      const result = await verifySchoolRazorpayCheckout(req.body || {}, notifyRazorpayFeeReceipt);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Payment verification failed" });
    }
  });

  app.post("/api/razorpay/webhook", async (req: any, res) => {
    try {
      const signature = String(req.headers["x-razorpay-signature"] || "");
      const querySchoolId = String(req.query?.schoolId || "");
      const result = await handleSchoolRazorpayWebhook({
        rawBody: req.rawBody || "",
        parsedBody: req.body,
        signature,
        querySchoolId,
        onNotify: notifyRazorpayFeeReceipt,
      });
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Webhook error" });
    }
  });

  // Dev-only Source Code ZIP export endpoint (restricted to authenticated SuperAdmin in dev)
  const devSourceZipTokens = new Map<string, number>();

  const isAuthorizedDevZipRequest = async (req: express.Request): Promise<{ ok: boolean; dlToken: string }> => {
    const dlToken = String(req.query?.dlToken || "").trim();
    const tokenExpiry = dlToken ? devSourceZipTokens.get(dlToken) : undefined;
    let hasValidDlToken = Boolean(tokenExpiry && Date.now() <= tokenExpiry);
    if (!hasValidDlToken && dlToken) {
      const tempTokenPath = "/tmp/lmps-dev-zip-token.json";
      try {
        if (fs.existsSync(tempTokenPath)) {
          const parsed = JSON.parse(fs.readFileSync(tempTokenPath, "utf-8"));
          const expected = String(parsed?.token || "");
          const exp = Number(parsed?.expiresAt || 0);
          if (!exp || Date.now() > exp) {
            try {
              fs.unlinkSync(tempTokenPath);
            } catch {}
          } else if (
            expected.length >= 32 &&
            expected.length === dlToken.length &&
            crypto.timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(dlToken, "utf8"))
          ) {
            hasValidDlToken = true;
          }
        }
      } catch {}
    }
    const caller = hasValidDlToken ? null : await authenticateRequest(req);
    const ok = hasValidDlToken || Boolean(caller && !caller.isAnonymous && caller.isSuperAdmin);
    return { ok, dlToken };
  };

  app.get("/api/vendor/jszip.min.js", (_req, res) => {
    const jszipPath = path.join(ROOT_DIR, "node_modules/jszip/dist/jszip.min.js");
    if (!fs.existsSync(jszipPath)) {
      return res.status(404).type("text/plain").send("jszip.min.js not found");
    }
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.sendFile(jszipPath);
  });

  app.get("/api/download-whatsapp-bot-zip", async (_req, res) => {
    try {
      const botDir = path.join(ROOT_DIR, "whatsapp-bot");
      if (!fs.existsSync(botDir)) {
        return res.status(404).type("text/plain").send("whatsapp-bot directory not found");
      }
      const zip = new JSZip();
      const skipNames = new Set(["node_modules", ".git", ".env"]);
      const walkBotDir = (dir: string, relBase = "") => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (entry.isSymbolicLink()) continue;
          if (skipNames.has(entry.name) || entry.name.startsWith("auth_info") || (entry.name.startsWith(".env") && entry.name !== ".env.example")) {
            continue;
          }
          const fullPath = path.join(dir, entry.name);
          const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
          if (entry.isDirectory()) {
            walkBotDir(fullPath, relPath);
          } else if (entry.isFile()) {
            zip.file(relPath, fs.readFileSync(fullPath));
          }
        }
      };
      walkBotDir(botDir);
      const buf = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 } });
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", 'attachment; filename="lmps-whatsapp-bot.zip"');
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).send(buf);
    } catch (err: any) {
      return res.status(500).type("text/plain").send(err?.message || "Failed to bundle bot ZIP");
    }
  });

  app.post("/api/whatsapp-bot/status-proxy", async (req, res) => {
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
      const targetOrigin = parsed.origin;
      const upstream = await fetch(`${targetOrigin}/`, {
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
  });

  app.post("/api/whatsapp-bot/slot-action-proxy", async (req, res) => {
    try {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "Authentication required" });
      }
      const rawUrl = String(req.body?.url || "").trim();
      const action = String(req.body?.action || "qr-state").trim();
      const slotId = Number(req.body?.slotId || 1);
      const pin = String(req.body?.pin || "").trim();
      const phone = String(req.body?.phone || "").trim();

      if (!Number.isInteger(slotId) || slotId < 1 || slotId > 5) {
        return res.status(400).json({ ok: false, error: "Invalid slotId (1-5)" });
      }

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

      let endpointPath = "/api/qr-state";
      let method: "GET" | "POST" = "GET";
      let payloadBody: string | undefined;

      if (action === "qr-state") {
        endpointPath = "/api/qr-state";
        method = "GET";
      } else if (action === "start-slot") {
        endpointPath = `/api/start-slot/${slotId}`;
        method = "POST";
      } else if (action === "pair") {
        endpointPath = `/api/pair/${slotId}`;
        method = "POST";
        payloadBody = JSON.stringify({ phone });
      } else if (action === "reset") {
        endpointPath = `/api/reset/${slotId}`;
        method = "POST";
      } else if (action === "logout") {
        endpointPath = `/api/logout/${slotId}`;
        method = "POST";
      } else {
        return res.status(400).json({ ok: false, error: "Unsupported slot action" });
      }

      const headers: Record<string, string> = {};
      if (pin) headers["x-bot-pin"] = pin;
      if (payloadBody) headers["Content-Type"] = "application/json";

      const upstream = await fetch(`${parsed.origin}${endpointPath}`, {
        method,
        headers,
        body: payloadBody,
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
  });

  app.post("/api/whatsapp-bot/upload-temp-pdf", async (req, res) => {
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
      const { isAuthorizedSchoolMember } = await import("./api/_firebaseAdminAuth.js");
      if (!(await isAuthorizedSchoolMember(caller, schoolId))) {
        return res.status(403).json({ ok: false, error: "Not authorized for school" });
      }
      const { uploadWhatsAppTempPdfToSupabase } = await import("./api/_supabaseServer.js");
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
  });

  app.get("/api/download-merged-zip", async (req, res) => {
    if (isProduction) {
      return res.status(403).type("text/plain").send("Source export is disabled in production");
    }
    const authCheck = await isAuthorizedDevZipRequest(req);
    if (!authCheck.ok) {
      return res.status(403).type("text/plain").send("Source export link expired or restricted to SuperAdmin in dev");
    }
    const safeTokenJson = JSON.stringify(authCheck.dlToken || "");
    const safeDateTagJson = JSON.stringify(new Date().toISOString().slice(0, 10));
    const safeModeJson = JSON.stringify(
      req.query?.mode === "android"
        ? "android"
        : req.query?.mode === "lite"
        ? "lite"
        : "full"
    );
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>SCHOOL+ ZIP Downloader</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: #020617; color: #f8fafc; display: flex; align-items: center; justify-content: center; padding: 16px;
    }
    .card {
      width: 100%; max-width: 520px; background: #0f172a; border: 1px solid #1e293b;
      border-radius: 20px; padding: 24px; box-shadow: 0 24px 60px rgba(0,0,0,0.45);
    }
    h1 { margin: 0 0 6px; font-size: 19px; font-weight: 800; }
    .sub { margin: 0 0 18px; font-size: 13px; color: #94a3b8; line-height: 1.45; }
    .status { font-size: 13px; font-weight: 700; color: #34d399; margin-bottom: 10px; min-height: 20px; }
    .bar-wrap { width: 100%; height: 12px; background: #1e293b; border-radius: 999px; overflow: hidden; margin-bottom: 8px; }
    .bar { height: 100%; width: 0%; background: linear-gradient(90deg, #10b981, #38bdf8); transition: width 0.2s ease; }
    .meta { display: flex; justify-content: space-between; font-size: 12px; color: #cbd5e1; margin-bottom: 18px; font-variant-numeric: tabular-nums; }
    .btn {
      width: 100%; min-height: 44px; border: 0; border-radius: 12px; font-size: 13px; font-weight: 700;
      cursor: pointer; display: inline-flex; align-items: center; justify-content: center; text-decoration: none; padding: 0 12px;
    }
    .btn-primary { background: #10b981; color: #022c22; font-size: 14px; min-height: 46px; }
    .btn-primary:disabled, .btn-sec:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-sec { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
    .err { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: rgba(244,63,94,0.12); border: 1px solid rgba(244,63,94,0.35); color: #fda4af; font-size: 12px; display: none; }
    .note { margin-top: 14px; font-size: 11px; color: #64748b; line-height: 1.4; }
  </style>
</head>
<body>
  <div class="card">
    <h1>SCHOOL+ ZIP Downloader</h1>
    <p class="sub">Mobile Chrome ke liye safe in-browser downloader — Android DownloadManager cookie error aur 32MB limit bypass karta hai.</p>
    <div id="statusText" class="status">Starting download...</div>
    <div class="bar-wrap"><div id="bar" class="bar"></div></div>
    <div class="meta"><span id="detailText">Preparing...</span><span id="pctText">0%</span></div>
    <button id="actionBtn" class="btn btn-primary" type="button">Download Complete ZIP (~40 MB)</button>
    <div class="grid">
      <button id="liteBtn" class="btn btn-sec" type="button">Lite Source (~20 MB)</button>
      <button id="androidBtn" class="btn btn-sec" type="button">Android Fix Only (~1 MB)</button>
    </div>
    <div id="errBox" class="err"></div>
    <p class="note">Agar auto-save popup block ho, to green ya grey button par ek baar tap karein.</p>
  </div>
  <script src="/api/vendor/jszip.min.js"></script>
  <script>
    (function () {
      var token = ${safeTokenJson};
      var dateTag = ${safeDateTagJson};
      var defaultMode = ${safeModeJson};
      var q = token ? ("dlToken=" + encodeURIComponent(token) + "&") : "";
      var part1Url = "/api/export-source-zip?" + q + "lite=1";
      var part2Url = "/api/export-source-zip?" + q + "onlyModels=1";
      var androidUrl = "/api/export-source-zip?" + q + "onlyAndroid=1";

      var statusEl = document.getElementById("statusText");
      var detailEl = document.getElementById("detailText");
      var pctEl = document.getElementById("pctText");
      var barEl = document.getElementById("bar");
      var btnEl = document.getElementById("actionBtn");
      var liteBtn = document.getElementById("liteBtn");
      var androidBtn = document.getElementById("androidBtn");
      var errEl = document.getElementById("errBox");

      var cachedBlobs = {};
      var running = false;

      function setProgress(pct, status, detail) {
        var clamped = Math.max(0, Math.min(100, Math.round(pct)));
        barEl.style.width = clamped + "%";
        pctEl.textContent = clamped + "%";
        if (status) statusEl.textContent = status;
        if (detail !== undefined) detailEl.textContent = detail;
      }

      function setBusy(busy) {
        btnEl.disabled = busy;
        liteBtn.disabled = busy;
        androidBtn.disabled = busy;
      }

      function triggerSave(blobUrl, fileName) {
        var a = document.createElement("a");
        a.href = blobUrl;
        a.download = fileName;
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        setTimeout(function () {
          if (a.parentNode) a.parentNode.removeChild(a);
        }, 400);
      }

      async function fetchWithProgress(url, label, startPct, spanPct) {
        var resp = await fetch(url, { credentials: "same-origin" });
        if (!resp.ok) throw new Error(label + " failed (HTTP " + resp.status + ")");
        var ct = (resp.headers.get("content-type") || "").toLowerCase();
        if (ct.indexOf("text/html") !== -1) {
          throw new Error("Session login required — isi Chrome me AI Studio khol kar dubara link open karein.");
        }
        var total = Number(resp.headers.get("content-length") || 0);
        if (!resp.body || !resp.body.getReader) {
          var buf = await resp.arrayBuffer();
          setProgress(startPct + spanPct, label + " downloaded", (buf.byteLength / 1048576).toFixed(1) + " MB");
          return buf;
        }
        var reader = resp.body.getReader();
        var chunks = [];
        var received = 0;
        while (true) {
          var step = await reader.read();
          if (step.done) break;
          chunks.push(step.value);
          received += step.value.byteLength;
          var frac = total > 0 ? Math.min(1, received / total) : 0.5;
          var mbRec = (received / 1048576).toFixed(1);
          var mbTot = total > 0 ? (total / 1048576).toFixed(1) + " MB" : "...";
          setProgress(startPct + frac * spanPct, label + "...", mbRec + " / " + mbTot);
        }
        var merged = new Uint8Array(received);
        var offset = 0;
        for (var i = 0; i < chunks.length; i++) {
          merged.set(chunks[i], offset);
          offset += chunks[i].byteLength;
        }
        return merged.buffer;
      }

      async function runDownload(mode) {
        var fname = mode === "android"
          ? ("school-plus-android-fix-" + dateTag + ".zip")
          : mode === "lite"
          ? ("school-plus-source-" + dateTag + ".zip")
          : ("school-plus-complete-" + dateTag + ".zip");

        if (cachedBlobs[mode]) {
          setProgress(100, "ZIP Ready! Saving...", fname);
          triggerSave(cachedBlobs[mode], fname);
          return;
        }
        if (running) return;
        running = true;
        errEl.style.display = "none";
        setBusy(true);
        try {
          if (mode === "android" || mode === "lite") {
            var targetUrl = mode === "android" ? androidUrl : part1Url;
            var label = mode === "android" ? "Android + Workflow Fix ZIP" : "Lite Source ZIP";
            var buf = await fetchWithProgress(targetUrl, label, 0, 95);
            var singleBlob = new Blob([buf], { type: "application/zip" });
            var blobUrl = URL.createObjectURL(singleBlob);
            cachedBlobs[mode] = blobUrl;
            var mb = (singleBlob.size / 1048576).toFixed(2);
            setProgress(100, label + " Ready! (" + mb + " MB)", fname);
            triggerSave(blobUrl, fname);
            return;
          }

          if (typeof JSZip === "undefined") throw new Error("JSZip library failed to load");
          var buf1 = await fetchWithProgress(part1Url, "Part 1 (App Source & MCQ)", 0, 35);
          var buf2 = await fetchWithProgress(part2Url, "Part 2 (ArcFace-512 & ONNX WASM)", 35, 35);

          setProgress(72, "Combining both parts into 1 ZIP...", "Reading files...");
          var z1 = await JSZip.loadAsync(buf1);
          var z2 = await JSZip.loadAsync(buf2);
          var outZip = new JSZip();

          var copyEntries = async function (srcZip) {
            var names = Object.keys(srcZip.files);
            for (var i = 0; i < names.length; i++) {
              var name = names[i];
              var entry = srcZip.files[name];
              if (!entry || entry.dir) continue;
              var data = await entry.async("uint8array");
              outZip.file(name, data);
            }
          };

          await copyEntries(z1);
          await copyEntries(z2);

          setProgress(78, "Packing complete ZIP...", "Compressing files...");
          var finalBlob = await outZip.generateAsync(
            { type: "blob", compression: "DEFLATE", compressionOptions: { level: 4 } },
            function (meta) {
              setProgress(78 + (meta.percent || 0) * 0.22, "Packing complete ZIP...", Math.round(meta.percent || 0) + "%");
            }
          );

          var fullUrl = URL.createObjectURL(finalBlob);
          cachedBlobs[mode] = fullUrl;
          var totalMb = (finalBlob.size / 1048576).toFixed(1);
          setProgress(100, "Complete ZIP Ready! (" + totalMb + " MB)", fname);
          btnEl.textContent = "Save Complete ZIP (" + totalMb + " MB)";
          triggerSave(fullUrl, fname);
        } catch (err) {
          errEl.textContent = (err && err.message) ? err.message : "Download failed. Dubara tap karein ya Android Fix / Lite button try karein.";
          errEl.style.display = "block";
          setProgress(0, "Error", "Retry ya niche Lite / Android Fix button try karein");
        } finally {
          setBusy(false);
          running = false;
        }
      }

      btnEl.addEventListener("click", function () { void runDownload("full"); });
      liteBtn.addEventListener("click", function () { void runDownload("lite"); });
      androidBtn.addEventListener("click", function () { void runDownload("android"); });
      window.addEventListener("load", function () { setTimeout(function () { void runDownload(defaultMode); }, 200); });
    })();
  </script>
</body>
</html>`;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(html);
  });

  app.post("/api/export-source-zip-link", async (req, res) => {
    if (isProduction) {
      return res.status(403).json({ ok: false, error: "Source export is disabled in production" });
    }
    const caller = await authenticateRequest(req);
    if (!caller || caller.isAnonymous || !caller.isSuperAdmin) {
      return res.status(403).json({ ok: false, error: "Only SuperAdmin can generate source ZIP link" });
    }
    const now = Date.now();
    for (const [k, exp] of devSourceZipTokens.entries()) {
      if (exp < now) devSourceZipTokens.delete(k);
    }
    const dlToken = crypto.randomBytes(24).toString("hex");
    devSourceZipTokens.set(dlToken, now + 15 * 60 * 1000);
    const origin = getServerRequestOrigin(req);
    return res.status(200).json({
      ok: true,
      expiresInMinutes: 15,
      mergedUrl: `${origin}/api/download-merged-zip?dlToken=${encodeURIComponent(dlToken)}`,
      fullUrl: `${origin}/api/download-merged-zip?dlToken=${encodeURIComponent(dlToken)}`,
      liteUrl: `${origin}/api/download-merged-zip?dlToken=${encodeURIComponent(dlToken)}&mode=lite`,
      androidUrl: `${origin}/api/download-merged-zip?dlToken=${encodeURIComponent(dlToken)}&mode=android`,
      botZipUrl: `${origin}/api/download-whatsapp-bot-zip`,
      workflowFileUrl: `${origin}/api/school-apk/workflow-file?dlToken=${encodeURIComponent(dlToken)}`,
    });
  });

  app.get("/api/export-source-zip", async (req, res) => {
    if (isProduction) {
      return res.status(403).json({ error: "Source export is disabled in production" });
    }
    const authCheck = await isAuthorizedDevZipRequest(req);
    if (!authCheck.ok) {
      return res.status(403).json({ error: "Source export is restricted to SuperAdmin in dev" });
    }
    try {
      const onlyAndroid = req.query?.onlyAndroid === "1";
      const onlyModels = !onlyAndroid && req.query?.onlyModels === "1";
      const liteMode = !onlyAndroid && !onlyModels && req.query?.lite === "1";
      const includeModels = onlyModels || (!onlyAndroid && !liteMode && req.query?.includeModels !== "0");
      const includeWasm = onlyModels || (!onlyAndroid && !liteMode && req.query?.includeWasm !== "0");
      const includeAssets = !onlyAndroid && !onlyModels && req.query?.includeAssets === "1";
      const zip = new JSZip();

      const excludedDirs = new Set([
        "node_modules",
        ".git",
        ".aistudio",
        "dist",
        ".vite",
        ".gradle",
      ]);
      const excludedRelPaths = new Set([
        "android/build",
        "android/app/build",
        "android/.gradle",
      ]);
      const referencedAiStudioAssets = new Set([
        "public/assets/aistudio/IMG-20261115-WA0004_d6deea08.jpg",
      ]);
      const excludedFiles = new Set([
        ".vapid-keys.json",
        ".push-subscriptions.json",
      ]);
      const isSensitiveOrArchive = (name: string) =>
        (name.startsWith(".env") && name !== ".env.example") ||
        excludedFiles.has(name) ||
        name.endsWith(".log") ||
        name.endsWith(".zip") ||
        name.endsWith(".pem") ||
        name.endsWith(".key");

      const rootBoundary = ROOT_DIR.endsWith(path.sep) ? ROOT_DIR : `${ROOT_DIR}${path.sep}`;

      const walkDir = (dir: string, relBase = "") => {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isSymbolicLink()) continue;
          const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
          const fullPath = path.resolve(dir, entry.name);
          if (!fullPath.startsWith(rootBoundary)) continue;

          if (entry.isDirectory()) {
            if (excludedDirs.has(entry.name) || excludedRelPaths.has(relPath)) continue;
            if (onlyAndroid) {
              const isAndroidBranch =
                relPath === "android" ||
                relPath.startsWith("android/") ||
                relPath === ".github" ||
                relPath.startsWith(".github/") ||
                relPath === "github-workflow" ||
                relPath.startsWith("github-workflow/");
              if (!isAndroidBranch) continue;
            } else if (onlyModels) {
              const isModelBranch =
                relPath === "public" ||
                relPath === "public/models" ||
                relPath.startsWith("public/models/") ||
                relPath === "public/onnx-wasm" ||
                relPath.startsWith("public/onnx-wasm/");
              if (!isModelBranch) continue;
            } else {
              if (!includeModels && relPath === "public/models") continue;
              if (!includeWasm && relPath === "public/onnx-wasm") continue;
            }
            walkDir(fullPath, relPath);
          } else if (entry.isFile()) {
            if (isSensitiveOrArchive(entry.name)) continue;
            if (onlyAndroid) {
              if (
                !relPath.startsWith("android/") &&
                !relPath.startsWith(".github/workflows/") &&
                !relPath.startsWith("github-workflow/")
              ) {
                continue;
              }
            } else if (onlyModels) {
              if (
                !relPath.startsWith("public/models/") &&
                !relPath.startsWith("public/onnx-wasm/")
              ) {
                continue;
              }
            } else if (
              !includeAssets &&
              relPath.startsWith("public/assets/aistudio/") &&
              !referencedAiStudioAssets.has(relPath)
            ) {
              continue;
            }
            zip.file(relPath, fs.readFileSync(fullPath));
          }
        }
      };

      walkDir(ROOT_DIR);

      if (!onlyModels) {
        const workflowYaml = getLatestApkWorkflowYaml();
        if (!zip.file(".github/workflows/build-android-apk.yml")) {
          zip.file(".github/workflows/build-android-apk.yml", workflowYaml);
        }
        // Non-hidden fallback copy so Android/Windows/Mac extractors & GitHub web uploads never miss the workflow
        zip.file("github-workflow/build-android-apk.yml", workflowYaml);
        zip.file(
          "github-workflow/README.txt",
          "Agar aapke phone/PC file manager ne '.github' folder hide kar diya ho, to GitHub par '.github/workflows/build-android-apk.yml' path par yahi build-android-apk.yml upload karein, ya SuperAdmin panel me 'Push Workflow to GitHub' button dabayein.\n"
        );
      }

      const dateTag = new Date().toISOString().slice(0, 10);
      const zipName = onlyAndroid
        ? `school-plus-android-fix-${dateTag}.zip`
        : onlyModels
        ? `school-plus-models-${dateTag}.zip`
        : includeModels && includeWasm
        ? `school-plus-full-${dateTag}.zip`
        : `school-plus-source-${dateTag}.zip`;

      const zipBuffer = await zip.generateAsync({
        type: "nodebuffer",
        compression: "DEFLATE",
        compressionOptions: { level: 6 },
      });

      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Length", String(zipBuffer.length));
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${zipName}"`
      );
      return res.status(200).send(zipBuffer);
    } catch (err: any) {
      console.error("[Server] Source ZIP export failed:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: err?.message || "Failed to generate source ZIP" });
      }
    }
  });

  // Periodic background scheduler (checks every 15 minutes for new month's pending fee alerts)
  setInterval(() => {
    void runMonthlyAutoFeeNotifier();
  }, 15 * 60 * 1000);

  // Serve ONNX WebAssembly & JS runtime files directly from node_modules with proper MIME headers
  // This bypasses Vite's /public directory dynamic import restriction entirely
  const setWasmHeaders = (res: express.Response, filePath: string) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "public, max-age=604800");
    if (filePath.endsWith(".wasm")) {
      res.setHeader("Content-Type", "application/wasm");
    } else if (filePath.endsWith(".mjs") || filePath.endsWith(".js")) {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    }
  };
  app.use(
    "/onnx-wasm",
    express.static(path.join(ROOT_DIR, "node_modules/onnxruntime-web/dist"), {
      setHeaders: setWasmHeaders,
    })
  );
  app.use(
    "/onnx-wasm",
    express.static(path.join(ROOT_DIR, "public/onnx-wasm"), {
      setHeaders: setWasmHeaders,
    })
  );
  app.use("/onnx-wasm", (_req, res) => res.status(404).type("text/plain").send("Not found"));

  // Serve AI face models (/models/arcface/*.onnx, /models/face-api/*) explicitly with binary MIME types
  // so Vite/proxies/SPA fallback NEVER return empty Content-Type or 200 text/html for ONNX/weights files
  const setModelHeaders = (res: express.Response, filePath: string) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "public, max-age=86400");
    if (filePath.endsWith(".json")) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
    } else {
      res.setHeader("Content-Type", "application/octet-stream");
    }
  };
  app.use(
    "/models",
    express.static(path.join(ROOT_DIR, "public/models"), {
      setHeaders: setModelHeaders,
    })
  );
  app.use(
    "/models",
    express.static(path.join(ROOT_DIR, "dist/models"), {
      setHeaders: setModelHeaders,
    })
  );
  app.use("/models", (_req, res) => res.status(404).type("text/plain").send("Model not found"));

  // Dynamic multi-school PWA manifest & asset proxy (matches Vercel api/push-router.ts)
  const getServerRequestOrigin = (req: express.Request): string => {
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "http").split(",")[0].trim() || "http";
    const host = String(req.headers["x-forwarded-host"] || req.get("host") || `localhost:${PORT}`).split(",")[0].trim();
    return `${proto}://${host}`;
  };

  app.get(["/api/manifest", "/manifest.webmanifest"], async (req, res) => {
    try {
      const origin = getServerRequestOrigin(req);
      const schoolQuery = String(req.query?.school || req.query?.schoolId || req.query?.s || "").trim();
      const branding = await resolveSchoolBranding({ origin, pathname: "/", schoolQuery });
      const manifest = buildSchoolWebManifest(branding);
      res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      return res.status(200).send(JSON.stringify(manifest, null, 2));
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to generate manifest" });
    }
  });

  app.get("/api/school-asset", async (req, res) => {
    try {
      const origin = getServerRequestOrigin(req);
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
        isServerless: false,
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
    } catch (err: any) {
      return res.redirect(302, "/icons/icon-512.png?v=4");
    }
  });

  app.get("/api/school-apk-info", async (req, res) => {
    try {
      const origin = getServerRequestOrigin(req);
      const schoolQuery = String(req.query?.school || req.query?.schoolId || req.query?.s || "").trim();
      const { info } = await resolveSchoolApkInfo({ schoolQuery, origin });
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json({ ok: true, ...info });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to load school APK metadata" });
    }
  });

  app.get("/api/school-apk", async (req, res) => {
    try {
      const origin = getServerRequestOrigin(req);
      const schoolQuery = String(req.query?.school || req.query?.schoolId || req.query?.s || "").trim();
      return await handleSchoolApkDownload({
        req,
        res,
        schoolQuery,
        origin,
        isHead: false,
        isServerless: false,
      });
    } catch (err: any) {
      if (!res.headersSent) {
        return res.status(500).json({ ok: false, error: err?.message || "APK download error" });
      }
    }
  });

  app.head("/api/school-apk", async (req, res) => {
    try {
      const origin = getServerRequestOrigin(req);
      const schoolQuery = String(req.query?.school || req.query?.schoolId || req.query?.s || "").trim();
      return await handleSchoolApkDownload({
        req,
        res,
        schoolQuery,
        origin,
        isHead: true,
        isServerless: false,
      });
    } catch {
      if (!res.headersSent) return res.status(500).end();
    }
  });

  app.get("/api/school-smtp-config", async (req, res) => {
    try {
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to load Gmail SMTP config" });
    }
  });

  app.post("/api/school-smtp-config", async (req, res) => {
    try {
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to save Gmail SMTP config" });
    }
  });

  app.post("/api/school-smtp-config/test", async (req, res) => {
    try {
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "SMTP test failed" });
    }
  });

  app.get("/api/school-apk/builder-status", async (req, res) => {
    try {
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to inspect APK builder" });
    }
  });

  app.post("/api/school-apk/builder-config", async (req, res) => {
    try {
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to save GitHub APK Builder config" });
    }
  });

  app.get("/api/school-apk/workflow-file", async (req, res) => {
    try {
      const hasDevToken = !isProduction && (await isAuthorizedDevZipRequest(req)).ok;
      if (!hasDevToken) {
        const caller = await authenticateRequest(req);
        if (!caller || caller.isAnonymous || !caller.isSuperAdmin) {
          return res.status(403).json({ ok: false, error: "Only Super Admin can access workflow YAML" });
        }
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to read workflow YAML" });
    }
  });

  app.post("/api/school-apk/sync-workflow", async (req, res) => {
    try {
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to push workflow to GitHub" });
    }
  });

  app.post("/api/school-apk/trigger-build", async (req, res) => {
    try {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "School Admin authentication required" });
      }
      const schoolId = String(req.body?.schoolId || "").trim();
      if (!(await isAuthorizedSchoolAdmin(caller, schoolId))) {
        return res.status(403).json({ ok: false, error: "Only authorized School Admin or Super Admin can build APK" });
      }
      const origin = getServerRequestOrigin(req);
      const result = await triggerSchoolApkBuild({
        ...(req.body || {}),
        schoolId,
        origin,
        isSuperAdminCaller: caller.isSuperAdmin,
      });
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to trigger APK build" });
    }
  });

  app.post("/api/school-apk/developer-name", async (req, res) => {
    try {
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to update developer name" });
    }
  });

  app.post("/api/school-apk/sync-status", async (req, res) => {
    try {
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to sync APK build status" });
    }
  });

  app.post("/api/school-apk/build-webhook", async (req, res) => {
    try {
      const result = await handleApkBuildWebhook(req);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "APK webhook error" });
    }
  });

  app.post("/api/super-admin/update-school-email", async (req, res) => {
    try {
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({ ok: false, error: "Super Admin authentication required" });
      }
      const result = await updateSchoolEmailServer(caller, req.body || {});
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to update school email" });
    }
  });

  app.post("/api/qr/verify-id", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const result = await verifyStudentIdServer(req.body || {});
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, verified: false, error: err?.message || "QR verification error" });
    }
  });

  app.post("/api/qr/login-validate", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const result = await validateLoginQrServer(req.body || {});
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, valid: false, error: err?.message || "QR login validation error" });
    }
  });

  app.post("/api/qr/verify-second-factor", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const clientIp = String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
      const result = await verifyStudentSecondFactorServer(req.body || {}, clientIp);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, verified: false, error: err?.message || "Second-factor check error" });
    }
  });

  app.get("/api/auth/email-otp-status", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const origin = getServerRequestOrigin(req);
      const schoolQuery = String(req.query?.schoolId || req.query?.school || "").trim();
      const status = await getEmailOtpStatus({ schoolQuery, origin });
      return res.status(200).json(status);
    } catch (err: any) {
      return res.status(500).json({ ok: false, configured: false, error: err?.message || "Status error" });
    }
  });

  app.post("/api/auth/send-email-otp", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const origin = getServerRequestOrigin(req);
      const result = await sendEmailOtpHandler(req.body || {}, origin);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Email OTP dispatch error" });
    }
  });

  app.post("/api/auth/verify-email-otp", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const result = await verifyEmailOtpHandler(req.body || {});
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, verified: false, error: err?.message || "Email OTP verification error" });
    }
  });

  app.post("/api/auth/check-recovery-account", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const result = await checkRecoveryAccountHandler(req.body || {});
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, exists: false, error: err?.message || "Account check error" });
    }
  });

  app.post("/api/auth/complete-password-reset", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const result = await completePasswordResetHandler(req.body || {});
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Password reset error" });
    }
  });

  app.post("/api/auth/legacy-email-login", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const clientIp = String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
      const result = await legacyEmailLoginHandler(req.body || {}, clientIp);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Login error" });
    }
  });

  app.post("/api/auth/upload-session", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const clientIp = String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
      const result = await issueUploadSessionHandler(req.body || {}, clientIp);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Upload session error" });
    }
  });

  app.get("/api/image-proxy", async (req, res) => {
    try {
      const rawUrl = String(req.query?.url || "");
      const img = await fetchSafeRemoteImage(rawUrl);
      if (!img.buffer || img.status !== 200) {
        return res.status(img.status || 400).json({ error: img.error || "Image proxy error" });
      }
      res.setHeader("Content-Type", img.contentType || "image/png");
      res.setHeader("Cache-Control", "public, max-age=3600");
      return res.status(200).send(img.buffer);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Image proxy error" });
    }
  });

  app.post("/api/device-session/bind", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const result = await bindDeviceSessionHandler(req.body || {}, caller);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Device bind failed" });
    }
  });

  app.post("/api/device-session/restore", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const clientIp = String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
      const result = await restoreDeviceSessionHandler(req.body || {}, clientIp);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Device restore failed" });
    }
  });

  app.post("/api/device-session/revoke", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const result = await revokeDeviceSessionHandler(req.body || {}, caller);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Device revoke failed" });
    }
  });

  app.post("/api/device-alerts/report", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const result = await reportDeviceAlertsHandler(req.body || {}, caller);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Alert report failed" });
    }
  });

  app.get("/api/device-alerts", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const schoolId = String(req.query?.schoolId || req.query?.school || "").trim();
      const result = await listSchoolDeviceAlertsHandler(schoolId, caller);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to load alerts" });
    }
  });

  app.post("/api/device-alerts/clear", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const schoolId = String(req.body?.schoolId || req.query?.schoolId || "").trim();
      const result = await clearSchoolDeviceAlertsHandler(schoolId, caller);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to clear alerts" });
    }
  });

  app.post("/api/school/kv-sync", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const result = await handleSchoolKvSync(req.body || {}, caller);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "School sync failed" });
    }
  });

  app.post("/api/school/kv-query", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      const result = await handleSchoolKvQuery(req.body || {}, caller);
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "School query failed" });
    }
  });

  app.get("/api/school-crypto/key", async (req, res) => {
    try {
      return await handleGetSchoolCryptoKey(req, res);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Key derivation failed" });
    }
  });

  app.post("/api/school-crypto/key", async (req, res) => {
    try {
      return await handleGetSchoolCryptoKey(req, res);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Key derivation failed" });
    }
  });

  app.post("/api/nsta-agent/analyze-recording", async (req, res) => {
    return await handleAnalyzeNstaAgentRecording(req, res);
  });

  // NSTA AI (Groq + Zero-API Hybrid) & SuperAdmin Groq Key Pool
  app.post("/api/nsta-ai/chat", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      return await handleNstaAiChat(req, res);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "NSTA AI chat failed" });
    }
  });

  app.post("/api/nsta-ai/transcribe", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      return await handleNstaAiTranscribe(req, res);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "NSTA AI transcribe failed" });
    }
  });

  app.post("/api/admin-ai/fee-register-scan", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      return await handleAdminFeeRegisterScan(req, res);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Fee register scan failed" });
    }
  });

  app.post("/api/admin-ai/face-verify", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      return await handleAdminFaceVerify(req, res);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Face AI verify failed" });
    }
  });

  app.get("/api/nsta-ai/keys", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous || !caller.isSuperAdmin) {
        return res.status(403).json({ ok: false, error: "Super Admin access required" });
      }
      const statuses = await getGroqKeysStatus(true);
      return res.status(200).json({ ok: true, totalKeys: statuses.length, keys: statuses });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to load Groq keys" });
    }
  });

  app.post("/api/nsta-ai/keys", async (req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const caller = await authenticateRequest(req);
      if (!caller || caller.isAnonymous || !caller.isSuperAdmin) {
        return res.status(403).json({ ok: false, error: "Super Admin access required" });
      }
      const body = req.body || {};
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
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to save Groq keys" });
    }
  });

  const buildGatePassPushBridge = (): GatePassPushBridge => ({
    dispatchFcmToUsers: async (recipientIds, broadcast, payload, filter) =>
      dispatchFcmToUsers(recipientIds, broadcast, payload, filter),
    dispatchWebPush: async (record, payload) => dispatchWebPush(record, payload),
    getAllWebpushSubs: async () => {
      await ensureRemotePushSubsSynced().catch(() => {});
      return Object.fromEntries(subscriptionsMap.entries());
    },
    getOrigin: (rq: any) => {
      const proto = String(rq?.headers?.["x-forwarded-proto"] || rq?.protocol || "http").split(",")[0].trim() || "http";
      const host = String(rq?.headers?.["x-forwarded-host"] || rq?.headers?.host || `localhost:${PORT}`).split(",")[0].trim();
      return `${proto}://${host}`;
    },
  });

  app.get("/api/gate-pass/school-info", async (req, res) => {
    try {
      return await handleGatePassSchoolInfo(req, res);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to load school info" });
    }
  });

  app.get("/api/gate-pass/photo", async (req, res) => {
    try {
      return await handleGatePassPhoto(req, res);
    } catch {
      return res.status(500).send("Photo load error");
    }
  });

  app.post("/api/gate-pass/request", async (req, res) => {
    try {
      return await handleGatePassRequest(req, res, buildGatePassPushBridge());
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Gate pass request failed" });
    }
  });

  app.post("/api/gate-pass/escalate", async (req, res) => {
    try {
      return await handleGatePassEscalate(req, res, buildGatePassPushBridge());
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Gate pass escalation failed" });
    }
  });

  app.get("/api/gate-pass/status", async (req, res) => {
    try {
      return await handleGatePassStatus(req, res);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Status lookup failed" });
    }
  });

  app.post("/api/gate-pass/respond", async (req, res) => {
    try {
      return await handleGatePassRespond(req, res, buildGatePassPushBridge());
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Gate pass response failed" });
    }
  });

  const isSpaHtmlNavigationRequest = (req: express.Request): boolean => {
    if (req.method !== "GET") return false;
    const p = req.path || "/";
    if (
      p.startsWith("/api/") ||
      p.startsWith("/src/") ||
      p.startsWith("/@") ||
      p.startsWith("/node_modules/") ||
      p.startsWith("/assets/") ||
      p.startsWith("/icons/") ||
      p.startsWith("/branding/") ||
      p.startsWith("/onnx-wasm/") ||
      p.startsWith("/models/") ||
      p.startsWith("/.well-known/") ||
      p.includes(".")
    ) {
      return false;
    }
    return true;
  };

  if (!isProduction) {
    const vitePromise = import("vite").then(({ createServer: createViteServer }) =>
      createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: "spa",
      })
    );

    const devIndexPath = path.join(ROOT_DIR, "index.html");
    let cachedDevTemplate = "";
    let cachedDevMtime = 0;
    const readDevTemplate = () => {
      try {
        const st = fs.statSync(devIndexPath);
        if (!cachedDevTemplate || st.mtimeMs !== cachedDevMtime) {
          cachedDevTemplate = fs.readFileSync(devIndexPath, "utf-8");
          cachedDevMtime = st.mtimeMs;
        }
      } catch {
        cachedDevTemplate = fs.readFileSync(devIndexPath, "utf-8");
      }
      return cachedDevTemplate;
    };

    // Inject dynamic school OG/title/manifest/splash before Vite serves raw index.html
    app.use(async (req, res, next) => {
      if (!isSpaHtmlNavigationRequest(req)) return next();
      try {
        const vite = await vitePromise;
        const origin = getServerRequestOrigin(req);
        const schoolQuery = String(req.query?.school || req.query?.schoolId || req.query?.s || "").trim();
        const template = readDevTemplate();
        const [transformed, branding] = await Promise.all([
          vite.transformIndexHtml(req.originalUrl, template),
          resolveSchoolBranding({ origin, pathname: req.path, schoolQuery }),
        ]);
        const brandedHtml = injectSchoolBrandingIntoHtml(transformed, branding);
        res.status(200).set({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }).end(brandedHtml);
      } catch (e: any) {
        try {
          const vite = await vitePromise;
          if (vite?.ssrFixStacktrace) vite.ssrFixStacktrace(e);
        } catch {}
        next(e);
      }
    });

    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (e) {
        next(e);
      }
    });

    // Dev SPA fallback so any route or query loads index.html seamlessly
    app.use(async (req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api/") || req.path.includes(".")) {
        return next();
      }
      try {
        const vite = await vitePromise;
        const origin = getServerRequestOrigin(req);
        const schoolQuery = String(req.query?.school || req.query?.schoolId || req.query?.s || "").trim();
        const template = readDevTemplate();
        const [transformed, branding] = await Promise.all([
          vite.transformIndexHtml(req.originalUrl, template),
          resolveSchoolBranding({ origin, pathname: req.path, schoolQuery }),
        ]);
        const brandedHtml = injectSchoolBrandingIntoHtml(transformed, branding);
        res.status(200).set({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }).end(brandedHtml);
      } catch (e: any) {
        try {
          const vite = await vitePromise;
          if (vite?.ssrFixStacktrace) vite.ssrFixStacktrace(e);
        } catch {}
        next(e);
      }
    });
  } else {
    const distPath = path.join(ROOT_DIR, "dist");
    const prodIndexPath = path.join(distPath, "index.html");
    let cachedProdTemplate = "";
    try {
      if (fs.existsSync(prodIndexPath)) {
        cachedProdTemplate = fs.readFileSync(prodIndexPath, "utf-8");
      }
    } catch {}

    app.use(express.static(distPath, { index: false }));
    app.use(async (req, res, next) => {
      if (!isSpaHtmlNavigationRequest(req)) {
        return next();
      }
      try {
        const origin = getServerRequestOrigin(req);
        const schoolQuery = String(req.query?.school || req.query?.schoolId || req.query?.s || "").trim();
        if (!cachedProdTemplate) {
          cachedProdTemplate = fs.readFileSync(prodIndexPath, "utf-8");
        }
        const branding = await resolveSchoolBranding({ origin, pathname: req.path, schoolQuery });
        const brandedHtml = injectSchoolBrandingIntoHtml(cachedProdTemplate, branding);
        res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).end(brandedHtml);
      } catch {
        res.sendFile(prodIndexPath);
      }
    });
  }

  // Global Express error handler so middleware errors never terminate the process
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const isTooLarge = err?.type === "entity.too.large" || err?.status === 413 || err?.statusCode === 413;
    const status = isTooLarge ? 413 : Number(err?.status || err?.statusCode) || 500;
    const msg = isTooLarge
      ? "Request payload too large (max 25MB)."
      : (err?.message || "Internal Server Error");
    if (status >= 500) {
      console.error("[Server] Express middleware error:", msg);
    } else {
      console.warn(`[Server] Client request rejected (${status}):`, msg);
    }
    if (!res.headersSent) {
      res.status(status).json({ ok: false, error: msg });
    }
  });

  let retryTimer: NodeJS.Timeout | null = null;
  const httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Server] Running on http://0.0.0.0:${PORT} (${isProduction ? "production" : "development"})`);
    // Hydrate remote RTDB push state asynchronously so server startup & pre-warming are never blocked
    void hydrateRemotePushEngine();
  });

  httpServer.on("error", (err: any) => {
    if (err?.code === "EADDRINUSE") {
      console.warn(`[Server] Port ${PORT} temporarily busy, will retry listening in 1s...`);
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = setTimeout(() => {
        try {
          httpServer.close();
        } catch {}
        try {
          httpServer.listen(PORT, "0.0.0.0");
        } catch (retryErr) {
          console.warn("[Server] Port retry deferred:", retryErr);
        }
      }, 1000);
      return;
    }
    console.error("[Server] HTTP server error:", err?.message || err);
  });

  httpServer.on("clientError", (err: any, socket) => {
    if (err?.code === "ECONNRESET" || !socket.writable) return;
    socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
  });

  const handleTermination = () => {
    try {
      if (retryTimer) clearTimeout(retryTimer);
      httpServer.close(() => {
        process.exit(0);
      });
    } catch {
      process.exit(0);
    }
  };
  process.on("SIGTERM", handleTermination);
  process.on("SIGINT", handleTermination);
}

startServer().catch((err) => {
  console.error("[Server] Fatal startup error:", err?.message || err);
});
