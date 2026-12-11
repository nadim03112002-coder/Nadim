import { getNumericalTemplateKey, seededRng } from "./generators";
import {
  BOARD_CATEGORIES,
  BOARD_LESSONS,
  BOARD_SUBJECTS,
  BSEB_LESSONS,
  PRIMARY_CATEGORIES,
  getAllLessonsForBoard,
  getAllSubjectIdsForClass,
  getCategoriesForClass,
  getLessonsForClassSubject,
  type BoardCategoryId,
  type BoardClassLevel,
  type BoardEdition,
  type BoardLessonMeta,
  type BoardMatchColumnData,
  type BoardMcqQuestion,
  type BoardSubjectId,
} from "./types";
import { getSubtopicMetaForLesson, type LessonSubtopicMeta } from "./subtopicsMeta";
import { getCompetencyPackQuestions } from "./competencyPack";

import { localizeBoardQuestion, type PracticeLang } from "./hindiLocalizer";

export {
  BOARD_CATEGORIES,
  PRIMARY_CATEGORIES,
  BOARD_LESSONS,
  BOARD_SUBJECTS,
  BSEB_LESSONS,
  getAllLessonsForBoard,
  getAllSubjectIdsForClass,
  getCategoriesForClass,
  getLessonsForClassSubject,
  getSubtopicMetaForLesson,
  localizeBoardQuestion,
  type LessonSubtopicMeta,
  type PracticeLang,
  type BoardCategoryId,
  type BoardClassLevel,
  type BoardEdition,
  type BoardLessonMeta,
  type BoardMatchColumnData,
  type BoardMcqQuestion,
  type BoardSubjectId,
};

export type PracticeTestCount = number;
export type PracticeMode =
  | "lesson"
  | "subject_mix"
  | "category_mix"
  | "mega_mix"
  | "revision";
export type PracticeFeedbackStyle = "instant" | "exam";

const SYNTHETIC_PADDING_ID_RE = /_(?:rev|ver|odd|dr|cmb)_\d+$/;
const NUMERICAL_ID_RE = /_num_/;

/**
 * Returns true for genuine curated/conceptual/unique-numerical MCQs and false for
 * synthetic reverse-recall / statement-matching padding.
 */
export function isGenuineBoardQuestion(q: BoardMcqQuestion): boolean {
  return !SYNTHETIC_PADDING_ID_RE.test(String(q?.id || ""));
}

/**
 * Computes a unique content signature for any question (including Assertion-Reason,
 * Multi-Statement, Case Study, and Match Column payloads) so genuinely distinct
 * competency items with shared stems never collide, while exact duplicates are removed.
 */
function getQuestionContentSignature(q: BoardMcqQuestion): string {
  const parts = [
    String(q.question || "").trim().toLowerCase(),
    q.assertion ? `a:${q.assertion.trim().toLowerCase()}` : "",
    q.reason ? `r:${q.reason.trim().toLowerCase()}` : "",
    q.passage ? `p:${q.passage.trim().toLowerCase().slice(0, 80)}` : "",
    Array.isArray(q.statements) && q.statements.length > 0
      ? `s:${q.statements.map((x) => x.trim().toLowerCase()).join("|")}`
      : "",
    q.matchColumns?.rows?.length
      ? `m:${q.matchColumns.rows.map((r) => `${r.leftText}=${r.rightText}`.toLowerCase()).join("|")}`
      : "",
  ];
  return parts.filter(Boolean).join("||");
}

/**
 * Guarantees strictly unique, non-repeating questions:
 * - Removes synthetic padding clones
 * - Removes exact duplicate prompts/payloads
 * - Collapses repetitive number-swapped numerical templates to at most 1 per lesson
 */
export function deduplicateBoardQuestions(
  questions: BoardMcqQuestion[]
): BoardMcqQuestion[] {
  const out: BoardMcqQuestion[] = [];
  const seenContent = new Set<string>();
  const seenNumTemplatesByLesson = new Set<string>();

  for (const q of questions) {
    if (!isGenuineBoardQuestion(q)) continue;
    const contentSig = getQuestionContentSignature(q);
    if (!contentSig || seenContent.has(contentSig)) continue;

    if (NUMERICAL_ID_RE.test(String(q.id || ""))) {
      const tmplKey = `${q.lessonId}::${getNumericalTemplateKey(q.question)}`;
      if (seenNumTemplatesByLesson.has(tmplKey)) continue;
      seenNumTemplatesByLesson.add(tmplKey);
    }

    seenContent.add(contentSig);
    out.push(q);
  }

  return out;
}

/**
 * Resolves enriched subtopics + Hindi subtopics for any Class 1-10 lesson.
 */
export function getLessonSubtopics(lesson: BoardLessonMeta): LessonSubtopicMeta {
  if (lesson.subtopics && lesson.subtopics.length > 0) {
    return {
      subtopics: lesson.subtopics,
      hindiSubtopics: lesson.hindiSubtopics || lesson.subtopics,
      notes: lesson.subtopics.map(
        (s) => `${lesson.title} — ${s}: Core concepts, examples & key definitions.`
      ),
      hindiNotes: (lesson.hindiSubtopics || lesson.subtopics).map(
        (s) => `${lesson.hindiTitle} — ${s}: मुख्य अवधारणाएँ, नियम एवं परीक्षा उपयोगी तथ्य।`
      ),
    };
  }
  return getSubtopicMetaForLesson(
    lesson.id,
    lesson.subjectId,
    lesson.title,
    lesson.hindiTitle
  );
}

function attachSubtopicMetadata(
  questions: BoardMcqQuestion[],
  board: BoardEdition
): BoardMcqQuestion[] {
  const catalog = getAllLessonsForBoard(board);
  const lessonMap = new Map<string, BoardLessonMeta>();
  for (const l of catalog) lessonMap.set(l.id, l);

  const counterByLesson = new Map<string, number>();

  return questions.map((q) => {
    if (q.subtopic && q.subtopicHi) return q;
    const lesson = lessonMap.get(q.lessonId);
    if (!lesson) return q;
    const meta = getLessonSubtopics(lesson);
    if (meta.subtopics.length === 0) return q;
    const count = counterByLesson.get(q.lessonId) || 0;
    counterByLesson.set(q.lessonId, count + 1);
    const subIdx = count % meta.subtopics.length;
    return {
      ...q,
      subtopic: q.subtopic || meta.subtopics[subIdx],
      subtopicHi: q.subtopicHi || meta.hindiSubtopics[subIdx] || meta.subtopics[subIdx],
    };
  });
}

function shuffleArray<T>(items: T[], seedStr: string): T[] {
  const copy = [...items];
  const rng = seededRng(seedStr);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Evenly distributes `count` picks across grouped buckets (chapters or subjects),
 * then shuffles the final list with the session seed.
 */
function sampleBalanced(
  buckets: BoardMcqQuestion[][],
  count: number,
  seedStr: string
): BoardMcqQuestion[] {
  const nonEmpty = buckets.filter((b) => b.length > 0);
  if (nonEmpty.length === 0) return [];

  const shuffledBuckets = nonEmpty.map((bucket, idx) =>
    shuffleArray(bucket, `${seedStr}_b_${idx}`)
  );

  const picked: BoardMcqQuestion[] = [];
  const cursors = shuffledBuckets.map(() => 0);
  let remaining = count;
  let guard = 0;

  while (remaining > 0 && guard < count * 4) {
    let madeProgress = false;
    for (let i = 0; i < shuffledBuckets.length && remaining > 0; i++) {
      const b = shuffledBuckets[i];
      if (cursors[i] < b.length) {
        picked.push(b[cursors[i]]);
        cursors[i] += 1;
        remaining -= 1;
        madeProgress = true;
      }
    }
    if (!madeProgress) break;
    guard++;
  }

  return shuffleArray(picked, `${seedStr}_final`);
}

// ── LAZY SUBJECT LOADERS (ZERO INITIAL BUNDLE BLOAT) ────────────────────────
async function loadBaseSecondaryQuestions(
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  lessonId: string | undefined,
  board: BoardEdition
): Promise<BoardMcqQuestion[]> {
  if (classLevel === 12) {
    if (board === "bseb") {
      const mod = await import("./senior12BsebBank");
      return mod.getSenior12BsebQuestions(subjectId, lessonId);
    }
    const mod = await import("./senior12CbseBank");
    return mod.getSenior12CbseQuestions(subjectId, lessonId);
  }

  if (classLevel === 11) {
    if (board === "bseb") {
      const mod = await import("./senior11BsebBank");
      return mod.getSenior11BsebQuestions(subjectId, lessonId);
    }
    const mod = await import("./senior11CbseBank");
    return mod.getSenior11CbseQuestions(subjectId, lessonId);
  }

  if (classLevel === 6 || classLevel === 7 || classLevel === 8) {
    if (board === "bseb") {
      const mod = await import("./middleBsebBank");
      return mod.getMiddleBsebQuestions(classLevel, subjectId, lessonId);
    }
    const mod = await import("./middleCbseBank");
    return mod.getMiddleCbseQuestions(classLevel, subjectId, lessonId);
  }

  if (board === "bseb") {
    switch (subjectId) {
      case "physics": {
        const mod = await import("./bsebScience");
        return mod.getBsebPhysicsQuestions(classLevel, lessonId);
      }
      case "chemistry": {
        const mod = await import("./bsebScience");
        return mod.getBsebChemistryQuestions(classLevel, lessonId);
      }
      case "biology": {
        const mod = await import("./bsebScience");
        return mod.getBsebBiologyQuestions(classLevel, lessonId);
      }
      case "history": {
        const mod = await import("./bsebSocialHistoryGeo");
        return mod.getBsebHistoryQuestions(classLevel, lessonId);
      }
      case "geography": {
        const mod = await import("./bsebSocialHistoryGeo");
        return mod.getBsebGeographyQuestions(classLevel, lessonId);
      }
      case "polity": {
        const mod = await import("./bsebSocialPolityEco");
        return mod.getBsebPolityQuestions(classLevel, lessonId);
      }
      case "economics": {
        const mod = await import("./bsebSocialPolityEco");
        return mod.getBsebEconomicsQuestions(classLevel, lessonId);
      }
      case "mathematics": {
        const mod = await import("./bsebMath");
        return mod.getBsebMathematicsQuestions(classLevel, lessonId);
      }
      default:
        return [];
    }
  }

  switch (subjectId) {
    case "physics": {
      const mod = await import("./sciencePhysics");
      return mod.getPhysicsQuestions(classLevel, lessonId);
    }
    case "chemistry": {
      const mod = await import("./scienceChemistry");
      return mod.getChemistryQuestions(classLevel, lessonId);
    }
    case "biology": {
      const mod = await import("./scienceBiology");
      return mod.getBiologyQuestions(classLevel, lessonId);
    }
    case "history": {
      const mod = await import("./socialHistoryGeo");
      return mod.getHistoryQuestions(classLevel, lessonId);
    }
    case "geography": {
      const mod = await import("./socialHistoryGeo");
      return mod.getGeographyQuestions(classLevel, lessonId);
    }
    case "polity": {
      const mod = await import("./socialPolityEco");
      return mod.getPolityQuestions(classLevel, lessonId);
    }
    case "economics": {
      const mod = await import("./socialPolityEco");
      return mod.getEconomicsQuestions(classLevel, lessonId);
    }
    case "mathematics": {
      const mod = await import("./mathematics");
      return mod.getMathematicsQuestions(classLevel, lessonId);
    }
    default:
      return [];
  }
}

export async function loadSubjectQuestions(
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  lessonId?: string,
  board: BoardEdition = "cbse"
): Promise<BoardMcqQuestion[]> {
  if (classLevel <= 5) {
    const mod = await import("./primaryBank");
    const primary = mod.getPrimaryQuestions(classLevel, subjectId, lessonId, board);
    return attachSubtopicMetadata(deduplicateBoardQuestions(primary), board);
  }

  const validLessonIds = new Set(
    getLessonsForClassSubject(classLevel, subjectId, board).map((l) => l.id)
  );

  const [baseQuestions, rawCompQuestions] = await Promise.all([
    loadBaseSecondaryQuestions(classLevel, subjectId, lessonId, board),
    Promise.resolve(getCompetencyPackQuestions(classLevel, subjectId, lessonId, board)),
  ]);

  const compQuestions = rawCompQuestions.filter(
    (q) => validLessonIds.size === 0 || validLessonIds.has(q.lessonId)
  );

  // Put curated 8-format competency questions first, followed by genuine chapter MCQs, strictly deduplicated
  const merged = deduplicateBoardQuestions([...compQuestions, ...baseQuestions]);

  return attachSubtopicMetadata(merged, board);
}

export async function loadGenuineLessonCounts(
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  board: BoardEdition = "cbse"
): Promise<Record<string, number>> {
  const all = await loadSubjectQuestions(classLevel, subjectId, undefined, board);
  const counts: Record<string, number> = {};
  for (const q of all) {
    counts[q.lessonId] = (counts[q.lessonId] || 0) + 1;
  }
  return counts;
}

export async function loadLessonQuestions(
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  lessonId: string,
  count: PracticeTestCount = 100,
  seedStr?: string,
  board: BoardEdition = "cbse",
  _genuineOnly = true
): Promise<BoardMcqQuestion[]> {
  const source = await loadSubjectQuestions(classLevel, subjectId, lessonId, board);
  const ordered = seedStr ? shuffleArray(source, seedStr) : source;
  return ordered.slice(0, Math.min(count, ordered.length));
}

export async function loadSubjectMixQuestions(
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  count: PracticeTestCount = 100,
  seedStr?: string,
  board: BoardEdition = "cbse",
  _genuineOnly = true
): Promise<BoardMcqQuestion[]> {
  const all = await loadSubjectQuestions(classLevel, subjectId, undefined, board);
  const lessons = getLessonsForClassSubject(classLevel, subjectId, board);
  const buckets = lessons.map((l) => all.filter((q) => q.lessonId === l.id));
  const seed = seedStr || `submix_${board}_${classLevel}_${subjectId}_${Date.now()}`;
  return deduplicateBoardQuestions(sampleBalanced(buckets, count, seed));
}

export async function loadCategoryMixQuestions(
  classLevel: BoardClassLevel,
  categoryId: BoardCategoryId,
  count: PracticeTestCount = 100,
  seedStr?: string,
  board: BoardEdition = "cbse",
  _genuineOnly = true
): Promise<BoardMcqQuestion[]> {
  const cats = getCategoriesForClass(classLevel);
  const cat = cats.find((c) => c.id === categoryId) || cats[0];
  if (!cat) return [];
  const buckets = await Promise.all(
    cat.subjects.map((subId) => loadSubjectQuestions(classLevel, subId, undefined, board))
  );
  const seed = seedStr || `catmix_${board}_${classLevel}_${categoryId}_${Date.now()}`;
  return deduplicateBoardQuestions(sampleBalanced(buckets, count, seed));
}

export async function loadMegaMixQuestions(
  classLevel: BoardClassLevel,
  count: PracticeTestCount = 100,
  seedStr?: string,
  board: BoardEdition = "cbse",
  _genuineOnly = true
): Promise<BoardMcqQuestion[]> {
  const allSubjects = getAllSubjectIdsForClass(classLevel);
  const buckets = await Promise.all(
    allSubjects.map((subId) => loadSubjectQuestions(classLevel, subId, undefined, board))
  );
  const seed = seedStr || `megamix_${board}_${classLevel}_${Date.now()}`;
  return deduplicateBoardQuestions(sampleBalanced(buckets, count, seed));
}

export async function loadQuestionsByIds(
  classLevel: BoardClassLevel,
  targetIds: string[]
): Promise<BoardMcqQuestion[]> {
  if (targetIds.length === 0) return [];
  const wanted = new Set(targetIds);
  const allSubjects = getAllSubjectIdsForClass(classLevel);
  const needBseb = targetIds.some((id) => id.startsWith("bseb_"));
  const needCbse = targetIds.some((id) => !id.startsWith("bseb_"));

  const loaders: Promise<BoardMcqQuestion[]>[] = [];
  if (needCbse) {
    loaders.push(...allSubjects.map((subId) => loadSubjectQuestions(classLevel, subId, undefined, "cbse")));
  }
  if (needBseb) {
    loaders.push(...allSubjects.map((subId) => loadSubjectQuestions(classLevel, subId, undefined, "bseb")));
  }

  const chunks = await Promise.all(loaders);
  const found: BoardMcqQuestion[] = [];
  for (const list of chunks) {
    for (const q of list) {
      if (wanted.has(q.id)) found.push(q);
    }
  }
  return found;
}

// ── LOCAL STORAGE PERSISTENCE (PROGRESS, WRONG QUESTIONS, BOOKMARKS, SESSION) ─
const STORAGE_KEY_PROGRESS = "school_board_practice_progress_v1";
const STORAGE_KEY_ACTIVE = "school_board_practice_active_v1";

export interface LessonMasteryStat {
  bestPct: number;
  lastPct: number;
  attempts: number;
  lastCorrect: number;
  lastTotal: number;
  updatedAt: string;
}

export type BoardClassKey = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "11" | "12";

const ALL_CLASS_KEYS: BoardClassKey[] = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];

export interface BoardPracticeProgress {
  wrongIdsByClass: Record<BoardClassKey, string[]>;
  bookmarkIdsByClass: Record<BoardClassKey, string[]>;
  lessonStats: Record<string, LessonMasteryStat>;
  totalSolvedCount: number;
}

export interface ActivePracticeSession {
  classLevel: BoardClassLevel;
  mode: PracticeMode;
  title: string;
  titleHi?: string;
  subtitle: string;
  subtitleHi?: string;
  subjectId?: BoardSubjectId;
  categoryId?: BoardCategoryId;
  lessonId?: string;
  feedbackStyle: PracticeFeedbackStyle;
  questionIds: string[];
  answers: Record<string, number>;
  currentIdx: number;
  startedAt: number;
}

function emptyClassMap(): Record<BoardClassKey, string[]> {
  return {
    "1": [],
    "2": [],
    "3": [],
    "4": [],
    "5": [],
    "6": [],
    "7": [],
    "8": [],
    "9": [],
    "10": [],
    "11": [],
    "12": [],
  };
}

function emptyProgress(): BoardPracticeProgress {
  return {
    wrongIdsByClass: emptyClassMap(),
    bookmarkIdsByClass: emptyClassMap(),
    lessonStats: {},
    totalSolvedCount: 0,
  };
}

export function loadBoardPracticeProgress(): BoardPracticeProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROGRESS);
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw) as Partial<BoardPracticeProgress>;
    const wrong = emptyClassMap();
    const bookmark = emptyClassMap();
    for (const k of ALL_CLASS_KEYS) {
      wrong[k] = Array.isArray(parsed.wrongIdsByClass?.[k]) ? parsed.wrongIdsByClass[k] : [];
      bookmark[k] = Array.isArray(parsed.bookmarkIdsByClass?.[k]) ? parsed.bookmarkIdsByClass[k] : [];
    }
    return {
      wrongIdsByClass: wrong,
      bookmarkIdsByClass: bookmark,
      lessonStats: parsed.lessonStats && typeof parsed.lessonStats === "object" ? parsed.lessonStats : {},
      totalSolvedCount: typeof parsed.totalSolvedCount === "number" ? parsed.totalSolvedCount : 0,
    };
  } catch {
    return emptyProgress();
  }
}

export function saveBoardPracticeProgress(progress: BoardPracticeProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY_PROGRESS, JSON.stringify(progress));
  } catch {
    // ignore storage quota errors
  }
}

export function recordQuestionOutcome(
  progress: BoardPracticeProgress,
  classLevel: BoardClassLevel,
  questionId: string,
  isCorrect: boolean
): BoardPracticeProgress {
  const key = String(classLevel) as BoardClassKey;
  const currentWrong = progress.wrongIdsByClass[key] || [];
  let nextWrong: string[];

  if (isCorrect) {
    nextWrong = currentWrong.filter((id) => id !== questionId);
  } else {
    nextWrong = currentWrong.includes(questionId)
      ? currentWrong
      : [questionId, ...currentWrong].slice(0, 300);
  }

  const next: BoardPracticeProgress = {
    ...progress,
    wrongIdsByClass: {
      ...progress.wrongIdsByClass,
      [key]: nextWrong,
    },
    totalSolvedCount: progress.totalSolvedCount + 1,
  };
  saveBoardPracticeProgress(next);
  return next;
}

export function toggleBookmarkId(
  progress: BoardPracticeProgress,
  classLevel: BoardClassLevel,
  questionId: string
): BoardPracticeProgress {
  const key = String(classLevel) as BoardClassKey;
  const current = progress.bookmarkIdsByClass[key] || [];
  const exists = current.includes(questionId);
  const nextList = exists
    ? current.filter((id) => id !== questionId)
    : [questionId, ...current].slice(0, 300);
  const next: BoardPracticeProgress = {
    ...progress,
    bookmarkIdsByClass: {
      ...progress.bookmarkIdsByClass,
      [key]: nextList,
    },
  };
  saveBoardPracticeProgress(next);
  return next;
}

export function recordLessonMastery(
  progress: BoardPracticeProgress,
  lessonId: string,
  correct: number,
  total: number
): BoardPracticeProgress {
  if (total <= 0) return progress;
  const pct = Math.round((correct / total) * 100);
  const prev = progress.lessonStats[lessonId];
  const next: BoardPracticeProgress = {
    ...progress,
    lessonStats: {
      ...progress.lessonStats,
      [lessonId]: {
        bestPct: prev ? Math.max(prev.bestPct, pct) : pct,
        lastPct: pct,
        attempts: (prev?.attempts || 0) + 1,
        lastCorrect: correct,
        lastTotal: total,
        updatedAt: new Date().toISOString(),
      },
    },
  };
  saveBoardPracticeProgress(next);
  return next;
}

export function clearClassWrongQuestions(
  progress: BoardPracticeProgress,
  classLevel: BoardClassLevel,
  board?: BoardEdition
): BoardPracticeProgress {
  const key = String(classLevel) as BoardClassKey;
  const current = progress.wrongIdsByClass[key] || [];
  const remaining = board
    ? current.filter((id) => (board === "bseb" ? !id.startsWith("bseb_") : id.startsWith("bseb_")))
    : [];
  const next: BoardPracticeProgress = {
    ...progress,
    wrongIdsByClass: {
      ...progress.wrongIdsByClass,
      [key]: remaining,
    },
  };
  saveBoardPracticeProgress(next);
  return next;
}

export function saveActivePracticeSession(session: ActivePracticeSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(STORAGE_KEY_ACTIVE);
    } else {
      localStorage.setItem(STORAGE_KEY_ACTIVE, JSON.stringify(session));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadActivePracticeSession(): ActivePracticeSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ACTIVE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActivePracticeSession;
    if (!parsed || !Array.isArray(parsed.questionIds) || parsed.questionIds.length === 0) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
