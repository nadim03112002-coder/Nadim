import localforage from 'localforage';
import {
  collection as fsCollection,
  doc as fsDoc,
  getDoc as fsGetDoc,
  getDocs as fsGetDocs,
  setDoc as fsSetDoc,
  deleteDoc as fsDeleteDoc,
  query as fsQuery,
  where as fsWhere,
  orderBy as fsOrderBy,
  limit as fsLimit,
  onSnapshot as fsOnSnapshot,
  writeBatch as fsWriteBatch,
} from 'firebase/firestore';
import { ref as rtdbRef, set as rtdbSet, update as rtdbUpdate, remove as rtdbRemove } from 'firebase/database';
import { db, rtdb } from '../firebase';
import { authFetch, getFirebaseIdToken } from '../utils/authFetch';
import {
  applyPendingBridgeCollectionOverlay,
  classifySchoolPath,
  enqueueOfflineSyncItem,
  getPendingBridgeDocOverlay,
  isNetworkOfflineImmediate,
} from './offlineSyncService';
import {
  decryptSchoolDoc,
  decryptSchoolDocsBatch,
  encryptSchoolDoc,
  extractSchoolEncryptionTarget,
  isEncryptedEnvelope,
  onSchoolEncryptionKeyReady,
  registerEncryptionLogoutCleanup,
} from '../utils/schoolEncryption';
import {
  isSupabaseSchemaReady,
  sbBatchDeleteDocuments,
  sbBatchSetDocuments,
  sbDeleteDocument,
  sbDeleteSchool,
  sbDeleteUser,
  sbGetAllSchools,
  sbGetAllUsers,
  sbGetDocument,
  sbGetSchool,
  sbGetUser,
  sbQueryCollectionWithIds,
  sbSaveSchool,
  sbSaveUser,
  sbSetDocument,
  sbSubscribeCollection,
  sbSubscribeDocument,
  sbSubscribeSchools,
} from './supabaseDbAdapter';

export interface SbDocRef {
  __sbType: 'doc';
  path: string;
  collectionPath: string;
  id: string;
}

export interface SbWhereConstraint {
  __sbConstraint: 'where';
  field: string;
  op: '==' | 'in' | '!=' | 'array-contains';
  value: any;
}

export interface SbOrderConstraint {
  __sbConstraint: 'orderBy';
  field: string;
  dir: 'asc' | 'desc';
}

export interface SbLimitConstraint {
  __sbConstraint: 'limit';
  count: number;
}

export type SbConstraint = SbWhereConstraint | SbOrderConstraint | SbLimitConstraint;

export interface SbColRef {
  __sbType: 'col';
  path: string;
  wheres: SbWhereConstraint[];
  orderBys: SbOrderConstraint[];
  limitCount?: number;
}

export interface SbDocSnap<T = any> {
  id: string;
  exists: () => boolean;
  data: () => T;
}

export interface SbQuerySnap<T = any> {
  empty: boolean;
  size: number;
  docs: Array<{ id: string; data: () => T; exists: () => boolean }>;
  forEach: (cb: (docSnap: { id: string; data: () => T; exists: () => boolean }) => void) => void;
}

const cleanPath = (raw: string): string =>
  String(raw || '')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean)
    .join('/');

const EMPTY_CHECK_TTL_MS = 2 * 60 * 1000;
const checkedEmptyCollections = new Map<string, number>();
const checkedEmptyDocs = new Map<string, number>();
const migratedCollectionsMem = new Set<string>();
const inflightColMigrations = new Map<string, Promise<void>>();
const recentlyDeletedPaths = new Map<string, number>();
const RECENT_DELETE_TTL_MS = 30 * 60 * 1000;

// ── PERSISTENT OFFLINE-FIRST LOCAL MIRROR FOR ALL SCHOOL ERP DOCS & COLLECTIONS ──
const bridgeOfflineDb = localforage.createInstance({
  name: 'nst_bridge_offline_v1',
  storeName: 'documents',
  description: 'Offline-first local mirror for all School ERP collections and documents',
});
const bridgeDocMem = new Map<string, any>();
const bridgeColMem = new Map<string, Array<{ id: string; data: any }>>();
const localBridgeListeners = new Map<string, Set<() => void>>();

const encryptBridgeRowForIdb = async (rawPath: string, row: any) => {
  const target = extractSchoolEncryptionTarget(rawPath);
  if (!target.encrypted || !target.schoolId || !row || typeof row !== 'object') return row;
  return encryptSchoolDoc(target.schoolId, row);
};

const encryptBridgeListForIdb = async (
  rawColPath: string,
  rows: Array<{ id: string; data: any }>
): Promise<Array<{ id: string; data: any }>> => {
  const target = extractSchoolEncryptionTarget(rawColPath);
  if (!target.encrypted || !target.schoolId || !Array.isArray(rows) || rows.length === 0) return rows;
  return Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      data: r.data && typeof r.data === 'object' ? await encryptSchoolDoc(target.schoolId, r.data) : r.data,
    }))
  );
};

const notifyLocalBridgeListeners = (rawPath: string) => {
  const clean = cleanPath(rawPath);
  if (!clean) return;
  const parts = clean.split('/');
  const parentCol = parts.length > 1 ? parts.slice(0, -1).join('/') : '';
  const targets = [clean, parentCol].filter(Boolean);
  for (const key of targets) {
    const set = localBridgeListeners.get(key);
    if (set) {
      set.forEach((cb) => {
        try { cb(); } catch {}
      });
    }
  }
};

registerEncryptionLogoutCleanup(() => {
  bridgeDocMem.clear();
  bridgeColMem.clear();
  void bridgeOfflineDb.clear().catch(() => {});
});

onSchoolEncryptionKeyReady((schoolId) => {
  // Re-notify active listeners for this school so cached/remote encrypted docs decrypt immediately
  for (const [watchKey, set] of localBridgeListeners.entries()) {
    if (
      watchKey.startsWith(`schools/${schoolId}/`) ||
      watchKey === `schools/${schoolId}` ||
      watchKey.startsWith(`school_staff_attendance/${schoolId}`) ||
      watchKey.startsWith(`school_admin_attendance/${schoolId}`)
    ) {
      set.forEach((cb) => {
        try { cb(); } catch {}
      });
    }
  }
});

const saveBridgeDocLocal = (rawPath: string, data: Record<string, any>, merge = true) => {
  const clean = cleanPath(rawPath);
  if (!clean || !data || typeof data !== 'object') return;
  const parts = clean.split('/');
  const docId = parts[parts.length - 1] || '';
  const parentCol = parts.length > 1 ? parts.slice(0, -1).join('/') : '';

  const prev = bridgeDocMem.get(clean);
  const next = merge && prev && typeof prev === 'object' ? { ...prev, ...data } : { ...data };
  bridgeDocMem.set(clean, next);
  void encryptBridgeRowForIdb(clean, next)
    .then((stored) => bridgeOfflineDb.setItem(`doc:${clean}`, stored))
    .catch(() => {});

  if (parentCol && docId) {
    const existingList = bridgeColMem.get(parentCol);
    if (Array.isArray(existingList)) {
      const idx = existingList.findIndex((r) => r.id === docId);
      const nextList =
        idx >= 0
          ? existingList.map((r, i) => (i === idx ? { id: docId, data: merge ? { ...r.data, ...data } : next } : r))
          : [{ id: docId, data: next }, ...existingList];
      bridgeColMem.set(parentCol, nextList);
      void encryptBridgeListForIdb(parentCol, nextList)
        .then((encList) => bridgeOfflineDb.setItem(`col:${parentCol}`, encList))
        .catch(() => {});
    } else {
      void bridgeOfflineDb
        .getItem<Array<{ id: string; data: any }>>(`col:${parentCol}`)
        .then(async (stored) => {
          const target = extractSchoolEncryptionTarget(parentCol);
          const rawList = Array.isArray(stored) ? stored : [];
          const list =
            target.encrypted && target.schoolId
              ? await decryptSchoolDocsBatch(target.schoolId, rawList)
              : rawList;
          const idx = list.findIndex((r) => r.id === docId);
          const nextList =
            idx >= 0
              ? list.map((r, i) => (i === idx ? { id: docId, data: merge ? { ...r.data, ...data } : next } : r))
              : [{ id: docId, data: next }, ...list];
          bridgeColMem.set(parentCol, nextList);
          const encList = await encryptBridgeListForIdb(parentCol, nextList);
          await bridgeOfflineDb.setItem(`col:${parentCol}`, encList);
        })
        .catch(() => {});
    }
  }
};

const deleteBridgeDocLocal = (rawPath: string) => {
  const clean = cleanPath(rawPath);
  if (!clean) return;
  const parts = clean.split('/');
  const docId = parts[parts.length - 1] || '';
  const parentCol = parts.length > 1 ? parts.slice(0, -1).join('/') : '';

  bridgeDocMem.delete(clean);
  void bridgeOfflineDb.removeItem(`doc:${clean}`).catch(() => {});

  if (parentCol && docId) {
    const existingList = bridgeColMem.get(parentCol);
    if (Array.isArray(existingList)) {
      const nextList = existingList.filter((r) => r.id !== docId);
      bridgeColMem.set(parentCol, nextList);
      void encryptBridgeListForIdb(parentCol, nextList)
        .then((encList) => bridgeOfflineDb.setItem(`col:${parentCol}`, encList))
        .catch(() => {});
    } else {
      void bridgeOfflineDb
        .getItem<Array<{ id: string; data: any }>>(`col:${parentCol}`)
        .then(async (stored) => {
          if (!Array.isArray(stored)) return;
          const nextList = stored.filter((r) => r.id !== docId);
          await bridgeOfflineDb.setItem(`col:${parentCol}`, nextList);
        })
        .catch(() => {});
    }
  }
};

const saveBridgeColLocal = (rawColPath: string, rows: Array<{ id: string; data: any }>) => {
  const clean = cleanPath(rawColPath);
  if (!clean || !Array.isArray(rows)) return;
  bridgeColMem.set(clean, rows);
  for (const r of rows) {
    if (r?.id && r.data && typeof r.data === 'object') {
      bridgeDocMem.set(`${clean}/${r.id}`, r.data);
    }
  }
  void encryptBridgeListForIdb(clean, rows)
    .then((encRows) => bridgeOfflineDb.setItem(`col:${clean}`, encRows))
    .catch(() => {});
};

const loadBridgeDocLocal = async (rawPath: string): Promise<any | null> => {
  const clean = cleanPath(rawPath);
  if (!clean) return null;
  if (bridgeDocMem.has(clean)) {
    const memVal = bridgeDocMem.get(clean);
    if (!isEncryptedEnvelope(memVal)) return memVal;
  }
  const target = extractSchoolEncryptionTarget(clean);
  try {
    const stored = await bridgeOfflineDb.getItem<any>(`doc:${clean}`);
    if (stored && typeof stored === 'object') {
      const resolved =
        target.encrypted && target.schoolId && isEncryptedEnvelope(stored)
          ? await decryptSchoolDoc(target.schoolId, stored)
          : stored;
      if (!isEncryptedEnvelope(resolved)) {
        bridgeDocMem.set(clean, resolved);
        return resolved;
      }
      return resolved;
    }
  } catch {}
  // Fallback: check parent collection cache
  const parts = clean.split('/');
  if (parts.length > 1) {
    const docId = parts[parts.length - 1];
    const parentCol = parts.slice(0, -1).join('/');
    const colRows = await loadBridgeColLocal(parentCol);
    const match = colRows.find((r) => r.id === docId);
    if (match?.data) {
      if (!isEncryptedEnvelope(match.data)) {
        bridgeDocMem.set(clean, match.data);
      }
      return match.data;
    }
  }
  return null;
};

const loadBridgeColLocal = async (rawColPath: string): Promise<Array<{ id: string; data: any }>> => {
  const clean = cleanPath(rawColPath);
  if (!clean) return [];
  if (bridgeColMem.has(clean)) {
    const memRows = bridgeColMem.get(clean) || [];
    if (!memRows.some((r) => isEncryptedEnvelope(r?.data))) return memRows;
  }
  const target = extractSchoolEncryptionTarget(clean);
  try {
    const stored = await bridgeOfflineDb.getItem<Array<{ id: string; data: any }>>(`col:${clean}`);
    if (Array.isArray(stored)) {
      const resolved =
        target.encrypted && target.schoolId && stored.some((r) => isEncryptedEnvelope(r?.data))
          ? await decryptSchoolDocsBatch(target.schoolId, stored)
          : stored;
      if (!resolved.some((r) => isEncryptedEnvelope(r?.data))) {
        bridgeColMem.set(clean, resolved);
      }
      return resolved;
    }
  } catch {}
  return [];
};

const isPermanentCloudError = (err: any): boolean => {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    code.includes('permission-denied') ||
    code.includes('invalid-argument') ||
    msg.includes('permission_denied') ||
    msg.includes('missing or insufficient permissions')
  );
};

const recordDeletedPath = (rawPath: string) => {
  const p = cleanPath(rawPath);
  if (p) recentlyDeletedPaths.set(p, Date.now());
};

const clearDeletedPath = (rawPath: string) => {
  const p = cleanPath(rawPath);
  if (p) recentlyDeletedPaths.delete(p);
};

const isRecentlyDeletedPath = (rawPath: string): boolean => {
  const p = cleanPath(rawPath);
  if (!p) return false;
  const ts = recentlyDeletedPaths.get(p);
  if (!ts) return false;
  if (Date.now() - ts > RECENT_DELETE_TTL_MS) {
    recentlyDeletedPaths.delete(p);
    return false;
  }
  return true;
};

const getRowTimestampMs = (row: any): number => {
  if (!row || typeof row !== 'object') return 0;
  const raw = row.updatedAt || row.updated_at || row.createdAt || row.created_at || '';
  const parsed = raw ? Date.parse(String(raw)) : 0;
  return Number.isFinite(parsed) ? parsed : 0;
};

const pickNewerRecord = (a: any, b: any): any => {
  if (!a || typeof a !== 'object') return b;
  if (!b || typeof b !== 'object') return a;
  const tsA = getRowTimestampMs(a);
  const tsB = getRowTimestampMs(b);
  if (tsA > tsB) return { ...b, ...a };
  if (tsB > tsA) return { ...a, ...b };
  // Equal or missing timestamps: merge preferring non-empty fields in b
  return { ...a, ...b };
};

const withBridgeTimeout = <T>(p: Promise<T>, ms = 7500): Promise<T> =>
  Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('bridge timeout')), ms)),
  ]);

const isRtdbSafePath = (p: string): boolean => {
  const clean = cleanPath(p);
  return Boolean(clean) && clean.startsWith('schools/') && !/[.#$\[\]]/.test(clean);
};

const sanitizeForRtdbWrite = (val: any): any => {
  if (val === undefined) return null;
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map((item) => sanitizeForRtdbWrite(item));
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(val)) {
    if (v === undefined) continue;
    const safeKey = String(k).replace(/[.#$\[\]/]/g, '_');
    if (safeKey) out[safeKey] = sanitizeForRtdbWrite(v);
  }
  return out;
};

const isSchoolSyncEligiblePath = (p: string): boolean => {
  const clean = cleanPath(p);
  if (!clean.startsWith('schools/')) return false;
  const parts = clean.split('/');
  return parts.length === 2 || parts.length === 4;
};

const isSchoolCollectionPath = (p: string): boolean => {
  const clean = cleanPath(p);
  if (!clean.startsWith('schools/')) return false;
  return clean.split('/').length === 3;
};

export async function serverSchoolKvSync(payload: {
  op: 'set' | 'merge' | 'delete' | 'batch_set' | 'batch_delete';
  path?: string;
  schoolId?: string;
  data?: Record<string, any>;
  items?: Array<{ path: string; data?: Record<string, any> } | string>;
}): Promise<boolean> {
  try {
    const token = await getFirebaseIdToken({ allowAnonymous: false });
    if (!token) return false;
    const res = await withBridgeTimeout(
      authFetch(
        '/api/school/kv-sync',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        { allowAnonymous: false }
      ),
      6500
    );
    if (!res.ok) return false;
    const json = await res.json().catch(() => null);
    return Boolean(json?.ok);
  } catch {
    return false;
  }
}

export async function serverSchoolKvQuery(payload: {
  kind: 'doc' | 'collection';
  path: string;
  schoolId?: string;
  limit?: number;
}): Promise<{ ok: true; data?: any; rows?: Array<{ id: string; data: any }> } | null> {
  try {
    const token = await getFirebaseIdToken({ allowAnonymous: false });
    if (!token) return null;
    const res = await withBridgeTimeout(
      authFetch(
        '/api/school/kv-query',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        { allowAnonymous: false }
      ),
      6500
    );
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    if (!json?.ok) return null;
    return json;
  } catch {
    return null;
  }
}

const getMigrationMetaPath = (colPath: string) =>
  `_migration_meta/${cleanPath(colPath).replace(/\//g, '__')}`;

async function hasCollectionBackfilledFromFirestore(colPath: string): Promise<boolean> {
  if (migratedCollectionsMem.has(colPath)) return true;
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(`nst_sb_migrated_${colPath}`) === '1') {
      migratedCollectionsMem.add(colPath);
      return true;
    }
  } catch {}
  try {
    const meta = await sbGetDocument<{ migratedAt?: string }>(getMigrationMetaPath(colPath));
    if (meta?.migratedAt) {
      migratedCollectionsMem.add(colPath);
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(`nst_sb_migrated_${colPath}`, '1');
        }
      } catch {}
      return true;
    }
  } catch {}
  return false;
}

function markCollectionBackfilled(colPath: string, count: number) {
  migratedCollectionsMem.add(colPath);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`nst_sb_migrated_${colPath}`, '1');
    }
  } catch {}
  void sbSetDocument(
    getMigrationMetaPath(colPath),
    { migratedAt: new Date().toISOString(), count },
    false
  );
}

const markPathNonEmpty = (path: string) => {
  const parts = cleanPath(path).split('/');
  checkedEmptyDocs.delete(cleanPath(path));
  clearDeletedPath(path);
  if (parts.length > 1) {
    checkedEmptyCollections.delete(parts.slice(0, -1).join('/'));
  }
};

export function sbCol(path: string): SbColRef {
  return {
    __sbType: 'col',
    path: cleanPath(path),
    wheres: [],
    orderBys: [],
  };
}

export function sbDoc(path: string): SbDocRef {
  const p = cleanPath(path);
  const parts = p.split('/');
  return {
    __sbType: 'doc',
    path: p,
    collectionPath: parts.length > 1 ? parts.slice(0, -1).join('/') : '',
    id: parts.length > 0 ? parts[parts.length - 1] : '',
  };
}

export function sbWhere(field: string, op: any, value: any): SbWhereConstraint {
  return { __sbConstraint: 'where', field, op, value };
}

export function sbOrderBy(field: string, dir: 'asc' | 'desc' = 'asc'): SbOrderConstraint {
  return { __sbConstraint: 'orderBy', field, dir };
}

export function sbLimit(count: number): SbLimitConstraint {
  return { __sbConstraint: 'limit', count };
}

export function sbQuery(target: SbColRef, ...constraints: SbConstraint[]): SbColRef {
  const next: SbColRef = {
    __sbType: 'col',
    path: target.path,
    wheres: [...target.wheres],
    orderBys: [...target.orderBys],
    limitCount: target.limitCount,
  };
  for (const c of constraints) {
    if (!c) continue;
    if (c.__sbConstraint === 'where') next.wheres.push(c);
    else if (c.__sbConstraint === 'orderBy') next.orderBys.push(c);
    else if (c.__sbConstraint === 'limit') next.limitCount = c.count;
  }
  return next;
}

const matchesConstraints = (
  items: Array<{ id: string; data: any }>,
  colRef: SbColRef
): Array<{ id: string; data: any }> => {
  let out = items;

  if (colRef.wheres.length > 0) {
    out = out.filter((item) => {
      const row = item.data || {};
      return colRef.wheres.every((w) => {
        const val = w.field === 'id' ? row.id ?? item.id : row[w.field];
        if (w.op === '==') return val === w.value;
        if (w.op === '!=') return val !== w.value;
        if (w.op === 'in') return Array.isArray(w.value) && w.value.includes(val);
        if (w.op === 'array-contains') return Array.isArray(val) && val.includes(w.value);
        return true;
      });
    });
  }

  if (colRef.orderBys.length > 0) {
    const ob = colRef.orderBys[0];
    out = [...out].sort((a, b) => {
      const av = a.data?.[ob.field] ?? '';
      const bv = b.data?.[ob.field] ?? '';
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv));
      return ob.dir === 'desc' ? -cmp : cmp;
    });
  }

  if (typeof colRef.limitCount === 'number' && colRef.limitCount > 0) {
    out = out.slice(0, colRef.limitCount);
  }

  return out;
};

const toFsColOrQuery = (colRef: SbColRef) => {
  const base = fsCollection(db, colRef.path);
  const cs: any[] = [];
  colRef.wheres.forEach((w) => cs.push(fsWhere(w.field, w.op as any, w.value)));
  colRef.orderBys.forEach((o) => cs.push(fsOrderBy(o.field, o.dir)));
  if (typeof colRef.limitCount === 'number') cs.push(fsLimit(colRef.limitCount));
  return cs.length > 0 ? fsQuery(base, ...cs) : base;
};

const makeDocSnap = <T = any>(id: string, data: T | null | undefined): SbDocSnap<T> => ({
  id,
  exists: () => data !== null && data !== undefined,
  data: () => data as T,
});

const makeQuerySnap = <T = any>(rows: Array<{ id: string; data: T }>): SbQuerySnap<T> => {
  const docs = rows.map((r) => ({
    id: r.id,
    exists: () => true,
    data: () => r.data,
  }));
  return {
    empty: docs.length === 0,
    size: docs.length,
    docs,
    forEach: (cb) => docs.forEach(cb),
  };
};

export async function sbBridgeGetDoc(docRef: SbDocRef): Promise<SbDocSnap> {
  const p = docRef.path;
  const pendingOverlay = getPendingBridgeDocOverlay(p);
  if (pendingOverlay.status === 'deleted' || isRecentlyDeletedPath(p)) {
    return makeDocSnap(docRef.id, null);
  }

  const applyDocOverlay = (base: any): any => {
    if (pendingOverlay.status === 'written' && pendingOverlay.data) {
      return pendingOverlay.merge && base && typeof base === 'object'
        ? { ...base, ...pendingOverlay.data }
        : pendingOverlay.data;
    }
    return base;
  };

  const encTarget = extractSchoolEncryptionTarget(p);

  // Instant offline read from local mirror + Firestore persistent cache + pending offline writes
  if (isNetworkOfflineImmediate()) {
    let localVal = await loadBridgeDocLocal(p);
    if (!localVal && db) {
      try {
        const snap = await withBridgeTimeout(fsGetDoc(fsDoc(db, p)), 600);
        if (snap.exists()) {
          const raw = snap.data() as Record<string, any>;
          localVal =
            encTarget.encrypted && encTarget.schoolId && isEncryptedEnvelope(raw)
              ? await decryptSchoolDoc(encTarget.schoolId, raw)
              : raw;
        }
      } catch {}
    }
    const finalLocal = applyDocOverlay(localVal);
    return makeDocSnap(docRef.id, finalLocal ?? null);
  }

  const parts = p.split('/');
  const ready = await isSupabaseSchemaReady();
  const isSchoolScopedDoc = isSchoolSyncEligiblePath(p);

  const readSupabase = async () => {
    if (!ready) return null;
    if (parts.length === 2 && parts[0] === 'schools') return sbGetSchool(parts[1]);
    if (parts.length === 2 && parts[0] === 'users') return sbGetUser(parts[1]);
    return sbGetDocument(p);
  };

  const readFirestore = async () => {
    if (!db) return null;
    try {
      const snap = await withBridgeTimeout(fsGetDoc(fsDoc(db, p)), 2500);
      if (!snap.exists()) return null;
      const raw = snap.data() as Record<string, any>;
      if (encTarget.encrypted && encTarget.schoolId && isEncryptedEnvelope(raw)) {
        return await decryptSchoolDoc(encTarget.schoolId, raw);
      }
      return raw;
    } catch {
      return null;
    }
  };

  // For school docs, read Supabase + Firestore concurrently (plus authenticated server fallback if both miss)
  // so stale >2-week-old Supabase docs never shadow newer Firestore updates (e.g. activeSessionId).
  if (isSchoolScopedDoc) {
    const [sbVal, fsVal] = await Promise.all([readSupabase(), readFirestore()]);
    let merged = sbVal && fsVal ? pickNewerRecord(sbVal, fsVal) : sbVal || fsVal || null;

    if (!merged) {
      const srv = await serverSchoolKvQuery({ kind: 'doc', path: p, schoolId: parts[1] });
      if (srv?.data) {
        merged =
          encTarget.encrypted && encTarget.schoolId && isEncryptedEnvelope(srv.data)
            ? await decryptSchoolDoc(encTarget.schoolId, srv.data)
            : srv.data;
      }
    }

    if (merged) {
      if (!isEncryptedEnvelope(merged)) {
        saveBridgeDocLocal(p, merged, false);
      }
      if (ready && fsVal && (!sbVal || getRowTimestampMs(fsVal) > getRowTimestampMs(sbVal))) {
        if (parts.length === 2 && parts[0] === 'schools') {
          void sbSaveSchool(parts[1], fsVal, true).then((ok) => {
            if (!ok) void serverSchoolKvSync({ op: 'merge', path: p, schoolId: parts[1], data: fsVal });
          });
        } else {
          void sbSetDocument(p, fsVal, true).then(async (ok) => {
            if (!ok) {
              const healData =
                encTarget.encrypted && encTarget.schoolId && !isEncryptedEnvelope(fsVal)
                  ? await encryptSchoolDoc(encTarget.schoolId, fsVal)
                  : fsVal;
              void serverSchoolKvSync({
                op: isEncryptedEnvelope(healData) ? 'set' : 'merge',
                path: p,
                schoolId: parts[1],
                data: healData,
              });
            }
          });
        }
      }
      return makeDocSnap(docRef.id, applyDocOverlay(merged));
    }

    const fallbackLocal = applyDocOverlay(await loadBridgeDocLocal(p));
    if (fallbackLocal) return makeDocSnap(docRef.id, fallbackLocal);
    checkedEmptyDocs.set(p, Date.now());
    return makeDocSnap(docRef.id, null);
  }

  if (ready) {
    const sbVal = await readSupabase();
    if (sbVal !== null) {
      saveBridgeDocLocal(p, sbVal, false);
      return makeDocSnap(docRef.id, applyDocOverlay(sbVal));
    }
  }

  const lastEmpty = checkedEmptyDocs.get(p);
  if (lastEmpty && Date.now() - lastEmpty < EMPTY_CHECK_TTL_MS) {
    const overlayOnly = applyDocOverlay(null);
    return makeDocSnap(docRef.id, overlayOnly ?? null);
  }

  const fsData = await readFirestore();
  if (fsData) {
    saveBridgeDocLocal(p, fsData, false);
    if (ready) {
      if (parts.length === 2 && parts[0] === 'users') {
        void sbSaveUser({ ...fsData, id: parts[1] }, true);
      } else {
        void sbSetDocument(p, fsData, true);
      }
    }
    return makeDocSnap(docRef.id, applyDocOverlay(fsData));
  }

  const fallbackLocal = applyDocOverlay(await loadBridgeDocLocal(p));
  if (fallbackLocal) return makeDocSnap(docRef.id, fallbackLocal);

  checkedEmptyDocs.set(p, Date.now());
  return makeDocSnap(docRef.id, null);
}

export async function sbBridgeGetDocs(colRef: SbColRef): Promise<SbQuerySnap> {
  const encTarget = extractSchoolEncryptionTarget(colRef.path);

  // Instant offline read from local mirror + Firestore offline cache + pending offline writes
  if (isNetworkOfflineImmediate()) {
    let localRows = await loadBridgeColLocal(colRef.path);
    if (localRows.length === 0 && db) {
      try {
        const snap = await withBridgeTimeout(fsGetDocs(fsCollection(db, colRef.path)), 700);
        const rawRows = snap.docs.map((docItem) => ({
          id: docItem.id,
          data: docItem.data() as Record<string, any>,
        }));
        localRows =
          encTarget.encrypted && encTarget.schoolId
            ? await decryptSchoolDocsBatch(encTarget.schoolId, rawRows)
            : rawRows;
      } catch {}
    }
    const filteredLocal = localRows.filter((r) => !isRecentlyDeletedPath(`${colRef.path}/${r.id}`));
    const overlaid = applyPendingBridgeCollectionOverlay(colRef.path, filteredLocal);
    return makeQuerySnap(matchesConstraints(overlaid, colRef));
  }

  const ready = await isSupabaseSchemaReady();
  const isSchoolCol = isSchoolCollectionPath(colRef.path);
  const schoolId = isSchoolCol ? colRef.path.split('/')[1] : encTarget.schoolId || '';

  const readSupabaseRows = async (): Promise<Array<{ id: string; data: any }> | null> => {
    if (!ready) return null;
    if (colRef.path === 'schools') {
      const list = await sbGetAllSchools();
      return Array.isArray(list) ? list.map((s: any) => ({ id: String(s.id || ''), data: s })) : null;
    }
    if (colRef.path === 'users') {
      const list = await sbGetAllUsers(1000);
      return Array.isArray(list)
        ? list.map((u: any) => ({ id: String(u.id || u.uid || ''), data: u }))
        : null;
    }
    return sbQueryCollectionWithIds(colRef.path);
  };

  const readFirestoreRows = async (): Promise<Array<{ id: string; data: any }> | null> => {
    if (!db) return null;
    const hasConstraints =
      colRef.wheres.length > 0 || colRef.orderBys.length > 0 || typeof colRef.limitCount === 'number';
    try {
      const target = hasConstraints ? toFsColOrQuery(colRef) : fsCollection(db, colRef.path);
      const snap = await withBridgeTimeout(fsGetDocs(target), 3000);
      const rows = snap.docs.map((docItem) => ({
        id: docItem.id,
        data: docItem.data() as Record<string, any>,
      }));
      return encTarget.encrypted && encTarget.schoolId
        ? await decryptSchoolDocsBatch(encTarget.schoolId, rows)
        : rows;
    } catch {
      if (!hasConstraints) return null;
      try {
        const snap = await withBridgeTimeout(fsGetDocs(fsCollection(db, colRef.path)), 2800);
        const rows = snap.docs.map((docItem) => ({
          id: docItem.id,
          data: docItem.data() as Record<string, any>,
        }));
        return encTarget.encrypted && encTarget.schoolId
          ? await decryptSchoolDocsBatch(encTarget.schoolId, rows)
          : rows;
      } catch {
        return null;
      }
    }
  };

  const mergedMap = new Map<string, any>();
  const mergeRowList = (rows: Array<{ id: string; data: any }> | null) => {
    if (!Array.isArray(rows)) return;
    for (const r of rows) {
      const id = String(r?.id || r?.data?.id || '').trim();
      if (!id || !r?.data || typeof r.data !== 'object') continue;
      if (isRecentlyDeletedPath(`${colRef.path}/${id}`)) continue;
      const existing = mergedMap.get(id);
      mergedMap.set(id, existing ? pickNewerRecord(existing, r.data) : r.data);
    }
  };

  const [sbRows, fsRows] = await Promise.all([readSupabaseRows(), readFirestoreRows()]);
  mergeRowList(sbRows);
  mergeRowList(fsRows);

  // For authenticated school collections, if Supabase/Firestore returned empty (e.g. RLS or offline), also query server service-role store
  if (isSchoolCol && (mergedMap.size === 0 || colRef.path.endsWith('/classes') || colRef.path.endsWith('/sessions'))) {
    const srv = await serverSchoolKvQuery({
      kind: 'collection',
      path: colRef.path,
      schoolId,
      limit: colRef.limitCount || 2000,
    });
    if (Array.isArray(srv?.rows)) {
      const decSrvRows =
        encTarget.encrypted && encTarget.schoolId
          ? await decryptSchoolDocsBatch(encTarget.schoolId, srv.rows)
          : srv.rows;
      mergeRowList(decSrvRows);
    }
  }

  // Heal missing or stale Supabase rows from newer Firestore docs (only mark backfilled if write truly succeeded)
  if (ready && Array.isArray(fsRows) && fsRows.length > 0) {
    const sbById = new Map<string, any>((sbRows || []).map((r) => [r.id, r.data]));
    const toSync = fsRows.filter((r) => {
      if (!r.id || isRecentlyDeletedPath(`${colRef.path}/${r.id}`)) return false;
      const existingSb = sbById.get(r.id);
      if (!existingSb) return true;
      return getRowTimestampMs(r.data) > getRowTimestampMs(existingSb);
    });

    if (toSync.length > 0 && !inflightColMigrations.has(colRef.path)) {
      const task = (async () => {
        try {
          let syncedOk = false;
          if (colRef.path === 'schools') {
            const results = await Promise.all(toSync.map((r) => sbSaveSchool(r.id, r.data, true)));
            syncedOk = results.every(Boolean);
          } else if (colRef.path === 'users') {
            const results = await Promise.all(toSync.map((r) => sbSaveUser({ ...r.data, id: r.id }, true)));
            syncedOk = results.every(Boolean);
          } else {
            syncedOk = await sbBatchSetDocuments(
              toSync.map((r) => ({ path: `${colRef.path}/${r.id}`, data: r.data }))
            );
            if (!syncedOk && isSchoolCol) {
              const encItems = await Promise.all(
                toSync.map(async (r) => ({
                  path: `${colRef.path}/${r.id}`,
                  data:
                    encTarget.encrypted && encTarget.schoolId && !isEncryptedEnvelope(r.data)
                      ? await encryptSchoolDoc(encTarget.schoolId, r.data)
                      : r.data,
                }))
              );
              syncedOk = await serverSchoolKvSync({
                op: 'batch_set',
                schoolId,
                items: encItems,
              });
            }
          }
          if (syncedOk) {
            markCollectionBackfilled(colRef.path, mergedMap.size);
          }
        } catch {} finally {
          inflightColMigrations.delete(colRef.path);
        }
      })();
      inflightColMigrations.set(colRef.path, task);
    } else if (toSync.length === 0 && mergedMap.size > 0 && !(await hasCollectionBackfilledFromFirestore(colRef.path))) {
      // Only mark backfilled when we actually verified against Supabase without failures
      if (sbRows !== null) {
        markCollectionBackfilled(colRef.path, mergedMap.size);
      }
    }
  }

  if (mergedMap.size > 0) {
    const mergedRows = Array.from(mergedMap.entries()).map(([id, data]) => ({ id, data }));
    if (!mergedRows.some((r) => isEncryptedEnvelope(r?.data))) {
      saveBridgeColLocal(colRef.path, mergedRows);
    }
    const overlaid = applyPendingBridgeCollectionOverlay(colRef.path, mergedRows);
    return makeQuerySnap(matchesConstraints(overlaid, colRef));
  }

  // If cloud read returned empty because network was flaky, fall back to local mirror + pending offline writes
  const localFallback = (await loadBridgeColLocal(colRef.path)).filter(
    (r) => !isRecentlyDeletedPath(`${colRef.path}/${r.id}`)
  );
  const overlaidEmpty = applyPendingBridgeCollectionOverlay(colRef.path, localFallback);
  if (overlaidEmpty.length > 0) {
    return makeQuerySnap(matchesConstraints(overlaidEmpty, colRef));
  }

  checkedEmptyCollections.set(colRef.path, Date.now());
  return makeQuerySnap([]);
}

/**
 * Direct cloud write used both by sbBridgeSetDoc (when online) and offlineSyncService replay queue.
 * Throws if ALL cloud targets fail so offlineSyncService keeps the item queued.
 */
export async function sbBridgeSetDocDirect(
  rawPath: string,
  data: Record<string, any>,
  opts?: { merge?: boolean }
): Promise<void> {
  const p = cleanPath(rawPath);
  const parts = p.split('/');
  const merge = opts?.merge !== false;
  markPathNonEmpty(p);

  const payload =
    data && typeof data === 'object' && !data.updatedAt
      ? { ...data, updatedAt: new Date().toISOString() }
      : data;

  const encTarget = extractSchoolEncryptionTarget(p);
  let basePlain: Record<string, any> | null = merge ? bridgeDocMem.get(p) || null : null;
  if (merge && !basePlain && !isEncryptedEnvelope(payload)) {
    basePlain = await loadBridgeDocLocal(p);
    if (!basePlain && encTarget.encrypted && encTarget.schoolId) {
      // Resolve existing doc from cloud once before replacing envelope cleanly
      try {
        const sbExisting = await sbGetDocument<Record<string, any>>(p);
        if (sbExisting && typeof sbExisting === 'object') basePlain = sbExisting;
      } catch {}
      if (!basePlain && db) {
        try {
          const fsSnap = await withBridgeTimeout(fsGetDoc(fsDoc(db, p)), 1500);
          if (fsSnap.exists()) {
            const raw = fsSnap.data() as Record<string, any>;
            basePlain = isEncryptedEnvelope(raw)
              ? await decryptSchoolDoc(encTarget.schoolId, raw)
              : raw;
          }
        } catch {}
      }
    }
  }

  const fullPlain =
    basePlain && typeof basePlain === 'object' && !isEncryptedEnvelope(payload)
      ? { ...basePlain, ...payload }
      : payload;

  let wirePayload: Record<string, any> = fullPlain;
  let wireMerge = merge;
  if (encTarget.encrypted && encTarget.schoolId) {
    if (isEncryptedEnvelope(fullPlain)) {
      wirePayload = fullPlain;
      wireMerge = false;
    } else {
      const maybeEnc = await encryptSchoolDoc(encTarget.schoolId, fullPlain);
      if (isEncryptedEnvelope(maybeEnc)) {
        wirePayload = maybeEnc;
        wireMerge = false;
      }
    }
  }

  const skipPreRead = Boolean(basePlain && typeof basePlain === 'object') || !wireMerge;

  const sbTask = (async (): Promise<boolean> => {
    if (!(await isSupabaseSchemaReady())) return false;
    if (parts.length === 2 && parts[0] === 'schools') {
      return sbSaveSchool(parts[1], wirePayload, wireMerge);
    }
    if (parts.length === 2 && parts[0] === 'users') {
      return sbSaveUser({ ...wirePayload, id: parts[1] }, wireMerge);
    }
    return sbSetDocument(p, wirePayload, wireMerge, skipPreRead);
  })().catch(() => false);

  const serverTask = isSchoolSyncEligiblePath(p)
    ? serverSchoolKvSync({
        op: wireMerge ? 'merge' : 'set',
        path: p,
        schoolId: parts[1],
        data: wirePayload,
      }).catch(() => false)
    : Promise.resolve(false);

  let fsErr: any = null;
  const fsTask = db
    ? withBridgeTimeout(fsSetDoc(fsDoc(db, p), wirePayload, { merge: wireMerge }), 7500)
        .then(() => true)
        .catch((err) => {
          fsErr = err;
          return false;
        })
    : Promise.resolve(false);

  // Firebase RTDB fallback for school subcollections (matches school-firebase direct RTDB writes)
  let rtdbErr: any = null;
  const canUseRtdbDirect = Boolean(rtdb && isRtdbSafePath(p) && parts.length === 4);
  const rtdbTask = canUseRtdbDirect
    ? withBridgeTimeout(
        wireMerge
          ? rtdbUpdate(rtdbRef(rtdb!, p), sanitizeForRtdbWrite(wirePayload))
          : rtdbSet(rtdbRef(rtdb!, p), sanitizeForRtdbWrite(wirePayload)),
        5500
      )
        .then(() => true)
        .catch((err) => {
          rtdbErr = err;
          return false;
        })
    : Promise.resolve(false);

  const [sbOk, serverOk, fsOk, rtdbOk] = await Promise.all([sbTask, serverTask, fsTask, rtdbTask]);

  if (!sbOk && !serverOk && !fsOk && !rtdbOk) {
    throw fsErr || rtdbErr || new Error('Cloud write unavailable while offline');
  }
}

export async function sbBridgeSetDoc(
  docRef: SbDocRef,
  data: Record<string, any>,
  opts?: { merge?: boolean }
): Promise<void> {
  const p = docRef.path;
  const merge = opts?.merge !== false;
  markPathNonEmpty(p);

  const payload =
    data && typeof data === 'object' && !data.updatedAt
      ? { ...data, updatedAt: new Date().toISOString() }
      : data;

  // Always update local offline mirror & notify local subscribers immediately (0ms UI responsiveness)
  saveBridgeDocLocal(p, payload, merge);
  notifyLocalBridgeListeners(p);

  const queueOfflineWrite = () => {
    const meta = classifySchoolPath(p, payload, false);
    enqueueOfflineSyncItem({
      coalesceKey: `bridge:${p}`,
      kind: 'CUSTOM_ACTION',
      category: meta.category,
      label: meta.label,
      schoolId: meta.schoolId,
      entityCollection: meta.entityCollection,
      entityId: meta.entityId,
      customAction: {
        type: 'BRIDGE_SET_DOC',
        payload: { path: p, data: payload, merge },
      },
    });
  };

  if (isNetworkOfflineImmediate()) {
    queueOfflineWrite();
    return;
  }

  try {
    await sbBridgeSetDocDirect(p, payload, opts);
  } catch (err) {
    if (isPermanentCloudError(err)) {
      throw err;
    }
    // Transient network drop or timeout: keep work safely queued for automatic sync
    queueOfflineWrite();
  }
}

export async function sbBridgeUpdateDoc(docRef: SbDocRef, patch: Record<string, any>): Promise<void> {
  await sbBridgeSetDoc(docRef, patch, { merge: true });
}

export async function sbBridgeDeleteDocDirect(rawPath: string): Promise<void> {
  const p = cleanPath(rawPath);
  const parts = p.split('/');
  recordDeletedPath(p);

  const sbTask = (async (): Promise<boolean> => {
    if (!(await isSupabaseSchemaReady())) return false;
    if (parts.length === 2 && parts[0] === 'schools') {
      return sbDeleteSchool(parts[1]);
    }
    if (parts.length === 2 && parts[0] === 'users') {
      return sbDeleteUser(parts[1]);
    }
    return sbDeleteDocument(p);
  })().catch(() => false);

  const serverTask =
    isSchoolSyncEligiblePath(p) && parts.length === 4
      ? serverSchoolKvSync({
          op: 'delete',
          path: p,
          schoolId: parts[1],
        }).catch(() => false)
      : Promise.resolve(false);

  let fsErr: any = null;
  const fsTask = db
    ? withBridgeTimeout(fsDeleteDoc(fsDoc(db, p)), 7500)
        .then(() => true)
        .catch((err) => {
          fsErr = err;
          return false;
        })
    : Promise.resolve(false);

  const canUseRtdbDirect = Boolean(rtdb && isRtdbSafePath(p) && parts.length === 4);
  const rtdbTask = canUseRtdbDirect
    ? withBridgeTimeout(rtdbRemove(rtdbRef(rtdb!, p)), 5500)
        .then(() => true)
        .catch(() => false)
    : Promise.resolve(false);

  const [sbOk, serverOk, fsOk, rtdbOk] = await Promise.all([sbTask, serverTask, fsTask, rtdbTask]);

  if (!sbOk && !serverOk && !fsOk && !rtdbOk) {
    throw fsErr || new Error('Cloud delete unavailable while offline');
  }
}

export async function sbBridgeDeleteDoc(docRef: SbDocRef): Promise<void> {
  const p = docRef.path;
  recordDeletedPath(p);
  deleteBridgeDocLocal(p);
  notifyLocalBridgeListeners(p);

  const queueOfflineDelete = () => {
    const meta = classifySchoolPath(p, null, true);
    enqueueOfflineSyncItem({
      coalesceKey: `bridge:${p}`,
      kind: 'CUSTOM_ACTION',
      category: meta.category,
      label: meta.label,
      schoolId: meta.schoolId,
      entityCollection: meta.entityCollection,
      entityId: meta.entityId,
      customAction: {
        type: 'BRIDGE_DELETE_DOC',
        payload: { path: p },
      },
    });
  };

  if (isNetworkOfflineImmediate()) {
    queueOfflineDelete();
    return;
  }

  try {
    await sbBridgeDeleteDocDirect(p);
  } catch (err) {
    if (isPermanentCloudError(err)) {
      throw err;
    }
    queueOfflineDelete();
  }
}

export async function sbBridgeCommitBatchDirect(
  rawOps: Array<{ type: 'set' | 'delete'; path: string; data?: any; merge?: boolean; opts?: any }>
): Promise<void> {
  if (!Array.isArray(rawOps) || rawOps.length === 0) return;

  const preparedOps = await Promise.all(
    rawOps.map(async (o) => {
      if (o.type !== 'set') return o;
      const p = cleanPath(o.path);
      const rawData = o.data || {};
      const encTarget = extractSchoolEncryptionTarget(p);
      if (!encTarget.encrypted || !encTarget.schoolId || isEncryptedEnvelope(rawData)) {
        return { ...o, path: p, data: rawData };
      }
      const existing = o.merge !== false ? await loadBridgeDocLocal(p) : null;
      const merged =
        existing && typeof existing === 'object' ? { ...existing, ...rawData } : rawData;
      const encrypted = await encryptSchoolDoc(encTarget.schoolId, merged);
      return {
        ...o,
        path: p,
        data: encrypted,
        merge: isEncryptedEnvelope(encrypted) ? false : o.merge,
        opts: isEncryptedEnvelope(encrypted) ? { merge: false } : o.opts,
      };
    })
  );

  const sets = preparedOps.filter((o) => o.type === 'set').map((o) => ({ path: cleanPath(o.path), data: o.data || {} }));
  const deletes = preparedOps.filter((o) => o.type === 'delete').map((o) => cleanPath(o.path));

  let sbAllOk = false;
  if (await isSupabaseSchemaReady()) {
    const [setOk, delOk] = await Promise.all([
      sets.length > 0 ? sbBatchSetDocuments(sets) : Promise.resolve(true),
      deletes.length > 0 ? sbBatchDeleteDocuments(deletes) : Promise.resolve(true),
    ]);
    sbAllOk = setOk && delOk;
  }

  let serverAllOk = false;
  if (!sbAllOk) {
    const schoolSets = sets.filter((s) => isSchoolSyncEligiblePath(s.path));
    const schoolDeletes = deletes.filter((d) => isSchoolSyncEligiblePath(d));
    const [srvSetOk, srvDelOk] = await Promise.all([
      schoolSets.length > 0
        ? serverSchoolKvSync({ op: 'batch_set', items: schoolSets })
        : Promise.resolve(true),
      schoolDeletes.length > 0
        ? serverSchoolKvSync({ op: 'batch_delete', items: schoolDeletes })
        : Promise.resolve(true),
    ]);
    serverAllOk =
      (schoolSets.length === sets.length && srvSetOk) &&
      (schoolDeletes.length === deletes.length && srvDelOk);
  }

  let fsOk = false;
  let fsErr: any = null;
  if (db) {
    try {
      const fbBatch = fsWriteBatch(db);
      for (const op of preparedOps) {
        if (op.type === 'set') {
          fbBatch.set(fsDoc(db, cleanPath(op.path)), op.data || {}, op.opts || { merge: op.merge !== false });
        } else {
          fbBatch.delete(fsDoc(db, cleanPath(op.path)));
        }
      }
      await withBridgeTimeout(fbBatch.commit(), 3500);
      fsOk = true;
    } catch (err) {
      fsErr = err;
    }
  }

  if (!sbAllOk && !serverAllOk && !fsOk) {
    throw fsErr || new Error('Cloud batch commit unavailable while offline');
  }
}

export function sbBridgeWriteBatch(_dbInstance?: any) {
  const rawOps: Array<{ type: 'set' | 'delete'; path: string; data?: any; merge?: boolean; opts?: any }> = [];

  return {
    set(docRef: SbDocRef, data: Record<string, any>, opts?: { merge?: boolean }) {
      markPathNonEmpty(docRef.path);
      const payload =
        data && typeof data === 'object' && !data.updatedAt
          ? { ...data, updatedAt: new Date().toISOString() }
          : data;
      rawOps.push({ type: 'set', path: docRef.path, data: payload, merge: opts?.merge !== false, opts });
    },
    update(docRef: SbDocRef, data: Record<string, any>) {
      markPathNonEmpty(docRef.path);
      const payload =
        data && typeof data === 'object' && !data.updatedAt
          ? { ...data, updatedAt: new Date().toISOString() }
          : data;
      rawOps.push({ type: 'set', path: docRef.path, data: payload, merge: true, opts: { merge: true } });
    },
    delete(docRef: SbDocRef) {
      recordDeletedPath(docRef.path);
      rawOps.push({ type: 'delete', path: docRef.path });
    },
    async commit() {
      if (rawOps.length === 0) return;

      // Apply all operations to local offline mirror & notify live listeners immediately
      for (const op of rawOps) {
        if (op.type === 'set') {
          saveBridgeDocLocal(op.path, op.data || {}, op.merge !== false);
        } else {
          deleteBridgeDocLocal(op.path);
        }
        notifyLocalBridgeListeners(op.path);
      }

      const queueOfflineBatch = () => {
        const firstOp = rawOps[0];
        const meta = classifySchoolPath(firstOp.path, firstOp.data, firstOp.type === 'delete');
        enqueueOfflineSyncItem({
          coalesceKey: `bridge_batch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: 'CUSTOM_ACTION',
          category: meta.category,
          label: `${meta.label}${rawOps.length > 1 ? ` (+${rawOps.length - 1} more)` : ''}`,
          schoolId: meta.schoolId,
          entityCollection: meta.entityCollection,
          customAction: {
            type: 'BRIDGE_BATCH',
            payload: { ops: rawOps },
          },
        });
      };

      if (isNetworkOfflineImmediate()) {
        queueOfflineBatch();
        return;
      }

      try {
        await sbBridgeCommitBatchDirect(rawOps);
      } catch (err) {
        if (isPermanentCloudError(err)) {
          throw err;
        }
        queueOfflineBatch();
      }
    },
  };
}

export function sbBridgeOnSnapshot(
  target: SbDocRef | SbColRef,
  onNext: (snap: any) => void,
  onError?: (err: any) => void
): () => void {
  let disposed = false;
  let unsubRt = () => {};
  let unsubFs = () => {};
  const watchPath = cleanPath(target.path);

  const emitOnce = async () => {
    if (disposed) return;
    try {
      const snap =
        target.__sbType === 'doc'
          ? await sbBridgeGetDoc(target)
          : await sbBridgeGetDocs(target);
      if (!disposed) onNext(snap);
    } catch (err) {
      if (!disposed) onError?.(err);
    }
  };

  // Subscribe to instant local offline writes/deletes on this path
  if (watchPath) {
    let set = localBridgeListeners.get(watchPath);
    if (!set) {
      set = new Set();
      localBridgeListeners.set(watchPath, set);
    }
    set.add(emitOnce);
  }

  const onSyncRefresh = () => {
    void emitOnce();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('nst-offline-sync-completed', onSyncRefresh);
    window.addEventListener('online', onSyncRefresh);
    window.addEventListener('nst-encryption-key-ready', onSyncRefresh);
  }

  // Always emit immediately (serves offline local mirror in 0ms when offline!)
  void emitOnce();

  const encTarget = extractSchoolEncryptionTarget(target.path);

  void isSupabaseSchemaReady().then((ready) => {
    if (disposed) return;
    if (ready) {
      if (target.__sbType === 'doc') {
        const parts = target.path.split('/');
        if (parts.length === 2 && parts[0] === 'schools') {
          unsubRt = sbSubscribeSchools(() => void emitOnce(), parts[1]);
        } else {
          unsubRt = sbSubscribeDocument(target.path, () => void emitOnce());
        }
      } else if (target.path === 'schools') {
        unsubRt = sbSubscribeSchools(() => void emitOnce());
      } else {
        unsubRt = sbSubscribeCollection(target.path, () => void emitOnce());
      }
    } else if (db && !isNetworkOfflineImmediate()) {
      try {
        const fbTarget =
          target.__sbType === 'doc' ? fsDoc(db, target.path) : toFsColOrQuery(target);
        const wrappedFsNext = async (snap: any) => {
          if (disposed) return;
          if (!encTarget.encrypted || !encTarget.schoolId) {
            onNext(snap);
            return;
          }
          try {
            if (target.__sbType === 'doc') {
              if (!snap.exists()) {
                onNext(snap);
                return;
              }
              const raw = snap.data();
              const dec = isEncryptedEnvelope(raw)
                ? await decryptSchoolDoc(encTarget.schoolId, raw)
                : raw;
              if (!disposed) onNext(makeDocSnap(snap.id, dec));
            } else {
              const rows = snap.docs.map((docItem: any) => ({
                id: docItem.id,
                data: docItem.data(),
              }));
              const decRows = await decryptSchoolDocsBatch(encTarget.schoolId, rows);
              if (!disposed) onNext(makeQuerySnap(decRows));
            }
          } catch {
            if (!disposed) onNext(snap);
          }
        };
        unsubFs = fsOnSnapshot(fbTarget as any, wrappedFsNext, onError);
      } catch (err) {
        onError?.(err);
      }
    }
  });

  return () => {
    disposed = true;
    if (watchPath) {
      const set = localBridgeListeners.get(watchPath);
      if (set) {
        set.delete(emitOnce);
        if (set.size === 0) localBridgeListeners.delete(watchPath);
      }
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('nst-offline-sync-completed', onSyncRefresh);
      window.removeEventListener('online', onSyncRefresh);
      window.removeEventListener('nst-encryption-key-ready', onSyncRefresh);
    }
    try { unsubRt(); } catch {}
    try { unsubFs(); } catch {}
  };
}

