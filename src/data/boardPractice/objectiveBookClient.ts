import localforage from "localforage";
import type {
  BoardClassLevel,
  BoardEdition,
  BoardLessonMeta,
  BoardMcqQuestion,
  BoardSubjectId,
} from "./types";

export const OBJECTIVE_BOOK_DEFAULT_TARGET = 90;
export const OBJECTIVE_BOOK_MAX_TARGET = 100;

export function getClassObjectiveTarget(classLevel: BoardClassLevel): number {
  if (classLevel >= 9) return 80;
  if (classLevel >= 6) return 50;
  return 30;
}

export function getClassObjectiveMax(classLevel: BoardClassLevel): number {
  if (classLevel >= 9) return 100;
  if (classLevel >= 6) return 70;
  return 40;
}

const memoryChapterCache = new Map<string, BoardMcqQuestion[]>();

type PreloadedCompactTuple = [
  string,
  string,
  [string, string, string, string],
  0 | 1 | 2 | 3,
  string,
  string,
  string,
  string
];

interface PreloadedSubjectFile {
  v: number;
  board: BoardEdition;
  classLevel: BoardClassLevel;
  subjectId: BoardSubjectId;
  lessons: Record<string, PreloadedCompactTuple[]>;
}

interface PreloadedManifest {
  v: number;
  files: string[];
  counts: Record<string, number>;
}

const PRELOADED_BASE_URL = "/assets/objective-books";
let manifestPromise: Promise<PreloadedManifest | null> | null = null;
const preloadedSubjectPromises = new Map<string, Promise<Record<string, BoardMcqQuestion[]>>>();

async function getPreloadedManifest(): Promise<PreloadedManifest | null> {
  if (typeof window === "undefined") return null;
  if (!manifestPromise) {
    manifestPromise = fetch(`${PRELOADED_BASE_URL}/manifest.json`, { method: "GET" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) =>
        data && Array.isArray(data.files) ? (data as PreloadedManifest) : null
      )
      .catch(() => null);
  }
  return manifestPromise;
}

export async function loadPreloadedSubjectQuestions(
  board: BoardEdition,
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  lessonTitleMap: Record<string, string>,
  lessonId?: string
): Promise<BoardMcqQuestion[]> {
  if (typeof window === "undefined") return [];

  const fileKey = `${board}_c${classLevel}_${subjectId}`;
  const manifest = await getPreloadedManifest();
  if (manifest && !manifest.files.includes(fileKey)) {
    return [];
  }

  let subjPromise = preloadedSubjectPromises.get(fileKey);
  if (!subjPromise) {
    subjPromise = fetch(`${PRELOADED_BASE_URL}/${fileKey}.json`, { method: "GET" })
      .then((res) => (res.ok ? res.json() : null))
      .then((raw: PreloadedSubjectFile | null) => {
        const byLesson: Record<string, BoardMcqQuestion[]> = {};
        if (!raw || !raw.lessons || typeof raw.lessons !== "object") return byLesson;
        for (const [lid, tuples] of Object.entries(raw.lessons)) {
          if (!Array.isArray(tuples)) continue;
          const hydrated: BoardMcqQuestion[] = [];
          const lTitle = lessonTitleMap[lid] || "";
          for (const tup of tuples) {
            if (!Array.isArray(tup) || tup.length < 5) continue;
            const [id, question, options, correctIndex, explanation, tag, subtopic, subtopicHi] = tup;
            if (!question || !Array.isArray(options) || options.length !== 4) continue;
            hydrated.push({
              id: String(id),
              classLevel,
              subjectId,
              lessonId: lid,
              lessonTitle: lTitle,
              question: String(question),
              options: [
                String(options[0]),
                String(options[1]),
                String(options[2]),
                String(options[3]),
              ],
              correctIndex: (Number(correctIndex) & 3) as 0 | 1 | 2 | 3,
              explanation: String(explanation || ""),
              tag: String(tag || (board === "bseb" ? "ऑब्जेक्टिव बुक" : "Objective Book")),
              ...(subtopic ? { subtopic: String(subtopic) } : {}),
              ...(subtopicHi ? { subtopicHi: String(subtopicHi) } : {}),
            });
          }
          byLesson[lid] = hydrated;
        }
        return byLesson;
      })
      .catch(() => ({}));
    preloadedSubjectPromises.set(fileKey, subjPromise);
  }

  const byLesson = await subjPromise;
  if (lessonId) {
    return byLesson[lessonId] || [];
  }
  return Object.values(byLesson).flat();
}

let forageStore: LocalForage | null = null;
function getForageStore(): LocalForage | null {
  if (typeof window === "undefined") return null;
  if (!forageStore) {
    forageStore = localforage.createInstance({
      name: "nsta_board_objective_book",
      storeName: "chapters_v1",
    });
  }
  return forageStore;
}

function makeChapterKey(board: BoardEdition, lessonId: string): string {
  return `${board}__${lessonId}`;
}

function normalizeQuestionList(
  raw: unknown,
  fallbackLessonId: string,
  fallbackClassLevel?: BoardClassLevel,
  fallbackSubjectId?: BoardSubjectId
): BoardMcqQuestion[] {
  if (!Array.isArray(raw)) return [];
  const valid: BoardMcqQuestion[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const q = item as any;
    const text = String(q.question || "").trim();
    const opts = Array.isArray(q.options) ? q.options.map((o: any) => String(o ?? "").trim()) : [];
    const cIdx = Number(q.correctIndex);
    if (!text || opts.length !== 4 || opts.some((o: string) => !o)) continue;
    if (!Number.isInteger(cIdx) || cIdx < 0 || cIdx > 3) continue;
    valid.push({
      id: String(q.id || `${fallbackLessonId}_bk_${valid.length}`),
      classLevel: (Number(q.classLevel) || fallbackClassLevel || 10) as BoardClassLevel,
      subjectId: (String(q.subjectId || fallbackSubjectId || "physics")) as BoardSubjectId,
      lessonId: String(q.lessonId || fallbackLessonId),
      lessonTitle: String(q.lessonTitle || ""),
      question: text,
      options: [opts[0], opts[1], opts[2], opts[3]],
      correctIndex: cIdx as 0 | 1 | 2 | 3,
      explanation: String(q.explanation || "").trim(),
      tag: String(q.tag || "Objective Book"),
      ...(q.subtopic ? { subtopic: String(q.subtopic) } : {}),
      ...(q.subtopicHi ? { subtopicHi: String(q.subtopicHi) } : {}),
    });
  }
  return valid;
}

export async function getCachedObjectiveBookQuestions(
  board: BoardEdition,
  lessonId: string
): Promise<BoardMcqQuestion[]> {
  const key = makeChapterKey(board, lessonId);
  if (memoryChapterCache.has(key)) {
    return memoryChapterCache.get(key)!;
  }
  const store = getForageStore();
  if (!store) return [];
  try {
    const stored = await store.getItem<BoardMcqQuestion[]>(key);
    if (Array.isArray(stored) && stored.length > 0) {
      const normalized = normalizeQuestionList(stored, lessonId);
      memoryChapterCache.set(key, normalized);
      return normalized;
    }
  } catch {
    // ignore IndexedDB errors
  }
  return [];
}

export async function getCachedObjectiveBookForLessons(
  board: BoardEdition,
  lessonIds: string[]
): Promise<BoardMcqQuestion[]> {
  if (lessonIds.length === 0) return [];
  const lists = await Promise.all(
    lessonIds.map((lid) => getCachedObjectiveBookQuestions(board, lid))
  );
  return lists.flat();
}

export async function saveCachedObjectiveBookQuestions(
  board: BoardEdition,
  lessonId: string,
  questions: BoardMcqQuestion[]
): Promise<void> {
  const key = makeChapterKey(board, lessonId);
  const trimmed = questions.slice(0, OBJECTIVE_BOOK_MAX_TARGET);
  memoryChapterCache.set(key, trimmed);
  const store = getForageStore();
  if (!store) return;
  try {
    await store.setItem(key, trimmed);
  } catch {
    // ignore storage quota errors
  }
}

export async function syncChapterObjectiveBookFromCloud(
  board: BoardEdition,
  lessonId: string
): Promise<BoardMcqQuestion[]> {
  const local = await getCachedObjectiveBookQuestions(board, lessonId);
  if (typeof window === "undefined") return local;
  try {
    const res = await fetch(
      `/api/board-practice/objective-book?board=${encodeURIComponent(board)}&lessonId=${encodeURIComponent(lessonId)}`,
      { method: "GET" }
    );
    if (!res.ok) return local;
    const data = await res.json();
    const remote = normalizeQuestionList(data?.questions, lessonId);
    if (remote.length > local.length) {
      await saveCachedObjectiveBookQuestions(board, lessonId, remote);
      return remote;
    }
  } catch {
    // offline or transient network error — keep local cache
  }
  return local;
}

export async function fetchCloudObjectiveBookCounts(
  board: BoardEdition,
  lessonIds: string[]
): Promise<Record<string, number>> {
  const localCounts: Record<string, number> = {};
  const extraBeyondLocal: Record<string, number> = {};
  if (lessonIds.length === 0) return extraBeyondLocal;

  await Promise.all(
    lessonIds.map(async (lid) => {
      const cached = await getCachedObjectiveBookQuestions(board, lid);
      if (cached.length > 0) localCounts[lid] = cached.length;
    })
  );

  if (typeof window === "undefined") return extraBeyondLocal;

  try {
    const res = await fetch(
      `/api/board-practice/objective-book?board=${encodeURIComponent(board)}&countsOnly=1&lessonIds=${encodeURIComponent(lessonIds.join(","))}`,
      { method: "GET" }
    );
    if (!res.ok) return extraBeyondLocal;
    const data = await res.json();
    const remoteCounts = data?.counts && typeof data.counts === "object" ? data.counts : {};
    for (const [lid, cnt] of Object.entries(remoteCounts)) {
      const remoteN = Number(cnt || 0);
      const localN = localCounts[lid] || 0;
      if (remoteN > localN) {
        extraBeyondLocal[lid] = remoteN - localN;
      }
    }
  } catch {
    // non-fatal
  }

  return extraBeyondLocal;
}

export interface ExpandObjectiveBookBatchParams {
  board: BoardEdition;
  lesson: BoardLessonMeta;
  subtopics: string[];
  existingQuestions: BoardMcqQuestion[];
  baseCount: number;
  batchSize?: number;
  targetTotal?: number;
  signal?: AbortSignal;
}

export interface ExpandObjectiveBookBatchResult {
  questions: BoardMcqQuestion[];
  newlyAdded: BoardMcqQuestion[];
  totalAvailable: number;
  targetTotal: number;
  reachedTarget: boolean;
  fromCache: boolean;
}

export async function expandObjectiveBookBatch(
  params: ExpandObjectiveBookBatchParams
): Promise<ExpandObjectiveBookBatchResult> {
  const targetTotal = Math.min(
    OBJECTIVE_BOOK_MAX_TARGET,
    Math.max(30, params.targetTotal ?? OBJECTIVE_BOOK_DEFAULT_TARGET)
  );
  const batchSize = Math.min(30, Math.max(15, params.batchSize ?? 25));

  const res = await fetch("/api/board-practice/objective-book", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: params.signal,
    body: JSON.stringify({
      board: params.board,
      classLevel: params.lesson.classLevel,
      subjectId: params.lesson.subjectId,
      lessonId: params.lesson.id,
      lessonTitle: params.lesson.title,
      lessonHindiTitle: params.lesson.hindiTitle,
      subtopics: params.subtopics.slice(0, 12),
      existingStems: params.existingQuestions.map((q) => q.question.slice(0, 140)),
      baseCount: params.baseCount,
      batchSize,
      targetTotal,
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `Expansion request failed (${res.status})`);
  }

  const allExpanded = normalizeQuestionList(
    data.questions,
    params.lesson.id,
    params.lesson.classLevel,
    params.lesson.subjectId
  );
  const newlyAdded = normalizeQuestionList(
    data.newlyAdded,
    params.lesson.id,
    params.lesson.classLevel,
    params.lesson.subjectId
  );

  if (allExpanded.length > 0) {
    await saveCachedObjectiveBookQuestions(params.board, params.lesson.id, allExpanded);
  }

  return {
    questions: allExpanded,
    newlyAdded,
    totalAvailable: Number(data.totalAvailable || params.baseCount + allExpanded.length),
    targetTotal: Number(data.targetTotal || targetTotal),
    reachedTarget: Boolean(data.reachedTarget),
    fromCache: Boolean(data.fromCache),
  };
}
