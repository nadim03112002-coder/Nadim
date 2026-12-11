import { makeNumOptions, shuffleFourOptions } from "../entrance/helpers";
import type { BoardClassLevel, BoardMcqQuestion, BoardSubjectId } from "./types";

export interface LessonFactItem {
  term: string;
  answer: string;
  question?: string;
  wrongs?: [string, string, string];
  explanation?: string;
  tag?: string;
}

export interface DirectMcqItem {
  question: string;
  answer: string;
  wrongs: [string, string, string];
  explanation: string;
  tag?: string;
}

export interface LessonBlueprint {
  classLevel: BoardClassLevel;
  subjectId: BoardSubjectId;
  lessonId: string;
  lessonTitle: string;
  facts: LessonFactItem[];
  directMcqs?: DirectMcqItem[];
  numericalGenerator?: (countNeeded: number, seedPrefix: string) => BoardMcqQuestion[];
}

function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRng(seedStr: string): () => number {
  let state = hashSeed(seedStr);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickThreeDistinct(
  pool: string[],
  exclude: string,
  seedStr: string
): [string, string, string] {
  const unique = Array.from(new Set(pool.filter((x) => x && x !== exclude)));
  const rng = seededRng(seedStr);
  const copy = [...unique];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return [
    copy[0] || "None of the above",
    copy[1] || "Cannot be determined",
    copy[2] || "All of the above",
  ];
}

export function makeMcq(params: {
  id: string;
  classLevel: BoardClassLevel;
  subjectId: BoardSubjectId;
  lessonId: string;
  lessonTitle: string;
  question: string;
  answer: string;
  wrongs: [string, string, string];
  explanation: string;
  tag: string;
  seedStr: string;
}): BoardMcqQuestion {
  const { options, correctIndex } = shuffleFourOptions(
    params.answer,
    params.wrongs,
    params.seedStr
  );
  return {
    id: params.id,
    classLevel: params.classLevel,
    subjectId: params.subjectId,
    lessonId: params.lessonId,
    lessonTitle: params.lessonTitle,
    question: params.question,
    options,
    correctIndex,
    explanation: params.explanation,
    tag: params.tag,
  };
}

export function makeNumericMcq(params: {
  id: string;
  classLevel: BoardClassLevel;
  subjectId: BoardSubjectId;
  lessonId: string;
  lessonTitle: string;
  question: string;
  correctValue: number;
  offsets: number[];
  suffix?: string;
  allowNegative?: boolean;
  explanation: string;
  tag: string;
  seedStr: string;
}): BoardMcqQuestion {
  const { options, correctIndex } = makeNumOptions(
    params.correctValue,
    params.offsets,
    params.seedStr,
    params.suffix || "",
    Boolean(params.allowNegative)
  );
  return {
    id: params.id,
    classLevel: params.classLevel,
    subjectId: params.subjectId,
    lessonId: params.lessonId,
    lessonTitle: params.lessonTitle,
    question: params.question,
    options,
    correctIndex,
    explanation: params.explanation,
    tag: params.tag,
  };
}

/**
 * Produces a normalized formula-template skeleton for a procedurally generated
 * numerical question by collapsing numeric literals and signs to `#`.
 * Used strictly on `numericalGenerator` outputs so repeated formula drills with
 * swapped numbers (e.g., 16 identical P = F/A questions) collapse to 1 clean MCQ.
 */
export function getNumericalTemplateKey(question: string): string {
  return String(question || "")
    .toLowerCase()
    .replace(/[−–-]\s*\d+(?:\.\d+)?/g, "#")
    .replace(/\d+(?:\.\d+)?/g, "#")
    .replace(/\s+/g, " ")
    .trim();
}

function formatEnglishFactPrompt(term: string): string {
  const clean = term.trim();
  if (!clean) return "";
  if (/[?:]$/.test(clean)) return clean;
  if (/\b(is|are|was|were|equals|means|refers to|known as|called|defined as|of|in|for|by|on|at)$/i.test(clean)) {
    return `${clean}:`;
  }
  return `${clean} — choose the correct answer:`;
}

/**
 * Compiles a lesson blueprint into strictly genuine, non-repeating MCQs:
 * 1) Direct hand-crafted board MCQs
 * 2) Direct conceptual MCQs from verified lesson facts
 * 3) At most ONE representative MCQ per distinct formula template from `numericalGenerator`
 * Zero repetitive number-swapped clones and zero synthetic fact-matching padding.
 */
export function compileLesson100Mcqs(bp: LessonBlueprint): BoardMcqQuestion[] {
  const out: BoardMcqQuestion[] = [];
  const seenPrompts = new Set<string>();
  const seenNumericalTemplates = new Set<string>();
  const { classLevel, subjectId, lessonId, lessonTitle } = bp;

  const pushUnique = (q: BoardMcqQuestion) => {
    const key = q.question.trim().toLowerCase();
    if (!key || seenPrompts.has(key)) return;
    seenPrompts.add(key);
    out.push(q);
  };

  // 1. Direct curated board MCQs
  (bp.directMcqs || []).forEach((item, idx) => {
    pushUnique(
      makeMcq({
        id: `${lessonId}_d_${idx + 1}`,
        classLevel,
        subjectId,
        lessonId,
        lessonTitle,
        question: item.question,
        answer: item.answer,
        wrongs: item.wrongs,
        explanation: item.explanation,
        tag: item.tag || lessonTitle,
        seedStr: `${lessonId}_d_${idx}`,
      })
    );
  });

  const answerPool = bp.facts.map((f) => f.answer);

  // 2. Forward conceptual questions from facts (each concept asked once)
  bp.facts.forEach((fact, idx) => {
    const wrongs =
      fact.wrongs || pickThreeDistinct(answerPool, fact.answer, `${lessonId}_f_${idx}`);
    const prompt = fact.question || formatEnglishFactPrompt(fact.term);
    pushUnique(
      makeMcq({
        id: `${lessonId}_f_${idx + 1}`,
        classLevel,
        subjectId,
        lessonId,
        lessonTitle,
        question: prompt,
        answer: fact.answer,
        wrongs,
        explanation:
          fact.explanation || `${fact.term}: ${fact.answer} (${lessonTitle}).`,
        tag: fact.tag || lessonTitle,
        seedStr: `${lessonId}_f_${idx}`,
      })
    );
  });

  // 3. Chapter-specific numerical / formula questions — max 1 per distinct formula template
  if (bp.numericalGenerator) {
    const numQs = bp.numericalGenerator(48, `${lessonId}_num`);
    for (const q of numQs) {
      const tmplKey = getNumericalTemplateKey(q.question);
      if (!tmplKey || seenNumericalTemplates.has(tmplKey)) continue;
      seenNumericalTemplates.add(tmplKey);
      pushUnique(q);
    }
  }

  return out;
}
