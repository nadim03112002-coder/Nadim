import localforage from "localforage";
import {
  decryptIdbValueIfNeeded,
  encryptIdbValueIfNeeded,
  extractSchoolIdFromStorageKey,
  isEncryptedEnvelope,
  isSensitiveStorageKey,
  onSchoolEncryptionKeyReady,
  registerEncryptionLogoutCleanup,
} from "./schoolEncryption";

/**
 * Multi-School ERP High-Capacity IndexedDB Engine + 0ms RAM Cache
 * - Eliminates the 5 MB browser localStorage ceiling for multi-school data
 * - Keeps synchronous 0ms reads via in-memory Map so all existing components work seamlessly
 * - Encrypts sensitive school records & NSTA messages at rest with AES-256-GCM
 * - Automatically migrates & purges legacy heavy `nst_school_*` keys from localStorage
 */

const schoolIdb = localforage.createInstance({
  name: "nst_school_erp_idb",
  storeName: "school_kv",
  description: "Multi-School Management IndexedDB Store",
});

const memCache = new Map<string, any>();
const pendingEncryptedIdbEntries = new Map<string, any>();
let hydrated = false;
let hydrationPromise: Promise<void> | null = null;

registerEncryptionLogoutCleanup(() => {
  memCache.clear();
  pendingEncryptedIdbEntries.clear();
  void schoolIdb.clear().catch(() => {});
});

onSchoolEncryptionKeyReady((schoolId) => {
  if (!schoolId) return;
  const matched: Array<[string, any]> = [];
  pendingEncryptedIdbEntries.forEach((rawVal, key) => {
    const keySid = String(rawVal?.schoolId || extractSchoolIdFromStorageKey(key) || "").trim();
    if (keySid === schoolId) {
      matched.push([key, rawVal]);
    }
  });

  if (matched.length > 0) {
    void Promise.all(
      matched.map(async ([key, rawVal]) => {
        const res = await decryptIdbValueIfNeeded(key, rawVal);
        if (res.decrypted) {
          pendingEncryptedIdbEntries.delete(key);
          if (!memCache.has(key)) {
            memCache.set(key, res.value);
          }
        }
      })
    ).then(() => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("school-idb-hydrated"));
        window.dispatchEvent(new CustomEvent("nsta-messages-updated", { detail: { schoolId } }));
        window.dispatchEvent(new CustomEvent("nsta-statuses-updated", { detail: { schoolId } }));
      }
    });
  }

  // Also silently upgrade any plaintext sensitive entries already in memCache once the key arrives
  memCache.forEach((val, key) => {
    if (extractSchoolIdFromStorageKey(key) === schoolId && val !== undefined && val !== null) {
      void encryptIdbValueIfNeeded(key, val)
        .then((enc) => {
          if (isEncryptedEnvelope(enc)) {
            return schoolIdb.setItem(key, enc);
          }
        })
        .catch(() => {});
    }
  });
});

const LEGACY_LOCALSTORAGE_PREFIXES = [
  "nst_schools_local_cache",
  "nst_demo_school_1year_dataset_v3",
  "nst_demo_school_dataset",
  "nst_school_classes_",
  "nst_school_students_",
  "nst_school_admissions_",
  "nst_school_attendance_",
  "nst_school_exams_",
  "nst_school_fees_",
  "nst_school_homework_",
  "nst_school_notices_",
  "nst_holidays_",
  "nst_school_community_",
  "nst_school_user_",
  "nst_school_linked_list_",
  "nst_school_linked_",
  "nst_school_teachers_",
  "nst_school_staff_",
  "nst_deleted_teachers_",
  "nst_deleted_staff_",
  "nst_recycle_teachers_",
  "nst_recycle_students_",
  "nst_staff_daily_att_",
  "school_fee_records_",
  "nst_school_expenses_",
  "nst_school_accountants_",
  "nst_school_events_",
  "nst_school_curriculum_notes_",
  "nst_teacher_rules_",
  "nst_teacher_rules_ack_",
  "nst_payroll_policy_adj_",
  "nst_student_leaves_",
  "nst_absentee_call_logs_",
  "nst_school_nsta_msgs_",
  "nst_school_nsta_statuses_",
  "nst_school_lessons_",
  "nst_school_mcq_res_",
];

function isLegacySchoolStorageKey(key: string): boolean {
  return LEGACY_LOCALSTORAGE_PREFIXES.some(
    (prefix) => key === prefix || key.startsWith(prefix)
  );
}

function safeParseLegacyValue(raw: string): any {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/**
 * Synchronously prime memCache from any legacy localStorage keys if present on first load,
 * then asynchronously migrate them into IndexedDB and delete them from localStorage.
 */
function primeLegacyKeysSynchronously(): Array<[string, any]> {
  const migrated: Array<[string, any]> = [];
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return migrated;
  }

  try {
    const keysToProcess: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && isLegacySchoolStorageKey(k)) {
        keysToProcess.push(k);
      }
    }

    for (const key of keysToProcess) {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        const parsed = safeParseLegacyValue(raw);
        memCache.set(key, parsed);
        migrated.push([key, parsed]);
      }
    }

    // Migrate legacy single-school global logo only if an active school ID exists
    const legacyLogo =
      localStorage.getItem("nst_active_school_logo") ||
      localStorage.getItem("nst_school_logo");
    const activeSchoolId = localStorage.getItem("nst_active_school_id")?.trim();
    if (legacyLogo && typeof legacyLogo === "string" && legacyLogo.trim() && activeSchoolId) {
      const targetLogoKey = `school_logo:${activeSchoolId}`;
      if (!memCache.has(targetLogoKey)) {
        memCache.set(targetLogoKey, legacyLogo.trim());
        migrated.push([targetLogoKey, legacyLogo.trim()]);
      }
    }
  } catch (err) {
    console.warn("[schoolIndexedDb] Legacy prime warning:", err);
  }

  return migrated;
}

const initialMigratedEntries = primeLegacyKeysSynchronously();

export function hydrateSchoolIndexedDb(): Promise<void> {
  if (hydrationPromise) return hydrationPromise;

  hydrationPromise = (async () => {
    try {
      // 1. Persist any legacy entries primed from localStorage into IndexedDB (encrypted if sensitive), then free localStorage
      if (initialMigratedEntries.length > 0) {
        await Promise.all(
          initialMigratedEntries.map(async ([k, v]) => {
            try {
              const stored = await encryptIdbValueIfNeeded(k, v);
              await schoolIdb.setItem(k, stored);
            } catch (err) {
              console.warn(`[schoolIndexedDb] Migration write warning (${k}):`, err);
            }
          })
        );
        if (typeof localStorage !== "undefined") {
          for (const [k] of initialMigratedEntries) {
            try {
              localStorage.removeItem(k);
            } catch (err) {
              console.warn(`[schoolIndexedDb] LocalStorage cleanup warning (${k}):`, err);
            }
          }
          try {
            localStorage.removeItem("nst_active_school_logo");
            localStorage.removeItem("nst_school_logo");
          } catch (err) {
            console.warn("[schoolIndexedDb] Logo key cleanup warning:", err);
          }
        }
      }

      // 2. Hydrate all persisted records from IndexedDB into memCache (decrypting encrypted envelopes)
      // Do not overwrite keys that were written to memCache more recently during boot
      const keysWrittenDuringBoot = new Set(memCache.keys());
      const rawEntries: Array<[string, any]> = [];

      await schoolIdb.iterate<any, void>((value, key) => {
        if (!keysWrittenDuringBoot.has(key) && value !== undefined) {
          rawEntries.push([key, value]);
        }
      });

      let loadedAnyFromIdb = false;
      await Promise.all(
        rawEntries.map(async ([key, rawVal]) => {
          const res = await decryptIdbValueIfNeeded(key, rawVal);
          if (res.decrypted) {
            memCache.set(key, res.value);
            loadedAnyFromIdb = true;
            if (!isEncryptedEnvelope(rawVal) && isSensitiveStorageKey(key)) {
              void encryptIdbValueIfNeeded(key, res.value)
                .then((enc) => {
                  if (isEncryptedEnvelope(enc)) return schoolIdb.setItem(key, enc);
                })
                .catch(() => {});
            }
          } else {
            // Hold until encryption key is ready after auth
            pendingEncryptedIdbEntries.set(key, rawVal);
          }
        })
      );

      hydrated = true;

      // 3. Notify active subscribers so UI reflects hydrated IndexedDB state immediately
      if (typeof window !== "undefined" && (loadedAnyFromIdb || initialMigratedEntries.length > 0)) {
        window.dispatchEvent(new CustomEvent("school-idb-hydrated"));
        window.dispatchEvent(new CustomEvent("notices-updated", { detail: {} }));
        window.dispatchEvent(new CustomEvent("holidays-updated", { detail: {} }));
        window.dispatchEvent(new CustomEvent("school-community-updated", { detail: {} }));
      }
    } catch (err) {
      hydrated = true;
      console.warn("[schoolIndexedDb] Hydration warning:", err);
    }
  })();

  return hydrationPromise;
}

// Start hydration immediately when module loads in browser
if (typeof window !== "undefined") {
  void hydrateSchoolIndexedDb();
}

export function whenSchoolIdbReady(): Promise<void> {
  return hydrateSchoolIndexedDb();
}

export function isSchoolIdbHydrated(): boolean {
  return hydrated;
}

export function getSchoolCacheSync<T>(key: string, fallback: T): T {
  if (memCache.has(key)) {
    return memCache.get(key) as T;
  }
  return fallback;
}

export function setSchoolCacheSync<T>(key: string, value: T): void {
  memCache.set(key, value);
  pendingEncryptedIdbEntries.delete(key);
  void encryptIdbValueIfNeeded(key, value)
    .then((stored) => schoolIdb.setItem(key, stored))
    .catch((err) => {
      console.warn(`[schoolIndexedDb] Failed writing key "${key}":`, err);
    });
}

export function removeSchoolCacheSync(key: string): void {
  memCache.delete(key);
  pendingEncryptedIdbEntries.delete(key);
  memCache.delete(`__sync_meta:${key}`);
  void schoolIdb.removeItem(key).catch(() => {});
  void schoolIdb.removeItem(`__sync_meta:${key}`).catch(() => {});
}

export interface SchoolCacheSyncMeta {
  ts: number;
  ver?: number;
}

export function getSchoolCacheSyncMeta(key: string): SchoolCacheSyncMeta | null {
  const val = memCache.get(`__sync_meta:${key}`);
  if (val && typeof val === "object" && typeof val.ts === "number") {
    return val as SchoolCacheSyncMeta;
  }
  return null;
}

export function markSchoolCacheFresh(key: string, ver?: number): void {
  const prev = getSchoolCacheSyncMeta(key);
  const next: SchoolCacheSyncMeta = {
    ts: Date.now(),
    ver: typeof ver === "number" ? ver : prev?.ver,
  };
  memCache.set(`__sync_meta:${key}`, next);
  void schoolIdb.setItem(`__sync_meta:${key}`, next).catch(() => {});
}

export function isSchoolCacheFresh(key: string, maxAgeMs: number): boolean {
  if (!memCache.has(key)) return false;
  const meta = getSchoolCacheSyncMeta(key);
  if (!meta) return false;
  return Date.now() - meta.ts < maxAgeMs;
}

export function getSchoolCacheVersion(key: string): number {
  return getSchoolCacheSyncMeta(key)?.ver || 0;
}

export function invalidateSchoolCacheFreshness(key: string): void {
  const prev = getSchoolCacheSyncMeta(key);
  if (prev) {
    const next: SchoolCacheSyncMeta = { ts: 0, ver: prev.ver };
    memCache.set(`__sync_meta:${key}`, next);
    void schoolIdb.setItem(`__sync_meta:${key}`, next).catch(() => {});
  }
}

export function getSchoolCacheEntriesByPrefix(prefix: string): Array<[string, any]> {
  const results: Array<[string, any]> = [];
  memCache.forEach((val, key) => {
    if (key.startsWith(prefix)) {
      results.push([key, val]);
    }
  });
  return results;
}

export function getPersistedSchoolSyncVersions(
  schoolId: string,
  maxAgeMs = 5 * 60 * 1000
): Record<string, number> | null {
  if (!schoolId) return null;
  const key = `__school_sync_ver:${schoolId}`;
  const entry = memCache.get(key) as { ts?: number; data?: Record<string, number> } | undefined;
  if (entry && typeof entry.ts === "number" && entry.data && Date.now() - entry.ts < maxAgeMs) {
    return entry.data;
  }
  return null;
}

export function setPersistedSchoolSyncVersions(
  schoolId: string,
  data: Record<string, number>
): void {
  if (!schoolId || !data) return;
  const key = `__school_sync_ver:${schoolId}`;
  const payload = { ts: Date.now(), data };
  memCache.set(key, payload);
  void schoolIdb.setItem(key, payload).catch(() => {});
}

export function getSchoolLogoSync(schoolId?: string): string {
  if (!schoolId) return "";
  const val = memCache.get(`school_logo:${schoolId}`);
  return typeof val === "string" ? val : "";
}

export function setSchoolLogoSync(schoolId: string, logoUrl: string): void {
  if (!schoolId) return;
  const key = `school_logo:${schoolId}`;
  const cleaned = (logoUrl || "").trim();
  if (cleaned) {
    setSchoolCacheSync(key, cleaned);
  } else {
    removeSchoolCacheSync(key);
  }
}
