import type { LucentNoteEntry, LucentPageNote } from "../types";
import {
  BOARD_SUBJECTS,
  getAllLessonsForBoard,
  getAllSubjectIdsForClass,
  getLessonSubtopics,
  isGenuineBoardQuestion,
  loadSubjectQuestions,
  localizeBoardQuestion,
  type BoardClassLevel,
  type BoardEdition,
  type BoardLessonMeta,
  type BoardMcqQuestion,
  type BoardSubjectId,
} from "./boardPractice";
import { getSeniorSecondaryDefaultNotesForClass } from "./boardPractice/seniorSecondaryNcertBank";

export const SCHOOL_CUSTOM_SUBJECTS_EVENT = "nst-school-custom-subjects-updated";

export function normalizeSchoolClassNumber(classLevel?: string | number | null): string {
  const raw = String(classLevel ?? "").trim();
  const match = raw.match(/\b(1[0-2]|[1-9])\b/);
  if (match) return match[1];
  const lower = raw.toLowerCase();
  if (lower.includes("nursery")) return "Nursery";
  if (lower.includes("lkg")) return "LKG";
  if (lower.includes("ukg")) return "UKG";
  return raw || "10";
}

function customSubjectStorageKey(schoolId?: string | null): string {
  const id = String(schoolId || "default").trim() || "default";
  return `nst_school_custom_subjects_${id}`;
}

export function getCustomSubjectsForClass(
  schoolId: string | undefined | null,
  classLevel: string
): string[] {
  try {
    const raw = localStorage.getItem(customSubjectStorageKey(schoolId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, string[]>;
    const norm = normalizeSchoolClassNumber(classLevel);
    const list = parsed?.[norm] || parsed?.[classLevel] || [];
    return Array.isArray(list) ? list.filter((s) => typeof s === "string" && s.trim().length > 0) : [];
  } catch {
    return [];
  }
}

export function addCustomSubjectForClass(
  schoolId: string | undefined | null,
  classLevel: string,
  subjectName: string
): string[] {
  const cleanName = subjectName.trim();
  if (!cleanName) return getCustomSubjectsForClass(schoolId, classLevel);
  const norm = normalizeSchoolClassNumber(classLevel);
  try {
    const key = customSubjectStorageKey(schoolId);
    const raw = localStorage.getItem(key);
    const parsed: Record<string, string[]> = raw ? JSON.parse(raw) : {};
    const existing = Array.isArray(parsed[norm]) ? parsed[norm] : [];
    const existsCaseInsensitive = existing.some(
      (s) => s.trim().toLowerCase() === cleanName.toLowerCase()
    );
    const nextList = existsCaseInsensitive ? existing : [...existing, cleanName];
    parsed[norm] = nextList;
    localStorage.setItem(key, JSON.stringify(parsed));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(SCHOOL_CUSTOM_SUBJECTS_EVENT, { detail: { schoolId, classLevel: norm } }));
    }
    return nextList;
  } catch {
    return [cleanName];
  }
}

export function removeCustomSubjectForClass(
  schoolId: string | undefined | null,
  classLevel: string,
  subjectName: string
): string[] {
  const norm = normalizeSchoolClassNumber(classLevel);
  try {
    const key = customSubjectStorageKey(schoolId);
    const raw = localStorage.getItem(key);
    const parsed: Record<string, string[]> = raw ? JSON.parse(raw) : {};
    const existing = Array.isArray(parsed[norm]) ? parsed[norm] : [];
    const nextList = existing.filter(
      (s) => s.trim().toLowerCase() !== subjectName.trim().toLowerCase()
    );
    parsed[norm] = nextList;
    localStorage.setItem(key, JSON.stringify(parsed));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(SCHOOL_CUSTOM_SUBJECTS_EVENT, { detail: { schoolId, classLevel: norm } }));
    }
    return nextList;
  } catch {
    return [];
  }
}

function resolveDisplaySubjectName(subjectId: BoardSubjectId, isHindiBoard: boolean): string {
  const meta = BOARD_SUBJECTS[subjectId];
  if (!meta) return subjectId;
  if (isHindiBoard) {
    if (subjectId === "hindi") return "Hindi (हिंदी)";
    if (subjectId === "english") return "English";
    if (subjectId === "evs") return "EVS (पर्यावरण अध्ययन)";
    if (subjectId === "gk") return "General Knowledge (सामान्य ज्ञान)";
    return `${meta.name} (${meta.hindiName})`;
  }
  return meta.name;
}

function escapePlainToHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br/>");
}

function buildStubPagesForLesson(
  lesson: BoardLessonMeta,
  board: BoardEdition,
  questionsBySubtopic?: Map<string, BoardMcqQuestion[]>
): LucentPageNote[] {
  const meta = getLessonSubtopics(lesson);
  const preferHindi = board === "bseb";

  return meta.subtopics.map((subEn, idx) => {
    const subHi = meta.hindiSubtopics[idx] || subEn;
    const displaySubtopic = preferHindi ? subHi : subEn;
    const noteText = preferHindi
      ? (meta.hindiNotes[idx] || meta.notes[idx] || "")
      : (meta.notes[idx] || meta.hindiNotes[idx] || "");
    const secondaryNote = preferHindi
      ? (meta.notes[idx] || "")
      : (meta.hindiNotes[idx] || "");

    const combinedNote =
      secondaryNote && secondaryNote !== noteText
        ? `${noteText}\n\n${secondaryNote}`
        : noteText;

    const rawMcqs =
      questionsBySubtopic?.get(subEn) ||
      questionsBySubtopic?.get(subHi) ||
      (idx === 0 ? questionsBySubtopic?.get("__unassigned__") : undefined) ||
      [];

    const mappedMcqs = rawMcqs.map((q) => {
      const loc = localizeBoardQuestion(q, preferHindi ? "hi" : "en");
      return {
        id: loc.id,
        question: loc.question,
        options: loc.options,
        correctAnswer: loc.correctIndex,
        explanation: loc.explanation,
        topic: displaySubtopic,
        questionType: loc.questionType || "DIRECT_MCQ",
        statements: loc.statements,
        assertion: loc.assertion,
        reason: loc.reason,
        matchColumns: loc.matchColumns,
        passage: loc.passage,
      };
    });

    return {
      id: `def_pg_${lesson.id}_${idx + 1}`,
      pageNo: idx + 1,
      subtopic: displaySubtopic,
      subtopicEn: subEn,
      subtopicHi: subHi,
      topicName: displaySubtopic,
      title: displaySubtopic,
      chunkNotes: combinedNote,
      htmlNotes: `<div class="space-y-2"><p class="font-bold">${escapePlainToHtml(displaySubtopic)}</p><p>${escapePlainToHtml(combinedNote)}</p></div>`,
      mcqs: mappedMcqs,
      videos: [],
      audioUrl: "",
      pdfUrl: "",
    };
  });
}

function buildLessonNoteEntry(
  lesson: BoardLessonMeta,
  board: BoardEdition,
  questionsBySubtopic?: Map<string, BoardMcqQuestion[]>
): LucentNoteEntry {
  const isBseb = board === "bseb";
  const subjectName = resolveDisplaySubjectName(lesson.subjectId, isBseb);
  const meta = getLessonSubtopics(lesson);
  const pages = buildStubPagesForLesson(lesson, board, questionsBySubtopic);

  return {
    id: `default_${board}_${lesson.id}`,
    defaultLessonId: lesson.id,
    subject: subjectName,
    subjectId: lesson.subjectId,
    bookName: isBseb ? "SCERT Bihar Board (Default)" : "NCERT CBSE (Default)",
    lessonTitle: isBseb ? lesson.hindiTitle : lesson.title,
    lessonTitleEn: lesson.title,
    lessonTitleHi: lesson.hindiTitle,
    chapterNo: lesson.chapterNo,
    classLevel: String(lesson.classLevel),
    board: isBseb ? "BSEB" : "CBSE",
    boardEdition: board,
    chapterId: lesson.id,
    subtopics: isBseb ? meta.hindiSubtopics : meta.subtopics,
    subtopicsEn: meta.subtopics,
    subtopicsHi: meta.hindiSubtopics,
    pages,
    mcqOnly: false,
    isDefaultCurriculum: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

/**
 * Fast synchronous catalog of NCERT/SCERT default lessons + subtopics + notebook notes
 * for Classes 1 to 10 (without awaiting heavy MCQ banks).
 */
export function getDefaultCurriculumStubsForClass(
  classLevel: string | number,
  board: BoardEdition = "cbse"
): LucentNoteEntry[] {
  const norm = Number(normalizeSchoolClassNumber(classLevel));
  if (norm === 11 || norm === 12) {
    return getSeniorSecondaryDefaultNotesForClass(norm, board);
  }
  if (!Number.isInteger(norm) || norm < 1 || norm > 10) return [];
  const cls = norm as BoardClassLevel;
  const catalog = getAllLessonsForBoard(board);
  return catalog
    .filter((l) => l.classLevel === cls)
    .sort((a, b) => a.subjectId.localeCompare(b.subjectId) || a.chapterNo - b.chapterNo)
    .map((l) => buildLessonNoteEntry(l, board));
}

const DEFAULT_NOTES_CACHE = new Map<string, LucentNoteEntry[]>();

/**
 * Loads complete default Class 1-10 curriculum entries WITH genuine + 8-format competency MCQs
 * organized 1-to-1 into Subtopic pages. Cached in memory per (classLevel, board).
 */
export async function loadDefaultCurriculumNotesForClass(
  classLevel: string | number,
  board: BoardEdition = "cbse",
  options?: { genuineOnly?: boolean }
): Promise<LucentNoteEntry[]> {
  const norm = Number(normalizeSchoolClassNumber(classLevel));
  if (norm === 11 || norm === 12) {
    const cacheKey1112 = `${board}_${norm}_sr`;
    const cached1112 = DEFAULT_NOTES_CACHE.get(cacheKey1112);
    if (cached1112) return cached1112;
    const entries1112 = getSeniorSecondaryDefaultNotesForClass(norm, board);
    DEFAULT_NOTES_CACHE.set(cacheKey1112, entries1112);
    return entries1112;
  }
  if (!Number.isInteger(norm) || norm < 1 || norm > 10) return [];
  const cls = norm as BoardClassLevel;
  const genuineOnly = options?.genuineOnly ?? true;
  const cacheKey = `${board}_${cls}_${genuineOnly ? "gen" : "full"}`;
  const cached = DEFAULT_NOTES_CACHE.get(cacheKey);
  if (cached) return cached;

  const subjectIds = getAllSubjectIdsForClass(cls);
  const subjectResults = await Promise.all(
    subjectIds.map((subId) => loadSubjectQuestions(cls, subId, undefined, board))
  );

  // Bucket questions by lessonId -> subtopic
  const byLesson = new Map<string, Map<string, BoardMcqQuestion[]>>();
  for (const list of subjectResults) {
    for (const q of list) {
      if (genuineOnly && !isGenuineBoardQuestion(q)) continue;
      if (!byLesson.has(q.lessonId)) byLesson.set(q.lessonId, new Map());
      const subMap = byLesson.get(q.lessonId)!;
      const key = q.subtopic || q.subtopicHi || "__unassigned__";
      if (!subMap.has(key)) subMap.set(key, []);
      subMap.get(key)!.push(q);
    }
  }

  const catalog = getAllLessonsForBoard(board);
  const entries = catalog
    .filter((l) => l.classLevel === cls)
    .sort((a, b) => a.subjectId.localeCompare(b.subjectId) || a.chapterNo - b.chapterNo)
    .map((lesson) => buildLessonNoteEntry(lesson, board, byLesson.get(lesson.id)));

  DEFAULT_NOTES_CACHE.set(cacheKey, entries);
  return entries;
}

export function clearDefaultCurriculumCache(): void {
  DEFAULT_NOTES_CACHE.clear();
}

export interface MasterCurriculumSubtopicSeed {
  id: string;
  title: string;
  order: number;
}

export interface MasterCurriculumTopicSeed {
  id: string;
  title: string;
  order: number;
  subtopics: MasterCurriculumSubtopicSeed[];
}

export interface MasterSubjectLessonSeed {
  stableId?: string;
  lessonNumber: number;
  title: string;
  topics: MasterCurriculumTopicSeed[];
}

/**
 * Matches a school subject display name (e.g. "Physics", "Civics", "Geography", "History")
 * to its BoardSubjectId in boardPractice.
 */
export function matchBoardSubjectId(subjectName: string): BoardSubjectId | null {
  const low = String(subjectName || "").toLowerCase();
  if (!low) return null;
  if (/phys|भौतिक/.test(low)) return "physics";
  if (/chem|रसायन/.test(low)) return "chemistry";
  if (/bio|जीव/.test(low)) return "biology";
  if (/math|गणित/.test(low)) return "mathematics";
  if (/hist|इतिहास/.test(low)) return "history";
  if (/geo|भूगोल/.test(low)) return "geography";
  if (/civic|polit|नागरिक|राजनीति/.test(low)) return "polity";
  if (/econ|अर्थ/.test(low)) return "economics";
  if (/hindi|हिंदी/.test(low)) return "hindi";
  if (/eng|अंग्रेजी/.test(low)) return "english";
  if (/evs|पर्यावरण/.test(low)) return "evs";
  if (/gk|general\s*know|सामान्य/.test(low)) return "gk";
  return null;
}

/**
 * Builds ready-to-import master Lesson -> Topic -> Subtopics[] plans from NCERT/SCERT
 * boardPractice chapters for a given Class + Subject with deterministic IDs.
 */
export function buildDefaultSubjectLessonPlansForSubject(
  classLevel: string | number,
  subjectName: string,
  board: BoardEdition = "cbse"
): MasterSubjectLessonSeed[] {
  const norm = Number(normalizeSchoolClassNumber(classLevel));
  const subId = matchBoardSubjectId(subjectName);
  if (norm === 11 || norm === 12) {
    if (!subId) return [];
    const srEntries = getSeniorSecondaryDefaultNotesForClass(norm, board).filter(
      (e) => String(e.subjectId || '').toLowerCase() === subId
    );
    const preferHindi = board === "bseb";
    return srEntries
      .sort((a, b) => Number(a.chapterNo || 0) - Number(b.chapterNo || 0))
      .map((entry, lIdx) => {
        const chNo = Number(entry.chapterNo || lIdx + 1);
        const rawSubs = Array.isArray(entry.subtopics) && entry.subtopics.length > 0
          ? entry.subtopics
          : [entry.lessonTitle];
        const baseKey = `ncert_${board}_c${norm}_${subId}_ch${chNo}`;
        return {
          stableId: baseKey,
          lessonNumber: chNo,
          title: entry.lessonTitle,
          topics: [
            {
              id: `${baseKey}_top1`,
              title: preferHindi ? "मुख्य विषय-वस्तु (Core Topics)" : "Core Syllabus Concepts",
              order: 1,
              subtopics: rawSubs.map((st: string, sIdx: number) => ({
                id: `${baseKey}_sub${sIdx + 1}`,
                title: st,
                order: sIdx + 1,
              })),
            },
          ],
        };
      });
  }
  if (!Number.isInteger(norm) || norm < 1 || norm > 10) return [];
  const cls = norm as BoardClassLevel;
  if (!subId) return [];

  const catalog = getAllLessonsForBoard(board).filter(
    (l) => l.classLevel === cls && l.subjectId === subId
  );
  if (catalog.length === 0) return [];

  const preferHindi = board === "bseb";
  return catalog
    .sort((a, b) => a.chapterNo - b.chapterNo)
    .map((lesson, lIdx) => {
      const chNo = lesson.chapterNo || lIdx + 1;
      const meta = getLessonSubtopics(lesson);
      const rawSubs = preferHindi ? meta.hindiSubtopics : meta.subtopics;
      const baseKey = `ncert_${board}_c${cls}_${subId}_ch${chNo}`;
      const subtopics: MasterCurriculumSubtopicSeed[] = rawSubs.map((st, sIdx) => ({
        id: `${baseKey}_sub${sIdx + 1}`,
        title: st,
        order: sIdx + 1,
      }));
      const topicTitle = preferHindi ? "मुख्य विषय-वस्तु (Core Topics)" : "Core Syllabus Concepts";
      return {
        stableId: baseKey,
        lessonNumber: chNo,
        title: preferHindi ? lesson.hindiTitle : lesson.title,
        topics: [
          {
            id: `${baseKey}_top1`,
            title: topicTitle,
            order: 1,
            subtopics,
          },
        ],
      };
    });
}

