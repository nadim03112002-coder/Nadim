import fs from "fs";
import path from "path";
import {
  detectMimeType,
  extractTelegramParamsFromUrl,
  isSafeTelegramFilePath,
  resolveTelegramBotToken,
  resolveTelegramFilePath,
  invalidateTelegramFilePathCache,
} from "./_telegramProxy.js";
import {
  fetchAllSchoolsFromSupabase,
  getKvDocFromSupabase,
  readMediaVaultSlice,
  upsertSchoolInSupabase,
} from "./_supabaseServer.js";
import {
  getFirebaseAdminRtdbToken,
  getFirebaseIdentityAdminToken,
  rtdbAdminFetch,
} from "./_firebaseAdminAuth.js";
import { findSchoolByDomain, normalizeSchoolDomain } from "../src/utils/schoolDomainUtils.js";

const RTDB_BASE_URL =
  process.env.FIREBASE_DATABASE_URL ||
  "https://nst2512-6a2e4-default-rtdb.asia-southeast1.firebasedatabase.app";
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "nst2512-6a2e4";

export interface PublicSchoolMeta {
  id: string;
  name: string;
  code: string;
  customDomain?: string;
  customDomains?: string[];
  address?: string;
  tagline?: string;
  phone?: string;
  email?: string;
  logoUrl?: string;
  bannerColor?: string;
  erpAppUrl?: string;
  latestApkVersionCode?: number;
  latestApkVersionName?: string;
  apkUpdateNotes?: string;
  status?: string;
  active?: boolean;
  isDefaultPublicWebsite?: boolean;
  websiteConfig?: {
    customSlug?: string;
    customApkUrl?: string;
    customApkFileName?: string;
    heroBadgeText?: string;
    heroHeadline?: string;
    heroSubheadline?: string;
    heroBannerUrl?: string;
    aboutSchool?: string;
    admissionSessionLabel?: string;
    facebookUrl?: string;
    instagramUrl?: string;
    youtubeUrl?: string;
    whatsappGroupUrl?: string;
    loadingScreenVideoEnabled?: boolean;
    loadingScreenVideoUrl?: string;
    loadingScreenRepeatVideoUrl?: string;
  };
}

export interface ResolvedSchoolBranding {
  school: PublicSchoolMeta;
  matchedByQuery: boolean;
  matchedByDomain: boolean;
  queryKey: string;
  title: string;
  description: string;
  shortName: string;
  siteName: string;
  themeColor: string;
  backgroundColor: string;
  canonicalUrl: string;
  ogImageUrl: string;
  splashLogoUrl: string;
  splashTitle: string;
  splashSubtitle: string;
  manifestHref: string;
  icon192Url: string;
  icon512Url: string;
  appleTouchIconUrl: string;
}

const DEFAULT_SCHOOL_ID = "MySyHGP5AguNdisdPKRu";

const DEFAULT_FALLBACK_SCHOOL: PublicSchoolMeta = {
  id: DEFAULT_SCHOOL_ID,
  name: "LIFE MAKER PUBLIC SCHOOL",
  code: "LMPS",
  address: "DHARAKA MARKET AFFOUR NAGRA SARAN",
  tagline: "Bright Future... Together",
  phone: "9525400122,9835763641",
  email: "n@gmail.com",
  bannerColor: "#1e3a8a",
  logoUrl: "/branding/lmps-default-logo.png",
  active: true,
  isDefaultPublicWebsite: true,
  websiteConfig: {
    heroHeadline: "LIFE MAKER PUBLIC SCHOOL",
    heroSubheadline:
      "Official Digital Campus of LIFE MAKER PUBLIC SCHOOL, Dharaka Market Affour, Nagra, Saran — Online Admission 2027-28, Fee Passbook, Attendance & Smart Learning.",
    aboutSchool:
      "LIFE MAKER PUBLIC SCHOOL, situated at Dharaka Market Affour, Nagra, Saran (Ummid Educational & Welfare Trust), delivers disciplined, technology-enabled education from Nursery to Class X.",
    admissionSessionLabel: "2027-28",
    facebookUrl: "https://www.facebook.com/share/1CJQaSqUYB/",
    instagramUrl: "https://www.instagram.com/lmpsaffour?obrf=Z3hxbXE2dnZ3c3g3",
    youtubeUrl: "https://youtube.com/@lmps_affour?si=s7uW_2wSYdZO2tIx",
    whatsappGroupUrl: "https://wa.me/qr/YPWEWGEIQ6DHB1",
  },
};

let cachedSchools: { data: PublicSchoolMeta[]; fetchedAt: number } | null = null;
let inFlightSchoolsFetch: Promise<PublicSchoolMeta[]> | null = null;
const CACHE_TTL_MS = 30_000;

function isDemoSchoolEntry(s: any): boolean {
  if (!s) return true;
  const id = String(s.id || "").trim();
  const code = String(s.code || "").trim().toUpperCase();
  const name = String(s.name || "").trim().toLowerCase();
  const email = String(s.email || s.adminEmail || "").trim().toLowerCase();
  if (id === "dps_gurgaon_sector45") return true;
  if (code === "DPS45" && name.includes("delhi public school")) return true;
  if (email.includes("@demoschool.edu.in")) return true;
  return false;
}

function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== "object") return undefined;
  if ("stringValue" in val) return val.stringValue;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("nullValue" in val) return null;
  if ("mapValue" in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  if ("arrayValue" in val) {
    return (val.arrayValue?.values || []).map(decodeFirestoreValue);
  }
  return undefined;
}

function sanitizeSchoolMeta(id: string, raw: any): PublicSchoolMeta | null {
  if (!raw || typeof raw !== "object") return null;
  const resolvedId = String(raw.id || id).trim();
  const name = String(raw.name || "").trim();
  if (!name) return null;
  const rawCode = String(raw.code || "").trim();
  const resolvedCode =
    rawCode ||
    (resolvedId === DEFAULT_SCHOOL_ID || name.toLowerCase().includes("life maker") ? "LMPS" : "");
  return {
    id: resolvedId,
    name,
    code: resolvedCode,
    customDomain: raw.customDomain ? normalizeSchoolDomain(String(raw.customDomain)) : undefined,
    customDomains: Array.isArray(raw.customDomains)
      ? raw.customDomains.map((d: any) => normalizeSchoolDomain(String(d))).filter(Boolean)
      : undefined,
    address: raw.address ? String(raw.address).trim() : undefined,
    tagline: raw.tagline ? String(raw.tagline).trim() : undefined,
    phone: raw.phone ? String(raw.phone).trim() : undefined,
    email: raw.email ? String(raw.email).trim() : undefined,
    logoUrl: raw.logoUrl ? String(raw.logoUrl).trim() : undefined,
    bannerColor: raw.bannerColor ? String(raw.bannerColor).trim() : undefined,
    erpAppUrl: raw.erpAppUrl ? String(raw.erpAppUrl).trim() : undefined,
    latestApkVersionCode: Number.isFinite(Number(raw.latestApkVersionCode))
      ? Number(raw.latestApkVersionCode)
      : undefined,
    latestApkVersionName: raw.latestApkVersionName ? String(raw.latestApkVersionName).trim() : undefined,
    apkUpdateNotes: raw.apkUpdateNotes ? String(raw.apkUpdateNotes).trim() : undefined,
    status: raw.status ? String(raw.status).trim() : undefined,
    active: raw.active !== false,
    isDefaultPublicWebsite: raw.isDefaultPublicWebsite === true,
    websiteConfig:
      raw.websiteConfig && typeof raw.websiteConfig === "object"
        ? {
            customSlug: raw.websiteConfig.customSlug ? String(raw.websiteConfig.customSlug).trim() : undefined,
            customApkUrl: raw.websiteConfig.customApkUrl ? String(raw.websiteConfig.customApkUrl).trim() : undefined,
            customApkFileName: raw.websiteConfig.customApkFileName ? String(raw.websiteConfig.customApkFileName).trim() : undefined,
            heroBadgeText: raw.websiteConfig.heroBadgeText ? String(raw.websiteConfig.heroBadgeText).trim() : undefined,
            heroHeadline: raw.websiteConfig.heroHeadline ? String(raw.websiteConfig.heroHeadline).trim() : undefined,
            heroSubheadline: raw.websiteConfig.heroSubheadline
              ? String(raw.websiteConfig.heroSubheadline).trim()
              : undefined,
            heroBannerUrl: raw.websiteConfig.heroBannerUrl
              ? String(raw.websiteConfig.heroBannerUrl).trim()
              : undefined,
            aboutSchool: raw.websiteConfig.aboutSchool ? String(raw.websiteConfig.aboutSchool).trim() : undefined,
            admissionSessionLabel: raw.websiteConfig.admissionSessionLabel
              ? String(raw.websiteConfig.admissionSessionLabel).trim()
              : undefined,
            facebookUrl: raw.websiteConfig.facebookUrl ? String(raw.websiteConfig.facebookUrl).trim() : undefined,
            instagramUrl: raw.websiteConfig.instagramUrl ? String(raw.websiteConfig.instagramUrl).trim() : undefined,
            youtubeUrl: raw.websiteConfig.youtubeUrl ? String(raw.websiteConfig.youtubeUrl).trim() : undefined,
            whatsappGroupUrl: raw.websiteConfig.whatsappGroupUrl
              ? String(raw.websiteConfig.whatsappGroupUrl).trim()
              : undefined,
            loadingScreenVideoEnabled: raw.websiteConfig.loadingScreenVideoEnabled !== false,
            loadingScreenVideoUrl: raw.websiteConfig.loadingScreenVideoUrl
              ? String(raw.websiteConfig.loadingScreenVideoUrl).trim()
              : undefined,
            loadingScreenRepeatVideoUrl: raw.websiteConfig.loadingScreenRepeatVideoUrl
              ? String(raw.websiteConfig.loadingScreenRepeatVideoUrl).trim()
              : undefined,
          }
        : undefined,
  };
}

async function fetchJsonWithTimeout<T = any>(url: string, timeoutMs = 2500): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function invalidatePublicSchoolsCache(): void {
  cachedSchools = null;
}

export async function fetchAllPublicSchools(forceRefresh = false): Promise<PublicSchoolMeta[]> {
  if (!forceRefresh && cachedSchools && Date.now() - cachedSchools.fetchedAt < CACHE_TTL_MS) {
    return cachedSchools.data;
  }
  if (!forceRefresh && inFlightSchoolsFetch) {
    return inFlightSchoolsFetch;
  }

  const task = (async () => {
    const merged = new Map<string, PublicSchoolMeta>();

    // 1. Primary: Supabase schools table (unlimited reads)
    const sbSchools = await fetchAllSchoolsFromSupabase();
    if (Array.isArray(sbSchools) && sbSchools.length > 0) {
      for (const raw of sbSchools) {
        const meta = sanitizeSchoolMeta(String(raw?.id || ""), raw);
        if (meta && meta.status !== "ARCHIVED" && meta.status !== "DELETED") {
          merged.set(meta.id, meta);
        }
      }
    }

    // 2. Legacy fallback & one-time auto-seed from RTDB schools_profiles if Supabase schools table empty
    if (merged.size === 0) {
      const rtdbProfiles = await fetchJsonWithTimeout<Record<string, any>>(
        `${RTDB_BASE_URL}/schools_profiles.json`,
        2500
      );
      if (rtdbProfiles && typeof rtdbProfiles === "object") {
        for (const [id, raw] of Object.entries(rtdbProfiles)) {
          const meta = sanitizeSchoolMeta(id, raw);
          if (meta && meta.status !== "ARCHIVED" && meta.status !== "DELETED") {
            merged.set(meta.id, meta);
            void upsertSchoolInSupabase(meta.id, raw as Record<string, any>);
          }
        }
      }
    }

    // 3. Fallback: Firestore schools collection REST API (if RTDB & Supabase both empty)
    if (merged.size === 0) {
      const fsData = await fetchJsonWithTimeout<{ documents?: Array<{ name: string; fields?: Record<string, any> }> }>(
        `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/schools?pageSize=50`,
        2800
      );
      if (Array.isArray(fsData?.documents)) {
        for (const docItem of fsData.documents) {
          const docId = docItem.name?.split("/").pop() || "";
          const fieldsObj: Record<string, any> = {};
          if (docItem.fields) {
            for (const [k, v] of Object.entries(docItem.fields)) {
              fieldsObj[k] = decodeFirestoreValue(v);
            }
          }
          const meta = sanitizeSchoolMeta(docId, fieldsObj);
          if (meta && meta.status !== "ARCHIVED" && meta.status !== "DELETED") {
            merged.set(meta.id, meta);
            void upsertSchoolInSupabase(meta.id, fieldsObj);
          }
        }
      }
    }

    const list = Array.from(merged.values());
    if (list.length > 0) {
      cachedSchools = { data: list, fetchedAt: Date.now() };
    }
    return list;
  })();

  inFlightSchoolsFetch = task;
  try {
    return await task;
  } finally {
    if (inFlightSchoolsFetch === task) {
      inFlightSchoolsFetch = null;
    }
  }
}

export function buildShortName(school: PublicSchoolMeta): string {
  const code = (school.code || "").trim();
  if (code.length >= 2 && code.length <= 12) return code.toUpperCase();
  const words = (school.name || "School").trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const initials = words.map((w) => w[0]?.toUpperCase() || "").join("").slice(0, 6);
    if (initials.length >= 2 && initials.length <= 12) return initials;
  }
  return (school.name || "LMPS").trim().slice(0, 12);
}

export function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isUsableImageUrl(url?: string): boolean {
  if (!url) return false;
  const u = url.trim();
  return u.startsWith("https://") || u.startsWith("http://") || u.startsWith("data:image/") || u.startsWith("/");
}

function isSvgUrl(url?: string): boolean {
  if (!url) return false;
  const u = url.trim().toLowerCase();
  return u.endsWith(".svg") || u.startsWith("data:image/svg+xml");
}

function truncateText(text: string, maxLen: number): string {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

export async function resolveSchoolBranding(opts: {
  origin: string;
  pathname?: string;
  schoolQuery?: string;
  forceRefresh?: boolean;
}): Promise<ResolvedSchoolBranding> {
  const origin = (opts.origin || "").replace(/\/+$/, "");
  const rawPathname = (opts.pathname || "/").trim() || "/";
  const cleanPath = rawPathname.startsWith("/") ? rawPathname : `/${rawPathname}`;
  const query = (opts.schoolQuery || "").trim();
  const originHost = normalizeSchoolDomain(origin);

  let allSchools: PublicSchoolMeta[];
  if (!opts.forceRefresh && cachedSchools?.data?.length) {
    allSchools = cachedSchools.data;
    if (Date.now() - cachedSchools.fetchedAt >= CACHE_TTL_MS) {
      void fetchAllPublicSchools(false).catch(() => {});
    }
  } else if (opts.forceRefresh) {
    allSchools = await fetchAllPublicSchools(true);
  } else {
    const budgetMs = query || originHost ? 1200 : 350;
    allSchools = await Promise.race([
      fetchAllPublicSchools(false),
      new Promise<PublicSchoolMeta[]>((resolve) => setTimeout(() => resolve([]), budgetMs)),
    ]);
  }
  const activeSchools = allSchools.filter((s) => s.status !== "ARCHIVED" && s.status !== "DELETED");
  const nonDemo = activeSchools.filter((s) => !isDemoSchoolEntry(s));
  const pool = nonDemo.length > 0 ? nonDemo : activeSchools;

  const findMatch = (q: string): PublicSchoolMeta | undefined => {
    const cleanQ = q.trim().toLowerCase();
    if (!cleanQ) return undefined;
    return pool.find(
      (s) =>
        s.id.toLowerCase() === cleanQ ||
        (s.code || "").toLowerCase() === cleanQ ||
        (s.websiteConfig?.customSlug || "").toLowerCase() === cleanQ
    );
  };

  let matchedByQuery = false;
  let matchedByDomain = false;
  let resolved: PublicSchoolMeta | undefined;

  if (originHost) {
    const domainMatch = findSchoolByDomain(pool, originHost);
    if (domainMatch) {
      resolved = domainMatch;
      matchedByDomain = true;
    }
  }

  if (!resolved && query) {
    resolved = findMatch(query);
    if (resolved) matchedByQuery = true;
  }

  if (!resolved) {
    resolved = pool.find((s) => s.isDefaultPublicWebsite === true);
  }
  if (!resolved) {
    resolved = pool.find(
      (s) =>
        s.id === DEFAULT_SCHOOL_ID ||
        s.name.toLowerCase().includes("life maker") ||
        (s.code || "").toUpperCase() === "LMPS"
    );
  }
  if (!resolved && pool.length > 0) {
    resolved = pool[0];
  }
  if (!resolved) {
    resolved = DEFAULT_FALLBACK_SCHOOL;
  }

  const schoolKey = matchedByQuery ? query : resolved.code || resolved.id;
  const querySuffix = matchedByQuery ? `?school=${encodeURIComponent(schoolKey)}` : "";

  const schoolName = resolved.name || "Life Maker Public School";
  const shortName = buildShortName(resolved);

  const lowerPath = cleanPath.toLowerCase();
  let title = `${schoolName} – Official School Portal & ERP`;
  if (lowerPath === "/admissions" || lowerPath.startsWith("/admissions/")) {
    const sess = resolved.websiteConfig?.admissionSessionLabel || "2027-28";
    title = `Admissions & Fee Calculator ${sess} | ${schoolName}`;
  } else if (lowerPath.startsWith("/admission")) {
    const sess = resolved.websiteConfig?.admissionSessionLabel || "2027-28";
    title = `Online Admission ${sess} | ${schoolName}`;
  } else if (lowerPath === "/fees" || lowerPath.startsWith("/fees/") || lowerPath === "/fee" || lowerPath.startsWith("/fee/")) {
    title = `Fee Structure & Calculator | ${schoolName}`;
  } else if (lowerPath.startsWith("/campus") || lowerPath.startsWith("/facilities") || lowerPath.startsWith("/faculty") || lowerPath.startsWith("/teachers")) {
    title = `Campus, Facilities & Faculty | ${schoolName}`;
  } else if (lowerPath.startsWith("/gallery") || lowerPath.startsWith("/memories") || lowerPath.startsWith("/photos")) {
    title = `School Memories & Gallery | ${schoolName}`;
  } else if (lowerPath.startsWith("/about")) {
    title = `About School | ${schoolName}`;
  } else if (lowerPath.startsWith("/contact") || lowerPath.startsWith("/address")) {
    title = `Address & Contact | ${schoolName}`;
  } else if (lowerPath.startsWith("/verify")) {
    title = `Document Verification | ${schoolName}`;
  } else if (lowerPath.startsWith("/login")) {
    title = `Portal Login | ${schoolName}`;
  }

  const rawBannerOrTagline =
    resolved.websiteConfig?.heroSubheadline ||
    resolved.websiteConfig?.aboutSchool ||
    "";
  const baseTagline = resolved.tagline ? `${resolved.tagline}. ` : "";
  const addressSnippet = resolved.address ? `${resolved.address}. ` : "";
  const combinedDesc =
    rawBannerOrTagline && rawBannerOrTagline.length >= 60
      ? rawBannerOrTagline
      : `${baseTagline}${addressSnippet}Official School Portal — Online Admission, Fee Passbook, Live Attendance, Results & Smart Learning.`;
  const description = truncateText(combinedDesc, 160);

  const hasCustomLogo = isUsableImageUrl(resolved.logoUrl) && !isSvgUrl(resolved.logoUrl);
  const hasCustomBanner = isUsableImageUrl(resolved.websiteConfig?.heroBannerUrl) && !isSvgUrl(resolved.websiteConfig?.heroBannerUrl);

  const assetQueryBase = matchedByQuery
    ? `&school=${encodeURIComponent(schoolKey)}`
    : resolved.id && resolved.id !== DEFAULT_FALLBACK_SCHOOL.id
    ? `&school=${encodeURIComponent(resolved.id)}`
    : "";

  const needsServerProxy = (url: string) =>
    url.startsWith("data:") ||
    url.includes("api.telegram.org/file/bot") ||
    url.startsWith("/api/telegram/file");

  const ogImageUrl = hasCustomBanner
    ? needsServerProxy(resolved.websiteConfig!.heroBannerUrl!)
      ? `${origin}/api/school-asset?type=og${assetQueryBase}`
      : resolved.websiteConfig!.heroBannerUrl!.startsWith("/")
      ? `${origin}${resolved.websiteConfig!.heroBannerUrl}`
      : resolved.websiteConfig!.heroBannerUrl!
    : hasCustomLogo
    ? needsServerProxy(resolved.logoUrl!)
      ? `${origin}/api/school-asset?type=og${assetQueryBase}`
      : resolved.logoUrl!.startsWith("/")
      ? `${origin}${resolved.logoUrl}`
      : resolved.logoUrl!
    : `${origin}/opengraph.jpg`;

  const icon192Url = hasCustomLogo
    ? `/api/school-asset?type=icon${assetQueryBase}&size=192`
    : `/icons/icon-192.png?v=9`;
  const icon512Url = hasCustomLogo
    ? `/api/school-asset?type=icon${assetQueryBase}&size=512`
    : `/icons/icon-512.png?v=9`;
  const appleTouchIconUrl = hasCustomLogo
    ? `/api/school-asset?type=icon${assetQueryBase}&size=180`
    : `/icons/apple-touch-icon.png?v=9`;

  const isRootDefaultApp = !matchedByQuery && !matchedByDomain;

  const splashLogoUrl =
    !isRootDefaultApp && hasCustomLogo
      ? needsServerProxy(resolved.logoUrl!)
        ? `/api/school-asset?type=icon${assetQueryBase}&size=512`
        : resolved.logoUrl!
      : `/branding/schoolplus-splash-logo.png?v=9`;
  const splashSubtitle = truncateText(
    resolved.tagline || resolved.address || "Official School Portal & Digital Campus",
    72
  );

  const themeColor =
    resolved.bannerColor && /^#[0-9a-fA-F]{6}$/.test(resolved.bannerColor)
      ? resolved.bannerColor
      : "#121212";

  const canonicalUrl = `${origin}${cleanPath}${querySuffix}`;
  const manifestHref = `/api/manifest${querySuffix}`;

  const displayBrandName = isRootDefaultApp ? "SCHOOL+" : schoolName;
  const displayShortName = isRootDefaultApp ? "SCHOOL+" : shortName;
  const displayTitle =
    isRootDefaultApp && !lowerPath.startsWith("/admission") && !lowerPath.startsWith("/verify") && !lowerPath.startsWith("/login")
      ? "SCHOOL+ – Official School Portal & ERP"
      : isRootDefaultApp && lowerPath.startsWith("/admission")
      ? `Online Admission ${resolved.websiteConfig?.admissionSessionLabel || "2027-28"} | SCHOOL+`
      : isRootDefaultApp && lowerPath.startsWith("/verify")
      ? "Document Verification | SCHOOL+"
      : isRootDefaultApp && lowerPath.startsWith("/login")
      ? "Portal Login | SCHOOL+"
      : title;

  return {
    school: resolved,
    matchedByQuery,
    matchedByDomain,
    queryKey: schoolKey,
    title: displayTitle,
    description,
    shortName: displayShortName,
    siteName: displayBrandName,
    themeColor,
    backgroundColor: "#121212",
    canonicalUrl,
    ogImageUrl,
    splashLogoUrl,
    splashTitle: displayBrandName,
    splashSubtitle,
    manifestHref,
    icon192Url,
    icon512Url,
    appleTouchIconUrl,
  };
}

export function buildSchoolWebManifest(branding: ResolvedSchoolBranding) {
  const startUrl = branding.matchedByQuery
    ? `/?school=${encodeURIComponent(branding.queryKey)}`
    : "/";
  const icons: Array<{ src: string; sizes: string; type: string; purpose: string }> = [
    { src: branding.icon192Url, sizes: "192x192", type: "image/png", purpose: "any" },
    { src: branding.icon512Url, sizes: "512x512", type: "image/png", purpose: "any" },
  ];
  // Only include maskable/monochrome fallback icons when using local padded assets
  if (!branding.icon512Url.startsWith("/api/school-asset")) {
    icons.push(
      { src: "/icons/icon-maskable-512.png?v=8", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/badge-monochrome.png?v=5", sizes: "192x192", type: "image/png", purpose: "monochrome" }
    );
  }
  const isCustomBranded = branding.matchedByQuery || branding.matchedByDomain;
  return {
    id: startUrl,
    name: isCustomBranded ? (branding.school.name || "SCHOOL+") : "SCHOOL+",
    short_name: isCustomBranded ? (branding.shortName || "SCHOOL+") : "SCHOOL+",
    description: branding.description,
    theme_color: branding.themeColor || "#121212",
    background_color: branding.backgroundColor || "#121212",
    display: "standalone",
    display_override: ["standalone", "fullscreen"],
    orientation: "any",
    start_url: startUrl,
    scope: "/",
    icons,
  };
}

export function injectSchoolBrandingIntoHtml(
  rawHtml: string,
  branding: ResolvedSchoolBranding
): string {
  const safeTitle = escapeHtml(branding.title);
  const safeDesc = escapeHtml(branding.description);
  const safeSiteName = escapeHtml(branding.siteName);
  const safeShortName = escapeHtml(branding.shortName);
  const safeUrl = escapeHtml(branding.canonicalUrl);
  const safeOgImage = escapeHtml(branding.ogImageUrl);
  const safeManifest = escapeHtml(branding.manifestHref);
  const safeIcon192 = escapeHtml(branding.icon192Url);
  const safeIcon512 = escapeHtml(branding.icon512Url);
  const safeAppleIcon = escapeHtml(branding.appleTouchIconUrl);
  const safeSplashTitle = escapeHtml(branding.splashTitle);
  const safeSplashSub = escapeHtml(branding.splashSubtitle);
  const safeSplashLogo = escapeHtml(branding.splashLogoUrl);

  let html = rawHtml;

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  html = html.replace(
    /<meta\s+name="apple-mobile-web-app-title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="apple-mobile-web-app-title" content="${safeShortName}" />`
  );
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );

  // Replace or inject og:image, og:url, og:site_name, twitter:image
  if (/<meta\s+property="og:image"/i.test(html)) {
    html = html.replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${safeOgImage}" />`
    );
  } else {
    html = html.replace(
      /<meta\s+property="og:type"[^>]*>/i,
      (m) => `${m}\n    <meta property="og:image" content="${safeOgImage}" />`
    );
  }

  if (/<meta\s+property="og:site_name"/i.test(html)) {
    html = html.replace(
      /<meta\s+property="og:site_name"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:site_name" content="${safeSiteName}" />`
    );
  } else {
    html = html.replace(
      /<meta\s+property="og:type"[^>]*>/i,
      (m) => `${m}\n    <meta property="og:site_name" content="${safeSiteName}" />`
    );
  }

  if (/<meta\s+property="og:url"/i.test(html)) {
    html = html.replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${safeUrl}" />`
    );
  } else {
    html = html.replace(
      /<meta\s+property="og:type"[^>]*>/i,
      (m) => `${m}\n    <meta property="og:url" content="${safeUrl}" />`
    );
  }

  if (/<meta\s+name="twitter:image"/i.test(html)) {
    html = html.replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${safeOgImage}" />`
    );
  } else {
    html = html.replace(
      /<meta\s+name="twitter:card"[^>]*>/i,
      (m) => `${m}\n    <meta name="twitter:image" content="${safeOgImage}" />`
    );
  }

  // Manifest & icons
  if (/<link\s+[^>]*rel=["']manifest["'][^>]*>/i.test(html)) {
    html = html.replace(
      /<link\s+[^>]*rel=["']manifest["'][^>]*>/i,
      `<link rel="manifest" href="${safeManifest}" />`
    );
  } else {
    html = html.replace(/<\/head>/i, `    <link rel="manifest" href="${safeManifest}" />\n  </head>`);
  }
  html = html.replace(
    /<link\s+rel="apple-touch-icon"[^>]*href="[^"]*"\s*\/?>/i,
    `<link rel="apple-touch-icon" sizes="180x180" href="${safeAppleIcon}" />`
  );
  html = html.replace(
    /<link\s+rel="icon"[^>]*sizes="192x192"[^>]*href="[^"]*"\s*\/?>/i,
    `<link rel="icon" type="image/png" sizes="192x192" href="${safeIcon192}" />`
  );
  html = html.replace(
    /<link\s+rel="icon"[^>]*sizes="512x512"[^>]*href="[^"]*"\s*\/?>/i,
    `<link rel="icon" type="image/png" sizes="512x512" href="${safeIcon512}" />`
  );

  // Pre-React Splash Branding
  html = html.replace(
    /(<img[^>]*class="pre-react-splash-logo"[^>]*src=")[^"]*(")/i,
    `$1${safeSplashLogo}$2`
  );
  html = html.replace(
    /(<h1\s+class="pre-react-splash-title">)[\s\S]*?(<\/h1>)/i,
    `$1${safeSplashTitle}$2`
  );
  html = html.replace(
    /(<p\s+class="pre-react-splash-subtitle">)[\s\S]*?(<\/p>)/i,
    `$1${safeSplashSub}$2`
  );
  html = html.replace(
    /(<span\s+class="pre-react-splash-version">)[\s\S]*?(<\/span>)/i,
    `$1${safeShortName}$2`
  );

  // Inject Schema.org JSON-LD for School WebApplication
  const ldJson = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: branding.school.name,
    url: branding.canonicalUrl,
    logo: branding.ogImageUrl,
    description: branding.description,
    ...(branding.school.address ? { address: branding.school.address } : {}),
  });
  const ldTag = `<script id="nsta-school-ldjson" type="application/ld+json">${ldJson}</script>`;
  if (/<script\s+id="nsta-school-ldjson"[^>]*>[\s\S]*?<\/script>/i.test(html)) {
    html = html.replace(/<script\s+id="nsta-school-ldjson"[^>]*>[\s\S]*?<\/script>/i, ldTag);
  } else {
    html = html.replace(/<\/head>/i, `    ${ldTag}\n  </head>`);
  }

  return html;
}

export type SchoolAssetType = "icon" | "og" | "boot_video_first" | "boot_video_repeat";

const DEFAULT_VIDEO_SLICE_BYTES = Math.floor(2.4 * 1024 * 1024);

function isSafeRemoteAssetUrl(raw?: string | null): boolean {
  const s = String(raw || "").trim();
  if (!s) return false;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const h = u.hostname.toLowerCase();
    if (
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "0.0.0.0" ||
      h === "::1" ||
      h === "[::1]" ||
      h.startsWith("10.") ||
      h.startsWith("192.168.") ||
      h.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
      h.endsWith(".local") ||
      h.endsWith(".internal")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function parseByteRangeHeader(
  rangeHeader: string | null | undefined,
  totalSize: number,
  maxSliceBytes: number
): { start: number; end: number; isPartial: boolean; satisfiable: boolean } {
  let start = 0;
  let end = Math.max(0, totalSize - 1);
  let isPartial = false;

  const raw = String(rangeHeader || "").trim();
  if (raw.startsWith("bytes=") && totalSize > 0) {
    const spec = raw.slice(6).split(",")[0].trim();
    const [rawStart, rawEnd] = spec.split("-");
    if (rawStart === "" && rawEnd) {
      const suffixLen = Number(rawEnd);
      if (Number.isFinite(suffixLen) && suffixLen > 0) {
        start = Math.max(0, totalSize - suffixLen);
        end = totalSize - 1;
        isPartial = true;
      }
    } else {
      const parsedStart = Number(rawStart);
      if (Number.isFinite(parsedStart) && parsedStart >= 0 && parsedStart < totalSize) {
        start = parsedStart;
        const parsedEnd = rawEnd ? Number(rawEnd) : totalSize - 1;
        end = Number.isFinite(parsedEnd) ? Math.min(totalSize - 1, Math.max(start, parsedEnd)) : totalSize - 1;
        isPartial = true;
      } else if (Number.isFinite(parsedStart) && parsedStart >= totalSize) {
        return { start: 0, end: 0, isPartial: false, satisfiable: false };
      }
    }
  }

  if (maxSliceBytes > 0 && end - start + 1 > maxSliceBytes) {
    end = start + maxSliceBytes - 1;
    isPartial = true;
  }

  return { start, end, isPartial, satisfiable: true };
}

function normalizeServerAssetCandidateUrl(raw?: string | null, isVideo = false): string {
  const clean = String(raw || "").trim();
  if (!clean) return "";
  const dMatch = clean.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (dMatch && clean.includes("drive.google.com")) {
    return isVideo
      ? `https://drive.usercontent.google.com/download?id=${dMatch[1]}&export=download&confirm=t`
      : `https://drive.google.com/uc?export=view&id=${dMatch[1]}`;
  }
  const idMatch = clean.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch && clean.includes("drive.google.com")) {
    return isVideo
      ? `https://drive.usercontent.google.com/download?id=${idMatch[1]}&export=download&confirm=t`
      : `https://drive.google.com/uc?export=view&id=${idMatch[1]}`;
  }
  return clean;
}

async function fetchDirectSchoolRecordServer(schoolId: string): Promise<Record<string, any> | null> {
  const cleanId = String(schoolId || "").trim();
  if (!cleanId) return null;

  const [rtdbProfile, rtdbSchool, fsToken] = await Promise.all([
    rtdbAdminFetch<Record<string, any>>(`schools_profiles/${cleanId}`).catch(() => null),
    rtdbAdminFetch<Record<string, any>>(`schools/${cleanId}`).catch(() => null),
    getFirebaseIdentityAdminToken().catch(() => null),
  ]);

  let fsSchool: Record<string, any> | null = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/schools/${encodeURIComponent(
        cleanId
      )}`,
      {
        headers: fsToken ? { Authorization: `Bearer ${fsToken}` } : {},
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json().catch(() => null)) as { fields?: Record<string, any> } | null;
      if (json?.fields) {
        const decoded: Record<string, any> = {};
        for (const [k, v] of Object.entries(json.fields)) {
          decoded[k] = decodeFirestoreValue(v);
        }
        fsSchool = decoded;
      }
    }
  } catch {}

  if (!rtdbProfile && !rtdbSchool && !fsSchool) return null;
  const mergedCfg = {
    ...(fsSchool?.websiteConfig && typeof fsSchool.websiteConfig === "object" ? fsSchool.websiteConfig : {}),
    ...(rtdbSchool?.websiteConfig && typeof rtdbSchool.websiteConfig === "object" ? rtdbSchool.websiteConfig : {}),
    ...(rtdbProfile?.websiteConfig && typeof rtdbProfile.websiteConfig === "object" ? rtdbProfile.websiteConfig : {}),
  };
  return {
    ...(fsSchool || {}),
    ...(rtdbSchool || {}),
    ...(rtdbProfile || {}),
    websiteConfig: mergedCfg,
  };
}

function parseFirebaseMediaVaultUri(rawUrl: string): {
  scheme: "fbmedia" | "rtdbmedia";
  schoolId: string;
  mediaId: string;
} | null {
  const match = String(rawUrl || "").trim().match(/^(fbmedia|rtdbmedia):\/\/([^/]+)\/([^?]+)/i);
  if (!match) return null;
  try {
    return {
      scheme: match[1].toLowerCase() as "fbmedia" | "rtdbmedia",
      schoolId: decodeURIComponent(match[2]),
      mediaId: decodeURIComponent(match[3]),
    };
  } catch {
    return null;
  }
}

async function fetchFirebaseVaultSliceServer(opts: {
  rawUrl: string;
  rangeHeader?: string | null;
  maxSliceBytes: number;
}): Promise<{
  buffer: Buffer;
  contentType: string;
  totalSize: number;
  start: number;
  end: number;
  isPartial: boolean;
} | null> {
  const parsed = parseFirebaseMediaVaultUri(opts.rawUrl);
  if (!parsed) return null;
  const { scheme, schoolId, mediaId } = parsed;
  if (!/^[A-Za-z0-9_.-]+$/.test(schoolId) || !/^[A-Za-z0-9_.-]+$/.test(mediaId)) {
    return null;
  }

  const rtdbToken = await getFirebaseAdminRtdbToken().catch(() => null);
  const rtdbAuth = rtdbToken ? `?access_token=${encodeURIComponent(rtdbToken)}` : "";

  const tryRtdb = async () => {
    const basePath = `${RTDB_BASE_URL}/schools/${encodeURIComponent(schoolId)}/media_vault/${encodeURIComponent(mediaId)}`;
    const metaDoc =
      (await fetchJsonWithTimeout<Record<string, any>>(`${basePath}/meta.json${rtdbAuth}`, 3500)) ||
      (await fetchJsonWithTimeout<Record<string, any>>(`${basePath}.json${rtdbAuth}`, 4000));
    if (!metaDoc || typeof metaDoc !== "object") return null;

    const meta = metaDoc.meta || metaDoc;
    const mimeType = String(meta.mimeType || "video/mp4");

    if (typeof meta.data === "string" && meta.data.length > 0) {
      const fullBuf = Buffer.from(meta.data, "base64");
      const r = parseByteRangeHeader(opts.rangeHeader, fullBuf.length, opts.maxSliceBytes);
      if (!r.satisfiable) return null;
      const sliced = r.isPartial ? fullBuf.subarray(r.start, r.end + 1) : fullBuf;
      return {
        buffer: sliced,
        contentType: detectMimeType({ headerContentType: mimeType, sampleBytes: sliced }),
        totalSize: fullBuf.length,
        start: r.start,
        end: r.isPartial ? r.start + sliced.length - 1 : Math.max(0, fullBuf.length - 1),
        isPartial: r.isPartial,
      };
    }

    const totalSize = Number(meta.fileSize || 0);
    const chunkCount = Number(meta.chunkCount || 0);
    const chunkSize = Number(meta.chunkSize || 480 * 1024);
    if (!Number.isFinite(totalSize) || totalSize <= 0 || !Number.isInteger(chunkCount) || chunkCount < 1) {
      return null;
    }

    const r = parseByteRangeHeader(opts.rangeHeader, totalSize, opts.maxSliceBytes);
    if (!r.satisfiable) return null;

    const startChunk = Math.floor(r.start / chunkSize);
    const endChunk = Math.min(chunkCount - 1, Math.floor(r.end / chunkSize));
    const indices = Array.from({ length: endChunk - startChunk + 1 }, (_, i) => startChunk + i);
    const chunkDocs = await Promise.all(
      indices.map((idx) =>
        fetchJsonWithTimeout<{ data?: string }>(`${basePath}/chunks/${idx}.json${rtdbAuth}`, 4500)
      )
    );
    const bufs: Buffer[] = [];
    for (const c of chunkDocs) {
      if (!c?.data || typeof c.data !== "string") return null;
      bufs.push(Buffer.from(c.data, "base64"));
    }
    const combined = Buffer.concat(bufs);
    const localOffset = r.start - startChunk * chunkSize;
    const sliced = combined.subarray(localOffset, localOffset + (r.end - r.start + 1));
    return {
      buffer: sliced,
      contentType: detectMimeType({ headerContentType: mimeType, sampleBytes: sliced }),
      totalSize,
      start: r.start,
      end: r.start + sliced.length - 1,
      isPartial: r.isPartial || totalSize > sliced.length,
    };
  };

  const fsToken = await getFirebaseIdentityAdminToken().catch(() => null);
  const fetchFsDoc = async (docId: string): Promise<Record<string, any> | null> => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/schools/${encodeURIComponent(
        schoolId
      )}/media_vault/${encodeURIComponent(docId)}`;
      const res = await fetch(url, {
        headers: fsToken ? { Authorization: `Bearer ${fsToken}` } : {},
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      const json = (await res.json().catch(() => null)) as { fields?: Record<string, any> } | null;
      if (!json?.fields) return null;
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(json.fields)) {
        out[k] = decodeFirestoreValue(v);
      }
      return out;
    } catch {
      return null;
    }
  };

  const tryFirestore = async () => {
    const meta = await fetchFsDoc(mediaId);
    if (!meta) return null;
    const mimeType = String(meta.mimeType || "video/mp4");
    if (typeof meta.data === "string" && meta.data.length > 0) {
      const fullBuf = Buffer.from(meta.data, "base64");
      const r = parseByteRangeHeader(opts.rangeHeader, fullBuf.length, opts.maxSliceBytes);
      if (!r.satisfiable) return null;
      const sliced = r.isPartial ? fullBuf.subarray(r.start, r.end + 1) : fullBuf;
      return {
        buffer: sliced,
        contentType: detectMimeType({ headerContentType: mimeType, sampleBytes: sliced }),
        totalSize: fullBuf.length,
        start: r.start,
        end: r.isPartial ? r.start + sliced.length - 1 : Math.max(0, fullBuf.length - 1),
        isPartial: r.isPartial,
      };
    }

    const totalSize = Number(meta.fileSize || 0);
    const chunkCount = Number(meta.chunkCount || 0);
    const chunkSize = Number(meta.chunkSize || 480 * 1024);
    if (!Number.isFinite(totalSize) || totalSize <= 0 || !Number.isInteger(chunkCount) || chunkCount < 1) {
      return null;
    }

    const r = parseByteRangeHeader(opts.rangeHeader, totalSize, opts.maxSliceBytes);
    if (!r.satisfiable) return null;

    const startChunk = Math.floor(r.start / chunkSize);
    const endChunk = Math.min(chunkCount - 1, Math.floor(r.end / chunkSize));
    const indices = Array.from({ length: endChunk - startChunk + 1 }, (_, i) => startChunk + i);
    const chunkDocs = await Promise.all(indices.map((idx) => fetchFsDoc(`${mediaId}__c${idx}`)));
    const bufs: Buffer[] = [];
    for (const c of chunkDocs) {
      if (!c?.data || typeof c.data !== "string") return null;
      bufs.push(Buffer.from(c.data, "base64"));
    }
    const combined = Buffer.concat(bufs);
    const localOffset = r.start - startChunk * chunkSize;
    const sliced = combined.subarray(localOffset, localOffset + (r.end - r.start + 1));
    return {
      buffer: sliced,
      contentType: detectMimeType({ headerContentType: mimeType, sampleBytes: sliced }),
      totalSize,
      start: r.start,
      end: r.start + sliced.length - 1,
      isPartial: r.isPartial || totalSize > sliced.length,
    };
  };

  if (scheme === "fbmedia") {
    return (await tryFirestore()) || (await tryRtdb());
  }
  return (await tryRtdb()) || (await tryFirestore());
}

export async function resolveSchoolAssetPayload(opts: {
  schoolQuery?: string;
  origin?: string;
  type?: SchoolAssetType;
  jobId?: string;
  strict?: boolean;
  rangeHeader?: string | null;
  isServerless?: boolean;
}): Promise<
  | {
      buffer: Buffer;
      contentType: string;
      totalSize?: number;
      start?: number;
      end?: number;
      isPartial?: boolean;
    }
  | { redirectUrl: string }
  | { notFound: true }
> {
  const assetType: SchoolAssetType =
    opts.type === "og"
      ? "og"
      : opts.type === "boot_video_first"
      ? "boot_video_first"
      : opts.type === "boot_video_repeat"
      ? "boot_video_repeat"
      : "icon";
  const isVideoAsset = assetType === "boot_video_first" || assetType === "boot_video_repeat";
  const maxSliceBytes = opts.isServerless ? DEFAULT_VIDEO_SLICE_BYTES : isVideoAsset ? 4 * 1024 * 1024 : 0;

  // 0. If triggered from an APK build job, honor the exact job asset payload stored in RTDB / Supabase first
  let jobCandidateUrl = "";
  const cleanJobId = String(opts.jobId || "").trim();
  if (cleanJobId && /^[a-zA-Z0-9_-]+$/.test(cleanJobId)) {
    const jobData =
      (await rtdbAdminFetch<Record<string, any>>(`apk_build_jobs/${cleanJobId}`).catch(() => null)) ||
      (await getKvDocFromSupabase<Record<string, any>>(`apk_build_jobs/${cleanJobId}`, 3500).catch(() => null));
    if (jobData && typeof jobData === "object") {
      if (assetType === "icon") {
        const jobDataUrl = String(jobData.logoDataUrl || "").trim();
        if (jobDataUrl.startsWith("data:image/")) {
          const match = jobDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/s);
          if (match) {
            return {
              contentType: match[1],
              buffer: Buffer.from(match[2], "base64"),
            };
          }
        }
        const rawJobUrl = String(jobData.logoUrl || jobData.schoolLogoUrl || "").trim();
        if (rawJobUrl) {
          jobCandidateUrl = rawJobUrl;
        }
      } else if (assetType === "boot_video_first") {
        const rawFirst = String(jobData.loadingFirstVideoUrl || "").trim();
        if (rawFirst) jobCandidateUrl = rawFirst;
      } else if (assetType === "boot_video_repeat") {
        const rawRepeat = String(jobData.loadingRepeatVideoUrl || "").trim();
        if (rawRepeat) jobCandidateUrl = rawRepeat;
      }
    }
  }

  const allSchools = await fetchAllPublicSchools(false);
  const activeSchools = allSchools.filter((s) => s.status !== "ARCHIVED" && s.status !== "DELETED");
  const nonDemo = activeSchools.filter((s) => !isDemoSchoolEntry(s));
  const pool = nonDemo.length > 0 ? nonDemo : activeSchools;

  const q = (opts.schoolQuery || "").trim().toLowerCase();
  let school: PublicSchoolMeta | undefined = opts.origin
    ? findSchoolByDomain(pool, opts.origin)
    : undefined;
  if (!school && q) {
    school = pool.find(
      (s) =>
        s.id.toLowerCase() === q ||
        (s.code || "").toLowerCase() === q ||
        (s.websiteConfig?.customSlug || "").toLowerCase() === q
    );
  }
  if (!school && !opts.strict) {
    school =
      pool.find((s) => s.isDefaultPublicWebsite === true) ||
      pool.find(
        (s) =>
          s.id === DEFAULT_SCHOOL_ID ||
          s.name.toLowerCase().includes("life maker") ||
          (s.code || "").toUpperCase() === "LMPS"
      ) ||
      pool[0] ||
      DEFAULT_FALLBACK_SCHOOL;
  }

  let candidateUrl = jobCandidateUrl;
  if (!candidateUrl) {
    if (assetType === "og") {
      candidateUrl = school?.websiteConfig?.heroBannerUrl || school?.logoUrl || "";
    } else if (assetType === "boot_video_first") {
      if (school?.websiteConfig?.loadingScreenVideoEnabled !== false) {
        candidateUrl = school?.websiteConfig?.loadingScreenVideoUrl || "";
      }
    } else if (assetType === "boot_video_repeat") {
      if (school?.websiteConfig?.loadingScreenVideoEnabled !== false) {
        candidateUrl = school?.websiteConfig?.loadingScreenRepeatVideoUrl || "";
      }
    } else {
      candidateUrl = school?.logoUrl || (school?.websiteConfig as any)?.logoUrl || "";
    }
  }

  // Fallback check RTDB (schools_profiles + schools) and Firestore if Supabase lacked the asset URL
  const targetSchoolId = school?.id || (opts.schoolQuery || "").trim();
  if (!candidateUrl && targetSchoolId) {
    const directSchool = await fetchDirectSchoolRecordServer(targetSchoolId).catch(() => null);
    if (directSchool && typeof directSchool === "object") {
      if (assetType === "boot_video_first") {
        if (directSchool.websiteConfig?.loadingScreenVideoEnabled !== false) {
          candidateUrl = String(directSchool.websiteConfig?.loadingScreenVideoUrl || "").trim();
        }
      } else if (assetType === "boot_video_repeat") {
        if (directSchool.websiteConfig?.loadingScreenVideoEnabled !== false) {
          candidateUrl = String(directSchool.websiteConfig?.loadingScreenRepeatVideoUrl || "").trim();
        }
      } else if (assetType === "icon") {
        candidateUrl = String(
          directSchool.logoUrl || directSchool.websiteConfig?.logoUrl || ""
        ).trim();
      }
    }
  }

  candidateUrl = normalizeServerAssetCandidateUrl(candidateUrl, isVideoAsset);

  if (candidateUrl && candidateUrl.startsWith("data:")) {
    if (!isVideoAsset && candidateUrl.startsWith("data:image/")) {
      const match = candidateUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/s);
      if (match) {
        return {
          contentType: match[1],
          buffer: Buffer.from(match[2], "base64"),
        };
      }
    } else if (isVideoAsset && candidateUrl.startsWith("data:video/")) {
      const match = candidateUrl.match(/^data:(video\/[a-zA-Z0-9+.-]+);base64,(.+)$/s);
      if (match) {
        const fullBuf = Buffer.from(match[2], "base64");
        const r = parseByteRangeHeader(opts.rangeHeader, fullBuf.length, maxSliceBytes || fullBuf.length);
        if (!r.satisfiable) return { notFound: true };
        const sliced = r.isPartial ? fullBuf.subarray(r.start, r.end + 1) : fullBuf;
        return {
          contentType: match[1],
          buffer: sliced,
          totalSize: fullBuf.length,
          start: r.start,
          end: r.isPartial ? r.start + sliced.length - 1 : Math.max(0, fullBuf.length - 1),
          isPartial: r.isPartial,
        };
      }
    }
  }

  if (candidateUrl && (candidateUrl.startsWith("fbmedia://") || candidateUrl.startsWith("rtdbmedia://"))) {
    const vaultRes = await fetchFirebaseVaultSliceServer({
      rawUrl: candidateUrl,
      rangeHeader: opts.rangeHeader,
      maxSliceBytes: maxSliceBytes || DEFAULT_VIDEO_SLICE_BYTES,
    });
    if (vaultRes && vaultRes.buffer.length > 0) {
      return vaultRes;
    }
  }

  if (
    candidateUrl &&
    (candidateUrl.startsWith("/api/telegram/file") || candidateUrl.includes("/api/telegram/file?"))
  ) {
    try {
      let mediaId = "";
      let fileId = "";
      let filePath = "";
      let fileName = "";
      try {
        const u = new URL(candidateUrl, "https://local.invalid");
        mediaId = u.searchParams.get("mediaId") || "";
        fileId = u.searchParams.get("fileId") || u.searchParams.get("file_id") || "";
        filePath = u.searchParams.get("path") || "";
        fileName = u.searchParams.get("name") || "";
      } catch {
        const parsed = extractTelegramParamsFromUrl(candidateUrl);
        fileId = parsed?.fileId || "";
        filePath = parsed?.path || "";
        fileName = parsed?.name || "";
      }

      if (mediaId) {
        const sliceRes = await readMediaVaultSlice({
          mediaId,
          rangeHeader: opts.rangeHeader,
          allowFullRead: !opts.isServerless && !opts.rangeHeader,
        });
        if ("buffer" in sliceRes && sliceRes.buffer.length > 0) {
          const ct = detectMimeType({
            fileName: fileName || sliceRes.fileName,
            headerContentType: sliceRes.mimeType,
            sampleBytes: sliceRes.buffer,
          });
          if (isVideoAsset || (ct.startsWith("image/") && !ct.includes("svg"))) {
            return {
              buffer: sliceRes.buffer,
              contentType: ct,
              totalSize: sliceRes.totalSize,
              start: sliceRes.start,
              end: sliceRes.end,
              isPartial: sliceRes.isPartial,
            };
          }
        }
      }

      const token = resolveTelegramBotToken();
      if (token && (fileId || filePath)) {
        let knownFileSize: number | undefined;
        let resolvedPath = filePath;
        if (fileId) {
          const resolved = await resolveTelegramFilePath(fileId, token);
          if (!("error" in resolved)) {
            resolvedPath = resolved.filePath;
            knownFileSize = resolved.fileSize;
          }
        }
        if (isSafeTelegramFilePath(resolvedPath)) {
          const sliceLimit = maxSliceBytes || DEFAULT_VIDEO_SLICE_BYTES;
          const headers: Record<string, string> = {};
          if (isVideoAsset) {
            if (opts.rangeHeader && opts.rangeHeader.startsWith("bytes=")) {
              const total = knownFileSize || 20 * 1024 * 1024;
              const r = parseByteRangeHeader(opts.rangeHeader, total, sliceLimit);
              if (r.satisfiable) {
                headers.Range = `bytes=${r.start}-${r.end}`;
              }
            } else if ((opts.isServerless || (knownFileSize && knownFileSize > sliceLimit)) && sliceLimit > 0) {
              const endByte = knownFileSize ? Math.min(knownFileSize - 1, sliceLimit - 1) : sliceLimit - 1;
              headers.Range = `bytes=0-${endByte}`;
            }
          }

          const fetchTg = async (p: string) => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), isVideoAsset ? 12000 : 5000);
            try {
              return await fetch(`https://api.telegram.org/file/bot${token}/${p}`, {
                headers,
                signal: controller.signal,
              });
            } finally {
              clearTimeout(timer);
            }
          };

          let tgRes = await fetchTg(resolvedPath);
          if (!tgRes.ok && tgRes.status !== 206 && fileId) {
            invalidateTelegramFilePathCache(fileId, token);
            const refreshed = await resolveTelegramFilePath(fileId, token, true);
            if (!("error" in refreshed) && isSafeTelegramFilePath(refreshed.filePath)) {
              resolvedPath = refreshed.filePath;
              tgRes = await fetchTg(resolvedPath);
            }
          }
          if (tgRes.ok || tgRes.status === 206) {
            const rawBuf = Buffer.from(await tgRes.arrayBuffer());
            const ct = detectMimeType({
              fileName,
              filePath: resolvedPath,
              headerContentType: tgRes.headers.get("content-type"),
              sampleBytes: rawBuf,
            });
            const cr = tgRes.headers.get("content-range") || "";
            const crMatch = cr.match(/bytes\s+(\d+)-(\d+)\/(\d+|\*)/i);
            const validMedia = isVideoAsset
              ? ct.startsWith("video/") || (!ct.includes("text/html") && !ct.includes("application/json") && !ct.startsWith("image/") && rawBuf.length > 1024)
              : ct.startsWith("image/") && !ct.includes("svg") && rawBuf.length > 64;
            if (validMedia) {
              const sliceLimit = maxSliceBytes || DEFAULT_VIDEO_SLICE_BYTES;
              if (
                isVideoAsset &&
                tgRes.status !== 206 &&
                (opts.rangeHeader || (sliceLimit > 0 && rawBuf.length > sliceLimit))
              ) {
                const fullLen = rawBuf.length;
                const rSlice = parseByteRangeHeader(opts.rangeHeader, fullLen, sliceLimit);
                if (!rSlice.satisfiable) return { notFound: true };
                const sliced = rSlice.isPartial ? rawBuf.subarray(rSlice.start, rSlice.end + 1) : rawBuf;
                return {
                  buffer: sliced,
                  contentType: ct.startsWith("video/") ? ct : "video/mp4",
                  totalSize: fullLen,
                  start: rSlice.start,
                  end: rSlice.start + sliced.length - 1,
                  isPartial: sliced.length < fullLen || Boolean(opts.rangeHeader),
                };
              }
              return {
                buffer: rawBuf,
                contentType: ct.startsWith("video/") || ct.startsWith("image/") ? ct : isVideoAsset ? "video/mp4" : "image/png",
                ...(crMatch
                  ? {
                      start: Number(crMatch[1]),
                      end: Number(crMatch[2]),
                      totalSize: crMatch[3] === "*" ? undefined : Number(crMatch[3]),
                      isPartial: tgRes.status === 206,
                    }
                  : {}),
              };
            }
          }
        }
      }
    } catch {
      // Fall through to HTTP fetch or local fallback
    }
  }

  if (!isVideoAsset && candidateUrl && candidateUrl.startsWith("/") && !candidateUrl.startsWith("/api/")) {
    try {
      const cleanRel = candidateUrl.split("?")[0].split("#")[0].replace(/^\/+/, "");
      if (cleanRel && !cleanRel.includes("..")) {
        const publicRoot = path.resolve(process.cwd(), "public");
        const targetFile = path.resolve(publicRoot, cleanRel);
        if (
          targetFile.startsWith(`${publicRoot}${path.sep}`) &&
          fs.existsSync(targetFile) &&
          fs.statSync(targetFile).isFile()
        ) {
          const localBuf = fs.readFileSync(targetFile);
          const ct = detectMimeType({ fileName: targetFile, sampleBytes: localBuf });
          if (ct.startsWith("image/") && !ct.includes("svg") && localBuf.length > 64) {
            return { buffer: localBuf, contentType: ct };
          }
        }
      }
    } catch {
      // Fall through to origin fetch if public/ is not bundled in serverless function
    }
    const cleanOrigin = String(opts.origin || "").trim().replace(/\/+$/, "");
    if (cleanOrigin && isSafeRemoteAssetUrl(`${cleanOrigin}${candidateUrl}`)) {
      candidateUrl = `${cleanOrigin}${candidateUrl}`;
    }
  }

  if (candidateUrl && isSafeRemoteAssetUrl(candidateUrl)) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), isVideoAsset ? 15000 : 5000);
      const sliceLimit = maxSliceBytes || DEFAULT_VIDEO_SLICE_BYTES;
      const reqHeaders: Record<string, string> = {
        "User-Agent": "SCHOOL-PLUS-Asset-Resolver/1.0",
      };
      if (isVideoAsset && opts.rangeHeader && opts.rangeHeader.startsWith("bytes=")) {
        const totalHint = 25 * 1024 * 1024;
        const r = parseByteRangeHeader(opts.rangeHeader, totalHint, sliceLimit);
        if (r.satisfiable) {
          reqHeaders.Range = `bytes=${r.start}-${r.end}`;
        }
      }
      const r = await fetch(candidateUrl, {
        redirect: "follow",
        headers: reqHeaders,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (r.ok || r.status === 206) {
        const rawBuf = Buffer.from(await r.arrayBuffer());
        const ct = detectMimeType({
          fileName: candidateUrl.split("?")[0],
          headerContentType: r.headers.get("content-type"),
          sampleBytes: rawBuf,
        });
        const cr = r.headers.get("content-range") || "";
        const crMatch = cr.match(/bytes\s+(\d+)-(\d+)\/(\d+|\*)/i);
        const valid = isVideoAsset
          ? ct.startsWith("video/") || (!ct.includes("text/html") && !ct.includes("application/json") && !ct.startsWith("image/") && rawBuf.length > 1024)
          : ct.startsWith("image/") && !ct.includes("svg") && rawBuf.length > 64;
        if (valid) {
          if (
            isVideoAsset &&
            r.status !== 206 &&
            (opts.rangeHeader || (sliceLimit > 0 && rawBuf.length > sliceLimit))
          ) {
            const fullLen = rawBuf.length;
            const rSlice = parseByteRangeHeader(opts.rangeHeader, fullLen, sliceLimit);
            if (!rSlice.satisfiable) return { notFound: true };
            const sliced = rSlice.isPartial ? rawBuf.subarray(rSlice.start, rSlice.end + 1) : rawBuf;
            return {
              contentType: ct.startsWith("video/") ? ct : "video/mp4",
              buffer: sliced,
              totalSize: fullLen,
              start: rSlice.start,
              end: rSlice.start + sliced.length - 1,
              isPartial: sliced.length < fullLen || Boolean(opts.rangeHeader),
            };
          }
          return {
            contentType: isVideoAsset && !ct.startsWith("video/") ? "video/mp4" : ct,
            buffer: rawBuf,
            ...(crMatch
              ? {
                  start: Number(crMatch[1]),
                  end: Number(crMatch[2]),
                  totalSize: crMatch[3] === "*" ? undefined : Number(crMatch[3]),
                  isPartial: r.status === 206,
                }
              : {}),
          };
        }
      }
    } catch {
      // Fall through to local fallback
    }
  }

  if (opts.strict || isVideoAsset) {
    return { notFound: true };
  }

  return {
    redirectUrl: assetType === "og" ? "/opengraph.jpg" : "/icons/icon-512.png?v=9",
  };
}
