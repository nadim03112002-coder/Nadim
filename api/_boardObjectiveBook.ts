import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { rtdbAdminFetch, rtdbAdminPut } from "./_firebaseAdminAuth.js";
import { getKvDocFromSupabase, upsertKvDocInSupabase } from "./_supabaseServer.js";

export type ObjectiveBookBoard = "cbse" | "bseb";

export interface ObjectiveBookQuestion {
  id: string;
  classLevel: number;
  subjectId: string;
  lessonId: string;
  lessonTitle: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  tag: string;
  subtopic?: string;
  subtopicHi?: string;
}

const VALID_SUBJECTS = new Set([
  "physics",
  "chemistry",
  "biology",
  "history",
  "geography",
  "polity",
  "economics",
  "mathematics",
  "hindi",
  "english",
  "evs",
  "gk",
]);

const SUBJECT_NAMES: Record<string, { en: string; hi: string }> = {
  physics: { en: "Physics", hi: "भौतिक विज्ञान" },
  chemistry: { en: "Chemistry", hi: "रसायन विज्ञान" },
  biology: { en: "Biology", hi: "जीव विज्ञान" },
  history: { en: "History", hi: "इतिहास" },
  geography: { en: "Geography", hi: "भूगोल" },
  polity: { en: "Political Science / Civics", hi: "राजनीति विज्ञान / नागरिक शास्त्र" },
  economics: { en: "Economics", hi: "अर्थशास्त्र" },
  mathematics: { en: "Mathematics", hi: "गणित" },
  hindi: { en: "Hindi", hi: "हिंदी" },
  english: { en: "English", hi: "अंग्रेजी" },
  evs: { en: "Environmental Studies (EVS)", hi: "पर्यावरण अध्ययन" },
  gk: { en: "General Knowledge", hi: "सामान्य ज्ञान" },
};

const CACHE_DIR = path.join(os.tmpdir(), "nsta-objective-book-cache-v1");
const MAX_CACHED_PER_LESSON = 100;
const memoryCache = new Map<string, ObjectiveBookQuestion[]>();
const inFlightByLesson = new Map<string, Promise<ExpandResult>>();

// Simple sliding-window per-IP rate limit (max 40 generation calls per 10 mins)
const ipRateWindows = new Map<string, number[]>();

function checkRateLimit(req: any): boolean {
  const rawIp = String(
    req?.headers?.["x-forwarded-for"] ||
      req?.socket?.remoteAddress ||
      req?.ip ||
      "local"
  )
    .split(",")[0]
    .trim();
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const recent = (ipRateWindows.get(rawIp) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 40) {
    ipRateWindows.set(rawIp, recent);
    return false;
  }
  recent.push(now);
  ipRateWindows.set(rawIp, recent);
  return true;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function sanitizeKey(board: ObjectiveBookBoard, lessonId: string): string {
  const cleanLesson = String(lessonId || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 80);
  return `${board}__${cleanLesson}`;
}

function normalizeStem(text: string): string {
  return String(text || "")
    .toLowerCase()
    .replace(/[?"'`.,;:()[\]{}।?!–—-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getNumericalSignature(text: string): string {
  const hasDigits = /\d/.test(text);
  if (!hasDigits) return "";
  const stripped = normalizeStem(text).replace(/\d+(?:\.\d+)?/g, "#");
  return stripped.includes("#") ? stripped : "";
}

function shortHash(input: string): string {
  return crypto.createHash("sha1").update(input).digest("hex").slice(0, 8);
}

function ensureCacheDir(): void {
  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
  } catch {
    // ignore read-only fs
  }
}

function readDiskCache(cacheKey: string): ObjectiveBookQuestion[] | null {
  try {
    const filePath = path.join(CACHE_DIR, `${cacheKey}.json`);
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (Array.isArray(parsed?.questions)) {
      return parsed.questions as ObjectiveBookQuestion[];
    }
  } catch {
    // ignore corrupt disk cache
  }
  return null;
}

function writeDiskCache(cacheKey: string, questions: ObjectiveBookQuestion[]): void {
  try {
    ensureCacheDir();
    const filePath = path.join(CACHE_DIR, `${cacheKey}.json`);
    fs.writeFileSync(
      filePath,
      JSON.stringify({ updatedAt: new Date().toISOString(), questions }),
      "utf8"
    );
  } catch {
    // ignore disk errors
  }
}

async function readSharedChapterCache(
  board: ObjectiveBookBoard,
  lessonId: string
): Promise<ObjectiveBookQuestion[]> {
  const key = sanitizeKey(board, lessonId);
  if (memoryCache.has(key)) {
    return memoryCache.get(key)!;
  }

  const disk = readDiskCache(key);
  if (disk && disk.length > 0) {
    memoryCache.set(key, disk);
    return disk;
  }

  // Try cloud shared cache (RTDB or Supabase KV)
  try {
    const [rtdbDoc, sbDoc] = await Promise.all([
      rtdbAdminFetch<{ questions?: ObjectiveBookQuestion[] }>(`board_objective_books/${key}`).catch(
        () => null
      ),
      getKvDocFromSupabase<{ questions?: ObjectiveBookQuestion[] }>(
        `board_objective_books/${key}`
      ).catch(() => null),
    ]);
    const fromCloud =
      Array.isArray(rtdbDoc?.questions) && rtdbDoc.questions.length > 0
        ? rtdbDoc.questions
        : Array.isArray(sbDoc?.questions) && sbDoc.questions.length > 0
        ? sbDoc.questions
        : [];
    if (fromCloud.length > 0) {
      memoryCache.set(key, fromCloud);
      writeDiskCache(key, fromCloud);
      return fromCloud;
    }
  } catch {
    // non-fatal cloud read failure
  }

  return [];
}

async function writeSharedChapterCache(
  board: ObjectiveBookBoard,
  lessonId: string,
  questions: ObjectiveBookQuestion[]
): Promise<void> {
  const key = sanitizeKey(board, lessonId);
  const trimmed = questions.slice(0, MAX_CACHED_PER_LESSON);
  memoryCache.set(key, trimmed);
  writeDiskCache(key, trimmed);

  const payload = {
    board,
    lessonId,
    count: trimmed.length,
    updatedAt: new Date().toISOString(),
    questions: trimmed,
  };

  await Promise.allSettled([
    rtdbAdminPut(`board_objective_books/${key}`, payload),
    upsertKvDocInSupabase(`board_objective_books/${key}`, payload),
  ]);
}

function validateAndDeduplicateGenerated(params: {
  rawItems: any[];
  board: ObjectiveBookBoard;
  classLevel: number;
  subjectId: string;
  lessonId: string;
  lessonTitle: string;
  existingStems: string[];
  existingCached: ObjectiveBookQuestion[];
}): ObjectiveBookQuestion[] {
  const seenStems = new Set<string>();
  const seenNumSigs = new Set<string>();

  for (const stem of params.existingStems) {
    const norm = normalizeStem(stem);
    if (norm) seenStems.add(norm);
    const numSig = getNumericalSignature(stem);
    if (numSig) seenNumSigs.add(numSig);
  }
  for (const q of params.existingCached) {
    const norm = normalizeStem(q.question);
    if (norm) seenStems.add(norm);
    const numSig = getNumericalSignature(q.question);
    if (numSig) seenNumSigs.add(numSig);
  }

  const accepted: ObjectiveBookQuestion[] = [];
  const idPrefix = params.board === "bseb" && !params.lessonId.startsWith("bseb_")
    ? `bseb_${params.lessonId}`
    : params.lessonId;

  for (const item of params.rawItems) {
    if (!item || typeof item !== "object") continue;
    const questionText = String(item.question || "").trim();
    if (questionText.length < 10 || questionText.length > 420) continue;

    const rawOpts = Array.isArray(item.options) ? item.options : [];
    if (rawOpts.length !== 4) continue;
    const cleanOpts = rawOpts.map((o: any) => String(o ?? "").trim());
    if (cleanOpts.some((o: string) => o.length === 0 || o.length > 200)) continue;
    const distinctOpts = new Set(cleanOpts.map((o: string) => o.toLowerCase()));
    if (distinctOpts.size < 4) continue;

    const cIdx = Number(item.correctIndex);
    if (!Number.isInteger(cIdx) || cIdx < 0 || cIdx > 3) continue;

    const norm = normalizeStem(questionText);
    if (!norm || seenStems.has(norm)) continue;

    const numSig = getNumericalSignature(questionText);
    if (numSig && seenNumSigs.has(numSig)) continue;

    const explanation =
      String(item.explanation || "").trim() ||
      (params.board === "bseb"
        ? `सही उत्तर विकल्प (${["A", "B", "C", "D"][cIdx]}) "${cleanOpts[cIdx]}" है।`
        : `The correct answer is Option (${["A", "B", "C", "D"][cIdx]}): ${cleanOpts[cIdx]}.`);

    const tag =
      String(item.tag || "").trim().slice(0, 48) ||
      (params.board === "bseb" ? "ऑब्जेक्टिव बुक" : "Objective Book");

    const subtopic = String(item.subtopic || "").trim().slice(0, 90) || undefined;
    const subtopicHi = String(item.subtopicHi || "").trim().slice(0, 90) || undefined;

    seenStems.add(norm);
    if (numSig) seenNumSigs.add(numSig);

    accepted.push({
      id: `${idPrefix}_bk_${shortHash(norm)}`,
      classLevel: params.classLevel,
      subjectId: params.subjectId,
      lessonId: params.lessonId,
      lessonTitle: params.lessonTitle,
      question: questionText,
      options: [cleanOpts[0], cleanOpts[1], cleanOpts[2], cleanOpts[3]],
      correctIndex: cIdx as 0 | 1 | 2 | 3,
      explanation: explanation.slice(0, 450),
      tag,
      ...(subtopic ? { subtopic } : {}),
      ...(subtopicHi ? { subtopicHi } : {}),
    });
  }

  return accepted;
}

interface ExpandRequestParams {
  board: ObjectiveBookBoard;
  classLevel: number;
  subjectId: string;
  lessonId: string;
  lessonTitle: string;
  lessonHindiTitle: string;
  subtopics: string[];
  existingStems: string[];
  baseCount: number;
  batchSize: number;
  targetTotal: number;
}

interface ExpandResult {
  ok: boolean;
  questions: ObjectiveBookQuestion[];
  newlyAdded: ObjectiveBookQuestion[];
  totalAvailable: number;
  targetTotal: number;
  reachedTarget: boolean;
  fromCache: boolean;
  error?: string;
}

async function generateBatchWithGemini(
  params: ExpandRequestParams,
  existingCached: ObjectiveBookQuestion[],
  neededCount: number
): Promise<ObjectiveBookQuestion[]> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const subjectMeta = SUBJECT_NAMES[params.subjectId] || {
    en: params.subjectId,
    hi: params.subjectId,
  };
  const isBseb = params.board === "bseb";
  const allAvoidStems = Array.from(
    new Set([
      ...params.existingStems.map((s) => String(s || "").trim().slice(0, 120)),
      ...existingCached.map((q) => q.question.slice(0, 120)),
    ])
  )
    .filter(Boolean)
    .slice(-110);

  const subtopicsLine =
    params.subtopics.length > 0
      ? params.subtopics.join(" | ")
      : isBseb
      ? params.lessonHindiTitle
      : params.lessonTitle;

  const systemInstruction = isBseb
    ? `You are a senior Bihar School Examination Board (BSEB / SCERT / NCERT Hindi Medium) Objective Question Bank author (like Brilliant, Target & MBD Objective Book).
Generate strictly accurate, syllabus-aligned, 100% UNIQUE Multiple Choice Questions in crisp, natural Devanagari Hindi for Class ${params.classLevel}.
RULES:
1. Every question, all 4 options, and the explanation MUST be written in clear Devanagari Hindi (scientific symbols/formulas/SI units like H2O, CO2, m/s, Ω, pH, sin θ are fine).
2. NEVER repeat, rephrase, or mimic any question from the "Already Covered" list.
3. NEVER create number-swapped duplicate numerical clones (every question must test a DIFFERENT concept, subtopic, law, reaction, formula, fact, year, definition, or exam angle).
4. Cover diverse Bihar Board Objective Book patterns: NCERT/SCERT textbook line-by-line facts, Board Previous Year Questions (PYQ), formulas & SI units, daily-life applications, "इनमें से कौन-सा सही/गलत है?", and conceptual HOTS.
5. Distribute correctIndex evenly across 0, 1, 2, 3. All 4 options must be distinct, plausible, and concise.
6. Verify mathematical, scientific, and historical accuracy carefully before finalizing correctIndex.`
    : `You are a senior CBSE (NCERT & NCERT Exemplar) Objective Question Bank author (like Oswaal / Arihant Board Objective Bank).
Generate strictly accurate, syllabus-aligned, 100% UNIQUE Multiple Choice Questions in clear academic English for Class ${params.classLevel}.
RULES:
1. Every question, all 4 options, and the explanation MUST be in clear, crisp academic English appropriate for Class ${params.classLevel}.
2. NEVER repeat, rephrase, or mimic any question from the "Already Covered" list.
3. NEVER create number-swapped duplicate numerical clones (every question must test a DIFFERENT concept, subtopic, rule, formula, fact, date, or application angle).
4. Cover diverse Objective Book patterns: NCERT line-by-line textbook facts, Board PYQs, formulas/units/equations, real-life conceptual applications, negative-stem ("Which of the following is NOT..."), and NCERT Exemplar HOTS.
5. Distribute correctIndex evenly across 0, 1, 2, 3. All 4 options must be distinct, plausible, and concise.
6. Double-check every calculation, scientific fact, and historical date so correctIndex is 100% accurate.`;

  const userPrompt = `Generate exactly ${neededCount} brand-new, non-repeating objective-book MCQs for:
- Board: ${isBseb ? "Bihar Board (BSEB / SCERT Hindi Medium)" : "CBSE (NCERT English Medium)"}
- Class: Class ${params.classLevel}
- Subject: ${isBseb ? `${subjectMeta.hi} (${subjectMeta.en})` : subjectMeta.en}
- Chapter: ${isBseb ? `${params.lessonHindiTitle} (${params.lessonTitle})` : params.lessonTitle}
- Subtopics to cover evenly: ${subtopicsLine}
- Current batch index: ${Math.floor(existingCached.length / 25) + 1} (explore fresh, deeper textbook concepts & exam angles not yet tested!)

Already Covered Questions (DO NOT REPEAT OR PARAPHRASE ANY OF THESE):
${allAvoidStems.length > 0 ? allAvoidStems.map((s, i) => `${i + 1}. ${s}`).join("\n") : "(None yet)"}

Return strictly valid JSON matching the schema with ${neededCount} unique MCQs.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question: {
              type: Type.STRING,
              description: "Clear, self-contained MCQ prompt.",
            },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Exactly 4 distinct plausible answer choices.",
            },
            correctIndex: {
              type: Type.INTEGER,
              description: "Zero-based index of the single correct option (0, 1, 2, or 3).",
            },
            explanation: {
              type: Type.STRING,
              description: "Concise 1-2 sentence textbook explanation of why the answer is correct.",
            },
            tag: {
              type: Type.STRING,
              description: "Short exam tag such as PYQ, NCERT Fact, Concept, Formula, or Application.",
            },
            subtopic: {
              type: Type.STRING,
              description: "Short English subtopic label from this chapter.",
            },
            subtopicHi: {
              type: Type.STRING,
              description: "Short Hindi subtopic label from this chapter.",
            },
          },
          required: ["question", "options", "correctIndex", "explanation"],
        },
      },
    },
    required: ["questions"],
  };

  const modelAttempts: Array<{ model: string; thinkingLevel?: ThinkingLevel; delayMs: number }> = [
    { model: "gemini-3.5-flash", thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 0 },
    { model: "gemini-3.5-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 600 },
    { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW, delayMs: 800 },
  ];

  let response: any = null;
  let lastErr: any = null;
  for (const attempt of modelAttempts) {
    if (attempt.delayMs > 0) {
      await new Promise((r) => setTimeout(r, attempt.delayMs));
    }
    try {
      response = await ai.models.generateContent({
        model: attempt.model,
        contents: userPrompt,
        config: {
          systemInstruction,
          ...(attempt.thinkingLevel
            ? { thinkingConfig: { thinkingLevel: attempt.thinkingLevel } }
            : {}),
          responseMimeType: "application/json",
          responseSchema,
        },
      });
      if (response?.text) break;
    } catch (err: any) {
      lastErr = err;
      const errStr = String(err?.message || "");
      const isTransient =
        errStr.includes("503") ||
        errStr.includes("UNAVAILABLE") ||
        errStr.includes("high demand") ||
        errStr.includes("DEADLINE_EXCEEDED") ||
        errStr.includes("500");
      if (!isTransient) {
        throw err;
      }
    }
  }

  if (!response) {
    throw lastErr || new Error("AI service is temporarily busy. Please try again shortly.");
  }

  const rawText = (response.text ?? "").trim();
  if (!rawText) {
    throw new Error("Empty response returned by AI question generator.");
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const start = rawText.indexOf("{");
    const end = rawText.lastIndexOf("}");
    if (start !== -1 && end > start) {
      parsed = JSON.parse(rawText.slice(start, end + 1));
    } else {
      throw new Error("Malformed JSON returned by AI question generator.");
    }
  }

  const rawList = Array.isArray(parsed?.questions)
    ? parsed.questions
    : Array.isArray(parsed)
    ? parsed
    : [];

  return validateAndDeduplicateGenerated({
    rawItems: rawList,
    board: params.board,
    classLevel: params.classLevel,
    subjectId: params.subjectId,
    lessonId: params.lessonId,
    lessonTitle: isBseb ? params.lessonHindiTitle || params.lessonTitle : params.lessonTitle,
    existingStems: params.existingStems,
    existingCached,
  });
}

async function runLockedExpand(params: ExpandRequestParams): Promise<ExpandResult> {
  const existingCached = await readSharedChapterCache(params.board, params.lessonId);
  const currentTotal = params.baseCount + existingCached.length;

  if (currentTotal >= params.targetTotal) {
    return {
      ok: true,
      questions: existingCached,
      newlyAdded: [],
      totalAvailable: currentTotal,
      targetTotal: params.targetTotal,
      reachedTarget: true,
      fromCache: true,
    };
  }

  const remaining = Math.max(0, params.targetTotal - currentTotal);
  const requestCount = Math.min(Math.max(10, params.batchSize), Math.min(30, remaining + 4));

  const generated = await generateBatchWithGemini(params, existingCached, requestCount);
  const cappedNew = generated.slice(0, Math.max(remaining, params.batchSize));
  const merged = [...existingCached, ...cappedNew].slice(0, MAX_CACHED_PER_LESSON);

  if (cappedNew.length > 0) {
    await writeSharedChapterCache(params.board, params.lessonId, merged);
  }

  const newTotal = params.baseCount + merged.length;
  return {
    ok: true,
    questions: merged,
    newlyAdded: cappedNew,
    totalAvailable: newTotal,
    targetTotal: params.targetTotal,
    reachedTarget: newTotal >= params.targetTotal,
    fromCache: false,
  };
}

export async function handleGetObjectiveBook(req: any, res: any): Promise<any> {
  try {
    const boardRaw = String(req.query?.board || "cbse").trim().toLowerCase();
    const board: ObjectiveBookBoard = boardRaw === "bseb" ? "bseb" : "cbse";
    const countsOnly = String(req.query?.countsOnly || "") === "1";

    if (countsOnly) {
      const rawIds = String(req.query?.lessonIds || "").trim();
      const lessonIds = rawIds
        .split(",")
        .map((s) => s.trim())
        .filter((s) => /^[a-zA-Z0-9_-]{2,80}$/.test(s))
        .slice(0, 60);

      const counts: Record<string, number> = {};
      await Promise.all(
        lessonIds.map(async (lid) => {
          const cached = await readSharedChapterCache(board, lid);
          if (cached.length > 0) {
            counts[lid] = cached.length;
          }
        })
      );
      return res.status(200).json({ ok: true, board, counts });
    }

    const lessonId = String(req.query?.lessonId || "").trim();
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(lessonId)) {
      return res.status(400).json({ ok: false, error: "Invalid lessonId" });
    }

    const questions = await readSharedChapterCache(board, lessonId);
    return res.status(200).json({
      ok: true,
      board,
      lessonId,
      count: questions.length,
      questions,
    });
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error: err?.message || "Failed to fetch objective book cache",
    });
  }
}

export async function handleExpandObjectiveBook(req: any, res: any): Promise<any> {
  try {
    if (!checkRateLimit(req)) {
      return res.status(429).json({
        ok: false,
        error: "Too many expansion requests. Please wait a moment and try again.",
      });
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const boardRaw = String(body.board || "cbse").trim().toLowerCase();
    const board: ObjectiveBookBoard = boardRaw === "bseb" ? "bseb" : "cbse";

    const classLevel = Math.round(Number(body.classLevel));
    if (!Number.isInteger(classLevel) || classLevel < 1 || classLevel > 12) {
      return res.status(400).json({ ok: false, error: "Invalid classLevel (1-12)" });
    }

    const subjectId = String(body.subjectId || "").trim().toLowerCase();
    if (!VALID_SUBJECTS.has(subjectId)) {
      return res.status(400).json({ ok: false, error: "Invalid subjectId" });
    }

    const lessonId = String(body.lessonId || "").trim();
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(lessonId)) {
      return res.status(400).json({ ok: false, error: "Invalid lessonId" });
    }

    const lessonTitle = String(body.lessonTitle || "").trim().slice(0, 160);
    const lessonHindiTitle = String(body.lessonHindiTitle || lessonTitle).trim().slice(0, 160);
    if (!lessonTitle && !lessonHindiTitle) {
      return res.status(400).json({ ok: false, error: "lessonTitle is required" });
    }

    const subtopics = Array.isArray(body.subtopics)
      ? body.subtopics
          .map((s: any) => String(s || "").trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 12)
      : [];

    const existingStems = Array.isArray(body.existingStems)
      ? body.existingStems
          .map((s: any) => String(s || "").trim().slice(0, 140))
          .filter(Boolean)
          .slice(0, 120)
      : [];

    const baseCount = Math.max(0, Math.min(100, Math.round(Number(body.baseCount || 0))));
    const batchSize = Math.max(10, Math.min(30, Math.round(Number(body.batchSize || 25))));
    const targetTotal = Math.max(30, Math.min(100, Math.round(Number(body.targetTotal || 90))));

    const lockKey = sanitizeKey(board, lessonId);
    let promise = inFlightByLesson.get(lockKey);
    if (!promise) {
      promise = runLockedExpand({
        board,
        classLevel,
        subjectId,
        lessonId,
        lessonTitle: lessonTitle || lessonHindiTitle,
        lessonHindiTitle: lessonHindiTitle || lessonTitle,
        subtopics,
        existingStems,
        baseCount,
        batchSize,
        targetTotal,
      }).finally(() => {
        inFlightByLesson.delete(lockKey);
      });
      inFlightByLesson.set(lockKey, promise);
    }

    const result = await promise;
    return res.status(200).json(result);
  } catch (err: any) {
    const rawMsg = String(err?.message || "Failed to generate objective book MCQs");
    const isKeyErr =
      rawMsg.includes("API_KEY_INVALID") ||
      rawMsg.includes("API key not valid") ||
      rawMsg.includes("PERMISSION_DENIED") ||
      rawMsg.includes("GEMINI_API_KEY");
    const isQuotaErr = rawMsg.includes("429") || rawMsg.includes("RESOURCE_EXHAUSTED");

    const status = isQuotaErr ? 429 : isKeyErr ? 503 : 500;
    const friendlyError = isKeyErr
      ? "Gemini API key is missing or invalid. Please check or select your key in Settings > Secrets."
      : isQuotaErr
      ? "AI question limit reached temporarily. Please wait a moment and try again."
      : rawMsg;

    return res.status(status).json({
      ok: false,
      code: isKeyErr ? "API_KEY_INVALID" : isQuotaErr ? "QUOTA_EXCEEDED" : "GENERATION_FAILED",
      error: friendlyError,
    });
  }
}
