import type { School } from "../school-types";
import {
  dataUrlToBlob,
  resolveTelegramUrl,
  uploadImageToTelegram,
} from "../services/telegramStorageService";
import { setSchoolLogoSync } from "./schoolIndexedDb";
import { cleanLogoUrl, getSavedSchoolLogo, isAppLogo } from "./schoolLogoUtils";

export function isLegacyTwaApkUrl(url?: string | null): boolean {
  const clean = String(url || "").trim().toLowerCase();
  if (!clean) return false;
  return clean.includes("izwctjhm11r4pcd") || clean.includes("doc-20261109-wa0000.apk");
}

export function sanitizeSchoolApkSlug(name?: string): string {
  return (
    String(name || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 42) || "SCHOOL"
  );
}

export function sanitizeAndroidPackageSlug(name?: string, code?: string): string {
  const raw = String(code || name || "school")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
  return (raw || "school").slice(0, 24);
}

export function buildSchoolApkFileName(schoolName?: string, customFileName?: string): string {
  const custom = String(customFileName || "")
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (custom && custom.toLowerCase().endsWith(".apk")) {
    return custom.slice(0, 70);
  }
  return `${sanitizeSchoolApkSlug(schoolName)}-Official-App.apk`;
}

export function hasCustomNativeApkConfigured(school?: Partial<School> | null): boolean {
  const custom = String(school?.websiteConfig?.customApkUrl || "").trim();
  const erp = String(school?.erpAppUrl || "").trim();
  return Boolean(
    (custom && !isLegacyTwaApkUrl(custom)) ||
      (erp && !isLegacyTwaApkUrl(erp))
  );
}

export function getSchoolApkQueryKey(school?: Partial<School> | null): string {
  return String(school?.code || school?.id || "LMPS").trim() || "LMPS";
}

export function getSchoolDirectApkDownloadPath(school?: Partial<School> | null): string {
  const key = getSchoolApkQueryKey(school);
  return `/api/school-apk?school=${encodeURIComponent(key)}&download=1`;
}

export function getSchoolApkAbsoluteUrl(school?: Partial<School> | null): string {
  const path = getSchoolDirectApkDownloadPath(school);
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return path;
}

export function isAndroidNativeWebView(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const bridge = (window as any).LifeMakerAndroid;
    if (bridge && (typeof bridge.isNativeApp !== "function" || bridge.isNativeApp())) {
      return true;
    }
  } catch {}
  return false;
}

export function appendOpenInChromeParam(rawUrl: string): string {
  const clean = String(rawUrl || "").trim();
  if (!clean) return clean;
  if (/[?&]openInChrome=1(?:&|$)/.test(clean)) return clean;
  const sep = clean.includes("?") ? "&" : "?";
  return `${clean}${sep}openInChrome=1`;
}

export function getSchoolNativeSafeApkHref(
  school?: Partial<School> | null,
  overridePath?: string,
  isStoreLink?: boolean
): string {
  const base = String(overridePath || "").trim() || getSchoolDirectApkDownloadPath(school);
  if (isStoreLink) return base;
  return isAndroidNativeWebView() ? appendOpenInChromeParam(base) : base;
}

export function triggerAndroidApkDownloadHandoff(
  downloadPath: string,
  school?: Partial<School> | null
): string {
  const target = appendOpenInChromeParam(
    String(downloadPath || "").trim() || getSchoolDirectApkDownloadPath(school)
  );
  if (typeof window !== "undefined" && window.location) {
    const absUrl = /^https?:\/\//i.test(target)
      ? target
      : `${window.location.origin}${target.startsWith("/") ? "" : "/"}${target}`;
    // Inside MainActivity.kt shouldOverrideUrlLoading intercepts openInChrome=1,
    // launches Chrome via openUrlInChromeBrowser() and returns true so WebView stays intact.
    window.location.assign(absUrl);
    return absUrl;
  }
  return target;
}

async function rasterizeImageUrlToPngDataUrl(src: string, maxDim = 512): Promise<string> {
  if (typeof window === "undefined" || typeof document === "undefined" || !src) return "";
  if (/^data:image\/png;base64,/i.test(src) && src.length <= 280_000) {
    return src;
  }
  return await new Promise<string>((resolve) => {
    let settled = false;
    const finish = (val: string) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(""), 4000);
    const img = new Image();
    if (!src.startsWith("data:") && !src.startsWith("blob:")) {
      img.crossOrigin = "anonymous";
      img.referrerPolicy = "no-referrer";
    }
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const w = img.naturalWidth || img.width || 0;
        const h = img.naturalHeight || img.height || 0;
        if (w < 8 || h < 8) {
          finish("");
          return;
        }
        const renderAt = (limitDim: number, format: "image/png" | "image/jpeg", quality?: number) => {
          const scale = Math.min(1, limitDim / Math.max(w, h));
          const targetW = Math.max(1, Math.round(w * scale));
          const targetH = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement("canvas");
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext("2d");
          if (!ctx) return "";
          if (format === "image/jpeg") {
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, targetW, targetH);
          } else {
            ctx.clearRect(0, 0, targetW, targetH);
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          return canvas.toDataURL(format, quality);
        };

        for (const dim of [maxDim, 384, 256, 192]) {
          const png = renderAt(dim, "image/png");
          if (png && png.length <= 850_000) {
            finish(png);
            return;
          }
        }
        for (const q of [0.88, 0.76]) {
          const jpg = renderAt(Math.min(maxDim, 512), "image/jpeg", q);
          if (jpg && jpg.length <= 850_000) {
            finish(jpg);
            return;
          }
        }
        finish("");
      } catch {
        finish("");
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish("");
    };
    img.src = src;
  });
}

export async function rasterizeImageFileToPngDataUrl(file: File, maxDim = 512): Promise<string> {
  if (typeof window === "undefined" || !file) return "";
  const objectUrl = typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
    ? URL.createObjectURL(file)
    : "";
  try {
    if (objectUrl) {
      const fromBlob = await rasterizeImageUrlToPngDataUrl(objectUrl, maxDim);
      if (fromBlob) return fromBlob;
    }
    const rawDataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });
    if (!rawDataUrl) return "";
    return await rasterizeImageUrlToPngDataUrl(rawDataUrl, maxDim);
  } finally {
    if (objectUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {}
    }
  }
}

export async function processSchoolApkLogoUpload(
  file: File,
  schoolName?: string,
  schoolId?: string
): Promise<{ logoUrl: string; logoDataUrl: string }> {
  const isImage =
    file.type.startsWith("image/") ||
    /\.(png|jpe?g|webp|svg|bmp|gif|avif)$/i.test(file.name || "");
  if (!isImage) {
    throw new Error("Kripya valid image file (.PNG, .JPG, .WebP, .SVG) chunein.");
  }

  const logoDataUrl = await rasterizeImageFileToPngDataUrl(file, 512);
  if (!logoDataUrl) {
    throw new Error("Logo image process nahi ho payi. Kripya PNG ya JPG image chunein.");
  }

  let persistedUrl = "";
  try {
    const uploadBlob = dataUrlToBlob(logoDataUrl, logoDataUrl.startsWith("data:image/jpeg") ? "image/jpeg" : "image/png");
    const safeSlug = sanitizeSchoolApkSlug(schoolName).toLowerCase() || "school";
    const ext = logoDataUrl.startsWith("data:image/jpeg") ? "jpg" : "png";
    const tgUrl = await uploadImageToTelegram(
      uploadBlob,
      `${safeSlug}-app-logo.${ext}`,
      `SCHOOL+ App Logo — ${schoolName || "School"}`
    );
    if (tgUrl && tgUrl.trim()) {
      persistedUrl = tgUrl.trim();
    }
  } catch {
    // Fallback to compact embedded data URL when Telegram storage isn't configured
  }

  if (!persistedUrl) {
    if (logoDataUrl.length <= 220_000) {
      persistedUrl = logoDataUrl;
    } else {
      const compactPng = await rasterizeImageFileToPngDataUrl(file, 256);
      persistedUrl = compactPng && compactPng.length <= 240_000 ? compactPng : logoDataUrl;
    }
  }

  if (schoolId && persistedUrl) {
    setSchoolLogoSync(schoolId, persistedUrl);
  }

  return {
    logoUrl: persistedUrl,
    logoDataUrl,
  };
}

export async function prepareSchoolLogoPayloadForApk(
  school?: Partial<School> | null,
  overrideLogo?: string
): Promise<{ logoUrl: string; logoDataUrl: string }> {
  const hasExplicitOverride = overrideLogo !== undefined;
  const preferred = String(
    hasExplicitOverride
      ? overrideLogo
      : school?.logoUrl || (school?.websiteConfig as any)?.logoUrl || ""
  ).trim();
  const saved = hasExplicitOverride
    ? cleanLogoUrl(preferred)
    : getSavedSchoolLogo(preferred, school?.id);
  const candidateRaw =
    saved && !isAppLogo(saved)
      ? saved
      : preferred && !isAppLogo(preferred)
      ? preferred
      : "";
  const cleaned = cleanLogoUrl(candidateRaw);
  const resolved = cleaned ? resolveTelegramUrl(cleaned) : "";
  if (!resolved || isAppLogo(resolved)) {
    return { logoUrl: "", logoDataUrl: "" };
  }

  let logoDataUrl = "";
  try {
    logoDataUrl = await rasterizeImageUrlToPngDataUrl(resolved, 512);
    if (!logoDataUrl && /^data:image\/(?!svg)[a-zA-Z0-9+.-]+;base64,/i.test(resolved) && resolved.length <= 850_000) {
      logoDataUrl = resolved;
    }
  } catch {}

  const safeUrl =
    /^data:/i.test(resolved) && resolved.length > 850_000
      ? logoDataUrl || ""
      : resolved;
  return {
    logoUrl: safeUrl || logoDataUrl,
    logoDataUrl,
  };
}

export interface NormalizedGuidePdfUrls {
  rawUrl: string;
  viewUrl: string;
  downloadUrl: string;
  isGoogleDrive: boolean;
  driveFileId: string | null;
}

export function normalizeGuidePdfUrls(rawUrl?: string | null): NormalizedGuidePdfUrls | null {
  const clean = String(rawUrl || "").trim();
  if (!clean) return null;
  if (!/^https?:\/\//i.test(clean) && !clean.startsWith("/")) {
    return null;
  }

  let driveFileId: string | null = null;
  try {
    if (/^https?:\/\//i.test(clean)) {
      const parsed = new URL(clean);
      const host = parsed.hostname.toLowerCase();
      if (host.includes("drive.google.com") || host.includes("docs.google.com")) {
        const pathMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/i);
        const queryId = parsed.searchParams.get("id");
        driveFileId = (pathMatch && pathMatch[1]) || (queryId && /^[a-zA-Z0-9_-]+$/.test(queryId) ? queryId : null);
      }
    }
  } catch {}

  if (driveFileId) {
    return {
      rawUrl: clean,
      viewUrl: `https://drive.google.com/file/d/${driveFileId}/view?usp=sharing`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${driveFileId}`,
      isGoogleDrive: true,
      driveFileId,
    };
  }

  return {
    rawUrl: clean,
    viewUrl: clean,
    downloadUrl: clean,
    isGoogleDrive: false,
    driveFileId: null,
  };
}


