import type { School } from "../school-types";
import { resolveTelegramUrl } from "../services/telegramStorageService";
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
  if (/^data:image\/(?!svg)/i.test(src) && src.length <= 450_000) {
    // Still re-encode oversize data URLs, keep compact PNGs fast
    if (src.startsWith("data:image/png;base64,") && src.length <= 280_000) {
      return src;
    }
  }
  return await new Promise<string>((resolve) => {
    let settled = false;
    const finish = (val: string) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(""), 3000);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const w = img.naturalWidth || img.width || 0;
        const h = img.naturalHeight || img.height || 0;
        if (w < 8 || h < 8) {
          finish("");
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          finish("");
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const pngData = canvas.toDataURL("image/png");
        finish(pngData && pngData.length <= 850_000 ? pngData : "");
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

export async function prepareSchoolLogoPayloadForApk(
  school?: Partial<School> | null,
  overrideLogo?: string
): Promise<{ logoUrl: string; logoDataUrl: string }> {
  const preferred = String(
    overrideLogo || school?.logoUrl || (school?.websiteConfig as any)?.logoUrl || ""
  ).trim();
  const saved = getSavedSchoolLogo(preferred, school?.id);
  const candidateRaw = saved || (preferred && !isAppLogo(preferred) ? preferred : "");
  const cleaned = cleanLogoUrl(candidateRaw);
  const resolved = cleaned ? resolveTelegramUrl(cleaned) : "";
  if (!resolved || isAppLogo(resolved)) {
    return { logoUrl: "", logoDataUrl: "" };
  }

  let logoDataUrl = "";
  try {
    logoDataUrl = await rasterizeImageUrlToPngDataUrl(resolved, 512);
    if (!logoDataUrl && /^data:image\/[a-zA-Z0-9+.-]+;base64,/i.test(resolved) && resolved.length <= 850_000) {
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

