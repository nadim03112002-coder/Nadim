import { collection, doc, getDoc, getDocs, setDoc, deleteDoc, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import {
  isSupabaseSchemaReady,
  sbBatchDeleteDocuments,
  sbBatchSetDocuments,
  sbDeleteDocument,
  sbGetDocument,
  sbQueryCollection,
  sbSetDocument,
} from "../services/supabaseDbAdapter";
import {
  serverSchoolKvQuery,
  serverSchoolKvSync,
} from "../services/supabaseSchoolBridge";

const sanitizeCloudPayload = (val: unknown): unknown => {
  if (val === null || val === undefined) return null;
  if (typeof val !== "object") return val;
  if (Array.isArray(val)) return val.map(sanitizeCloudPayload);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (v !== undefined) out[k] = sanitizeCloudPayload(v);
  }
  return out;
};

const withCloudTimeout = <T,>(promise: Promise<T>, ms = 3500): Promise<T> =>
  Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`Cloud sync timed out after ${ms}ms`)), ms)
    ),
  ]);

const isDemoSchoolId = (schoolId?: string | null): boolean =>
  !schoolId || schoolId === "demo_school" || schoolId.startsWith("demo_");

const SUBCOLLECTION_TTL_MS = 10 * 60 * 1000; // 10 minutes

const isSubcollectionCacheFresh = (localKey: string, ttlMs = SUBCOLLECTION_TTL_MS): boolean => {
  try {
    const tsRaw = localStorage.getItem(`${localKey}__sync_ts`);
    if (!tsRaw) return false;
    return Date.now() - Number(tsRaw) < ttlMs;
  } catch {
    return false;
  }
};

export const markSubcollectionCacheFresh = (localKey: string) => {
  try {
    localStorage.setItem(`${localKey}__sync_ts`, String(Date.now()));
  } catch {}
};

const getDeletedTombstonesKey = (schoolId: string, subcollection: string) =>
  `nst_deleted_ids_${schoolId}_${subcollection}`;

const readDeletedTombstones = (schoolId: string, subcollection: string): Set<string> => {
  try {
    const raw = localStorage.getItem(getDeletedTombstonesKey(schoolId, subcollection));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
};

const addDeletedTombstone = (schoolId: string, subcollection: string, docId: string) => {
  try {
    const set = readDeletedTombstones(schoolId, subcollection);
    set.add(String(docId));
    const trimmed = Array.from(set).slice(-300);
    localStorage.setItem(getDeletedTombstonesKey(schoolId, subcollection), JSON.stringify(trimmed));
  } catch {}
};

const clearDeletedTombstone = (schoolId: string, subcollection: string, docId: string) => {
  try {
    const set = readDeletedTombstones(schoolId, subcollection);
    if (set.delete(String(docId))) {
      localStorage.setItem(getDeletedTombstonesKey(schoolId, subcollection), JSON.stringify(Array.from(set)));
    }
  } catch {}
};

export async function loadSchoolSubcollection<T extends { id: string }>(
  schoolId: string | undefined,
  subcollection: string,
  localKey: string,
  forceRefresh = false
): Promise<T[]> {
  let localItems: T[] = [];
  let hasLocalCache = false;
  try {
    const raw = localStorage.getItem(localKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        localItems = parsed;
        hasLocalCache = true;
      }
    }
  } catch (err) {
    console.warn(`[schoolCloudSync] Failed reading local cache ${localKey}:`, err);
  }

  if (!schoolId || isDemoSchoolId(schoolId)) {
    return localItems;
  }

  if (!forceRefresh && hasLocalCache && isSubcollectionCacheFresh(localKey)) {
    return localItems;
  }

  const tombstones = readDeletedTombstones(schoolId, subcollection);
  const filterTombstoned = (arr: T[]): T[] =>
    tombstones.size > 0 ? arr.filter((item) => !tombstones.has(String(item?.id))) : arr;

  // 1. Primary: Supabase Unlimited Read/Write Store (with authenticated server proxy fallback for RLS collections)
  try {
    if (await isSupabaseSchemaReady()) {
      const sbRaw = await withCloudTimeout(
        sbQueryCollection<T>(`schools/${schoolId}/${subcollection}`, { schoolId }),
        4000
      );
      const sbItems = Array.isArray(sbRaw) ? filterTombstoned(sbRaw) : null;
      if (Array.isArray(sbItems) && sbItems.length > 0) {
        markSubcollectionCacheFresh(localKey);
        try {
          localStorage.setItem(localKey, JSON.stringify(sbItems));
        } catch (err) {
          console.warn(`[schoolCloudSync] Failed caching ${localKey}:`, err);
        }
        return sbItems;
      }

      // RLS blocks anon client reads on staff/bot subcollections -> check authenticated service-role proxy
      const srvRes = await serverSchoolKvQuery({
        kind: "collection",
        path: `schools/${schoolId}/${subcollection}`,
        schoolId,
      }).catch(() => null);
      if (srvRes?.ok && Array.isArray(srvRes.rows) && srvRes.rows.length > 0) {
        const srvItems = filterTombstoned(srvRes.rows.map((r) => r.data as T));
        if (srvItems.length > 0) {
          markSubcollectionCacheFresh(localKey);
          try {
            localStorage.setItem(localKey, JSON.stringify(srvItems));
          } catch (err) {
            console.warn(`[schoolCloudSync] Failed caching ${localKey}:`, err);
          }
          return srvItems;
        }
      }

      if (Array.isArray(sbItems) || srvRes?.ok) {
        markSubcollectionCacheFresh(localKey);
        // One-time auto-seed from Firebase or local cache only if not tombstoned
        if (db) {
          try {
            const snap = await withCloudTimeout(
              getDocs(collection(db, "schools", schoolId, subcollection)),
              3500
            );
            const fbItems = filterTombstoned(snap.docs.map((d) => d.data() as T));
            if (fbItems.length > 0) {
              try {
                localStorage.setItem(localKey, JSON.stringify(fbItems));
              } catch {}
              void syncSchoolSubcollection(schoolId, subcollection, fbItems).catch(() => {});
              return fbItems;
            }
          } catch {}
        }
        const safeLocal = filterTombstoned(localItems);
        if (safeLocal.length > 0) {
          await syncSchoolSubcollection(schoolId, subcollection, safeLocal).catch(() => {});
        }
        return safeLocal;
      }
    }
  } catch (err) {
    console.warn(`[schoolCloudSync] Supabase read fallback for ${subcollection}:`, err);
  }

  if (!db) {
    return filterTombstoned(localItems);
  }

  // 2. Fallback: Firebase Firestore (only before Supabase schema is initialized)
  try {
    const snap = await withCloudTimeout(
      getDocs(collection(db, "schools", schoolId, subcollection)),
      4000
    );
    const cloudItems = filterTombstoned(snap.docs.map((d) => d.data() as T));
    markSubcollectionCacheFresh(localKey);
    if (cloudItems.length > 0) {
      try {
        localStorage.setItem(localKey, JSON.stringify(cloudItems));
      } catch (err) {
        console.warn(`[schoolCloudSync] Failed caching ${localKey}:`, err);
      }
      return cloudItems;
    }
    const safeLocal = filterTombstoned(localItems);
    if (safeLocal.length > 0) {
      await syncSchoolSubcollection(schoolId, subcollection, safeLocal).catch(() => {});
    }
    return safeLocal;
  } catch (err) {
    console.warn(`[schoolCloudSync] Cloud read failed for ${subcollection}:`, err);
    return filterTombstoned(localItems);
  }
}

export async function syncSchoolSubcollection<T extends { id: string }>(
  schoolId: string | undefined,
  subcollection: string,
  items: T[],
  deletedIds?: string[]
): Promise<void> {
  if (!schoolId || isDemoSchoolId(schoolId)) return;
  try {
    const nowIso = new Date().toISOString();
    const nextIds = new Set<string>();
    const idsStorageKey = `nst_synced_ids_${schoolId}_${subcollection}`;

    for (const item of items) {
      nextIds.add(String(item.id));
    }

    const toDelete = new Set<string>(Array.isArray(deletedIds) ? deletedIds.map(String) : []);
    try {
      const prevRaw = localStorage.getItem(idsStorageKey);
      if (prevRaw) {
        const prevIds: string[] = JSON.parse(prevRaw);
        if (Array.isArray(prevIds)) {
          for (const prevId of prevIds) {
            if (!nextIds.has(prevId)) toDelete.add(prevId);
          }
        }
      }
      localStorage.setItem(idsStorageKey, JSON.stringify(Array.from(nextIds)));
    } catch {}

    // Primary: Write batch to Supabase (direct anon first, then authenticated service-role proxy if RLS blocks)
    if (await isSupabaseSchemaReady()) {
      const entries = items.map((item) => ({
        path: `schools/${schoolId}/${subcollection}/${String(item.id)}`,
        data: sanitizeCloudPayload({ ...item, schoolId, updatedAt: nowIso }) as Record<string, unknown>,
      }));
      const delPaths = Array.from(toDelete).map((delId) => `schools/${schoolId}/${subcollection}/${delId}`);
      const [upOk, delOk] = await Promise.all([
        entries.length > 0 ? withCloudTimeout(sbBatchSetDocuments(entries), 5000) : Promise.resolve(true),
        delPaths.length > 0 ? withCloudTimeout(sbBatchDeleteDocuments(delPaths), 4000) : Promise.resolve(true),
      ]);
      if (upOk && delOk) return;

      const [srvUpOk, srvDelOk] = await Promise.all([
        !upOk && entries.length > 0
          ? serverSchoolKvSync({ op: "batch_set", schoolId, items: entries })
          : Promise.resolve(upOk),
        !delOk && delPaths.length > 0
          ? serverSchoolKvSync({ op: "batch_delete", schoolId, items: delPaths })
          : Promise.resolve(delOk),
      ]);
      if (srvUpOk && srvDelOk) return;
    }

    if (!db) return;
    const batch = writeBatch(db);
    for (const item of items) {
      const id = String(item.id);
      batch.set(
        doc(db, "schools", schoolId, subcollection, id),
        sanitizeCloudPayload({ ...item, schoolId, updatedAt: nowIso }) as Record<string, unknown>,
        { merge: true }
      );
    }
    for (const delId of toDelete) {
      batch.delete(doc(db, "schools", schoolId, subcollection, delId));
    }
    await withCloudTimeout(batch.commit(), 5000);
  } catch (err) {
    console.warn(`[schoolCloudSync] Batch sync failed for ${subcollection}:`, err);
  }
}

export async function saveSchoolSubdoc<T extends { id: string }>(
  schoolId: string | undefined,
  subcollection: string,
  item: T
): Promise<void> {
  if (!schoolId || isDemoSchoolId(schoolId)) return;
  try {
    clearDeletedTombstone(schoolId, subcollection, String(item.id));
    const payload = sanitizeCloudPayload({
      ...item,
      schoolId,
      updatedAt: new Date().toISOString(),
    }) as Record<string, unknown>;

    const docPath = `schools/${schoolId}/${subcollection}/${String(item.id)}`;
    if (await isSupabaseSchemaReady()) {
      const ok = await withCloudTimeout(
        sbSetDocument(docPath, payload, true),
        4000
      );
      if (ok) return;
    }

    const srvOk = await serverSchoolKvSync({
      op: "set",
      path: docPath,
      schoolId,
      data: payload,
    }).catch(() => false);
    if (srvOk) return;

    if (!db) return;
    await withCloudTimeout(
      setDoc(doc(db, "schools", schoolId, subcollection, String(item.id)), payload, { merge: true }),
      4000
    );
  } catch (err) {
    console.warn(`[schoolCloudSync] Save doc failed for ${subcollection}/${item.id}:`, err);
  }
}

export async function deleteSchoolSubdoc(
  schoolId: string | undefined,
  subcollection: string,
  docId: string
): Promise<void> {
  if (!schoolId || isDemoSchoolId(schoolId)) return;
  const cleanDocId = String(docId);
  addDeletedTombstone(schoolId, subcollection, cleanDocId);
  try {
    const idsStorageKey = `nst_synced_ids_${schoolId}_${subcollection}`;
    const prevRaw = localStorage.getItem(idsStorageKey);
    if (prevRaw) {
      const prevIds: string[] = JSON.parse(prevRaw);
      if (Array.isArray(prevIds)) {
        localStorage.setItem(
          idsStorageKey,
          JSON.stringify(prevIds.filter((id) => String(id) !== cleanDocId))
        );
      }
    }
  } catch {}

  try {
    const docPath = `schools/${schoolId}/${subcollection}/${cleanDocId}`;
    const tasks: Promise<any>[] = [];

    if (await isSupabaseSchemaReady()) {
      tasks.push(
        withCloudTimeout(sbDeleteDocument(docPath), 4000).catch(() => false)
      );
    }

    // Always invoke authenticated server proxy delete too (anon delete can silently affect 0 rows under RLS)
    tasks.push(
      serverSchoolKvSync({
        op: "delete",
        path: docPath,
        schoolId,
      }).catch(() => false)
    );

    // Always delete from Firebase Firestore as well so Firestore never re-seeds deleted docs
    if (db) {
      tasks.push(
        withCloudTimeout(
          deleteDoc(doc(db, "schools", schoolId, subcollection, cleanDocId)),
          4000
        ).catch(() => false)
      );
    }

    await Promise.allSettled(tasks);
  } catch (err) {
    console.warn(`[schoolCloudSync] Delete doc failed for ${subcollection}/${docId}:`, err);
  }
}

export async function loadSchoolSettingBlob<T>(
  schoolId: string | undefined,
  settingKey: string,
  localKey: string,
  fallback: T,
  forceRefresh = false
): Promise<T> {
  let localVal: T = fallback;
  let hasLocal = false;
  try {
    const raw = localStorage.getItem(localKey);
    if (raw) {
      localVal = JSON.parse(raw) as T;
      hasLocal = true;
    }
  } catch (err) {
    console.warn(`[schoolCloudSync] Failed reading local blob ${localKey}:`, err);
  }

  if (!schoolId || isDemoSchoolId(schoolId)) return localVal;
  if (!forceRefresh && hasLocal && isSubcollectionCacheFresh(localKey)) return localVal;

  try {
    const blobPath = `schools/${schoolId}/erp_settings/${settingKey}`;
    if (await isSupabaseSchemaReady()) {
      const sbData = await withCloudTimeout(
        sbGetDocument<{ value?: T }>(blobPath),
        3500
      );
      if (sbData && sbData.value !== undefined) {
        markSubcollectionCacheFresh(localKey);
        try {
          localStorage.setItem(localKey, JSON.stringify(sbData.value));
        } catch {}
        return sbData.value;
      }
      const srvRes = await serverSchoolKvQuery({
        kind: "doc",
        path: blobPath,
        schoolId,
      }).catch(() => null);
      if (srvRes?.ok && srvRes.data?.value !== undefined) {
        markSubcollectionCacheFresh(localKey);
        try {
          localStorage.setItem(localKey, JSON.stringify(srvRes.data.value));
        } catch {}
        return srvRes.data.value as T;
      }
      markSubcollectionCacheFresh(localKey);
    }
  } catch {}

  if (!db) return localVal;

  try {
    const snap = await withCloudTimeout(
      getDoc(doc(db, "schools", schoolId, "erp_settings", settingKey)),
      3500
    );
    markSubcollectionCacheFresh(localKey);
    if (snap.exists() && snap.data()?.value !== undefined) {
      const cloudVal = snap.data().value as T;
      try {
        localStorage.setItem(localKey, JSON.stringify(cloudVal));
      } catch {}
      void saveSchoolSettingBlob(schoolId, settingKey, localKey, cloudVal).catch(() => {});
      return cloudVal;
    }
  } catch (err) {
    console.warn(`[schoolCloudSync] Failed loading setting blob ${settingKey}:`, err);
  }
  return localVal;
}

export async function saveSchoolSettingBlob<T>(
  schoolId: string | undefined,
  settingKey: string,
  localKey: string,
  value: T
): Promise<void> {
  try {
    localStorage.setItem(localKey, JSON.stringify(value));
  } catch (err) {
    console.warn(`[schoolCloudSync] Failed saving local blob ${localKey}:`, err);
  }
  if (!schoolId || isDemoSchoolId(schoolId)) return;
  try {
    const payload = sanitizeCloudPayload({
      value,
      schoolId,
      updatedAt: new Date().toISOString(),
    }) as Record<string, unknown>;

    const blobPath = `schools/${schoolId}/erp_settings/${settingKey}`;
    if (await isSupabaseSchemaReady()) {
      const ok = await withCloudTimeout(
        sbSetDocument(blobPath, payload, true),
        4000
      );
      if (ok) return;
    }

    const srvOk = await serverSchoolKvSync({
      op: "set",
      path: blobPath,
      schoolId,
      data: payload,
    }).catch(() => false);
    if (srvOk) return;

    if (!db) return;
    await withCloudTimeout(
      setDoc(doc(db, "schools", schoolId, "erp_settings", settingKey), payload, { merge: true }),
      4000
    );
  } catch (err) {
    console.warn(`[schoolCloudSync] Failed saving setting blob ${settingKey}:`, err);
  }
}

const cleanRtdbNodeKey = (raw: string): string =>
  String(raw || "").trim().replace(/[.#$[\]/]/g, "_");

async function readSchoolRtdbNode<T>(
  schoolId: string | undefined,
  nodeName: string
): Promise<T[]> {
  if (!schoolId || isDemoSchoolId(schoolId)) return [];
  try {
    const { rtdb } = await import("../firebase");
    if (!rtdb) return [];
    const { ref, get } = await import("firebase/database");
    const snap = await withCloudTimeout(
      get(ref(rtdb, `schools/${cleanRtdbNodeKey(schoolId)}/${nodeName}`)),
      3000
    );
    if (!snap.exists()) return [];
    const val = snap.val();
    if (!val || typeof val !== "object") return [];
    return Object.values(val) as T[];
  } catch (err) {
    console.warn(`[schoolCloudSync] RTDB read failed for ${nodeName}:`, err);
    return [];
  }
}

export async function loadMergedStoreSales<T extends { id: string; receiptNo?: string; updatedAt?: string; date?: string }>(
  schoolId: string | undefined,
  localKey?: string,
  forceRefresh = false
): Promise<T[]> {
  const key = localKey || `nst_school_store_sales_${schoolId || "default"}`;
  if (!forceRefresh && isSubcollectionCacheFresh(`${key}__merged`, 5 * 60 * 1000)) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
  }

  const [fsItems, rtdbItems] = await Promise.all([
    loadSchoolSubcollection<T>(schoolId, "store_sales", key, forceRefresh),
    readSchoolRtdbNode<T>(schoolId, "store_sales"),
  ]);

  const merged = new Map<string, T>();
  for (const item of fsItems) {
    if (item?.id) merged.set(item.id, item);
  }
  for (const item of rtdbItems) {
    if (!item?.id) continue;
    const prev = merged.get(item.id);
    if (!prev || (item.updatedAt && (!prev.updatedAt || item.updatedAt >= prev.updatedAt))) {
      merged.set(item.id, item);
    }
  }

  const list = Array.from(merged.values()).sort((a, b) =>
    String(b.updatedAt || b.date || "").localeCompare(String(a.updatedAt || a.date || ""))
  );
  markSubcollectionCacheFresh(`${key}__merged`);
  if (list.length > 0) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch {}
  }
  return list;
}

export async function loadMergedStoreReservations<T extends { id: string; status?: string; bookedAt?: string; razorpayPaymentId?: string }>(
  schoolId: string | undefined,
  localKey?: string,
  forceRefresh = false
): Promise<T[]> {
  const key = localKey || `nst_school_store_reservations_${schoolId || "default"}`;
  if (!forceRefresh && isSubcollectionCacheFresh(`${key}__merged`, 5 * 60 * 1000)) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
  }

  const [fsItems, rtdbItems] = await Promise.all([
    loadSchoolSubcollection<T>(schoolId, "store_reservations", key, forceRefresh),
    readSchoolRtdbNode<T>(schoolId, "store_reservations"),
  ]);

  const merged = new Map<string, T>();
  for (const item of fsItems) {
    if (item?.id) merged.set(item.id, item);
  }
  for (const item of rtdbItems) {
    if (!item?.id) continue;
    const prev = merged.get(item.id);
    // Prefer RTDB patch when it holds collected/paid online status
    if (!prev) {
      merged.set(item.id, item);
    } else if (item.razorpayPaymentId || item.status === "collected") {
      merged.set(item.id, { ...prev, ...item });
    }
  }

  markSubcollectionCacheFresh(`${key}__merged`);
  const list = Array.from(merged.values()).sort((a, b) =>
    String(b.bookedAt || "").localeCompare(String(a.bookedAt || ""))
  );
  if (list.length > 0) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch {}
  }
  return list;
}

