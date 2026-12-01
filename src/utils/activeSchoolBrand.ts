import { getSchoolCacheSync } from "./schoolIndexedDb";
import { getSavedSchoolLogo, isAppLogo } from "./schoolLogoUtils";

export interface ActiveSchoolBrand {
  schoolId: string;
  name: string;
  tagline: string;
  logoUrl: string;
  hasCustomLogo: boolean;
  developerName: string;
  loadingVideoUrl: string;
  loadingRepeatVideoUrl: string;
}

const ACTIVE_SCHOOL_NAME_KEY = "nst_active_school_name";
const ACTIVE_SCHOOL_TAGLINE_KEY = "nst_active_school_tagline";
const ACTIVE_SCHOOL_DEV_NAME_KEY = "nst_active_school_developer_name";
const ACTIVE_SCHOOL_VIDEO_KEY = "nst_active_school_loading_video_url";
const ACTIVE_SCHOOL_REPEAT_VIDEO_KEY = "nst_active_school_loading_repeat_video_url";
const FIRST_BOOT_VIDEO_SEEN_PREFIX = "nst_first_boot_video_seen_";
const FIRST_BOOT_VIDEO_SEEN_DEVICE_KEY = "nst_first_boot_video_seen_device";

export function hasSeenFirstBootVideo(schoolId?: string | null): boolean {
  if (typeof window === "undefined") return false;
  try {
    const cleanId = String(schoolId || "").trim();
    if (cleanId && localStorage.getItem(`${FIRST_BOOT_VIDEO_SEEN_PREFIX}${cleanId}`) === "1") {
      return true;
    }
    return localStorage.getItem(FIRST_BOOT_VIDEO_SEEN_DEVICE_KEY) === "1";
  } catch {
    return false;
  }
}

export function markFirstBootVideoSeen(schoolId?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const cleanId = String(schoolId || "").trim();
    if (cleanId) {
      localStorage.setItem(`${FIRST_BOOT_VIDEO_SEEN_PREFIX}${cleanId}`, "1");
    }
    localStorage.setItem(FIRST_BOOT_VIDEO_SEEN_DEVICE_KEY, "1");
  } catch {}
}

export function selectLaunchBootVideo(params: {
  schoolId?: string | null;
  firstVideoUrl?: string | null;
  repeatVideoUrl?: string | null;
  forceRepeat?: boolean;
}): { url: string; slot: "first" | "repeat" | "none" } {
  const firstUrl = String(params.firstVideoUrl || "").trim();
  const repeatUrl = String(params.repeatVideoUrl || "").trim();
  const seenFirst = Boolean(params.forceRepeat) || hasSeenFirstBootVideo(params.schoolId);

  if (!seenFirst) {
    if (firstUrl) return { url: firstUrl, slot: "first" };
    if (repeatUrl) return { url: repeatUrl, slot: "repeat" };
    return { url: "", slot: "none" };
  }

  if (repeatUrl) return { url: repeatUrl, slot: "repeat" };
  if (firstUrl) return { url: firstUrl, slot: "first" };
  return { url: "", slot: "none" };
}

export function persistActiveSchoolBrand(brand?: {
  id?: string | null;
  name?: string | null;
  tagline?: string | null;
  developerName?: string | null;
  loadingVideoUrl?: string | null;
  loadingRepeatVideoUrl?: string | null;
}) {
  if (typeof window === "undefined" || !brand) return;
  try {
    const cleanId = String(brand.id || "").trim();
    const cleanName = String(brand.name || "").trim();
    const cleanTagline = String(brand.tagline || "").trim();
    const cleanDev = String(brand.developerName || "").trim();
    const cleanVideo = String(brand.loadingVideoUrl || "").trim();
    const cleanRepeatVideo = String(brand.loadingRepeatVideoUrl || "").trim();
    if (cleanId) localStorage.setItem("nst_active_school_id", cleanId);
    if (cleanName) localStorage.setItem(ACTIVE_SCHOOL_NAME_KEY, cleanName);
    if (cleanTagline) localStorage.setItem(ACTIVE_SCHOOL_TAGLINE_KEY, cleanTagline);
    if (brand.developerName !== undefined) {
      if (cleanDev) {
        localStorage.setItem(ACTIVE_SCHOOL_DEV_NAME_KEY, cleanDev);
      } else {
        localStorage.removeItem(ACTIVE_SCHOOL_DEV_NAME_KEY);
      }
    }
    if (brand.loadingVideoUrl !== undefined) {
      if (cleanVideo) {
        localStorage.setItem(ACTIVE_SCHOOL_VIDEO_KEY, cleanVideo);
      } else {
        localStorage.removeItem(ACTIVE_SCHOOL_VIDEO_KEY);
      }
    }
    if (brand.loadingRepeatVideoUrl !== undefined) {
      if (cleanRepeatVideo) {
        localStorage.setItem(ACTIVE_SCHOOL_REPEAT_VIDEO_KEY, cleanRepeatVideo);
      } else {
        localStorage.removeItem(ACTIVE_SCHOOL_REPEAT_VIDEO_KEY);
      }
    }
  } catch {}
}

export function resolveActiveSchoolBrand(overrides?: {
  schoolId?: string | null;
  schoolName?: string | null;
  schoolLogoUrl?: string | null;
  schoolTagline?: string | null;
  developerName?: string | null;
  loadingVideoUrl?: string | null;
  loadingRepeatVideoUrl?: string | null;
}): ActiveSchoolBrand {
  let resolvedId = String(overrides?.schoolId || "").trim();
  let resolvedName = String(overrides?.schoolName || "").trim();
  let resolvedTagline = String(overrides?.schoolTagline || "").trim();
  let resolvedDevName = String(overrides?.developerName || "").trim();
  let resolvedVideoUrl = String(overrides?.loadingVideoUrl || "").trim();
  let resolvedRepeatVideoUrl = String(overrides?.loadingRepeatVideoUrl || "").trim();
  let rawLogo = String(overrides?.schoolLogoUrl || "").trim();

  if (typeof window !== "undefined") {
    try {
      const userRaw = localStorage.getItem("nst_current_user");
      if (userRaw) {
        const parsedUser = JSON.parse(userRaw);
        if (!resolvedId && parsedUser?.schoolId) {
          resolvedId = String(parsedUser.schoolId).trim();
        }
        if (!resolvedName && (!overrides?.schoolId || parsedUser?.schoolId === overrides.schoolId) && parsedUser?.schoolName) {
          resolvedName = String(parsedUser.schoolName).trim();
        }
      }

      if (!resolvedId) {
        resolvedId =
          String(
            localStorage.getItem("nst_active_school_id") ||
              localStorage.getItem("selectedPublicSchoolId") ||
              ""
          ).trim();
      }

      const storedActiveId = String(localStorage.getItem("nst_active_school_id") || "").trim();
      const canUseActiveStorage = !resolvedId || !storedActiveId || storedActiveId === resolvedId;

      if (canUseActiveStorage) {
        if (!resolvedName) {
          resolvedName = String(localStorage.getItem(ACTIVE_SCHOOL_NAME_KEY) || "").trim();
        }

        if (!resolvedTagline) {
          resolvedTagline = String(localStorage.getItem(ACTIVE_SCHOOL_TAGLINE_KEY) || "").trim();
        }

        if (!resolvedDevName) {
          resolvedDevName = String(localStorage.getItem(ACTIVE_SCHOOL_DEV_NAME_KEY) || "").trim();
        }

        if (overrides?.loadingVideoUrl === undefined && !resolvedVideoUrl) {
          resolvedVideoUrl = String(localStorage.getItem(ACTIVE_SCHOOL_VIDEO_KEY) || "").trim();
        }

        if (overrides?.loadingRepeatVideoUrl === undefined && !resolvedRepeatVideoUrl) {
          resolvedRepeatVideoUrl = String(localStorage.getItem(ACTIVE_SCHOOL_REPEAT_VIDEO_KEY) || "").trim();
        }
      }
    } catch {}
  }

  try {
    const cachedSchools = getSchoolCacheSync<any[]>("nst_schools_local_cache", []);
    if (Array.isArray(cachedSchools) && cachedSchools.length > 0) {
      const matched =
        (resolvedId &&
          cachedSchools.find(
            (s) => s?.id === resolvedId || s?.code === resolvedId
          )) ||
        (cachedSchools.length === 1 ? cachedSchools[0] : undefined);

      if (matched) {
        if (!resolvedId && matched.id) resolvedId = String(matched.id).trim();
        if (!resolvedName && matched.name) resolvedName = String(matched.name).trim();
        if (!resolvedTagline) {
          resolvedTagline = String(
            matched.tagline || matched.websiteConfig?.heroSubheadline || ""
          ).trim();
        }
        if (!resolvedDevName && matched.apkDeveloperName) {
          resolvedDevName = String(matched.apkDeveloperName).trim();
        }
        if (matched.websiteConfig?.loadingScreenVideoEnabled === false) {
          if (overrides?.loadingVideoUrl === undefined) resolvedVideoUrl = "";
          if (overrides?.loadingRepeatVideoUrl === undefined) resolvedRepeatVideoUrl = "";
        } else {
          if (overrides?.loadingVideoUrl === undefined && !resolvedVideoUrl && matched.websiteConfig?.loadingScreenVideoUrl) {
            resolvedVideoUrl = String(matched.websiteConfig.loadingScreenVideoUrl).trim();
          }
          if (overrides?.loadingRepeatVideoUrl === undefined && !resolvedRepeatVideoUrl && matched.websiteConfig?.loadingScreenRepeatVideoUrl) {
            resolvedRepeatVideoUrl = String(matched.websiteConfig.loadingScreenRepeatVideoUrl).trim();
          }
        }
        if (!rawLogo && matched.logoUrl) {
          rawLogo = String(matched.logoUrl).trim();
        }
      }
    }
  } catch {}

  const savedLogo = getSavedSchoolLogo(rawLogo, resolvedId || undefined);
  const candidateLogo = savedLogo || (rawLogo && !isAppLogo(rawLogo) ? rawLogo : "");
  const hasCustomLogo = Boolean(candidateLogo && !isAppLogo(candidateLogo));

  return {
    schoolId: resolvedId,
    name: resolvedName,
    tagline: resolvedTagline,
    logoUrl: hasCustomLogo ? candidateLogo : "/branding/schoolplus-splash-logo.png?v=7",
    hasCustomLogo,
    developerName: resolvedDevName,
    loadingVideoUrl: resolvedVideoUrl,
    loadingRepeatVideoUrl: resolvedRepeatVideoUrl,
  };
}
