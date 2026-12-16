import localforage from "localforage";
import { doc, getDoc, getDocFromCache } from "firebase/firestore";
import { ref, get } from "firebase/database";
import { db, rtdb } from "../firebase";
import { resolveTelegramUrl } from "../services/telegramStorageService";

const loadingVideoStore = localforage.createInstance({
  name: "nst_school_media_idb",
  storeName: "loading_videos",
  description: "Offline IndexedDB cache for School Loading Screen Intro Videos",
});

interface CachedLoadingVideoRecord {
  sourceUrl: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  cachedAt: number;
}

const SLICE_BYTES = 2 * 1024 * 1024; // Matches /api/telegram/file 2MB serverless slice ceiling
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
const inFlightVideoCaches = new Map<string, Promise<boolean>>();
const inMemoryBlobCache = new Map<string, Blob>();

const hashVideoUrl = (url: string): string => {
  let h = 2166136261;
  for (let i = 0; i < url.length; i++) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
};

const getSchoolCachePrefix = (schoolId?: string | null): string =>
  `loading_video:${(schoolId || "default").trim() || "default"}`;

const getCacheKey = (schoolId?: string | null, canonicalUrl?: string | null): string => {
  const prefix = getSchoolCachePrefix(schoolId);
  const cleanUrl = String(canonicalUrl || "").trim();
  return cleanUrl ? `${prefix}::${hashVideoUrl(cleanUrl)}` : prefix;
};

const canonicalizeVideoUrl = (rawUrl?: string | null): string => {
  const clean = String(rawUrl || "").trim();
  if (!clean) return "";
  return resolveTelegramUrl(clean);
};

export const isFirebaseVaultMediaUrl = (rawUrl?: string | null): boolean => {
  const clean = String(rawUrl || "").trim();
  return clean.startsWith("fbmedia://") || clean.startsWith("rtdbmedia://");
};

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const clean = String(base64 || "").trim();
  const binary = atob(clean);
  const len = binary.length;
  const buf = new ArrayBuffer(len);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function parseFirebaseVaultUrl(rawUrl: string): {
  scheme: "fbmedia" | "rtdbmedia";
  schoolId: string;
  mediaId: string;
} | null {
  const match = rawUrl.match(/^(fbmedia|rtdbmedia):\/\/([^/]+)\/([^?]+)/i);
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

const FIRESTORE_VAULT_TIMEOUT_MS = 4500;
const FIRESTORE_VAULT_BACKOFF_MS = 30000;
let firestoreVaultBackoffUntil = 0;

function normalizeVideoMimeType(rawMime?: string | null, urlHint?: string | null): string {
  const ct = String(rawMime || "").split(";")[0].trim().toLowerCase();
  if (ct.startsWith("video/")) return ct;
  const hint = String(urlHint || "").toLowerCase();
  if (hint.includes(".webm")) return "video/webm";
  if (hint.includes(".mov")) return "video/quicktime";
  return "video/mp4";
}

function withVaultTimeout<T>(promise: Promise<T>, ms = FIRESTORE_VAULT_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Media vault timeout (${ms}ms)`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function fetchFirebaseVaultVideoBlob(sourceUrl: string): Promise<Blob | null> {
  const parsed = parseFirebaseVaultUrl(sourceUrl);
  if (!parsed) return null;
  const { scheme, schoolId, mediaId } = parsed;

  const getFirestoreDocFast = async (docPath: string) => {
    if (!db) return null;
    const dRef = doc(db, docPath);
    try {
      const cached = await getDocFromCache(dRef);
      if (cached.exists()) return cached;
    } catch {}
    if (Date.now() < firestoreVaultBackoffUntil) {
      throw new Error("Firestore vault in cooldown");
    }
    try {
      return await withVaultTimeout(getDoc(dRef), FIRESTORE_VAULT_TIMEOUT_MS);
    } catch (err) {
      firestoreVaultBackoffUntil = Date.now() + FIRESTORE_VAULT_BACKOFF_MS;
      throw err;
    }
  };

  const tryFirestore = async (): Promise<Blob | null> => {
    if (!db) return null;
    const metaSnap = await getFirestoreDocFast(`schools/${schoolId}/media_vault/${mediaId}`);
    if (!metaSnap || !metaSnap.exists()) return null;
    const meta = metaSnap.data() as any;
    const mimeType = String(meta?.mimeType || "video/mp4");
    if (meta?.data && typeof meta.data === "string") {
      return new Blob([base64ToUint8Array(meta.data)], { type: mimeType });
    }
    const count = Number(meta?.chunkCount || 0);
    if (!Number.isInteger(count) || count < 1 || count > 128) return null;
    const parts: BlobPart[] = [];
    for (let i = 0; i < count; i += 10) {
      const batch = Array.from({ length: Math.min(10, count - i) }, (_, off) => i + off);
      const snaps = await Promise.all(
        batch.map((idx) => getFirestoreDocFast(`schools/${schoolId}/media_vault/${mediaId}__c${idx}`))
      );
      for (const s of snaps) {
        if (!s || !s.exists()) return null;
        const cData = (s.data() as any)?.data;
        if (!cData || typeof cData !== "string") return null;
        parts.push(base64ToUint8Array(cData));
      }
    }
    const assembled = new Blob(parts, { type: mimeType });
    return assembled.size > 0 ? assembled : null;
  };

  const tryRtdb = async (): Promise<Blob | null> => {
    if (!rtdb) return null;
    const rootSnap = await withVaultTimeout(
      get(ref(rtdb, `schools/${schoolId}/media_vault/${mediaId}`)),
      FIRESTORE_VAULT_TIMEOUT_MS
    );
    if (!rootSnap.exists()) return null;
    const val = rootSnap.val() as any;
    const meta = val?.meta || val;
    const mimeType = String(meta?.mimeType || "video/mp4");
    if (meta?.data && typeof meta.data === "string") {
      return new Blob([base64ToUint8Array(meta.data)], { type: mimeType });
    }
    const count = Number(meta?.chunkCount || 0);
    const chunksObj = val?.chunks || {};
    if (!Number.isInteger(count) || count < 1 || count > 128) return null;
    const parts: BlobPart[] = [];
    for (let idx = 0; idx < count; idx++) {
      const chunkRec = Array.isArray(chunksObj) ? chunksObj[idx] : chunksObj[String(idx)];
      const cData = chunkRec?.data;
      if (!cData || typeof cData !== "string") return null;
      parts.push(base64ToUint8Array(cData));
    }
    const assembled = new Blob(parts, { type: mimeType });
    return assembled.size > 0 ? assembled : null;
  };

  try {
    if (scheme === "fbmedia") {
      try {
        const fsBlob = await tryFirestore();
        if (fsBlob) return fsBlob;
      } catch (fsErr) {
        console.warn("[loadingVideoCache] Firestore vault read failed/timed out:", fsErr);
      }
      return await tryRtdb();
    }
    try {
      const rtdbBlob = await tryRtdb();
      if (rtdbBlob) return rtdbBlob;
    } catch (rtdbErr) {
      console.warn("[loadingVideoCache] RTDB vault read failed/timed out:", rtdbErr);
    }
    return await tryFirestore();
  } catch (err) {
    console.warn("[loadingVideoCache] Firebase vault video read failed:", err);
    return null;
  }
}

async function fetchCompleteVideoBlob(sourceUrl: string): Promise<Blob | null> {
  const targetUrl = canonicalizeVideoUrl(sourceUrl);
  if (!targetUrl || targetUrl.startsWith("blob:")) return null;

  if (isFirebaseVaultMediaUrl(targetUrl)) {
    return await fetchFirebaseVaultVideoBlob(targetUrl);
  }

  if (targetUrl.startsWith("data:")) {
    const res = await fetch(targetUrl);
    return res.ok ? await res.blob() : null;
  }

  const firstRes = await fetch(targetUrl, {
    credentials: "same-origin",
  });
  if (!firstRes.ok && firstRes.status !== 206) {
    return null;
  }

  const contentType = normalizeVideoMimeType(firstRes.headers.get("content-type"), targetUrl);
  const contentRange = firstRes.headers.get("content-range") || "";
  const firstBuf = await firstRes.arrayBuffer();

  // Single full response (<= 3.2MB or static CDN)
  if (firstRes.status === 200 || !contentRange.includes("/")) {
    const blob = new Blob([firstBuf], { type: contentType });
    return blob.size > 0 ? blob : null;
  }

  // Range-chunked response from /api/telegram/file for files > 3.2MB
  const rangeMatch = contentRange.match(/bytes\s+(\d+)-(\d+)\/(\d+)/i);
  if (!rangeMatch) {
    const blob = new Blob([firstBuf], { type: contentType });
    return blob.size > 0 ? blob : null;
  }

  const totalSize = Number(rangeMatch[3] || 0);
  if (!Number.isFinite(totalSize) || totalSize <= 0 || totalSize > MAX_VIDEO_BYTES) {
    return null;
  }

  const chunks: ArrayBuffer[] = [firstBuf];
  let nextOffset = Number(rangeMatch[2]) + 1;

  while (nextOffset < totalSize) {
    const endOffset = Math.min(totalSize - 1, nextOffset + SLICE_BYTES - 1);
    const sliceRes = await fetch(targetUrl, {
      credentials: "same-origin",
      headers: {
        Range: `bytes=${nextOffset}-${endOffset}`,
      },
    });
    if (!sliceRes.ok && sliceRes.status !== 206) {
      return null;
    }
    const sliceBuf = await sliceRes.arrayBuffer();
    if (sliceBuf.byteLength === 0) {
      return null;
    }
    chunks.push(sliceBuf);
    nextOffset += sliceBuf.byteLength;
  }

  const finalBlob = new Blob(chunks, { type: contentType });
  return finalBlob.size > 0 ? finalBlob : null;
}

const extractMediaToken = (url: string): string => {
  const vaultParsed = parseFirebaseVaultUrl(url);
  if (vaultParsed) return `${vaultParsed.scheme}://${vaultParsed.schoolId}/${vaultParsed.mediaId}`;
  const tgFileMatch = url.match(/[?&]fileId=([^&]+)/i);
  if (tgFileMatch?.[1]) {
    try { return `tg_file:${decodeURIComponent(tgFileMatch[1])}`; } catch { return `tg_file:${tgFileMatch[1]}`; }
  }
  const tgMediaMatch = url.match(/[?&]mediaId=([^&]+)/i);
  if (tgMediaMatch?.[1]) {
    try { return `tg_media:${decodeURIComponent(tgMediaMatch[1])}`; } catch { return `tg_media:${tgMediaMatch[1]}`; }
  }
  return "";
};

const isMatchingVideoSource = (candidateUrl?: string | null, targetCanonical?: string): boolean => {
  if (!candidateUrl || !targetCanonical) return false;
  if (candidateUrl === targetCanonical) return true;
  const tToken = extractMediaToken(targetCanonical);
  if (tToken && extractMediaToken(candidateUrl) === tToken) return true;
  return false;
};

export function getCachedLoadingVideoBlobUrlSync(
  sourceUrl?: string | null,
  _schoolId?: string | null
): { objectUrl: string; sizeBytes: number } | null {
  const canonicalUrl = canonicalizeVideoUrl(sourceUrl);
  if (!canonicalUrl) return null;

  let blob = inMemoryBlobCache.get(canonicalUrl);
  if ((!blob || blob.size === 0) && typeof window !== "undefined") {
    const preCache = (window as any).__spPreloadedVideoCache as Record<string, Blob> | undefined;
    if (preCache && typeof preCache === "object") {
      const directPre = preCache[canonicalUrl];
      if (directPre instanceof Blob && directPre.size > 0) {
        blob = directPre;
        inMemoryBlobCache.set(canonicalUrl, blob);
      } else {
        for (const [k, b] of Object.entries(preCache)) {
          if (b instanceof Blob && b.size > 0 && isMatchingVideoSource(k, canonicalUrl)) {
            blob = b;
            inMemoryBlobCache.set(canonicalUrl, blob);
            break;
          }
        }
      }
    }
  }

  if (!blob || blob.size === 0) return null;
  return { objectUrl: URL.createObjectURL(blob), sizeBytes: blob.size };
}

/**
 * Checks IndexedDB for an already-cached video Blob for this school + URL.
 * Returns a local blob: ObjectURL (0 MB network cost) or null if not cached yet.
 */
export async function getCachedLoadingVideoBlobUrl(
  sourceUrl?: string | null,
  schoolId?: string | null
): Promise<{ objectUrl: string; sizeBytes: number } | null> {
  const canonicalUrl = canonicalizeVideoUrl(sourceUrl);
  if (!canonicalUrl) return null;

  const syncHit = getCachedLoadingVideoBlobUrlSync(canonicalUrl, schoolId);
  if (syncHit) return syncHit;

  try {
    const exactKey = getCacheKey(schoolId, canonicalUrl);
    let record = await loadingVideoStore.getItem<CachedLoadingVideoRecord>(exactKey);
    if (!record || !isMatchingVideoSource(record.sourceUrl, canonicalUrl) || !(record.blob instanceof Blob) || record.blob.size === 0) {
      const allKeys = await loadingVideoStore.keys();
      for (const k of allKeys) {
        if (!k.startsWith("loading_video:")) continue;
        const candidate = await loadingVideoStore.getItem<CachedLoadingVideoRecord>(k);
        if (candidate && isMatchingVideoSource(candidate.sourceUrl, canonicalUrl) && candidate.blob instanceof Blob && candidate.blob.size > 0) {
          record = candidate;
          break;
        }
      }
    }
    if (
      record &&
      isMatchingVideoSource(record.sourceUrl, canonicalUrl) &&
      record.blob instanceof Blob &&
      record.blob.size > 0
    ) {
      inMemoryBlobCache.set(canonicalUrl, record.blob);
      return {
        objectUrl: URL.createObjectURL(record.blob),
        sizeBytes: record.blob.size,
      };
    }
  } catch (err) {
    console.warn("[loadingVideoCache] IndexedDB read failed:", err);
  }
  return null;
}

/**
 * Caches the loading screen video into IndexedDB so repeat launches use 0 MB data.
 * Accepts an optional preloaded Blob (e.g. immediately after admin uploads a file).
 */
export async function cacheLoadingVideo(
  sourceUrl?: string | null,
  schoolId?: string | null,
  preloadedBlob?: Blob | null,
  slotHint: "first" | "repeat" = "first"
): Promise<boolean> {
  const canonicalUrl = canonicalizeVideoUrl(sourceUrl);
  if (!canonicalUrl) return false;

  const key = getCacheKey(schoolId, canonicalUrl);
  const dedupeKey = key;
  const existingTask = inFlightVideoCaches.get(dedupeKey);
  if (existingTask) return existingTask;

  const task = (async () => {
    try {
      const existing = await loadingVideoStore.getItem<CachedLoadingVideoRecord>(key);
      if (
        existing &&
        existing.sourceUrl === canonicalUrl &&
        existing.blob instanceof Blob &&
        existing.blob.size > 0
      ) {
        return true;
      }

      const blob =
        preloadedBlob instanceof Blob && preloadedBlob.size > 0
          ? preloadedBlob
          : await fetchCompleteVideoBlob(canonicalUrl);

      if (!blob || blob.size === 0 || blob.size > MAX_VIDEO_BYTES) {
        return false;
      }

      const safeMime = normalizeVideoMimeType(blob.type, canonicalUrl);
      const normalizedBlob = blob.type === safeMime ? blob : new Blob([blob], { type: safeMime });
      const record: CachedLoadingVideoRecord = {
        sourceUrl: canonicalUrl,
        blob: normalizedBlob,
        mimeType: safeMime,
        sizeBytes: normalizedBlob.size,
        cachedAt: Date.now(),
      };
      inMemoryBlobCache.set(canonicalUrl, normalizedBlob);
      await loadingVideoStore.setItem(key, record);
      try {
        const nativeBridge = typeof window !== "undefined" ? (window as any).LifeMakerAndroid : null;
        if (
          nativeBridge &&
          typeof nativeBridge.saveNativeBootVideoBase64 === "function" &&
          (isFirebaseVaultMediaUrl(canonicalUrl) || preloadedBlob instanceof Blob) &&
          normalizedBlob.size <= 8 * 1024 * 1024
        ) {
          const reader = new FileReader();
          reader.onloadend = () => {
            try {
              const resStr = typeof reader.result === "string" ? reader.result : "";
              if (resStr) {
                nativeBridge.saveNativeBootVideoBase64(slotHint, resStr, canonicalUrl);
              }
            } catch {}
          };
          reader.readAsDataURL(normalizedBlob);
        }
      } catch {}
      return true;
    } catch (err) {
      console.warn("[loadingVideoCache] Failed caching loading video:", err);
      return false;
    } finally {
      inFlightVideoCaches.delete(dedupeKey);
    }
  })();

  inFlightVideoCaches.set(dedupeKey, task);
  return task;
}

export async function clearCachedLoadingVideo(
  schoolId?: string | null,
  sourceUrl?: string | null
): Promise<void> {
  try {
    const canonicalUrl = canonicalizeVideoUrl(sourceUrl);
    if (canonicalUrl) {
      await loadingVideoStore.removeItem(getCacheKey(schoolId, canonicalUrl));
      return;
    }
    const prefix = getSchoolCachePrefix(schoolId);
    const allKeys = await loadingVideoStore.keys();
    await Promise.all(
      allKeys
        .filter((k) => k === prefix || k.startsWith(`${prefix}::`))
        .map((k) => loadingVideoStore.removeItem(k))
    );
  } catch {}
}

export async function resolvePlayableLoadingVideoUrl(
  sourceUrl?: string | null,
  schoolId?: string | null
): Promise<{ url: string; isObjectUrl: boolean } | null> {
  const canonicalUrl = canonicalizeVideoUrl(sourceUrl);
  if (!canonicalUrl) return null;

  const cached = await getCachedLoadingVideoBlobUrl(canonicalUrl, schoolId);
  if (cached?.objectUrl) {
    return { url: cached.objectUrl, isObjectUrl: true };
  }

  if (isFirebaseVaultMediaUrl(canonicalUrl)) {
    const ok = await cacheLoadingVideo(canonicalUrl, schoolId);
    if (ok) {
      const ready = await getCachedLoadingVideoBlobUrl(canonicalUrl, schoolId);
      if (ready?.objectUrl) {
        return { url: ready.objectUrl, isObjectUrl: true };
      }
    }
    return null;
  }

  void cacheLoadingVideo(canonicalUrl, schoolId);
  return { url: canonicalUrl, isObjectUrl: false };
}

function resolveAbsoluteMediaUrlForNative(rawUrl?: string | null): string {
  const clean = String(rawUrl || "").trim();
  if (!clean) return "";
  if (isFirebaseVaultMediaUrl(clean)) return clean;
  const resolved = resolveTelegramUrl(clean);
  if (resolved.startsWith("/") && typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}${resolved}`;
  }
  return resolved;
}

export function syncNativeBootBrandingPayload(payload: {
  schoolId?: string | null;
  schoolName?: string | null;
  schoolLogoUrl?: string | null;
  developerName?: string | null;
  loadingVideoEnabled?: boolean;
  firstVideoUrl?: string | null;
  repeatVideoUrl?: string | null;
}): void {
  if (typeof window === "undefined") return;
  try {
    const bridge = (window as any).LifeMakerAndroid;
    if (!bridge || typeof bridge.syncNativeBootBranding !== "function") return;
    bridge.syncNativeBootBranding(
      JSON.stringify({
        schoolId: String(payload.schoolId || "").trim(),
        schoolName: String(payload.schoolName || "").trim(),
        schoolLogoUrl: resolveAbsoluteMediaUrlForNative(payload.schoolLogoUrl),
        developerName: payload.developerName === undefined ? undefined : String(payload.developerName || "").trim(),
        loadingVideoEnabled: payload.loadingVideoEnabled !== false,
        firstVideoUrl: resolveAbsoluteMediaUrlForNative(payload.firstVideoUrl),
        repeatVideoUrl: resolveAbsoluteMediaUrlForNative(payload.repeatVideoUrl),
      })
    );
  } catch {}
}

export function probeVideoPlayability(
  file: File
): Promise<{ ok: boolean; duration?: number; error?: string }> {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    return Promise.resolve({ ok: true });
  }
  return new Promise((resolve) => {
    const objUrl = URL.createObjectURL(file);
    const vid = document.createElement("video");
    let settled = false;
    const finish = (res: { ok: boolean; duration?: number; error?: string }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        vid.removeAttribute("src");
        vid.load();
      } catch {}
      try {
        URL.revokeObjectURL(objUrl);
      } catch {}
      resolve(res);
    };
    const timer = window.setTimeout(() => {
      finish({ ok: true });
    }, 3500);
    vid.preload = "metadata";
    vid.muted = true;
    vid.playsInline = true;
    vid.onloadedmetadata = () => {
      const hasVideoTrack = (vid.videoWidth || 0) > 0 && (vid.videoHeight || 0) > 0;
      const dur = Number.isFinite(vid.duration) ? vid.duration : undefined;
      if (!hasVideoTrack) {
        finish({ ok: false, error: "Audio-only ya unsupported video codec (H.265/HEVC)" });
      } else {
        finish({ ok: true, duration: dur });
      }
    };
    vid.onerror = () => {
      finish({ ok: false, error: "Unsupported video codec (kripya MP4 H.264 upload karein)" });
    };
    vid.src = objUrl;
  });
}
