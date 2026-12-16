import crypto from "crypto";
import fs from "fs";
import path from "path";
import pLimit from "p-limit";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import {
  BOARD_SUBJECTS,
  deduplicateBoardQuestions,
  getAllSubjectIdsForClass,
  getLessonSubtopics,
  getLessonsForClassSubject,
  loadSubjectQuestions,
  type BoardClassLevel,
  type BoardEdition,
  type BoardLessonMeta,
  type BoardMcqQuestion,
  type BoardSubjectId,
} from "../src/data/boardPractice/index";

type CompactTuple = [
  string,
  string,
  [string, string, string, string],
  0 | 1 | 2 | 3,
  string,
  string,
  string,
  string
];

interface PreloadedFile {
  v: number;
  board: BoardEdition;
  classLevel: BoardClassLevel;
  subjectId: BoardSubjectId;
  lessons: Record<string, CompactTuple[]>;
}

const OUT_DIR = path.resolve("public/assets/objective-books");

function getTargetForClass(cls: BoardClassLevel): number {
  if (cls >= 9) return 84;
  if (cls >= 6) return 55;
  return 35;
}

function getMinForClass(cls: BoardClassLevel): number {
  if (cls >= 9) return 80;
  if (cls >= 6) return 50;
  return 30;
}

function shortHash(input: string): string {
  return crypto.createHash("sha1").update(input).digest("hex").slice(0, 8);
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          options: { type: Type.ARRAY, items: { type: Type.STRING } },
          correctIndex: { type: Type.INTEGER },
          explanation: { type: Type.STRING },
          tag: { type: Type.STRING },
          subtopic: { type: Type.STRING },
          subtopicHi: { type: Type.STRING },
        },
        required: ["question", "options", "correctIndex", "explanation"],
      },
    },
  },
  required: ["questions"],
};

async function generateBatch(params: {
  board: BoardEdition;
  lesson: BoardLessonMeta;
  subtopics: string[];
  existingQuestions: BoardMcqQuestion[];
  neededCount: number;
  batchNo: number;
}): Promise<BoardMcqQuestion[]> {
  const { board, lesson, subtopics, existingQuestions, neededCount, batchNo } = params;
  const isBseb = board === "bseb";
  const subMeta = BOARD_SUBJECTS[lesson.subjectId];
  const avoidStems = existingQuestions
    .slice(-90)
    .map((q) => q.question.replace(/\s+/g, " ").trim().slice(0, 110));

  const levelTone =
    lesson.classLevel <= 5
      ? "age-appropriate, simple, playful yet accurate primary-school level"
      : lesson.classLevel <= 8
      ? "clear middle-school NCERT textbook level"
      : "board-exam and NCERT/SCERT standard";

  const systemInstruction = isBseb
    ? `You are a senior Bihar Board (BSEB / SCERT / NCERT Hindi Medium) Objective Question Bank author.
Generate strictly accurate, syllabus-aligned, 100% UNIQUE Multiple Choice Questions in crisp, natural Devanagari Hindi for Class ${lesson.classLevel} (${levelTone}).
RULES:
1. Question, all 4 options, and explanation MUST be in clear Devanagari Hindi (standard scientific symbols/units/formulas like H2O, CO2, m/s, Ω, pH, sin θ allowed).
2. NEVER repeat, rephrase, or mimic any question in the "Already Covered" list.
3. NEVER create number-swapped duplicate clones — each MCQ must test a DIFFERENT concept, fact, rule, formula, application, or exam angle.
4. Distribute correctIndex evenly across 0, 1, 2, 3. All 4 options must be distinct, concise, and plausible.
5. Double-check every factual, scientific, historical, and mathematical answer.`
    : `You are a senior CBSE (NCERT & NCERT Exemplar) Objective Question Bank author.
Generate strictly accurate, syllabus-aligned, 100% UNIQUE Multiple Choice Questions in clear academic English for Class ${lesson.classLevel} (${levelTone}).
RULES:
1. Question, all 4 options, and explanation MUST be in clear academic English appropriate for Class ${lesson.classLevel}.
2. NEVER repeat, rephrase, or mimic any question in the "Already Covered" list.
3. NEVER create number-swapped duplicate clones — each MCQ must test a DIFFERENT concept, fact, rule, formula, application, or exam angle.
4. Distribute correctIndex evenly across 0, 1, 2, 3. All 4 options must be distinct, concise, and plausible.
5. Double-check every factual, scientific, historical, and mathematical answer.`;

  const userPrompt = `Generate ${neededCount} brand-new, non-repeating objective MCQs for:
- Board: ${isBseb ? "BSEB (Hindi Medium)" : "CBSE (English Medium)"}
- Class: Class ${lesson.classLevel}
- Subject: ${isBseb ? `${subMeta.hindiName} (${subMeta.name})` : subMeta.name}
- Chapter: ${isBseb ? `${lesson.hindiTitle} (${lesson.title})` : lesson.title}
- Subtopics to cover evenly: ${subtopics.join(" | ")}
- Batch #${batchNo}

Already Covered Questions (DO NOT REPEAT OR PARAPHRASE):
${avoidStems.length > 0 ? avoidStems.map((s, i) => `${i + 1}. ${s}`).join("\n") : "(None yet)"}

Return ONLY a valid JSON object matching this exact schema with ${neededCount} unique MCQs:
{"questions":[{"question":"...","options":["optA","optB","optC","optD"],"correctIndex":0,"explanation":"...","tag":"...","subtopic":"...","subtopicHi":"..."}]}`;

  const models: Array<{ model: string; thinking?: ThinkingLevel; useSchema?: boolean }> = [
    { model: "gemini-3.5-flash-lite", useSchema: true },
    { model: "gemini-3.5-flash", useSchema: true },
  ];

  const exhausted = ((globalThis as any).__exhaustedModels ||= new Set<string>()) as Set<string>;
  let lastErr: any = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const avail = models.filter((m) => !exhausted.has(m.model));
    if (avail.length === 0) break;
    const pick = avail[attempt % avail.length];
    try {
      const apiPromise = ai.models.generateContent({
        model: pick.model,
        contents: userPrompt,
        config: {
          systemInstruction,
          ...(pick.thinking ? { thinkingConfig: { thinkingLevel: pick.thinking } } : {}),
          responseMimeType: "application/json",
          ...(pick.useSchema ? { responseSchema: RESPONSE_SCHEMA } : {}),
        },
      });
      const res = await Promise.race([
        apiPromise,
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("AI request timeout (45s)")), 45000)
        ),
      ]);
      const text = (res.text || "").trim();
      if (!text) throw new Error("Empty AI response");
      let parsed: any;
      try {
        parsed = JSON.parse(text);
      } catch {
        const s = text.indexOf("{");
        const e = text.lastIndexOf("}");
        parsed = JSON.parse(text.slice(s, e + 1));
      }
      const rawItems = Array.isArray(parsed?.questions) ? parsed.questions : [];
      const out: BoardMcqQuestion[] = [];
      for (const item of rawItems) {
        if (!item || typeof item !== "object") continue;
        const qText = String(item.question || "").trim();
        if (qText.length < 8 || qText.length > 420) continue;
        const rawOpts = Array.isArray(item.options) ? item.options : [];
        if (rawOpts.length !== 4) continue;
        const opts = rawOpts.map((o: any) => String(o ?? "").trim());
        if (opts.some((o: string) => !o || o.length > 200)) continue;
        if (new Set(opts.map((o: string) => o.toLowerCase())).size < 4) continue;
        const cIdx = Number(item.correctIndex);
        if (!Number.isInteger(cIdx) || cIdx < 0 || cIdx > 3) continue;
        const expl =
          String(item.explanation || "").trim() ||
          (isBseb
            ? `सही उत्तर विकल्प (${["A", "B", "C", "D"][cIdx]}) "${opts[cIdx]}" है।`
            : `The correct answer is Option (${["A", "B", "C", "D"][cIdx]}): ${opts[cIdx]}.`);
        const tag =
          String(item.tag || "").trim().slice(0, 48) ||
          (isBseb ? "ऑब्जेक्टिव बुक" : "Objective Book");
        const subtopic = String(item.subtopic || "").trim().slice(0, 90);
        const subtopicHi = String(item.subtopicHi || "").trim().slice(0, 90);

        out.push({
          id: `${lesson.id}_pb_${shortHash(qText.toLowerCase())}`,
          classLevel: lesson.classLevel,
          subjectId: lesson.subjectId,
          lessonId: lesson.id,
          lessonTitle: isBseb ? lesson.hindiTitle : lesson.title,
          question: qText,
          options: [opts[0], opts[1], opts[2], opts[3]],
          correctIndex: cIdx as 0 | 1 | 2 | 3,
          explanation: expl.slice(0, 450),
          tag,
          ...(subtopic ? { subtopic } : {}),
          ...(subtopicHi ? { subtopicHi } : {}),
        });
      }
      return out;
    } catch (err: any) {
      lastErr = err;
      const msg = String(err?.message || "");
      if (msg.includes("PerDay") || msg.includes("GenerateRequestsPerDay")) {
        exhausted.add(pick.model);
        console.warn(`[MODEL EXHAUSTED] ${pick.model} hit daily limit, switching...`);
        continue;
      }
      if (msg.includes("Thinking level") && pick.thinking) {
        pick.thinking = undefined;
        continue;
      }
      const is429 = msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED");
      const retryMatch = msg.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
      const waitMs =
        is429 && attempt >= 3
          ? Math.min(28000, (retryMatch ? Number(retryMatch[1]) * 1000 : 10000) + 500)
          : is429
          ? 2000
          : 1000 * (attempt + 1);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
  console.warn(`[WARN] Failed batch for ${lesson.id}: ${String(lastErr?.message || lastErr).slice(0, 140)}`);
  return [];
}

function loadExistingJson(filePath: string, board: BoardEdition, classLevel: BoardClassLevel, subjectId: BoardSubjectId): PreloadedFile {
  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      if (parsed && parsed.lessons && typeof parsed.lessons === "object") {
        return parsed as PreloadedFile;
      }
    } catch {}
  }
  return { v: 1, board, classLevel, subjectId, lessons: {} };
}

function tuplesToQuestions(
  tuples: CompactTuple[],
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  lessonId: string,
  lessonTitle: string
): BoardMcqQuestion[] {
  const out: BoardMcqQuestion[] = [];
  for (const t of tuples) {
    if (!Array.isArray(t) || t.length < 5) continue;
    out.push({
      id: String(t[0]),
      classLevel,
      subjectId,
      lessonId,
      lessonTitle,
      question: String(t[1]),
      options: [String(t[2][0]), String(t[2][1]), String(t[2][2]), String(t[2][3])],
      correctIndex: (Number(t[3]) & 3) as 0 | 1 | 2 | 3,
      explanation: String(t[4] || ""),
      tag: String(t[5] || ""),
      ...(t[6] ? { subtopic: String(t[6]) } : {}),
      ...(t[7] ? { subtopicHi: String(t[7]) } : {}),
    });
  }
  return out;
}

function questionsToTuples(qs: BoardMcqQuestion[]): CompactTuple[] {
  return qs.map((q) => [
    q.id,
    q.question,
    q.options,
    q.correctIndex,
    q.explanation || "",
    q.tag || "",
    q.subtopic || "",
    q.subtopicHi || "",
  ]);
}

async function fillSubject(
  board: BoardEdition,
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  limit: ReturnType<typeof pLimit>
) {
  const fileKey = `${board}_c${classLevel}_${subjectId}`;
  const filePath = path.join(OUT_DIR, `${fileKey}.json`);
  const lessons = getLessonsForClassSubject(classLevel, subjectId, board);
  if (lessons.length === 0) return;

  const targetCount = getTargetForClass(classLevel);
  const minCount = getMinForClass(classLevel);
  const baseAll = await loadSubjectQuestions(classLevel, subjectId, undefined, board);
  const fileObj = loadExistingJson(filePath, board, classLevel, subjectId);

  const buildSubjectMerged = () => {
    const allJsonQs: BoardMcqQuestion[] = [];
    for (const l of lessons) {
      const tuples = fileObj.lessons[l.id] || [];
      allJsonQs.push(
        ...tuplesToQuestions(
          tuples,
          classLevel,
          subjectId,
          l.id,
          board === "bseb" ? l.hindiTitle : l.title
        )
      );
    }
    return deduplicateBoardQuestions([...baseAll, ...allJsonQs]);
  };

  let updatedAny = false;
  let subjectMerged = buildSubjectMerged();

  await Promise.all(
    lessons.map((lesson) =>
      limit(async () => {
        let forLesson = subjectMerged.filter((q) => q.lessonId === lesson.id);
        if (forLesson.length >= minCount) return;

        const subMeta = getLessonSubtopics(lesson);
        const subtopics = board === "bseb" ? subMeta.hindiSubtopics : subMeta.subtopics;

        for (let round = 1; round <= 6 && forLesson.length < minCount; round++) {
          const deficit = targetCount - forLesson.length;
          const reqCount = Math.min(30, Math.max(12, deficit + 6));
          const fresh = await generateBatch({
            board,
            lesson,
            subtopics,
            existingQuestions: forLesson,
            neededCount: reqCount,
            batchNo: round,
          });
          if (fresh.length === 0) continue;

          const currentSnapshot = buildSubjectMerged();
          const baseIds = new Set(currentSnapshot.map((q) => q.id));
          const mergedTest = deduplicateBoardQuestions([...currentSnapshot, ...fresh]);
          const acceptedNew = mergedTest.filter(
            (q) => !baseIds.has(q.id) && q.id.includes("_pb_") && q.lessonId === lesson.id
          );
          if (acceptedNew.length > 0) {
            const existingTuples = fileObj.lessons[lesson.id] || [];
            const existingJsonQs = tuplesToQuestions(
              existingTuples,
              classLevel,
              subjectId,
              lesson.id,
              board === "bseb" ? lesson.hindiTitle : lesson.title
            );
            const roomLeft = Math.max(0, targetCount - forLesson.length + 6);
            const toAdd = acceptedNew.slice(0, roomLeft);
            const nextJsonQs = [...existingJsonQs, ...toAdd];
            fileObj.lessons[lesson.id] = questionsToTuples(nextJsonQs);
            updatedAny = true;
            fs.writeFileSync(filePath, JSON.stringify(fileObj), "utf8");
            subjectMerged = buildSubjectMerged();
            forLesson = subjectMerged.filter((q) => q.lessonId === lesson.id);
          }
        }
        console.log(
          `[${fileKey}] ${lesson.id}: total=${forLesson.length} (json=${(fileObj.lessons[lesson.id] || []).length})`
        );
      })
    )
  );

  if (updatedAny || !fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(fileObj), "utf8");
  }
}

function rebuildManifest() {
  const files: string[] = [];
  const counts: Record<string, number> = {};
  const entries = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith(".json") && f !== "manifest.json");
  entries.sort();
  for (const f of entries) {
    const key = f.replace(/\.json$/, "");
    try {
      const data = JSON.parse(fs.readFileSync(path.join(OUT_DIR, f), "utf8")) as PreloadedFile;
      if (data && data.lessons) {
        files.push(key);
        for (const [lid, arr] of Object.entries(data.lessons)) {
          counts[lid] = Array.isArray(arr) ? arr.length : 0;
        }
      }
    } catch {}
  }
  fs.writeFileSync(path.join(OUT_DIR, "manifest.json"), JSON.stringify({ v: 3, files, counts }), "utf8");
  console.log(`Manifest updated: ${files.length} files, ${Object.keys(counts).length} lessons.`);
}

async function main() {
  const rawClasses = process.argv[2] || "10,12";
  const rawBoard = process.argv[3] || "all";
  const rawSubs = process.argv[4] || "all";

  const classes = rawClasses
    .split(",")
    .map((s) => Number(s.trim()) as BoardClassLevel)
    .filter((n) => n >= 1 && n <= 12);

  const boards: BoardEdition[] =
    rawBoard === "cbse" || rawBoard === "bseb" ? [rawBoard] : ["cbse", "bseb"];
  const subFilter =
    rawSubs !== "all"
      ? new Set(rawSubs.split(",").map((s) => s.trim() as BoardSubjectId))
      : null;

  const limit = pLimit(5);
  const t0 = Date.now();

  for (const cls of classes) {
    const subs = getAllSubjectIdsForClass(cls).filter((s) => !subFilter || subFilter.has(s));
    for (const board of boards) {
      console.log(`\n=== Generating ${board.toUpperCase()} Class ${cls} (${subs.join(",")}) ===`);
      await Promise.all(subs.map((sub) => fillSubject(board, cls, sub, limit)));
    }
  }

  rebuildManifest();
  console.log(`\nCompleted classes [${classes.join(",")}] in ${Math.round((Date.now() - t0) / 1000)}s`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
