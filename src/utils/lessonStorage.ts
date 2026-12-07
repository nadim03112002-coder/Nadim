// ═══════════════════════════════════════════════════════════════════════════════
// IMMORTAL LESSON STORAGE (Supabase Primary + Firestore Fallback)
// Har mode ka alag document, data KABHI delete nahi
// ═══════════════════════════════════════════════════════════════════════════════
//
// Collections (stored in Supabase kv_documents + legacy Firestore fallback):
//   lesson_meta/{key}           — lesson metadata
//   lesson_free_notes/{key}     — free reading notes
//   lesson_premium_notes/{key}  — premium reading notes
//   lesson_topic_notes/{key}    — topic-wise notes
//   lesson_html_notes/{key}     — write mode HTML
//   lesson_mcq/{key}            — practice / weekly / challenge / mistake MCQs
//   lesson_video/{key}          — video playlist
//   lesson_audio/{key}          — audio playlist
//   lesson_pdf/{key}            — PDF links
//
// History collection (har mode ke andar):
//   lesson_free_notes/{key}/_history/{timestamp}
//     ├── content    — purana data snapshot
//     ├── updatedBy  — admin UID
//     ├── updatedAt  — ISO timestamp
//     ├── version    — incrementing number
//     ├── reason     — optional change reason
//     └── expiresAt  — 30 din baad (cleanup ke liye)
//
// ⚠️ STRICT RULES — KABHI NAHI TOODNA:
//   ❌ Main lesson documents pe KABHI deleteDoc nahi chalega
//   ❌ Bina history save kiye main doc KABHI overwrite nahi hoga
//   ✅ Har update se pehle purana content history mein save hoga
//   ✅ Sirf 30-din purani history delete hogi (content nahi)
// ═══════════════════════════════════════════════════════════════════════════════

import {
  doc, setDoc, getDoc, getDocs, collection,
  getFirestore,
} from 'firebase/firestore';
import { storage } from './storage';
import { db as defaultDb, app } from '../firebase';
import {
  isSupabaseSchemaReady,
  sbCleanupExpiredHistoryDocs,
  sbGetDocument,
  sbQueryCollectionWithIds,
  sbSetDocument,
} from '../services/supabaseDbAdapter';

// Circular-dependency-free: returns the already-initialized
// Firestore instance or safely initializes with app.
const getSafeDb = () => {
  if (defaultDb) return defaultDb;
  try {
    return getFirestore(app);
  } catch {
    try {
      return getFirestore();
    } catch {
      return null;
    }
  }
};

// ── Constants ──────────────────────────────────────────────────────────────────

export const HISTORY_RETENTION_DAYS = 30;

export type LessonMode =
  | 'free_notes'
  | 'premium_notes'
  | 'topic_notes'
  | 'html_notes'
  | 'mcq'
  | 'video'
  | 'audio'
  | 'pdf';

export const LESSON_COLLECTION: Record<LessonMode, string> = {
  free_notes:    'lesson_free_notes',
  premium_notes: 'lesson_premium_notes',
  topic_notes:   'lesson_topic_notes',
  html_notes:    'lesson_html_notes',
  mcq:           'lesson_mcq',
  video:         'lesson_video',
  audio:         'lesson_audio',
  pdf:           'lesson_pdf',
};

export interface LessonHistoryMeta {
  updatedBy?: string; // admin UID
  reason?: string;    // kyun change kiya
}

// ── Sanitize (undefined values remove karo) ────────────────────────────────────

const sanitize = (obj: any): any => {
  if (obj === null || obj === undefined) return null;
  if (Array.isArray(obj)) return obj.map(sanitize).filter(v => v !== undefined);
  if (typeof obj === 'object') {
    const out: any = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) out[k] = sanitize(v);
    }
    return out;
  }
  return obj;
};

// ── Extract mode-specific data from flat chapter object ───────────────────────

export const extractModeData = (data: any, mode: LessonMode): any => {
  switch (mode) {
    case 'free_notes':
      return {
        // Legacy flat fields
        freeNotes:               data.freeNotes               ?? null,
        chunkNotes:              data.chunkNotes              ?? null,
        // School/competition mode-specific lists
        schoolFreeNotesList:     data.schoolFreeNotesList     ?? null,
        competitionFreeNotesList:data.competitionFreeNotesList?? null,
        // Deep-dive / additional notes
        schoolDeepDiveEntries:     data.schoolDeepDiveEntries     ?? null,
        competitionDeepDiveEntries:data.competitionDeepDiveEntries?? null,
        deepDiveEntries:           data.deepDiveEntries           ?? null,
        schoolAdditionalNotes:     data.schoolAdditionalNotes     ?? null,
        competitionAdditionalNotes:data.competitionAdditionalNotes?? null,
        additionalNotes:           data.additionalNotes           ?? null,
      };

    case 'premium_notes':
      return {
        premiumNotes:               data.premiumNotes               ?? null,
        premiumNoteSlots:           data.premiumNoteSlots           ?? null,
        schoolPremiumNotesList:     data.schoolPremiumNotesList     ?? null,
        competitionPremiumNotesList:data.competitionPremiumNotesList?? null,
        schoolPdfPremiumSlots:      data.schoolPdfPremiumSlots      ?? null,
        competitionPdfPremiumSlots: data.competitionPdfPremiumSlots ?? null,
        // Premium content field
        content: data.content ?? null,
      };

    case 'topic_notes':
      return {
        topicNotes:            data.topicNotes            ?? null,
        teachingStrategyNotes: data.teachingStrategyNotes ?? null,
        teachingStrategyHtml:  data.teachingStrategyHtml  ?? null,
      };

    case 'html_notes':
      return {
        htmlNotes:             data.htmlNotes             ?? null,
        schoolHtmlSections:    data.schoolHtmlSections    ?? null,
        competitionHtmlSections:data.competitionHtmlSections?? null,
      };

    case 'mcq':
      return {
        // Practice MCQs
        practice:  data.manualMcqData   ?? data.mcqList ?? null,
        // Weekly test MCQs
        weekly:    data.weeklyTestMcqData ?? null,
        // Challenge / extra MCQs
        challenge: data.challengeMcqData  ?? null,
        // Mistake-practice MCQs
        mistake:   data.mistakeMcqData    ?? null,
      };

    case 'video':
      return {
        // School mode videos
        videoPlaylist:                data.videoPlaylist                ?? null,
        schoolVideoPlaylist:          data.schoolVideoPlaylist          ?? null,
        schoolPremiumVideoPlaylist:   data.schoolPremiumVideoPlaylist   ?? null,
        // Competition mode videos
        competitionVideoPlaylist:     data.competitionVideoPlaylist     ?? null,
        competitionPremiumVideoPlaylist: data.competitionPremiumVideoPlaylist ?? null,
        // Topic-level videos
        topicVideos: data.topicVideos ?? null,
      };

    case 'audio':
      return {
        audioPlaylist:            data.audioPlaylist            ?? null,
        schoolAudioPlaylist:      data.schoolAudioPlaylist      ?? null,
        competitionAudioPlaylist: data.competitionAudioPlaylist ?? null,
      };

    case 'pdf':
      return {
        pdfUrl:  data.pdfUrl  ?? null,
        pdfList: data.pdfList ?? null,
      };

    default:
      return {};
  }
};

// ── Merge all mode data into one flat object (backward compatibility) ─────────

export const mergeModeData = (modes: Partial<Record<LessonMode, any>>): any => {
  const result: any = {};
  const m = modes;

  // Reading Notes (free + deep-dive + additional)
  if (m.free_notes)    Object.assign(result, m.free_notes);
  // Premium Notes + PDF slots
  if (m.premium_notes) Object.assign(result, m.premium_notes);
  // Topic Notes + teaching strategy
  if (m.topic_notes)   Object.assign(result, m.topic_notes);
  // Writing Notes (HTML)
  if (m.html_notes)    Object.assign(result, m.html_notes);
  // Video (school + competition + topic)
  if (m.video)         Object.assign(result, m.video);
  // Audio (school + competition)
  if (m.audio)         Object.assign(result, m.audio);
  // PDF
  if (m.pdf)           Object.assign(result, m.pdf);

  // MCQ — restore legacy field names for backward compat
  if (m.mcq) {
    if (m.mcq.practice)  result.manualMcqData      = m.mcq.practice;
    if (m.mcq.weekly)    result.weeklyTestMcqData   = m.mcq.weekly;
    if (m.mcq.challenge) result.challengeMcqData    = m.mcq.challenge;
    if (m.mcq.mistake)   result.mistakeMcqData      = m.mcq.mistake;
  }

  return result;
};

// ── Has content check ─────────────────────────────────────────────────────────

const modeHasContent = (modeData: any): boolean =>
  Object.values(modeData).some(v => v !== null && v !== undefined);

// ── Core: Save ONE mode — history pehle, phir main doc (Supabase Primary) ─────

export const saveLessonMode = async (
  key: string,
  mode: LessonMode,
  content: any,
  historyMeta: LessonHistoryMeta = {},
): Promise<void> => {
  const colName  = LESSON_COLLECTION[mode];
  const docPath  = `${colName}/${key}`;
  const now      = new Date().toISOString();
  const expires  = new Date(
    Date.now() + HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
  const cleaned  = sanitize(content);

  try {
    // 1. Primary: Supabase kv_documents
    const sbReady = await isSupabaseSchemaReady();
    if (sbReady) {
      let existingSb = await sbGetDocument<any>(docPath).catch(() => null);
      if (!existingSb) {
        const db = getSafeDb();
        if (db) {
          const fsSnap = await getDoc(doc(db, colName, key)).catch(() => null);
          if (fsSnap?.exists()) existingSb = fsSnap.data();
        }
      }

      if (existingSb && typeof existingSb === 'object') {
        const version = (existingSb._version ?? 0) + 1;
        const historyId = now.replace(/[:.]/g, '-');
        await sbSetDocument(
          `${colName}/${key}/_history/${historyId}`,
          sanitize({
            content:   existingSb,
            updatedBy: historyMeta.updatedBy ?? 'system',
            updatedAt: now,
            version,
            reason:    historyMeta.reason ?? '',
            expiresAt: expires,
          }),
          false,
        );

        const ok = await sbSetDocument(
          docPath,
          sanitize({
            ...cleaned,
            _version:   version,
            _updatedAt: now,
            _key:       key,
          }),
          true,
        );
        if (ok) {
          const cacheKey = `nst_v2_${key}_${mode}`;
          await storage.setItem(cacheKey, cleaned).catch(() => {});
          return;
        }
      } else {
        const ok = await sbSetDocument(
          docPath,
          sanitize({
            ...cleaned,
            _version:   1,
            _createdAt: now,
            _updatedAt: now,
            _key:       key,
          }),
          false,
        );
        if (ok) {
          const cacheKey = `nst_v2_${key}_${mode}`;
          await storage.setItem(cacheKey, cleaned).catch(() => {});
          return;
        }
      }
    }

    // 2. Fallback: Firestore (only if Supabase unavailable or write failed)
    const db = getSafeDb();
    if (!db) {
      console.warn('[LessonStorage] Neither Supabase nor Firestore initialized for saveLessonMode');
      return;
    }
    const docRef   = doc(db, colName, key);
    const existing = await getDoc(docRef).catch(() => null);

    if (existing?.exists()) {
      const oldData    = existing.data();
      const version    = (oldData._version ?? 0) + 1;
      const historyId  = now.replace(/[:.]/g, '-');
      const historyRef = doc(db, colName, key, '_history', historyId);

      await setDoc(historyRef, sanitize({
        content:   oldData,
        updatedBy: historyMeta.updatedBy ?? 'system',
        updatedAt: now,
        version,
        reason:    historyMeta.reason ?? '',
        expiresAt: expires,
      }));

      await setDoc(docRef, sanitize({
        ...cleaned,
        _version:   version,
        _updatedAt: now,
        _key:       key,
      }), { merge: true });

    } else {
      await setDoc(docRef, sanitize({
        ...cleaned,
        _version:   1,
        _createdAt: now,
        _updatedAt: now,
        _key:       key,
      }));
    }

    const cacheKey = `nst_v2_${key}_${mode}`;
    await storage.setItem(cacheKey, cleaned).catch(() => {});

  } catch (err) {
    console.error(`[LessonStorage] saveLessonMode ${colName}/${key}:`, err);
    throw err;
  }
};

// ── Save lesson_meta (Supabase Primary) ───────────────────────────────────────

export const saveLessonMeta = async (key: string, data: any): Promise<void> => {
  try {
    const now   = new Date().toISOString();
    const parts = key.replace('nst_content_', '').split('_');
    const metaPayload = sanitize({
      key,
      board:      parts[0] ?? '',
      classLevel: parts[1] ?? '',
      subject:    parts.slice(2, -1).join(' '),
      chapterId:  parts[parts.length - 1] ?? '',
      title:      data.title ?? '',
      status:     data.status ?? 'published',
      hasNotes:   !!(data.freeNotes || data.premiumNotes || data.topicNotes?.length),
      hasMcq:     !!(data.manualMcqData?.length || data.weeklyTestMcqData?.length),
      hasVideo:   !!(data.videoPlaylist?.length || data.topicVideos?.length),
      hasAudio:   !!(data.audioPlaylist?.length),
      hasPdf:     !!(data.pdfUrl || data.pdfList?.length),
      _updatedAt: now,
    });

    const sbSaved = await sbSetDocument(`lesson_meta/${key}`, metaPayload, true).catch(() => false);
    if (sbSaved) return;

    const db = getSafeDb();
    if (!db) return;
    await setDoc(doc(db, 'lesson_meta', key), metaPayload, { merge: true });

  } catch (err) {
    // Non-fatal — meta failure should not block content save
    console.warn('[LessonStorage] saveLessonMeta failed (non-fatal):', err);
  }
};

// ── Fetch ONE mode (IndexedDB -> Supabase -> Firestore auto-seed) ─────────────

export const getLessonMode = async (
  key: string,
  mode: LessonMode,
): Promise<any | null> => {
  const cacheKey = `nst_v2_${key}_${mode}`;

  // 1. IndexedDB cache
  try {
    const cached = await storage.getItem(cacheKey);
    if (cached) return cached;
  } catch {}

  // 2. Supabase Primary
  try {
    const sbData = await sbGetDocument<any>(`${LESSON_COLLECTION[mode]}/${key}`);
    if (sbData && typeof sbData === 'object') {
      await storage.setItem(cacheKey, sbData).catch(() => {});
      return sbData;
    }
  } catch {}

  // 3. Legacy Firestore fallback + auto-seed into Supabase
  const db = getSafeDb();
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, LESSON_COLLECTION[mode], key));
    if (snap.exists()) {
      const data = snap.data();
      await storage.setItem(cacheKey, data).catch(() => {});
      sbSetDocument(`${LESSON_COLLECTION[mode]}/${key}`, sanitize(data), false).catch(() => {});
      return data;
    }
  } catch (err) {
    console.warn(`[LessonStorage] getLessonMode ${LESSON_COLLECTION[mode]}/${key}:`, err);
  }

  return null;
};

// ── Fetch ALL modes in parallel → merge into flat object ──────────────────────

export const getLessonAllModes = async (key: string): Promise<any | null> => {
  const modes = Object.keys(LESSON_COLLECTION) as LessonMode[];

  const results = await Promise.allSettled(
    modes.map(mode => getLessonMode(key, mode))
  );

  const modeData: Partial<Record<LessonMode, any>> = {};
  let hasAny = false;

  results.forEach((result, idx) => {
    if (result.status === 'fulfilled' && result.value) {
      modeData[modes[idx]] = result.value;
      hasAny = true;
    }
  });

  return hasAny ? mergeModeData(modeData) : null;
};

// ── saveChapterDataV2 — flat object ko 9 collections mein split karke save ────
// Yeh saveChapterData ka naya version hai.
// ❌ Kabhi bhi purana data delete nahi karega.

export const saveChapterDataV2 = async (
  key: string,
  data: any,
  historyMeta: LessonHistoryMeta = {},
): Promise<void> => {
  const cleaned = sanitize(data);
  const modes   = Object.keys(LESSON_COLLECTION) as LessonMode[];

  await Promise.allSettled([
    // Har mode ka alag save
    ...modes.map(mode => {
      const modeContent = extractModeData(cleaned, mode);
      if (!modeHasContent(modeContent)) return Promise.resolve();
      return saveLessonMode(key, mode, modeContent, historyMeta);
    }),

    // Lesson meta update
    saveLessonMeta(key, cleaned),
  ]);
};

// ── getChapterDataV2 — naye collections se fetch, purane se fallback ──────────

export const getChapterDataV2 = async (key: string): Promise<any | null> => {
  // 1. Try new collections first (Supabase -> Firestore)
  const newData = await getLessonAllModes(key);
  if (newData) return newData;

  // 2. Fallback to content_data in Supabase first
  try {
    const sbLegacy = await sbGetDocument<any>(`content_data/${key}`);
    if (sbLegacy && typeof sbLegacy === 'object') return sbLegacy;
  } catch {}

  // 3. Fallback to old Firestore content_data (for unmigrated chapters)
  const db = getSafeDb();
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'content_data', key));
    if (snap.exists()) {
      const data = snap.data();
      sbSetDocument(`content_data/${key}`, sanitize(data), false).catch(() => {});
      return data;
    }
  } catch {}

  return null;
};

// ── Migrate one chapter: content_data → new collections (Supabase Primary) ────
// ❌ Purana content_data document KABHI delete nahi hoga — sirf copy hoga.

export const migrateChapterToV2 = async (key: string): Promise<boolean> => {
  try {
    // Already migrated check in Supabase first
    const sbMeta = await sbGetDocument<any>(`lesson_meta/${key}`).catch(() => null);
    if (sbMeta) return true;

    const db = getSafeDb();
    if (db) {
      const meta = await getDoc(doc(db, 'lesson_meta', key)).catch(() => null);
      if (meta?.exists()) {
        sbSetDocument(`lesson_meta/${key}`, sanitize(meta.data()), false).catch(() => {});
        return true;
      }
    }

    // Get from Supabase content_data first, then Firestore fallback
    let oldData = await sbGetDocument<any>(`content_data/${key}`).catch(() => null);
    if (!oldData && db) {
      const oldSnap = await getDoc(doc(db, 'content_data', key)).catch(() => null);
      if (oldSnap?.exists()) oldData = oldSnap.data();
    }
    if (!oldData) return false;

    await saveChapterDataV2(key, oldData, {
      reason: 'auto_migration_from_content_data',
    });

    console.log(`[LessonStorage] Migrated: ${key}`);
    return true;

  } catch (err) {
    console.warn(`[LessonStorage] Migration failed for ${key}:`, err);
    return false;
  }
};

// ── 30-din History Cleanup (Supabase Primary — Zero Firestore Read Burn) ──────
// SIRF _history entries ki purani entries delete hogi.
// Main lesson documents pe KABHI delete nahi chalega.

export const runHistoryCleanup = async (): Promise<void> => {
  try {
    const now   = new Date().toISOString();
    const total = await sbCleanupExpiredHistoryDocs('lesson_%/_history', now);
    if (total > 0) {
      console.log(`[LessonStorage] Supabase history cleanup: ${total} expired entries removed`);
    }
  } catch (err) {
    // Non-fatal — cleanup failure should not affect app
    console.warn('[LessonStorage] runHistoryCleanup failed (non-fatal):', err);
  }
};

// ── Fetch history of a lesson mode (Admin use — Supabase + Firestore merged) ──

export interface LessonHistoryEntry {
  id: string;
  content: any;
  updatedBy: string;
  updatedAt: string;
  version: number;
  reason: string;
  expiresAt: string;
}

export const getLessonModeHistory = async (
  key: string,
  mode: LessonMode,
): Promise<LessonHistoryEntry[]> => {
  const byId = new Map<string, LessonHistoryEntry>();

  try {
    const sbRows = await sbQueryCollectionWithIds<any>(`${LESSON_COLLECTION[mode]}/${key}/_history`);
    if (Array.isArray(sbRows)) {
      sbRows.forEach((row) => {
        if (row?.id && row.data) {
          byId.set(row.id, { id: row.id, ...row.data } as LessonHistoryEntry);
        }
      });
    }
  } catch {}

  const db = getSafeDb();
  if (db) {
    try {
      const snap = await getDocs(
        collection(db, LESSON_COLLECTION[mode], key, '_history')
      );
      snap.docs.forEach((d) => {
        if (!byId.has(d.id)) {
          byId.set(d.id, { id: d.id, ...d.data() } as LessonHistoryEntry);
        }
      });
    } catch {}
  }

  return Array.from(byId.values()).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
};
