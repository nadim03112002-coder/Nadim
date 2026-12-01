import type { School } from "../school-types";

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
