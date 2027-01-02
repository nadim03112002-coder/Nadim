import { Readable } from "stream";
import {
  resolveSchoolBranding,
  type PublicSchoolMeta,
} from "./_schoolBranding.js";
import {
  extractTelegramParamsFromUrl,
  fetchTelegramFileBuffer,
  resolveTelegramBotToken,
  resolveTelegramFilePath,
  isSafeTelegramFilePath,
} from "./_telegramProxy.js";
import { getKvDocFromSupabase, readMediaVaultSlice } from "./_supabaseServer.js";

const RTDB_BASE_URL =
  process.env.FIREBASE_DATABASE_URL ||
  "https://nst2512-6a2e4-default-rtdb.asia-southeast1.firebasedatabase.app";
const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.VITE_FIREBASE_PROJECT_ID ||
  "nst2512-6a2e4";

// Legacy PWABuilder TWA APK (`app.vercel.sms2027.twa`, Notifications-only) — NEVER serve as a native Android APK
export const LEGACY_TWA_APK_URL =
  "https://www.mediafire.com/file/izwctjhm11r4pcd/DOC-20261109-WA0000.apk/file";

export function isLegacyTwaApkUrl(url?: string | null): boolean {
  const clean = String(url || "").trim().toLowerCase();
  if (!clean) return false;
  return clean.includes("izwctjhm11r4pcd") || clean.includes("doc-20261109-wa0000.apk");
}

export type ApkSourceType =
  | "telegram"
  | "vault"
  | "mediafire"
  | "gdrive"
  | "direct_apk"
  | "store_link"
  | "external_link"
  | "none";

export interface SchoolApkInfo {
  available: boolean;
  schoolId: string;
  schoolCode: string;
  schoolName: string;
  fileName: string;
  versionCode: number;
  versionName: string;
  updateNotes: string;
  sourceType: ApkSourceType;
  isStoreLink: boolean;
  hasCustomSchoolApk: boolean;
  isLegacyTwaConfigured: boolean;
  sourceFromWhatsAppBot: boolean;
  botAppUrl?: string;
  downloadPath: string;
  downloadUrl: string;
  externalUrl?: string;
}

const MEDIAFIRE_DIRECT_CACHE = new Map<string, { url: string; expiresAt: number }>();
const MEDIAFIRE_CACHE_TTL_MS = 10 * 60 * 1000;

function sanitizeApkFilename(rawName?: string, rawCode?: string): string {
  const baseName = String(rawName || rawCode || "School-App")
    .trim()
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 44);
  const safeBase = baseName || "School";
  if (safeBase.toLowerCase().endsWith("-app") || safeBase.toLowerCase().endsWith("-apk")) {
    return `${safeBase}.apk`;
  }
  return `${safeBase}-Official-App.apk`;
}

function classifyApkSource(rawUrl: string): ApkSourceType {
  const u = rawUrl.trim().toLowerCase();
  if (!u) return "none";
  if (u.includes("play.google.com/store") || u.includes("apps.apple.com")) {
    return "store_link";
  }
  if (u.includes("/api/telegram/file") && u.includes("mediaid=")) {
    return "vault";
  }
  if (u.includes("/api/telegram/file")) {
    return "telegram";
  }
  if (u.includes("mediafire.com/")) {
    return "mediafire";
  }
  if (u.includes("drive.google.com/") || u.includes("docs.google.com/")) {
    return "gdrive";
  }
  if (/\.apk(?:[?#]|$)/i.test(u) || /github\.com\/[^/]+\/[^/]+\/releases\/download\//i.test(u)) {
    return "direct_apk";
  }
  return "external_link";
}

function buildGoogleDriveDirectUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    const idFromQuery = u.searchParams.get("id");
    const matchPath = u.pathname.match(/\/d\/([A-Za-z0-9_-]{10,})/);
    const fileId = idFromQuery || matchPath?.[1];
    if (!fileId) return null;
    return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t`;
  } catch {
    return null;
  }
}

async function resolveMediaFireDirectUrl(pageUrl: string): Promise<string | null> {
  const clean = pageUrl.trim();
  const cached = MEDIAFIRE_DIRECT_CACHE.get(clean);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.url;
  }
  if (/^https:\/\/download[0-9]*\.mediafire\.com\//i.test(clean)) {
    return clean;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(clean, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const html = await res.text();
    const btnMatch1 = html.match(/id=["']downloadButton["'][^>]*href=["'](https:\/\/download[0-9]*\.mediafire\.com\/[^"']+)["']/i);
    const btnMatch2 = html.match(/href=["'](https:\/\/download[0-9]*\.mediafire\.com\/[^"']+)["'][^>]*id=["']downloadButton["']/i);
    const ariaMatch = html.match(
      /aria-label=["']Download file["'][^>]*href=["'](https:\/\/download[0-9]*\.mediafire\.com\/[^"']+)["']/i
    );
    const fallbackMatch = html.match(/https:\/\/download[0-9]*\.mediafire\.com\/[^"'\s<>]+\.apk/i);
    const genericDownloadMatch = html.match(/https:\/\/download[0-9]*\.mediafire\.com\/[^"'\s<>]+/i);
    const resolved =
      btnMatch1?.[1] ||
      btnMatch2?.[1] ||
      ariaMatch?.[1] ||
      fallbackMatch?.[0] ||
      genericDownloadMatch?.[0] ||
      null;
    if (resolved) {
      MEDIAFIRE_DIRECT_CACHE.set(clean, {
        url: resolved,
        expiresAt: Date.now() + MEDIAFIRE_CACHE_TTL_MS,
      });
    }
    return resolved;
  } catch {
    return null;
  }
}

async function fetchLiveSchoolApkOverride(schoolId: string): Promise<Partial<PublicSchoolMeta> | null> {
  if (!schoolId) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`${RTDB_BASE_URL}/schools_profiles/${encodeURIComponent(schoolId)}.json`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || typeof data !== "object") return null;
    return data as Partial<PublicSchoolMeta>;
  } catch {
    return null;
  }
}

async function fetchWhatsAppBotAppDownloadUrl(schoolId: string): Promise<string> {
  if (!schoolId) return "";
  const cleanCandidate = (raw: unknown): string => {
    const val = String(raw || "").trim();
    if (!val || isLegacyTwaApkUrl(val)) return "";
    if (!/^https?:\/\//i.test(val) && !val.startsWith("/")) return "";
    return val;
  };

  // 1. Primary: Supabase kv_documents -> schools/{schoolId}/whatsapp_bot_config/main
  try {
    const sbCfg = await getKvDocFromSupabase<{
      appDownloadUrl?: string;
      appDownloadUrlUpdatedAt?: string;
    }>(`schools/${schoolId}/whatsapp_bot_config/main`, 2500);
    const sbUrl = cleanCandidate(sbCfg?.appDownloadUrl);
    if (sbUrl) return sbUrl;
    if (sbCfg && sbCfg.appDownloadUrlUpdatedAt && !String(sbCfg.appDownloadUrl || "").trim()) {
      return "";
    }
  } catch {}

  // 2. RTDB live mirror -> schools_profiles/{schoolId}/botAppDownloadUrl
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2200);
    const res = await fetch(
      `${RTDB_BASE_URL}/schools_profiles/${encodeURIComponent(schoolId)}/botAppDownloadUrl.json`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (res.ok) {
      const val = await res.json();
      const rtdbUrl = cleanCandidate(typeof val === "string" ? val : val?.url);
      if (rtdbUrl) return rtdbUrl;
    }
  } catch {}

  // 3. Firestore REST fallback -> schools/{schoolId}/whatsapp_bot_config/main
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/schools/${encodeURIComponent(schoolId)}/whatsapp_bot_config/main`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (res.ok) {
      const docJson = await res.json();
      const fsUrl = cleanCandidate(docJson?.fields?.appDownloadUrl?.stringValue);
      if (fsUrl) return fsUrl;
    }
  } catch {}

  return "";
}

export async function resolveSchoolApkInfo(opts: {
  schoolQuery?: string;
  origin?: string;
}): Promise<{ info: SchoolApkInfo; sourceUrl: string }> {
  const origin = String(opts.origin || "").replace(/\/+$/, "");
  const branding = await resolveSchoolBranding({
    origin: origin || "https://lmps27.vercel.app",
    pathname: "/",
    schoolQuery: opts.schoolQuery,
  });

  const school = branding.school;
  const [rtdbOverride, botAppDownloadUrl] = await Promise.all([
    fetchLiveSchoolApkOverride(school.id),
    fetchWhatsAppBotAppDownloadUrl(school.id),
  ]);

  const mergedSchoolName = String(rtdbOverride?.name || school.name || "School").trim();
  const mergedSchoolCode = String(rtdbOverride?.code || school.code || "").trim();

  // Strictly source Website App Link from WhatsApp Bot (never legacy websiteConfig.customApkUrl / erpAppUrl / global APK)
  const chosenUrl = botAppDownloadUrl || "";
  const isLegacyTwaConfigured = false;
  const hasCustomSchoolApk = Boolean(chosenUrl);

  const customFileName = String(
    rtdbOverride?.websiteConfig?.customApkFileName || school.websiteConfig?.customApkFileName || ""
  ).trim();
  const fileName = customFileName && customFileName.toLowerCase().endsWith(".apk")
    ? sanitizeApkFilename(customFileName.replace(/\.apk$/i, ""), mergedSchoolCode)
    : sanitizeApkFilename(mergedSchoolName, mergedSchoolCode);

  const versionCode = Number(
    rtdbOverride?.latestApkVersionCode ?? school.latestApkVersionCode ?? 2
  ) || 2;
  const versionName = String(
    rtdbOverride?.latestApkVersionName || school.latestApkVersionName || "1.1.0"
  ).trim();
  const updateNotes = String(
    rtdbOverride?.apkUpdateNotes || school.apkUpdateNotes || ""
  ).trim();

  const sourceType = classifyApkSource(chosenUrl);
  const isDirectExternalWebLink = sourceType === "store_link" || sourceType === "external_link";
  const schoolKey = (opts.schoolQuery || "").trim() || mergedSchoolCode || school.id;
  const downloadPath = `/api/school-apk?school=${encodeURIComponent(schoolKey)}&download=1`;
  const downloadUrl = origin ? `${origin}${downloadPath}` : downloadPath;

  return {
    sourceUrl: chosenUrl,
    info: {
      available: Boolean(chosenUrl),
      schoolId: school.id,
      schoolCode: mergedSchoolCode,
      schoolName: mergedSchoolName,
      fileName,
      versionCode,
      versionName,
      updateNotes,
      sourceType,
      isStoreLink: isDirectExternalWebLink,
      hasCustomSchoolApk,
      isLegacyTwaConfigured,
      sourceFromWhatsAppBot: Boolean(chosenUrl),
      ...(chosenUrl ? { botAppUrl: chosenUrl } : {}),
      downloadPath,
      downloadUrl,
      ...(chosenUrl && /^https?:\/\//i.test(chosenUrl) ? { externalUrl: chosenUrl } : {}),
    },
  };
}

function looksLikeValidApkZipHeader(buf: Buffer): boolean {
  // Android APK files are ZIP archives starting with PK\x03\x04
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
}

export async function handleSchoolApkDownload(opts: {
  req: any;
  res: any;
  schoolQuery?: string;
  origin?: string;
  isHead?: boolean;
  isServerless?: boolean;
}): Promise<any> {
  const { req, res, isHead = false, isServerless = false } = opts;
  const { info, sourceUrl } = await resolveSchoolApkInfo({
    schoolQuery: opts.schoolQuery,
    origin: opts.origin,
  });

  if (!sourceUrl || !info.available) {
    return res.status(404).json({
      ok: false,
      error: "Is school ka asli Native Android .apk abhi upload nahi hua hai (PWA fallback band hai). School Admin Profile/CMS me built .apk upload karein.",
    });
  }

  // Play Store / external web links cannot be downloaded as an .apk archive
  if (info.sourceType === "store_link" || info.sourceType === "external_link") {
    return res.redirect(302, sourceUrl);
  }

  const sendApkHeaders = (contentLength?: number) => {
    res.setHeader("Content-Type", "application/vnd.android.package-archive");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${info.fileName}"; filename*=UTF-8''${encodeURIComponent(info.fileName)}`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=60, must-revalidate");
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition, Content-Length, Content-Type");
    if (typeof contentLength === "number" && contentLength > 0) {
      res.setHeader("Content-Length", String(contentLength));
    }
  };

  // 1. Supabase Media Vault (/api/telegram/file?mediaId=...)
  if (info.sourceType === "vault") {
    const parsed = extractTelegramParamsFromUrl(sourceUrl);
    const mediaId = parsed?.fileId ? undefined : new URL(sourceUrl, "https://local.invalid").searchParams.get("mediaId");
    if (!mediaId) {
      return res.status(400).json({ ok: false, error: "Invalid vault APK link" });
    }
    if (isServerless) {
      const slice = await readMediaVaultSlice({ mediaId, allowFullRead: false });
      if ("error" in slice) {
        return res.status(slice.status).json({ ok: false, error: slice.error });
      }
      if (!slice.isPartial) {
        if (slice.buffer.length >= 4 && !looksLikeValidApkZipHeader(slice.buffer)) {
          return res.status(502).json({ ok: false, error: "Stored file valid Android APK nahi hai." });
        }
        sendApkHeaders(slice.buffer.length);
        return isHead ? res.status(200).end() : res.status(200).send(slice.buffer);
      }
      return res.redirect(302, `/api/telegram/file?mediaId=${encodeURIComponent(mediaId)}&name=${encodeURIComponent(info.fileName)}`);
    }

    const fullVault = await readMediaVaultSlice({ mediaId, allowFullRead: true });
    if ("error" in fullVault) {
      return res.status(fullVault.status).json({ ok: false, error: fullVault.error });
    }
    if (fullVault.buffer.length >= 4 && !looksLikeValidApkZipHeader(fullVault.buffer)) {
      return res.status(502).json({ ok: false, error: "Stored file valid Android APK nahi hai." });
    }
    sendApkHeaders(fullVault.buffer.length);
    return isHead ? res.status(200).end() : res.status(200).send(fullVault.buffer);
  }

  // 2. Telegram Cloud (/api/telegram/file?fileId=...)
  if (info.sourceType === "telegram") {
    const parsed = extractTelegramParamsFromUrl(sourceUrl);
    if (!parsed || (!parsed.fileId && !parsed.path)) {
      return res.status(400).json({ ok: false, error: "Invalid Telegram APK link" });
    }
    const token = resolveTelegramBotToken();
    if (!token) {
      return res.status(503).json({ ok: false, error: "Telegram storage server par configured nahi hai." });
    }

    if (isHead) {
      const targetPath = parsed.fileId
        ? await resolveTelegramFilePath(parsed.fileId, token)
        : { filePath: parsed.path || "", fileSize: undefined };
      if ("error" in targetPath || !isSafeTelegramFilePath(targetPath.filePath)) {
        return res.status(404).json({ ok: false, error: "APK file unavailable" });
      }
      sendApkHeaders(targetPath.fileSize);
      return res.status(200).end();
    }

    if (isServerless) {
      const fetched = await fetchTelegramFileBuffer({
        fileId: parsed.fileId,
        filePath: parsed.path,
        fileName: info.fileName,
        timeoutMs: 12000,
      });
      if (!fetched || !looksLikeValidApkZipHeader(fetched.buffer)) {
        return res.status(502).json({ ok: false, error: "APK binary load nahi ho payi." });
      }
      sendApkHeaders(fetched.buffer.length);
      return res.status(200).send(fetched.buffer);
    }

    // Express streaming path (supports up to 20MB Telegram APKs without buffering in memory)
    let filePath = parsed.path || "";
    if (parsed.fileId) {
      const resolved = await resolveTelegramFilePath(parsed.fileId, token);
      if ("error" in resolved) {
        return res.status(resolved.status).json({ ok: false, error: resolved.error });
      }
      filePath = resolved.filePath;
    }
    if (!isSafeTelegramFilePath(filePath)) {
      return res.status(400).json({ ok: false, error: "Invalid Telegram file path" });
    }
    const tgRes = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
    if (!tgRes.ok) {
      return res.status(tgRes.status || 502).json({ ok: false, error: "Telegram APK fetch fail hua." });
    }
    const len = Number(tgRes.headers.get("content-length") || 0) || undefined;
    sendApkHeaders(len);
    if (tgRes.body) {
      const stream = Readable.fromWeb(tgRes.body as any);
      stream.on("error", () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      return stream.pipe(res);
    }
    const buf = Buffer.from(await tgRes.arrayBuffer());
    return res.status(200).send(buf);
  }

  // 3. External HTTPS APK / MediaFire / Google Drive
  let targetDirectUrl = sourceUrl;
  if (info.sourceType === "mediafire") {
    const resolvedMf = await resolveMediaFireDirectUrl(sourceUrl);
    if (!resolvedMf) {
      // Fallback safely to original MediaFire page instead of breaking download
      return res.redirect(302, sourceUrl);
    }
    targetDirectUrl = resolvedMf;
  } else if (info.sourceType === "gdrive") {
    const gdriveDirect = buildGoogleDriveDirectUrl(sourceUrl);
    if (gdriveDirect) targetDirectUrl = gdriveDirect;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), isServerless ? 12000 : 30000);

    if (isHead) {
      const headRes = await fetch(targetDirectUrl, {
        method: "HEAD",
        redirect: "follow",
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!headRes.ok) {
        return res.redirect(302, targetDirectUrl);
      }
      const len = Number(headRes.headers.get("content-length") || 0) || undefined;
      sendApkHeaders(len);
      return res.status(200).end();
    }

    const upstreamRes = await fetch(targetDirectUrl, {
      method: "GET",
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!upstreamRes.ok) {
      return res.redirect(302, sourceUrl);
    }

    const ct = String(upstreamRes.headers.get("content-type") || "").toLowerCase();
    if (ct.includes("text/html")) {
      // Upstream returned a challenge/HTML interstitial instead of the binary APK
      try { await upstreamRes.body?.cancel(); } catch {}
      return res.redirect(302, sourceUrl);
    }

    const contentLen = Number(upstreamRes.headers.get("content-length") || 0) || 0;
    // Vercel serverless response limit is 4.5MB — redirect cleanly to resolved direct CDN binary URL if APK > 4MB
    if (isServerless && contentLen > 4 * 1024 * 1024) {
      try { await upstreamRes.body?.cancel(); } catch {}
      const resolvedCdnUrl =
        upstreamRes.url && /^https?:\/\//i.test(upstreamRes.url) ? upstreamRes.url : targetDirectUrl;
      res.setHeader("Cache-Control", "no-store");
      return res.redirect(302, resolvedCdnUrl);
    }

    if (!isServerless && upstreamRes.body) {
      sendApkHeaders(contentLen || undefined);
      const nodeStream = Readable.fromWeb(upstreamRes.body as any);
      nodeStream.on("error", () => {
        if (!res.headersSent) res.redirect(302, targetDirectUrl);
        else res.end();
      });
      return nodeStream.pipe(res);
    }

    const buf = Buffer.from(await upstreamRes.arrayBuffer());
    if (!looksLikeValidApkZipHeader(buf)) {
      return res.redirect(302, sourceUrl);
    }
    sendApkHeaders(buf.length);
    return res.status(200).send(buf);
  } catch {
    if (!res.headersSent) {
      return res.redirect(302, targetDirectUrl);
    }
  }
}
