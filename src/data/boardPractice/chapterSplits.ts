import { SENIOR_CHAPTER_SPLITS, type SplitChapterDef } from "./splitsSenior";
import { MIDDLE_SECONDARY_SPLITS } from "./splitsMiddleSecondary";
import { PRIMARY_AND_MIDDLE_EXTRA_SPLITS } from "./splitsPrimary";
import type { BoardEdition, BoardLessonMeta, BoardMcqQuestion } from "./types";

export type { SplitChapterDef };

const ALL_SPLITS: Record<string, SplitChapterDef[]> = {
  ...SENIOR_CHAPTER_SPLITS,
  ...MIDDLE_SECONDARY_SPLITS,
  ...PRIMARY_AND_MIDDLE_EXTRA_SPLITS,
};

/**
 * Looks up the split definition array for a given parent lessonId.
 * Supports explicit `bseb_*` overrides first, then falls back to shared base keys.
 */
export function getSplitDefsForParent(parentLessonId: string): SplitChapterDef[] | null {
  if (!parentLessonId) return null;
  if (ALL_SPLITS[parentLessonId]) return ALL_SPLITS[parentLessonId];
  if (parentLessonId.startsWith("bseb_")) {
    const baseKey = parentLessonId.slice(5);
    if (ALL_SPLITS[baseKey]) return ALL_SPLITS[baseKey];
  }
  return null;
}

/**
 * Maps any split child ID (e.g. `c10_math_3b` or `bseb_c12_phy_7c`) back to its
 * original parent ID (`c10_math_3` or `bseb_c12_phy_7`) so legacy static question
 * banks can still be loaded and reclassified cleanly.
 */
export function getParentLessonId(lessonId: string): string {
  const m = String(lessonId || "").match(/^(.+_\d+)[bcd]$/);
  if (!m) return lessonId;
  const candidateParent = m[1];
  return getSplitDefsForParent(candidateParent) ? candidateParent : lessonId;
}

/**
 * Returns true if the given lessonId is either a split parent (kept as child 0)
 * or a newly generated split sibling (`*b`, `*c`, `*d`).
 */
export function isSplitLessonId(lessonId: string): boolean {
  const parent = getParentLessonId(lessonId);
  return Boolean(getSplitDefsForParent(parent));
}

/**
 * Expands merged chapters in a lesson catalog into separate standalone chapters
 * and sequentially renumbers `chapterNo` (`1, 2, 3, ...`) per `(classLevel, subjectId)`.
 */
export function expandLessonsWithSplits(rawLessons: BoardLessonMeta[]): BoardLessonMeta[] {
  const expanded: BoardLessonMeta[] = [];

  for (const lesson of rawLessons) {
    const defs = getSplitDefsForParent(lesson.id);
    if (!defs || defs.length <= 1) {
      expanded.push(lesson);
      continue;
    }

    const isBseb = lesson.id.startsWith("bseb_");
    for (const def of defs) {
      const childId = def.suffix ? `${lesson.id}${def.suffix}` : lesson.id;
      const titleWithEdition =
        isBseb && !def.title.includes("(BSEB)") ? `${def.title} (BSEB)` : def.title;
      expanded.push({
        ...lesson,
        id: childId,
        title: titleWithEdition,
        hindiTitle: def.hindiTitle,
        subtopics: def.subtopics,
        hindiSubtopics: def.hindiSubtopics,
      });
    }
  }

  // Sequentially renumber chapterNo (1..N) per (classLevel, subjectId)
  const counters = new Map<string, number>();
  return expanded.map((lesson) => {
    const key = `${lesson.classLevel}::${lesson.subjectId}`;
    const nextNo = (counters.get(key) || 0) + 1;
    counters.set(key, nextNo);
    return {
      ...lesson,
      chapterNo: nextNo,
    };
  });
}

/**
 * Routes a single question originally belonging to a merged parent lesson to the
 * best-matching un-merged child chapter based on Hindi + English keyword hits.
 */
export function classifyQuestionToSplitChild(
  q: BoardMcqQuestion,
  parentLessonId: string,
  board: BoardEdition
): BoardMcqQuestion {
  const defs = getSplitDefsForParent(parentLessonId);
  if (!defs || defs.length <= 1) return q;

  const haystack = [
    q.question,
    q.explanation,
    q.subtopic || "",
    q.subtopicHi || "",
    ...(Array.isArray(q.options) ? q.options : []),
  ]
    .join(" ")
    .toLowerCase();

  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < defs.length; i++) {
    let score = 0;
    for (const kw of defs[i].keywords) {
      const needle = kw.toLowerCase();
      if (needle && haystack.includes(needle)) {
        // Multi-word or longer specific terms get slightly higher weight
        score += needle.length >= 6 ? 2 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  const chosen = defs[bestIdx];
  const childId = chosen.suffix ? `${parentLessonId}${chosen.suffix}` : parentLessonId;
  const childTitle = board === "bseb" ? chosen.hindiTitle : chosen.title;

  return {
    ...q,
    lessonId: childId,
    lessonTitle: childTitle,
  };
}

/**
 * Reclassifies base static questions belonging to merged parents into their exact
 * un-merged child chapters. Pre-loaded book questions (`_pb_`) and live-expanded
 * book questions (`_bk_`) that are already assigned to a specific child are left as-is.
 */
export function reclassifyQuestionsForSplits(
  questions: BoardMcqQuestion[],
  board: BoardEdition,
  filterToLessonId?: string
): BoardMcqQuestion[] {
  const out: BoardMcqQuestion[] = [];
  for (const q of questions) {
    const parentId = getParentLessonId(q.lessonId);
    const defs = getSplitDefsForParent(parentId);
    const isAlreadyTargetedBook =
      q.id.includes("_pb_") || q.id.includes("_bk_");

    const routed =
      defs && defs.length > 1 && !isAlreadyTargetedBook
        ? classifyQuestionToSplitChild(q, parentId, board)
        : q;

    if (!filterToLessonId || routed.lessonId === filterToLessonId) {
      out.push(routed);
    }
  }
  return out;
}
