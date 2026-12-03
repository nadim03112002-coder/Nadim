/**
 * Telegram Cloud Storage Service
 * Media Storage backed by @PothiaAppBot via secure server-side proxy.
 *
 * Architecture:
 * - Browser uploads binary media to /api/telegram/upload
 * - Bot Token & Channel ID stay strictly on server-side (process.env.TELEGRAM_BOT_TOKEN / TELEGRAM_STORAGE_CHAT_ID)
 * - Files are served permanently via /api/telegram/file?fileId=... with CORS, Range requests & auto-refreshing file_path
 */

import { doc, setDoc } from 'firebase/firestore';
import { ref, set } from 'firebase/database';
import { db, rtdb } from '../firebase';
import { sbSetDocument } from './supabaseDbAdapter';
import { authFetch, fetchAnonymousUploadSessionToken, getFirebaseAuthHeaders } from '../utils/authFetch';

const _env = (typeof import.meta !== 'undefined' && (import.meta as any).env) || {};

function normalizeClientChatId(raw?: string | null): string {
  const clean = String(raw || '').trim().replace(/^["'`]+|["'`]+$/g, '').trim();
  if (!clean) return '';
  const urlMatch = clean.match(/t\.me\/(?:boost\?(?:[^#]*&)?c=|c\/)(\d{6,16})/i);
  if (urlMatch?.[1]) return `-100${urlMatch[1]}`;
  if (/^100\d{9,15}$/.test(clean)) return `-${clean}`;
  return clean;
}

export const DEFAULT_STORAGE_CHAT_ID = normalizeClientChatId(_env.VITE_TELEGRAM_STORAGE_CHAT_ID);
export const DEFAULT_CHAT_CHANNEL_ID = normalizeClientChatId(_env.VITE_TELEGRAM_CHAT_CHANNEL_ID);
export const TELEGRAM_CHAT_INVITE_LINK = 'https://t.me/+p0aIY7YWgGxhYzk1';
const STORAGE_CHAT_KEY = 'nst_telegram_storage_chat_id';

// Telegram Bot API `getFile` strictly rejects downloading/streaming any file > 20MB.
export const TELEGRAM_MAX_FILE_SIZE_BYTES = Math.floor(19.5 * 1024 * 1024);
// Vercel serverless functions cap request bodies at 4.5MB; files above 3.5MB use chunked staging -> Telegram.
const SERVER_PROXY_SAFE_BYTES = Math.floor(3.5 * 1024 * 1024);
const TELEGRAM_STAGE_CHUNK_BYTES = 750 * 1024;
const MEDIA_VAULT_CHUNK_BYTES = 512 * 1024;
const FIREBASE_VAULT_CHUNK_BYTES = 480 * 1024;

export interface TelegramUploadResult {
  url: string;
  fileId: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  directUrl?: string;
  storage?: 'telegram' | 'vault';
}

export interface UploadOptions {
  fileName?: string;
  caption?: string;
  type?: 'image' | 'video' | 'audio' | 'pdf' | 'document';
  chatId?: string;
  schoolId?: string;
  timeoutMs?: number;
  onProgress?: (percent: number) => void;
}

/**
 * Gets primary storage chat ID (local override -> channel ID -> storage chat ID)
 */
export const getTelegramStorageChatId = (): string => {
  try {
    const stored = normalizeClientChatId(localStorage.getItem(STORAGE_CHAT_KEY));
    if (stored) return stored;
  } catch {}
  return DEFAULT_CHAT_CHANNEL_ID || DEFAULT_STORAGE_CHAT_ID;
};

/**
 * Returns ordered list of valid Telegram storage chat candidates (channel first, then DM/user chat)
 */
export const getTelegramChatCandidates = (explicitChatId?: string): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (raw?: string) => {
    const clean = normalizeClientChatId(raw);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  };
  add(explicitChatId);
  try {
    add(localStorage.getItem(STORAGE_CHAT_KEY));
  } catch {}
  add(DEFAULT_CHAT_CHANNEL_ID);
  add(DEFAULT_STORAGE_CHAT_ID);
  const priority = (id: string) => (id.startsWith('-100') ? 0 : id.startsWith('-') ? 1 : 2);
  return out.sort((a, b) => priority(a) - priority(b));
};

/**
 * Sets custom storage channel/chat ID
 */
export const setTelegramStorageChatId = (chatId: string) => {
  try {
    const clean = normalizeClientChatId(chatId);
    if (clean) {
      localStorage.setItem(STORAGE_CHAT_KEY, clean);
    } else {
      localStorage.removeItem(STORAGE_CHAT_KEY);
    }
  } catch {}
};

/**
 * Converts a base64 Data URL or string to a Blob
 */
export function dataUrlToBlob(dataUrl: string, defaultMime = 'image/jpeg'): Blob {
  const parts = dataUrl.split(';base64,');
  const mime = parts[0]?.replace('data:', '') || defaultMime;
  const byteString = atob(parts[1] || parts[0]);
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }
  return new Blob([ab], { type: mime });
}

/**
 * Builds a permanent, non-expiring URL backed by Telegram's immutable file_id.
 */
export function buildPermanentTelegramUrl(fileId: string, fileName?: string): string {
  const cleanId = String(fileId || '').trim();
  if (!cleanId) return '';
  const nameParam = fileName ? `&name=${encodeURIComponent(fileName)}` : '';
  return `/api/telegram/file?fileId=${encodeURIComponent(cleanId)}${nameParam}`;
}

const UPLOADED_IMAGE_PREVIEW_MAP = new Map<string, string>();

export function cacheUploadedMediaPreview(permanentUrl: string, blob: Blob): void {
  try {
    if (
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function' ||
      !permanentUrl ||
      !blob ||
      blob.size === 0 ||
      !blob.type.startsWith('image/')
    ) {
      return;
    }
    const key = resolveTelegramUrl(permanentUrl);
    if (!key) return;
    const existing = UPLOADED_IMAGE_PREVIEW_MAP.get(key);
    if (existing) return;
    if (UPLOADED_IMAGE_PREVIEW_MAP.size >= 40) {
      const oldestKey = UPLOADED_IMAGE_PREVIEW_MAP.keys().next().value;
      if (oldestKey) {
        const oldUrl = UPLOADED_IMAGE_PREVIEW_MAP.get(oldestKey);
        UPLOADED_IMAGE_PREVIEW_MAP.delete(oldestKey);
        if (oldUrl) {
          try { URL.revokeObjectURL(oldUrl); } catch {}
        }
      }
    }
    UPLOADED_IMAGE_PREVIEW_MAP.set(key, URL.createObjectURL(blob));
  } catch {}
}

export function getCachedMediaPreviewUrl(rawUrl?: string | null): string {
  if (!rawUrl) return '';
  const key = resolveTelegramUrl(String(rawUrl));
  return UPLOADED_IMAGE_PREVIEW_MAP.get(key) || '';
}

/**
 * Resolves Telegram and media URLs for browser loading.
 * Preserves permanent /api/telegram/file?fileId=... URLs untouched so links never expire.
 */
export function resolveTelegramUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
  const trimmed = rawUrl.trim();
  if (!trimmed) return trimmed;

  if (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('data:video/') ||
    trimmed.startsWith('data:audio/') ||
    trimmed.startsWith('data:application/pdf') ||
    trimmed.startsWith('fbmedia://') ||
    trimmed.startsWith('rtdbmedia://')
  ) {
    return trimmed;
  }

  if (trimmed.startsWith('/api/telegram/file')) {
    return trimmed;
  }

  if (
    trimmed.includes('/api/telegram/file') &&
    (trimmed.includes('fileId=') || trimmed.includes('mediaId='))
  ) {
    try {
      const idx = trimmed.indexOf('/api/telegram/file');
      return trimmed.slice(idx);
    } catch {}
  }

  if (trimmed.startsWith('https://t.me/') || trimmed.startsWith('http://t.me/')) {
    return trimmed;
  }

  return trimmed;
}

/**
 * Resilient <img> onError handler for Telegram & Media Vault images:
 * retries transient 429/502/propagation delays before falling back to local session preview.
 */
export function handleTelegramImageError(
  img: HTMLImageElement,
  rawUrl?: string | null,
  onFinalFail?: () => void
): void {
  const baseUrl = resolveTelegramUrl(String(rawUrl || img.getAttribute('src') || ''));
  if (!baseUrl || baseUrl.startsWith('data:') || baseUrl.startsWith('blob:')) {
    onFinalFail?.();
    return;
  }

  const attempt = Number(img.dataset.tgRetryCount || '0');
  if (attempt < 2) {
    const nextAttempt = attempt + 1;
    img.dataset.tgRetryCount = String(nextAttempt);
    const delayMs = nextAttempt === 1 ? 800 : 1800;
    const sep = baseUrl.includes('?') ? '&' : '?';
    setTimeout(() => {
      if (!img.isConnected) return;
      img.src = `${baseUrl}${sep}_rt=${nextAttempt}`;
    }, delayMs);
    return;
  }

  const localPreview = getCachedMediaPreviewUrl(baseUrl);
  if (localPreview && !img.dataset.tgLocalFallback) {
    img.dataset.tgLocalFallback = '1';
    img.src = localPreview;
    return;
  }

  onFinalFail?.();
}

interface ParsedUploadResponse {
  data: any;
  isHtml: boolean;
  isEmpty: boolean;
}

function parseJsonResponseSafe(rawText: string, contentType?: string | null): ParsedUploadResponse {
  const trimmed = String(rawText || '').trim();
  const ct = String(contentType || '').toLowerCase();
  const isHtmlByContent =
    ct.includes('text/html') ||
    ct.includes('application/xhtml') ||
    /^(?:<!doctype\s+html|<html[\s>]|<head[\s>]|<body[\s>])/i.test(trimmed);
  if (!trimmed) {
    return { data: null, isHtml: isHtmlByContent, isEmpty: true };
  }
  try {
    const data = JSON.parse(trimmed);
    return { data, isHtml: false, isEmpty: false };
  } catch {
    return { data: null, isHtml: isHtmlByContent, isEmpty: false };
  }
}

function parseServerUploadError(
  status: number,
  data: any,
  meta?: { isHtml?: boolean; isEmpty?: boolean }
): string {
  if (status === 401) {
    return data?.error || 'Upload ke liye login session zaroori hai. Kripya dobara login karke try karein.';
  }
  if (status === 413) {
    return data?.error || 'File size limit se badi hai (Vercel limit 4.5MB / Telegram 19.5MB). Kripya chhoti file ya compressed media upload karein.';
  }
  if (status === 503) {
    return data?.error || 'Server par TELEGRAM_BOT_TOKEN configure nahi hai.';
  }
  if (status === 429) {
    return data?.error || 'Telegram par abhi bahut requests aa rahi hain. 5-10 second baad dubara koshish karein.';
  }
  if (status >= 500 && !data?.error && !data?.description) {
    return `Telegram storage server error (${status}). Vercel Env variables aur deployment check karein.`;
  }
  if (data?.error || data?.description) {
    return data.error || data.description;
  }
  if (status >= 200 && status < 300) {
    if (meta?.isHtml) {
      return 'Upload API (/api/telegram/upload) ne JSON ke bajaye HTML response (200) bheja. Kripya server proxy ya deployment check karein.';
    }
    if (meta?.isEmpty) {
      return 'Upload server ne khali response (200) bheja. Kripya dobara try karein.';
    }
    return 'Upload server se valid file response nahi mila (200). Kripya server logs ya chhota video try karein.';
  }
  return `Upload server error (${status})`;
}

/**
 * Uploads binary payload via our secure server-side proxy (/api/telegram/upload).
 * Never exposes Telegram Bot Token in browser network requests or URLs.
 */
async function uploadViaServerProxyOnce(
  blob: Blob,
  fileName: string,
  targetChatId: string,
  fallbackChatIds: string[],
  timeoutMs: number,
  opts: UploadOptions = {},
  forceTokenRefresh = false
): Promise<TelegramUploadResult> {
  const mimeType = blob.type || 'application/octet-stream';
  const fallbacksHeader = fallbackChatIds.join(',');
  const authHeaders = await getFirebaseAuthHeaders(
    {},
    { allowAnonymous: true, forceRefresh: forceTokenRefresh }
  );

  if (typeof XMLHttpRequest !== 'undefined') {
    const sendXhr = (hdrs: Record<string, string>) =>
      new Promise<TelegramUploadResult>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.timeout = timeoutMs;

        if (opts.onProgress) opts.onProgress(15);

        if (xhr.upload && opts.onProgress) {
          xhr.upload.onprogress = (evt) => {
            if (evt.lengthComputable && evt.total > 0) {
              const pct = Math.min(92, Math.max(18, Math.round((evt.loaded / evt.total) * 92)));
              opts.onProgress!(pct);
            }
          };
        }

        xhr.onload = () => {
          const parsed = parseJsonResponseSafe(
            xhr.responseText,
            xhr.getResponseHeader('content-type')
          );
          const data = parsed.data;

          if (xhr.status >= 200 && xhr.status < 300 && data?.ok && data?.fileId) {
            if (data.storage === 'vault') {
              console.warn('[TelegramStorage] Fallback vault used:', data.telegramFallbackReason || 'unknown');
            }
            const permanentUrl = data.url || buildPermanentTelegramUrl(data.fileId, data.fileName || fileName);
            cacheUploadedMediaPreview(permanentUrl, blob);
            if (opts.onProgress) opts.onProgress(100);
            resolve({
              url: permanentUrl,
              directUrl: permanentUrl,
              fileId: data.fileId,
              fileName: data.fileName || fileName,
              fileSize: data.fileSize || blob.size,
              mimeType: data.mimeType || mimeType,
              storage: data.storage || 'telegram',
            });
          } else {
            const err: any = new Error(parseServerUploadError(xhr.status, data, parsed));
            err.status = xhr.status;
            if (data?.retryAfter) err.retryAfter = Number(data.retryAfter);
            if (xhr.status >= 200 && xhr.status < 300 && (parsed.isHtml || parsed.isEmpty || !data)) {
              err.invalidProxyResponse = true;
              err.transient = true;
            }
            reject(err);
          }
        };

        xhr.onerror = () => {
          const err: any = new Error('Storage server se sampark nahi ho saka. Kripya apna internet connection check karein.');
          err.transient = true;
          reject(err);
        };

        xhr.ontimeout = () => {
          const err: any = new Error(`Upload time limit exceed ho gaya (${Math.round(timeoutMs / 1000)}s). Internet slow hai.`);
          err.transient = true;
          reject(err);
        };

        xhr.open('POST', '/api/telegram/upload', true);
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.setRequestHeader('Content-Type', 'application/octet-stream');
        xhr.setRequestHeader('X-File-Name', encodeURIComponent(fileName));
        xhr.setRequestHeader('X-Mime-Type', mimeType);
        if (hdrs.Authorization) {
          xhr.setRequestHeader('Authorization', hdrs.Authorization);
        }
        if (targetChatId) {
          xhr.setRequestHeader('X-Chat-Id', targetChatId);
        }
        if (fallbacksHeader) {
          xhr.setRequestHeader('X-Chat-Fallbacks', fallbacksHeader);
        }
        if (opts.schoolId) {
          xhr.setRequestHeader('X-School-Id', opts.schoolId);
        }
        if (opts.caption) {
          xhr.setRequestHeader('X-Caption', encodeURIComponent(opts.caption));
        }
        xhr.send(blob);
      });

    try {
      return await sendXhr(authHeaders);
    } catch (err: any) {
      if (err?.status === 401 && !forceTokenRefresh) {
        let refreshedHeaders = await getFirebaseAuthHeaders(
          {},
          { allowAnonymous: true, forceRefresh: true }
        );
        if (!refreshedHeaders.Authorization || refreshedHeaders.Authorization === authHeaders.Authorization) {
          const uploadTok = await fetchAnonymousUploadSessionToken(true);
          if (uploadTok) {
            refreshedHeaders = { Authorization: `Bearer ${uploadTok}` };
          }
        }
        if (refreshedHeaders.Authorization && refreshedHeaders.Authorization !== authHeaders.Authorization) {
          return await sendXhr(refreshedHeaders);
        }
      }
      throw err;
    }
  }

  // Fetch fallback for headless/worker environments
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {
      ...authHeaders,
      Accept: 'application/json',
      'Content-Type': 'application/octet-stream',
      'X-File-Name': encodeURIComponent(fileName),
      'X-Mime-Type': mimeType,
    };
    if (targetChatId) headers['X-Chat-Id'] = targetChatId;
    if (fallbacksHeader) headers['X-Chat-Fallbacks'] = fallbacksHeader;
    if (opts.schoolId) headers['X-School-Id'] = opts.schoolId;
    if (opts.caption) headers['X-Caption'] = encodeURIComponent(opts.caption);

    const res = await fetch('/api/telegram/upload', {
      method: 'POST',
      headers,
      body: blob,
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const rawText = await res.text();
    const parsed = parseJsonResponseSafe(rawText, res.headers.get('content-type'));
    const data = parsed.data;

    if (!res.ok || !data?.ok || !data?.fileId) {
      if (res.status === 401 && !forceTokenRefresh) {
        return await uploadViaServerProxyOnce(
          blob,
          fileName,
          targetChatId,
          fallbackChatIds,
          timeoutMs,
          opts,
          true
        );
      }
      const err: any = new Error(parseServerUploadError(res.status, data, parsed));
      err.status = res.status;
      if (data?.retryAfter) err.retryAfter = Number(data.retryAfter);
      if (res.ok && (parsed.isHtml || parsed.isEmpty || !data)) {
        err.invalidProxyResponse = true;
        err.transient = true;
      }
      throw err;
    }

    if (data.storage === 'vault') {
      console.warn('[TelegramStorage] Fallback vault used:', data.telegramFallbackReason || 'unknown');
    }
    const permanentUrl = data.url || buildPermanentTelegramUrl(data.fileId, data.fileName || fileName);
    cacheUploadedMediaPreview(permanentUrl, blob);
    if (opts.onProgress) opts.onProgress(100);

    return {
      url: permanentUrl,
      directUrl: permanentUrl,
      fileId: data.fileId,
      fileName: data.fileName || fileName,
      fileSize: data.fileSize || blob.size,
      mimeType: data.mimeType || mimeType,
      storage: data.storage || 'telegram',
    };
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

function blobSliceToBase64(slice: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read media chunk'));
    reader.readAsDataURL(slice);
  });
}

async function uploadToSupabaseMediaVault(
  blob: Blob,
  fileName: string,
  opts: UploadOptions = {}
): Promise<TelegramUploadResult> {
  const mimeType = blob.type || 'application/octet-stream';
  const mediaId = `mv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const createdAt = new Date().toISOString();

  if (opts.onProgress) opts.onProgress(20);

  if (blob.size <= MEDIA_VAULT_CHUNK_BYTES) {
    const b64 = await blobSliceToBase64(blob);
    const saved = await sbSetDocument(
      `media_vault/${mediaId}`,
      {
        mediaId,
        fileName,
        mimeType,
        fileSize: blob.size,
        chunkCount: 1,
        chunkSize: blob.size,
        encoding: 'base64',
        data: b64,
        createdAt,
        ...(opts.schoolId ? { schoolId: opts.schoolId } : {}),
      },
      false
    );
    if (!saved) {
      throw new Error('Media vault upload failed');
    }
    const permanentUrl = `/api/telegram/file?mediaId=${encodeURIComponent(mediaId)}&name=${encodeURIComponent(fileName)}`;
    cacheUploadedMediaPreview(permanentUrl, blob);
    if (opts.onProgress) opts.onProgress(100);
    return {
      url: permanentUrl,
      directUrl: permanentUrl,
      fileId: mediaId,
      fileName,
      fileSize: blob.size,
      mimeType,
      storage: 'vault',
    };
  }

  const chunkCount = Math.ceil(blob.size / MEDIA_VAULT_CHUNK_BYTES);
  let uploadedChunks = 0;

  for (let i = 0; i < chunkCount; i += 2) {
    const batchIndices = i + 1 < chunkCount ? [i, i + 1] : [i];
    const results = await Promise.all(
      batchIndices.map(async (idx) => {
        const start = idx * MEDIA_VAULT_CHUNK_BYTES;
        const end = Math.min(blob.size, start + MEDIA_VAULT_CHUNK_BYTES);
        const b64 = await blobSliceToBase64(blob.slice(start, end));
        const ok = await sbSetDocument(
          `media_vault/${mediaId}/chunk_${idx}`,
          {
            index: idx,
            data: b64,
            ...(opts.schoolId ? { schoolId: opts.schoolId } : {}),
          },
          false
        );
        if (ok) {
          uploadedChunks++;
          if (opts.onProgress) {
            const pct = Math.min(94, Math.max(22, Math.round(20 + (uploadedChunks / chunkCount) * 74)));
            opts.onProgress(pct);
          }
        }
        return ok;
      })
    );
    if (results.some((ok) => !ok)) {
      throw new Error('Media chunk upload failed');
    }
  }

  const metaOk = await sbSetDocument(
    `media_vault/${mediaId}`,
    {
      mediaId,
      fileName,
      mimeType,
      fileSize: blob.size,
      chunkCount,
      chunkSize: MEDIA_VAULT_CHUNK_BYTES,
      encoding: 'base64',
      createdAt,
      ...(opts.schoolId ? { schoolId: opts.schoolId } : {}),
    },
    false
  );
  if (!metaOk) {
    throw new Error('Media vault metadata save failed');
  }

  const permanentUrl = `/api/telegram/file?mediaId=${encodeURIComponent(mediaId)}&name=${encodeURIComponent(fileName)}`;
  cacheUploadedMediaPreview(permanentUrl, blob);
  if (opts.onProgress) opts.onProgress(100);
  return {
    url: permanentUrl,
    directUrl: permanentUrl,
    fileId: mediaId,
    fileName,
    fileSize: blob.size,
    mimeType,
    storage: 'vault',
  };
}

async function uploadToFirebaseMediaVault(
  blob: Blob,
  fileName: string,
  opts: UploadOptions = {}
): Promise<TelegramUploadResult> {
  const cleanSchoolId = String(opts.schoolId || '').trim().replace(/[/$#[\]]/g, '_');
  if (!cleanSchoolId) {
    throw new Error('School ID missing for Firebase Media Vault fallback');
  }
  const mimeType = blob.type || 'application/octet-stream';
  const mediaId = `mv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const createdAt = new Date().toISOString();
  const chunkCount = Math.max(1, Math.ceil(blob.size / FIREBASE_VAULT_CHUNK_BYTES));

  if (opts.onProgress) opts.onProgress(20);

  // Prepare chunks once so Firestore -> RTDB fallback can reuse them seamlessly
  const encodedChunks: string[] = [];
  for (let idx = 0; idx < chunkCount; idx++) {
    const start = idx * FIREBASE_VAULT_CHUNK_BYTES;
    const end = Math.min(blob.size, start + FIREBASE_VAULT_CHUNK_BYTES);
    encodedChunks.push(await blobSliceToBase64(blob.slice(start, end)));
    if (opts.onProgress) {
      const pct = Math.min(48, Math.max(22, Math.round(20 + ((idx + 1) / chunkCount) * 28)));
      opts.onProgress(pct);
    }
  }

  // 1. Primary: Firestore schools/{schoolId}/media_vault/{mediaId} (+ __c{idx} docs)
  if (db) {
    try {
      if (encodedChunks.length === 1) {
        await setDoc(doc(db, `schools/${cleanSchoolId}/media_vault/${mediaId}`), {
          mediaId,
          schoolId: cleanSchoolId,
          fileName,
          mimeType,
          fileSize: blob.size,
          chunkCount: 1,
          chunkSize: blob.size,
          encoding: 'base64',
          data: encodedChunks[0],
          createdAt,
        });
      } else {
        for (let i = 0; i < encodedChunks.length; i += 2) {
          const batchIndices = i + 1 < encodedChunks.length ? [i, i + 1] : [i];
          await Promise.all(
            batchIndices.map((idx) =>
              setDoc(doc(db, `schools/${cleanSchoolId}/media_vault/${mediaId}__c${idx}`), {
                mediaId,
                schoolId: cleanSchoolId,
                index: idx,
                data: encodedChunks[idx],
              })
            )
          );
          if (opts.onProgress) {
            const done = Math.min(encodedChunks.length, i + batchIndices.length);
            const pct = Math.min(94, Math.max(50, Math.round(50 + (done / encodedChunks.length) * 44)));
            opts.onProgress(pct);
          }
        }
        await setDoc(doc(db, `schools/${cleanSchoolId}/media_vault/${mediaId}`), {
          mediaId,
          schoolId: cleanSchoolId,
          fileName,
          mimeType,
          fileSize: blob.size,
          chunkCount: encodedChunks.length,
          chunkSize: FIREBASE_VAULT_CHUNK_BYTES,
          encoding: 'base64',
          createdAt,
        });
      }

      const permanentUrl = `fbmedia://${encodeURIComponent(cleanSchoolId)}/${encodeURIComponent(mediaId)}?name=${encodeURIComponent(fileName)}`;
      cacheUploadedMediaPreview(permanentUrl, blob);
      if (opts.onProgress) opts.onProgress(100);
      return {
        url: permanentUrl,
        directUrl: permanentUrl,
        fileId: mediaId,
        fileName,
        fileSize: blob.size,
        mimeType,
        storage: 'vault',
      };
    } catch (fsErr) {
      console.warn('[TelegramStorage] Firestore media vault attempt failed:', fsErr);
    }
  }

  // 2. Secondary: Firebase Realtime Database schools/{schoolId}/media_vault/{mediaId}
  if (rtdb) {
    try {
      if (encodedChunks.length === 1) {
        await set(ref(rtdb, `schools/${cleanSchoolId}/media_vault/${mediaId}`), {
          mediaId,
          schoolId: cleanSchoolId,
          fileName,
          mimeType,
          fileSize: blob.size,
          chunkCount: 1,
          chunkSize: blob.size,
          encoding: 'base64',
          data: encodedChunks[0],
          createdAt,
        });
      } else {
        for (let i = 0; i < encodedChunks.length; i += 2) {
          const batchIndices = i + 1 < encodedChunks.length ? [i, i + 1] : [i];
          await Promise.all(
            batchIndices.map((idx) =>
              set(ref(rtdb, `schools/${cleanSchoolId}/media_vault/${mediaId}/chunks/${idx}`), {
                index: idx,
                data: encodedChunks[idx],
              })
            )
          );
          if (opts.onProgress) {
            const done = Math.min(encodedChunks.length, i + batchIndices.length);
            const pct = Math.min(94, Math.max(50, Math.round(50 + (done / encodedChunks.length) * 44)));
            opts.onProgress(pct);
          }
        }
        await set(ref(rtdb, `schools/${cleanSchoolId}/media_vault/${mediaId}/meta`), {
          mediaId,
          schoolId: cleanSchoolId,
          fileName,
          mimeType,
          fileSize: blob.size,
          chunkCount: encodedChunks.length,
          chunkSize: FIREBASE_VAULT_CHUNK_BYTES,
          encoding: 'base64',
          createdAt,
        });
      }

      const permanentUrl = `rtdbmedia://${encodeURIComponent(cleanSchoolId)}/${encodeURIComponent(mediaId)}?name=${encodeURIComponent(fileName)}`;
      cacheUploadedMediaPreview(permanentUrl, blob);
      if (opts.onProgress) opts.onProgress(100);
      return {
        url: permanentUrl,
        directUrl: permanentUrl,
        fileId: mediaId,
        fileName,
        fileSize: blob.size,
        mimeType,
        storage: 'vault',
      };
    } catch (rtdbErr) {
      console.warn('[TelegramStorage] RTDB media vault attempt failed:', rtdbErr);
    }
  }

  throw new Error('Firebase Media Vault upload failed');
}

async function uploadToCloudVaultFallbacks(
  blob: Blob,
  fileName: string,
  opts: UploadOptions = {}
): Promise<TelegramUploadResult> {
  try {
    return await uploadToSupabaseMediaVault(blob, fileName, opts);
  } catch (sbErr) {
    console.warn('[TelegramStorage] Supabase media vault fallback skipped:', sbErr);
  }
  return await uploadToFirebaseMediaVault(blob, fileName, opts);
}

/**
 * Uploads large files (3.5MB - 19.5MB) in <=750KB chunks to /api/telegram/stage-chunk
 * and commits them directly to Telegram via /api/telegram/stage-commit (staging chunks are purged right away).
 */
async function uploadViaChunkedTelegramStaging(
  blob: Blob,
  fileName: string,
  targetChatId: string,
  fallbackChatIds: string[],
  opts: UploadOptions = {}
): Promise<TelegramUploadResult> {
  const mimeType = blob.type || 'application/octet-stream';
  const uploadId = `tgs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const chunkCount = Math.ceil(blob.size / TELEGRAM_STAGE_CHUNK_BYTES);
  let uploaded = 0;

  if (opts.onProgress) opts.onProgress(12);

  for (let idx = 0; idx < chunkCount; idx++) {
    const start = idx * TELEGRAM_STAGE_CHUNK_BYTES;
    const end = Math.min(blob.size, start + TELEGRAM_STAGE_CHUNK_BYTES);
    const slice = blob.slice(start, end);

    let lastChunkErr: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await authFetch(
          '/api/telegram/stage-chunk',
          {
            method: 'POST',
            cache: 'no-store',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/octet-stream',
              'X-Upload-Id': uploadId,
              'X-Chunk-Index': String(idx),
              'X-Total-Chunks': String(chunkCount),
            },
            body: slice,
          },
          { allowAnonymous: true }
        );
        const chunkText = await res.text();
        const chunkParsed = parseJsonResponseSafe(chunkText, res.headers.get('content-type'));
        const chunkData = chunkParsed.data;
        if (!res.ok || !chunkData?.ok) {
          const isInvalid200 = res.ok && (chunkParsed.isHtml || chunkParsed.isEmpty || !chunkData);
          const msg = chunkData?.error
            ? chunkData.error
            : isInvalid200
            ? parseServerUploadError(res.status, chunkData, chunkParsed)
            : `Chunk ${idx + 1}/${chunkCount} upload fail (${res.status})`;
          const err: any = new Error(msg);
          err.status = res.status;
          if (isInvalid200) {
            err.invalidProxyResponse = true;
            err.transient = true;
          }
          throw err;
        }
        lastChunkErr = null;
        break;
      } catch (err: any) {
        lastChunkErr = err;
        const st = Number(err?.status || 0);
        const nonRetryable =
          st === 400 || st === 401 || st === 403 || st === 413 || Boolean(err?.invalidProxyResponse);
        if (nonRetryable || attempt === 2) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
      }
    }
    if (lastChunkErr) throw lastChunkErr;

    uploaded++;
    if (opts.onProgress) {
      const pct = Math.min(84, Math.max(15, Math.round(12 + (uploaded / chunkCount) * 72)));
      opts.onProgress(pct);
    }
  }

  if (opts.onProgress) opts.onProgress(88);

  const commitRes = await authFetch(
    '/api/telegram/stage-commit',
    {
      method: 'POST',
      cache: 'no-store',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uploadId,
        chunkCount,
        fileName,
        mimeType,
        caption: opts.caption,
        chatId: targetChatId || undefined,
        fallbackChatIds,
        schoolId: opts.schoolId || undefined,
        allowVaultFallback: true,
      }),
    },
    { allowAnonymous: true }
  );

  const commitText = await commitRes.text();
  const commitParsed = parseJsonResponseSafe(commitText, commitRes.headers.get('content-type'));
  const data = commitParsed.data;
  if (!commitRes.ok || !data?.ok || !data?.fileId) {
    const err: any = new Error(parseServerUploadError(commitRes.status, data, commitParsed));
    err.status = commitRes.status;
    if (data?.retryAfter) err.retryAfter = Number(data.retryAfter);
    if (commitRes.ok && (commitParsed.isHtml || commitParsed.isEmpty || !data)) {
      err.invalidProxyResponse = true;
      err.transient = true;
    }
    throw err;
  }

  if (data.storage === 'vault') {
    console.warn('[TelegramStorage] Chunk commit used fallback vault:', data.telegramFallbackReason || 'unknown');
  }

  const permanentUrl = data.url || buildPermanentTelegramUrl(data.fileId, data.fileName || fileName);
  cacheUploadedMediaPreview(permanentUrl, blob);
  if (opts.onProgress) opts.onProgress(100);

  return {
    url: permanentUrl,
    directUrl: permanentUrl,
    fileId: data.fileId,
    fileName: data.fileName || fileName,
    fileSize: data.fileSize || blob.size,
    mimeType: data.mimeType || mimeType,
    storage: data.storage || 'telegram',
  };
}

async function uploadViaServerProxy(
  blob: Blob,
  fileName: string,
  targetChatId: string,
  fallbackChatIds: string[],
  opts: UploadOptions = {}
): Promise<TelegramUploadResult> {
  // Files > 3.5MB bypass Vercel's 4.5MB body cap by staging 750KB chunks -> assembling on server -> saving to Telegram Cloud
  if (blob.size > SERVER_PROXY_SAFE_BYTES) {
    try {
      return await uploadViaChunkedTelegramStaging(blob, fileName, targetChatId, fallbackChatIds, opts);
    } catch (stageErr: any) {
      const st = Number(stageErr?.status || 0);
      const nonFallback = st === 400 || st === 401 || st === 403 || st === 413;
      if (nonFallback && !stageErr?.invalidProxyResponse) {
        throw stageErr;
      }
      console.warn('[TelegramStorage] Chunked Telegram staging failed, trying Cloud Vault fallback:', stageErr);
      try {
        return await uploadToCloudVaultFallbacks(blob, fileName, opts);
      } catch {
        throw stageErr;
      }
    }
  }

  const defaultTimeoutMs =
    blob.size <= 1.5 * 1024 * 1024 ? 25000 : 45000;
  const timeoutMs = opts.timeoutMs || defaultTimeoutMs;

  try {
    return await uploadViaServerProxyOnce(blob, fileName, targetChatId, fallbackChatIds, timeoutMs, opts);
  } catch (err: any) {
    const status = Number(err?.status || 0);
    const retryAfter = Number(err?.retryAfter || 0);

    // Brief 429 retry if Telegram asked for <= 8s
    if (status === 429 && retryAfter > 0 && retryAfter <= 8) {
      await new Promise((r) => setTimeout(r, retryAfter * 1000 + 250));
      try {
        return await uploadViaServerProxyOnce(blob, fileName, targetChatId, fallbackChatIds, timeoutMs, opts);
      } catch {}
    }

    const isTransient = Boolean(err?.transient) || status === 502 || status === 504;
    if (isTransient && !err?.invalidProxyResponse && blob.size <= 2 * 1024 * 1024) {
      await new Promise((r) => setTimeout(r, 450));
      try {
        return await uploadViaServerProxyOnce(blob, fileName, targetChatId, fallbackChatIds, timeoutMs, opts);
      } catch {}
    }

    // Emergency resilience fallback to Cloud Media Vault when Telegram server proxy is unreachable or returns HTML/invalid 200
    const shouldFallbackToVault =
      status === 429 ||
      status === 413 ||
      status === 500 ||
      status === 502 ||
      status === 503 ||
      status === 504 ||
      Boolean(err?.invalidProxyResponse) ||
      Boolean(err?.transient);

    if (shouldFallbackToVault) {
      try {
        return await uploadToCloudVaultFallbacks(blob, fileName, opts);
      } catch (vaultErr) {
        console.warn('[TelegramStorage] Media vault fallback failed:', vaultErr);
      }
    }

    throw err;
  }
}

/**
 * Checks Telegram Storage server proxy health and connectivity
 */
export async function checkTelegramStorageHealth(): Promise<{
  ok: boolean;
  message: string;
  botUsername?: string;
  hasStorageChatId?: boolean;
  maxDirectUploadBytes?: number;
  discoveredChats?: Array<{ id: string; title: string; type: string }>;
}> {
  try {
    const res = await fetch('/api/telegram/health');
    const rawText = await res.text();
    let data: any = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {}

    if (!data) {
      return { ok: false, message: `Server returned status ${res.status}` };
    }
    return {
      ok: Boolean(res.ok && data?.ok),
      message: data?.ok
        ? `Connected to @${data.bot?.username || 'Telegram Bot'}`
        : data?.error || `Bot offline (${res.status})`,
      botUsername: data?.bot?.username,
      hasStorageChatId: Boolean(data?.hasStorageChatId),
      maxDirectUploadBytes: data?.maxDirectUploadBytes,
      discoveredChats: Array.isArray(data?.discoveredChats) ? data.discoveredChats : [],
    };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Failed to reach Telegram proxy' };
  }
}

/**
 * Primary universal upload function: Uploads any media or file via /api/telegram/upload (or chunked Telegram staging for >3.5MB).
 */
export async function uploadToTelegramStorage(
  fileInput: File | Blob | string,
  options?: UploadOptions | string
): Promise<TelegramUploadResult> {
  const opts: UploadOptions = typeof options === 'string' ? { caption: options } : options || {};
  const chatCandidates = getTelegramChatCandidates(opts.chatId);
  const targetChatId = chatCandidates[0] || '';

  let blob: Blob;
  let fileName = opts.fileName || 'file';

  if (typeof fileInput === 'string') {
    if (fileInput.startsWith('data:')) {
      const mimeMatch = fileInput.match(/^data:([^;]+);/);
      const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
      blob = dataUrlToBlob(fileInput, mime);
      if (!opts.fileName) {
        const ext = mime.split('/')[1] || 'jpg';
        fileName = `upload_${Date.now()}.${ext}`;
      }
    } else {
      throw new Error('Invalid string format for file upload (must be a data: URL)');
    }
  } else if (fileInput instanceof File) {
    blob = fileInput;
    fileName = fileInput.name || fileName;
  } else {
    blob = fileInput;
  }

  // Enforce 19.5MB limit so Telegram Bot API getFile never rejects download/playback (>20MB)
  if (blob.size > TELEGRAM_MAX_FILE_SIZE_BYTES) {
    const sizeMb = (blob.size / (1024 * 1024)).toFixed(1);
    throw new Error(
      `File size ${sizeMb}MB hai. Telegram Bot API 20MB se badi file stream/download nahi karta — kripya 19.5MB se chhota video/file upload karein.`
    );
  }

  return await uploadViaServerProxy(blob, fileName, targetChatId, chatCandidates, opts);
}

/**
 * Uploads an image to Telegram Cloud and returns the permanent proxy URL
 */
export async function uploadImageToTelegram(
  file: File | Blob | string,
  fileName?: string,
  caption = 'NSTA Media'
): Promise<string> {
  const result = await uploadToTelegramStorage(file, {
    fileName: fileName || `image_${Date.now()}.jpg`,
    caption,
    type: 'image',
  });
  return result.url;
}

/**
 * Uploads a PDF to Telegram Cloud and returns the permanent proxy URL
 */
export async function uploadPdfToTelegram(
  file: File | Blob,
  fileName?: string,
  caption = 'NSTA Lecture PDF'
): Promise<string> {
  const result = await uploadToTelegramStorage(file, {
    fileName: fileName || `document_${Date.now()}.pdf`,
    caption,
    type: 'pdf',
  });
  return result.url;
}

/**
 * Uploads an Audio file to Telegram Cloud and returns the permanent proxy URL
 */
export async function uploadAudioToTelegram(
  file: File | Blob,
  fileName?: string,
  caption = 'NSTA Audio Lecture'
): Promise<string> {
  const result = await uploadToTelegramStorage(file, {
    fileName: fileName || `audio_${Date.now()}.mp3`,
    caption,
    type: 'audio',
  });
  return result.url;
}

/**
 * Uploads a Video file to Telegram Cloud with progress callback and returns the permanent proxy URL
 */
export async function uploadVideoToTelegram(
  file: File | Blob,
  fileName?: string,
  caption = 'NSTA Video Lecture',
  onProgress?: (percent: number) => void,
  schoolId?: string
): Promise<string> {
  const result = await uploadToTelegramStorage(file, {
    fileName: fileName || (file instanceof File ? file.name : `video_${Date.now()}.mp4`),
    caption,
    type: 'video',
    schoolId,
    onProgress,
  });
  return result.url;
}

/**
 * Sends a message to the Telegram Chat Channel
 */
export async function sendTelegramChatMessage(
  text: string,
  options?: { chatId?: string; replyToMessageId?: number; parseMode?: string }
): Promise<{ ok: boolean; result?: any; error?: string }> {
  try {
    const res = await authFetch('/api/telegram/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        chat_id: options?.chatId || DEFAULT_CHAT_CHANNEL_ID || undefined,
        reply_to_message_id: options?.replyToMessageId,
        parse_mode: options?.parseMode || 'HTML',
      }),
    });
    return await res.json();
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to send Telegram message' };
  }
}

/**
 * Syncs a new Community post to the Telegram Channel
 */
export async function sendTelegramCommunityPost(post: {
  authorName: string;
  authorRole?: string;
  text?: string;
  category?: string;
  imageUrl?: string;
  videoUrl?: string;
}): Promise<void> {
  try {
    const toAbsoluteHttpUrl = (raw?: string): string => {
      const clean = String(raw || '').trim();
      if (!clean || clean.startsWith('data:') || clean.startsWith('blob:')) return '';
      if (/^https?:\/\//i.test(clean)) return clean;
      if (clean.startsWith('/') && typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)) {
        return `${window.location.origin}${clean}`;
      }
      return '';
    };

    const roleBadge = post.authorRole ? ` [${post.authorRole}]` : '';
    const categoryBadge = post.category ? `📌 <b>#${post.category.replace(/\s+/g, '_')}</b>\n` : '';
    const absImage = toAbsoluteHttpUrl(post.imageUrl);
    const absVideo = toAbsoluteHttpUrl(post.videoUrl);
    const mediaBadge = absImage
      ? `\n🖼️ <a href="${absImage}">View Attached Image</a>`
      : absVideo
      ? `\n🎥 <a href="${absVideo}">Watch Attached Video</a>`
      : '';

    const formattedMessage = `📢 <b>NSTA Community Post</b>\n👤 <b>${post.authorName}${roleBadge}</b>\n${categoryBadge}\n${post.text || '(Shared Media)'}${mediaBadge}`;

    await sendTelegramChatMessage(formattedMessage);
  } catch (err) {
    console.warn('[Telegram Community Sync] Notice:', err);
  }
}
