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
import { getParentLessonId, reclassifyQuestionsForSplits } from "./chapterSplits";

import { localizeBoardQuestion, type PracticeLang } from "./hindiLocalizer";
import {
  OBJECTIVE_BOOK_DEFAULT_TARGET,
  OBJECTIVE_BOOK_MAX_TARGET,
  expandObjectiveBookBatch,
  fetchCloudObjectiveBookCounts,
  getCachedObjectiveBookForLessons,
  getCachedObjectiveBookQuestions,
  getClassObjectiveMax,
  getClassObjectiveTarget,
  loadPreloadedSubjectQuestions,
  saveCachedObjectiveBookQuestions,
  syncChapterObjectiveBookFromCloud,
  type ExpandObjectiveBookBatchParams,
  type ExpandObjectiveBookBatchResult,
} from "./objectiveBookClient";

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
  OBJECTIVE_BOOK_DEFAULT_TARGET,
  OBJECTIVE_BOOK_MAX_TARGET,
  expandObjectiveBookBatch,
  fetchCloudObjectiveBookCounts,
  getCachedObjectiveBookForLessons,
  getCachedObjectiveBookQuestions,
  getClassObjectiveMax,
  getClassObjectiveTarget,
  saveCachedObjectiveBookQuestions,
  syncChapterObjectiveBookFromCloud,
  type ExpandObjectiveBookBatchParams,
  type ExpandObjectiveBookBatchResult,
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

const NEGATIVE_POLARITY_RE =
  /(?:\b(?:not|never|incorrect|false|wrong|except)\b|नहीं|असत्य|गलत|अलावा|सिवाय|छोड़कर)/i;

const CONCEPT_STOPWORDS = new Set([
  // Hindi stopwords
  "क्या", "क्यों", "कैसे", "कौन", "कौनसा", "कौनसी", "किस", "किसका", "किसकी", "किसके", "किसमें", "किससे",
  "कितना", "कितनी", "कितने", "कहाँ", "कब", "किसे", "होता", "होती", "होते", "होगी", "होगा", "होंगे",
  "है", "हैं", "था", "थी", "थे", "में", "का", "की", "के", "को", "से", "पर", "तक", "एक", "दो",
  "किसी", "निम्नलिखित", "निम्न", "नीचे", "दिए", "गए", "यदि", "तो", "द्वारा", "लिए", "मुख्य", "मुख्यतः",
  "प्रकार", "अनुसार", "तथा", "और", "या", "एवं", "भी", "ही", "यह", "वह", "ये", "वे", "इस", "उस",
  "इसके", "उसके", "अपना", "अपने", "होने", "जाता", "जाती", "जाते", "किया", "किए", "करता", "करती", "करते",
  "करने", "कहते", "कहलाता", "कहलाती", "कहलाते", "कहा", "जाना", "बना", "बनी", "बने", "रहता", "रहती",
  "प्रयुक्त", "व्यवहार", "उपयोग", "प्रयोग", "इस्तेमाल", "सर्वाधिक", "अधिकतर", "सामान्यतः", "प्राय",
  "बीच", "मध्य", "क्योंकि", "जब", "तब", "सकता", "सकती", "सकते", "जाए", "जाये", "वाला", "वाली", "वाले",
  "रूप", "आधारित", "घटना", "परिघटना", "दिया", "गया", "गई", "प्रतीत", "दिखती", "दिखता", "दिखाई",
  "देती", "देता", "हुई", "हुआ", "हुए", "सही", "सत्य", "संदर्भ", "कारण",
  // English stopwords
  "what", "which", "who", "whom", "whose", "why", "how", "where", "when", "is", "are", "was", "were",
  "be", "been", "being", "am", "the", "a", "an", "of", "in", "on", "at", "to", "for", "by", "with",
  "from", "as", "into", "about", "between", "among", "through", "during", "before", "after", "above",
  "below", "does", "do", "did", "done", "has", "have", "had", "will", "would", "shall", "should",
  "can", "could", "may", "might", "must", "that", "this", "these", "those", "it", "its", "they",
  "them", "their", "and", "or", "but", "if", "then", "than", "so", "such", "following", "given",
  "used", "use", "using", "called", "known", "main", "mainly", "type", "kind", "form", "made",
  "causes", "cause", "reason", "phenomenon", "due", "because", "between", "value", "find", "correct",
  "true", "statement", "option", "choose", "select", "following", "among", "one", "most", "commonly",
]);

function normalizeConceptText(raw: string): string {
  return String(raw || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u0901]/g, "\u0902") // chandrabindu ँ -> anusvara ं (काँच === कांच)
    .replace(/\u093C/g, "") // strip nuqta (ड़->ड, ज़->ज, फ़->फ)
    .replace(/प्रतिबिम्ब/g, "प्रतिबिंब")
    .replace(/अभिलम्ब/g, "अभिलंब")
    .replace(/लैंस/g, "लेंस")
    .replace(/सौर/g, "सोलर")
    .replace(/अग्रदीप/g, "हेडलाइट")
    .replace(/मोटरगाड[ीि]|मोटर\s*वाहन|गाड[ीि]/g, "वाहन")
    .replace(/टिमटिमा[नत][ेाी]?/g, "टिमटिमा")
    .replace(/अपवर्तित|अपवर्तनांक/g, (m) => (m === "अपवर्तनांक" ? "अपवर्तनांक" : "अपवर्तन"))
    .replace(/परावर्तित/g, "परावर्तन")
    .replace(/([^\p{L}\p{N}+\-.])/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractNumbersSignature(raw: string): string {
  const matches = String(raw || "")
    .normalize("NFKC")
    .replace(/[−–—]/g, "-")
    .match(/-?\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return "";
  return matches.map((n) => String(Number(n))).join(",");
}

function extractConceptTokens(raw: string): Set<string> {
  const norm = normalizeConceptText(raw);
  const tokens = new Set<string>();
  for (const tok of norm.split(" ")) {
    const clean = tok.replace(/^[+\-.]+|[+\-.]+$/g, "");
    if (!clean || clean.length < 2) continue;
    if (CONCEPT_STOPWORDS.has(clean)) continue;
    tokens.add(clean);
  }
  return tokens;
}

function areAnswersConceptuallyMatching(a: BoardMcqQuestion, b: BoardMcqQuestion): boolean {
  const ansA = normalizeConceptText(a.options?.[a.correctIndex] || "");
  const ansB = normalizeConceptText(b.options?.[b.correctIndex] || "");
  if (!ansA || !ansB) return false;
  if (ansA === ansB) return true;
  if (ansA.length >= 4 && ansB.length >= 4 && (ansA.includes(ansB) || ansB.includes(ansA))) {
    return true;
  }
  const tokA = extractConceptTokens(ansA);
  const tokB = extractConceptTokens(ansB);
  if (tokA.size === 0 || tokB.size === 0) return false;
  let inter = 0;
  for (const t of tokA) if (tokB.has(t)) inter++;
  const minSize = Math.min(tokA.size, tokB.size);
  return inter >= 1 && inter / minSize >= 0.65;
}

function isStructuredCompetencyQuestion(q: BoardMcqQuestion): boolean {
  return Boolean(
    (Array.isArray(q.statements) && q.statements.length > 0) ||
      q.assertion ||
      q.reason ||
      q.passage ||
      (q.matchColumns?.rows && q.matchColumns.rows.length > 0)
  );
}

/**
 * Formats a BoardMcqQuestion into complete printable text including any
 * Statements (I/II/III), Assertion & Reason, Match Columns, or Passage so
 * competency items NEVER lose their body when exported or printed.
 */
export function formatBoardMcqPromptText(
  q: BoardMcqQuestion,
  options?: { includePassage?: boolean; isHindi?: boolean }
): string {
  const baseQ = String(q.question || "").trim();
  const isHindi =
    options?.isHindi !== undefined
      ? options.isHindi
      : /[\u0900-\u097F]/.test(
          `${baseQ} ${q.assertion || ""} ${q.reason || ""} ${(q.statements || []).join(" ")}`
        );

  const blocks: string[] = [];

  if (options?.includePassage && q.passage && q.passage.trim()) {
    blocks.push(
      `${isHindi ? "गद्यांश" : "Passage"}: ${q.passage.trim()}`
    );
  }

  if (baseQ) {
    blocks.push(baseQ);
  }

  if (Array.isArray(q.statements) && q.statements.length > 0) {
    const roman = ["I", "II", "III", "IV", "V", "VI"];
    const stmtLines = q.statements
      .map((raw, idx) => {
        const s = String(raw || "").trim();
        if (!s) return "";
        if (/^(?:कथन|statement|[IVX]+[\.\):]|\d+[\.\):])/i.test(s)) return s;
        return `${isHindi ? "कथन" : "Statement"} ${roman[idx] || idx + 1}: ${s}`;
      })
      .filter(Boolean);
    if (stmtLines.length > 0) {
      blocks.push(stmtLines.join("\n"));
    }
  }

  if (q.assertion && q.assertion.trim()) {
    const aText = q.assertion.trim();
    blocks.push(
      /^(?:अभिकथन|assertion)/i.test(aText)
        ? aText
        : `${isHindi ? "अभिकथन (A)" : "Assertion (A)"}: ${aText}`
    );
  }

  if (q.reason && q.reason.trim()) {
    const rText = q.reason.trim();
    blocks.push(
      /^(?:कारण|reason)/i.test(rText)
        ? rText
        : `${isHindi ? "कारण (R)" : "Reason (R)"}: ${rText}`
    );
  }

  if (q.matchColumns?.rows && q.matchColumns.rows.length > 0) {
    const h1 = q.matchColumns.list1Title || (isHindi ? "सूची-I" : "List-I");
    const h2 = q.matchColumns.list2Title || (isHindi ? "सूची-II" : "List-II");
    const rowLines = [
      `[${h1}  ↔  ${h2}]`,
      ...q.matchColumns.rows.map(
        (r) => `${r.leftKey}. ${r.leftText}   |   ${r.rightKey}. ${r.rightText}`
      ),
    ];
    blocks.push(rowLines.join("\n"));
  }

  return blocks.join("\n");
}

/**
 * Returns true if two MCQs ask the same conceptual question (even with slight
 * Hindi/English rewording like "कांच" vs "काँच", "प्रयुक्त" vs "सर्वाधिक उपयोग").
 * Safely preserves distinct numbers, negative-polarity items, and structured
 * Assertion-Reason / Statement / Match questions.
 */
export function isNearDuplicateBoardQuestion(
  a: BoardMcqQuestion,
  b: BoardMcqQuestion
): boolean {
  const sigA = getQuestionContentSignature(a);
  const sigB = getQuestionContentSignature(b);
  if (sigA && sigA === sigB) return true;

  // Never collapse two structured competency questions unless exact signature matched above
  if (isStructuredCompetencyQuestion(a) || isStructuredCompetencyQuestion(b)) {
    return false;
  }

  const normA = normalizeConceptText(a.question);
  const normB = normalizeConceptText(b.question);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  // Preserve opposite polarity (e.g. "कौन-सा है?" vs "कौन-सा नहीं है?")
  if (NEGATIVE_POLARITY_RE.test(a.question) !== NEGATIVE_POLARITY_RE.test(b.question)) {
    return false;
  }

  // Preserve different numeric inputs (e.g. f = -20 cm vs f = +20 cm or 10 cm vs 20 cm)
  if (extractNumbersSignature(a.question) !== extractNumbersSignature(b.question)) {
    return false;
  }

  const tokA = extractConceptTokens(a.question);
  const tokB = extractConceptTokens(b.question);
  if (tokA.size < 2 || tokB.size < 2) return false;

  let inter = 0;
  for (const t of tokA) if (tokB.has(t)) inter++;
  if (inter < 2) return false;

  const minSize = Math.min(tokA.size, tokB.size);
  const unionSize = tokA.size + tokB.size - inter;
  const minOverlap = inter / minSize;
  const jaccard = inter / unionSize;

  if (areAnswersConceptuallyMatching(a, b)) {
    if (minOverlap >= 0.6 || jaccard >= 0.45) return true;
  }

  if (inter >= 4 && jaccard >= 0.72) return true;

  return false;
}

/**
 * Computes a unique content signature for any question (including Assertion-Reason,
 * Multi-Statement, Case Study, and Match Column payloads) so genuinely distinct
 * competency items with shared stems never collide, while exact duplicates are removed.
 */
function getQuestionContentSignature(q: BoardMcqQuestion): string {
  const parts = [
    normalizeConceptText(String(q.question || "")),
    q.assertion ? `a:${normalizeConceptText(q.assertion)}` : "",
    q.reason ? `r:${normalizeConceptText(q.reason)}` : "",
    q.passage ? `p:${normalizeConceptText(q.passage).slice(0, 80)}` : "",
    Array.isArray(q.statements) && q.statements.length > 0
      ? `s:${q.statements.map((x) => normalizeConceptText(x)).join("|")}`
      : "",
    q.matchColumns?.rows?.length
      ? `m:${q.matchColumns.rows.map((r) => `${normalizeConceptText(r.leftText)}=${normalizeConceptText(r.rightText)}`).join("|")}`
      : "",
  ];
  return parts.filter(Boolean).join("||");
}

interface PreparedDedupMeta {
  q: BoardMcqQuestion;
  contentSig: string;
  structured: boolean;
  normQ: string;
  neg: boolean;
  numSig: string;
  qTokens: Set<string>;
  normAns: string;
  ansTokens: Set<string>;
}

function prepareDedupMeta(q: BoardMcqQuestion, contentSig: string): PreparedDedupMeta {
  const structured = isStructuredCompetencyQuestion(q);
  const normQ = structured ? "" : normalizeConceptText(q.question);
  const normAns = structured ? "" : normalizeConceptText(q.options?.[q.correctIndex] || "");
  return {
    q,
    contentSig,
    structured,
    normQ,
    neg: structured ? false : NEGATIVE_POLARITY_RE.test(q.question),
    numSig: structured ? "" : extractNumbersSignature(q.question),
    qTokens: structured || !normQ ? new Set() : extractConceptTokens(normQ),
    normAns,
    ansTokens: structured || !normAns ? new Set() : extractConceptTokens(normAns),
  };
}

function arePreparedAnswersMatching(a: PreparedDedupMeta, b: PreparedDedupMeta): boolean {
  if (!a.normAns || !b.normAns) return false;
  if (a.normAns === b.normAns) return true;
  if (
    a.normAns.length >= 4 &&
    b.normAns.length >= 4 &&
    (a.normAns.includes(b.normAns) || b.normAns.includes(a.normAns))
  ) {
    return true;
  }
  if (a.ansTokens.size === 0 || b.ansTokens.size === 0) return false;
  let inter = 0;
  for (const t of a.ansTokens) if (b.ansTokens.has(t)) inter++;
  const minSize = Math.min(a.ansTokens.size, b.ansTokens.size);
  return inter >= 1 && inter / minSize >= 0.65;
}

function isPreparedNearDuplicate(a: PreparedDedupMeta, b: PreparedDedupMeta): boolean {
  if (a.contentSig && a.contentSig === b.contentSig) return true;
  if (a.structured || b.structured) return false;
  if (!a.normQ || !b.normQ) return false;
  if (a.normQ === b.normQ) return true;
  if (a.neg !== b.neg) return false;
  if (a.numSig !== b.numSig) return false;
  if (a.qTokens.size < 2 || b.qTokens.size < 2) return false;

  let inter = 0;
  for (const t of a.qTokens) if (b.qTokens.has(t)) inter++;
  if (inter < 2) return false;

  const minSize = Math.min(a.qTokens.size, b.qTokens.size);
  const unionSize = a.qTokens.size + b.qTokens.size - inter;
  const minOverlap = inter / minSize;
  const jaccard = inter / unionSize;

  if (arePreparedAnswersMatching(a, b)) {
    if (minOverlap >= 0.6 || jaccard >= 0.45) return true;
  }
  if (inter >= 4 && jaccard >= 0.72) return true;
  return false;
}

/**
 * Guarantees strictly unique, non-repeating questions:
 * - Removes synthetic padding clones
 * - Removes exact and near-duplicate reworded prompts/payloads
 * - Collapses repetitive number-swapped numerical templates to at most 1 per lesson
 */
export function deduplicateBoardQuestions(
  questions: BoardMcqQuestion[]
): BoardMcqQuestion[] {
  const out: BoardMcqQuestion[] = [];
  const byLesson = new Map<string, PreparedDedupMeta[]>();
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

    const meta = prepareDedupMeta(q, contentSig);
    const lessonBucket = byLesson.get(q.lessonId) || [];
    if (lessonBucket.some((existing) => isPreparedNearDuplicate(existing, meta))) {
      continue;
    }

    seenContent.add(contentSig);
    lessonBucket.push(meta);
    byLesson.set(q.lessonId, lessonBucket);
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
        const base = mod.getBsebChemistryQuestions(classLevel, lessonId);
        if (classLevel === 10 && (!lessonId || lessonId === "bseb_c10_che_1")) {
          try {
            const extraMod = await import("../../utils/bseb_science_ch1_mcq");
            const cleanFormula = (s: string) =>
              String(s || "")
                .replace(/\$([^$]+)\$/g, (_, inner) =>
                  String(inner)
                    .replace(/\\rightarrow/g, "→")
                    .replace(/\\downarrow/g, "↓")
                    .replace(/\\uparrow/g, "↑")
                    .replace(/\\times/g, "×")
                    .replace(/_2/g, "₂")
                    .replace(/_3/g, "₃")
                    .replace(/_4/g, "₄")
                    .replace(/\\text\{([^}]+)\}/g, "$1")
                )
                .replace(/\n+/g, " ")
                .trim();
            const extra: BoardMcqQuestion[] = (extraMod.bseb_10_science_ch1_mcq || [])
              .filter((m) => Array.isArray(m.options) && m.options.length === 4)
              .map((m, idx) => ({
                id: `bseb_c10_che_1_ex_${idx + 1}`,
                classLevel: 10 as BoardClassLevel,
                subjectId: "chemistry" as BoardSubjectId,
                lessonId: "bseb_c10_che_1",
                lessonTitle: "रासायनिक अभिक्रियाएँ एवं समीकरण",
                question: cleanFormula(m.question),
                options: [
                  cleanFormula(m.options[0]),
                  cleanFormula(m.options[1]),
                  cleanFormula(m.options[2]),
                  cleanFormula(m.options[3]),
                ],
                correctIndex: (Math.max(0, Math.min(3, Number(m.correctAnswer || 0)))) as 0 | 1 | 2 | 3,
                explanation: cleanFormula(m.explanation || m.concept || ""),
                tag: "BSEB SCERT",
                subtopic: m.topic || undefined,
                subtopicHi: m.topic || undefined,
              }));
            return [...base, ...extra];
          } catch {
            return base;
          }
        }
        return base;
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
  const lessonsForSub = getLessonsForClassSubject(classLevel, subjectId, board);
  const targetLessonIds = lessonId ? [lessonId] : lessonsForSub.map((l) => l.id);
  const legacyParentLessonId = lessonId ? getParentLessonId(lessonId) : undefined;

  const lessonTitleMap: Record<string, string> = {};
  for (const l of lessonsForSub) {
    lessonTitleMap[l.id] = board === "bseb" ? l.hindiTitle : l.title;
  }

  if (classLevel <= 5) {
    const [mod, preloadedPrimary, cachedExpanded] = await Promise.all([
      import("./primaryBank"),
      loadPreloadedSubjectQuestions(board, classLevel, subjectId, lessonTitleMap, lessonId),
      getCachedObjectiveBookForLessons(board, targetLessonIds),
    ]);
    const rawPrimary = mod.getPrimaryQuestions(
      classLevel,
      subjectId,
      legacyParentLessonId,
      board
    );
    const primary = reclassifyQuestionsForSplits(rawPrimary, board, lessonId);
    return attachSubtopicMetadata(
      deduplicateBoardQuestions([...primary, ...preloadedPrimary, ...cachedExpanded]),
      board
    );
  }

  const validLessonIds = new Set(lessonsForSub.map((l) => l.id));

  const [rawBaseQuestions, rawCompQuestions, preloadedBook, cachedExpanded] = await Promise.all([
    loadBaseSecondaryQuestions(classLevel, subjectId, legacyParentLessonId, board),
    Promise.resolve(
      getCompetencyPackQuestions(classLevel, subjectId, legacyParentLessonId, board)
    ),
    loadPreloadedSubjectQuestions(board, classLevel, subjectId, lessonTitleMap, lessonId),
    getCachedObjectiveBookForLessons(board, targetLessonIds),
  ]);

  const baseQuestions = reclassifyQuestionsForSplits(rawBaseQuestions, board, lessonId);
  const compQuestions = reclassifyQuestionsForSplits(
    rawCompQuestions,
    board,
    lessonId
  ).filter((q) => validLessonIds.size === 0 || validLessonIds.has(q.lessonId));

  // Put curated 8-format competency questions first, followed by genuine base MCQs + pre-loaded Objective Book + cached expansions, strictly deduplicated
  const merged = deduplicateBoardQuestions([
    ...compQuestions,
    ...baseQuestions,
    ...preloadedBook,
    ...cachedExpanded,
  ]);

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
