import { seededRng } from "./generators";
import {
  BOARD_CATEGORIES,
  BOARD_LESSONS,
  BOARD_SUBJECTS,
  getLessonsForClassSubject,
  type BoardCategoryId,
  type BoardClassLevel,
  type BoardLessonMeta,
  type BoardMcqQuestion,
  type BoardSubjectId,
} from "./types";

import { localizeBoardQuestion, type PracticeLang } from "./hindiLocalizer";

export {
  BOARD_CATEGORIES,
  BOARD_LESSONS,
  BOARD_SUBJECTS,
  getLessonsForClassSubject,
  localizeBoardQuestion,
  type PracticeLang,
  type BoardCategoryId,
  type BoardClassLevel,
  type BoardLessonMeta,
  type BoardMcqQuestion,
  type BoardSubjectId,
};

export type PracticeTestCount = 100;
export type PracticeMode =
  | "lesson"
  | "subject_mix"
  | "category_mix"
  | "mega_mix"
  | "revision";
export type PracticeFeedbackStyle = "instant" | "exam";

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
export async function loadSubjectQuestions(
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  lessonId?: string
): Promise<BoardMcqQuestion[]> {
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
  }
}

export async function loadLessonQuestions(
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  lessonId: string,
  count: PracticeTestCount = 100,
  seedStr?: string
): Promise<BoardMcqQuestion[]> {
  const all = await loadSubjectQuestions(classLevel, subjectId, lessonId);
  const seed = seedStr || `lesson_${lessonId}_${count}`;
  const ordered = count === 100 && !seedStr ? all : shuffleArray(all, seed);
  return ordered.slice(0, Math.min(count, all.length));
}

export async function loadSubjectMixQuestions(
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  count: PracticeTestCount = 100,
  seedStr?: string
): Promise<BoardMcqQuestion[]> {
  const all = await loadSubjectQuestions(classLevel, subjectId);
  const lessons = getLessonsForClassSubject(classLevel, subjectId);
  const buckets = lessons.map((l) => all.filter((q) => q.lessonId === l.id));
  const seed = seedStr || `submix_${classLevel}_${subjectId}_${Date.now()}`;
  return sampleBalanced(buckets, count, seed);
}

export async function loadCategoryMixQuestions(
  classLevel: BoardClassLevel,
  categoryId: BoardCategoryId,
  count: PracticeTestCount = 100,
  seedStr?: string
): Promise<BoardMcqQuestion[]> {
  const cat = BOARD_CATEGORIES.find((c) => c.id === categoryId);
  if (!cat) return [];
  const buckets = await Promise.all(
    cat.subjects.map((subId) => loadSubjectQuestions(classLevel, subId))
  );
  const seed = seedStr || `catmix_${classLevel}_${categoryId}_${Date.now()}`;
  return sampleBalanced(buckets, count, seed);
}

export async function loadMegaMixQuestions(
  classLevel: BoardClassLevel,
  count: PracticeTestCount = 100,
  seedStr?: string
): Promise<BoardMcqQuestion[]> {
  const allSubjects: BoardSubjectId[] = [
    "physics",
    "chemistry",
    "biology",
    "mathematics",
    "history",
    "geography",
    "polity",
    "economics",
  ];
  const buckets = await Promise.all(
    allSubjects.map((subId) => loadSubjectQuestions(classLevel, subId))
  );
  const seed = seedStr || `megamix_${classLevel}_${Date.now()}`;
  return sampleBalanced(buckets, count, seed);
}

export async function loadQuestionsByIds(
  classLevel: BoardClassLevel,
  targetIds: string[]
): Promise<BoardMcqQuestion[]> {
  if (targetIds.length === 0) return [];
  const wanted = new Set(targetIds);
  const allSubjects: BoardSubjectId[] = [
    "physics",
    "chemistry",
    "biology",
    "mathematics",
    "history",
    "geography",
    "polity",
    "economics",
  ];
  const chunks = await Promise.all(
    allSubjects.map((subId) => loadSubjectQuestions(classLevel, subId))
  );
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

export interface BoardPracticeProgress {
  wrongIdsByClass: Record<"9" | "10", string[]>;
  bookmarkIdsByClass: Record<"9" | "10", string[]>;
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

function emptyProgress(): BoardPracticeProgress {
  return {
    wrongIdsByClass: { "9": [], "10": [] },
    bookmarkIdsByClass: { "9": [], "10": [] },
    lessonStats: {},
    totalSolvedCount: 0,
  };
}

export function loadBoardPracticeProgress(): BoardPracticeProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROGRESS);
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw) as Partial<BoardPracticeProgress>;
    return {
      wrongIdsByClass: {
        "9": Array.isArray(parsed.wrongIdsByClass?.["9"]) ? parsed.wrongIdsByClass["9"] : [],
        "10": Array.isArray(parsed.wrongIdsByClass?.["10"]) ? parsed.wrongIdsByClass["10"] : [],
      },
      bookmarkIdsByClass: {
        "9": Array.isArray(parsed.bookmarkIdsByClass?.["9"]) ? parsed.bookmarkIdsByClass["9"] : [],
        "10": Array.isArray(parsed.bookmarkIdsByClass?.["10"]) ? parsed.bookmarkIdsByClass["10"] : [],
      },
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
  const key = String(classLevel) as "9" | "10";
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
  const key = String(classLevel) as "9" | "10";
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
  classLevel: BoardClassLevel
): BoardPracticeProgress {
  const key = String(classLevel) as "9" | "10";
  const next: BoardPracticeProgress = {
    ...progress,
    wrongIdsByClass: {
      ...progress.wrongIdsByClass,
      [key]: [],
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
