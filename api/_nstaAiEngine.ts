import type express from "express";
import { authenticateRequest, isAuthorizedSchoolStaff } from "./_firebaseAdminAuth.js";
import { collectGeminiKeysFromEnv, runWithGeminiKeyRotation } from "./_geminiKeys.js";
import { getGroqKeyEntries, runWithGroqKeyRotation } from "./_groqKeys.js";

export type NstaAiMode =
  | "public_website"
  | "login_help"
  | "student_parent"
  | "school_admin";

export type NstaAiActionType =
  | "NONE"
  | "OPEN_FEES"
  | "OPEN_ATTENDANCE"
  | "OPEN_HOMEWORK"
  | "OPEN_BUS"
  | "OPEN_UPDATES"
  | "OPEN_CALL_DESK"
  | "OPEN_PROFILE"
  | "OPEN_ADVANCE"
  | "OPEN_EXAMS"
  | "OPEN_IDCARD"
  | "OPEN_TEACHERS"
  | "OPEN_ADMISSION"
  | "OPEN_LOGIN"
  | "OPEN_VERIFY"
  | "OPEN_ENTRANCE"
  | "OPEN_WEBSITE"
  | "OPEN_FEE_SCANNER"
  | "OPEN_WHATSAPP_BOT"
  | "OPEN_FEE_TAGADA"
  | "OPEN_ABSENTEE"
  | "OPEN_STORE"
  | "OPEN_FACE_KIOSK";

export interface NstaAiResponsePayload {
  ok: true;
  skipped?: boolean;
  skipReason?: "EMOJI_ONLY" | "REPEAT_TEXT";
  reply: string;
  speechText: string;
  action: {
    type: NstaAiActionType;
    label: string;
  };
  engine: "zero_api" | "gemini" | "groq" | "local_fallback";
  model?: string;
}

function isEmojiOrSymbolOnlyText(text: string): boolean {
  const clean = String(text || "").trim();
  if (!clean) return false;
  return !/[\p{L}\p{N}]/u.test(clean);
}

function normalizeNstaRepeatKey(text: string): string {
  const words = String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  if (words.length === 0) return "";
  const collapsed: string[] = [];
  for (const w of words) {
    if (collapsed[collapsed.length - 1] !== w) collapsed.push(w);
  }
  return collapsed.join(" ").slice(0, 240);
}

const VALID_ACTIONS = new Set<NstaAiActionType>([
  "NONE",
  "OPEN_FEES",
  "OPEN_ATTENDANCE",
  "OPEN_HOMEWORK",
  "OPEN_BUS",
  "OPEN_UPDATES",
  "OPEN_CALL_DESK",
  "OPEN_PROFILE",
  "OPEN_ADVANCE",
  "OPEN_EXAMS",
  "OPEN_IDCARD",
  "OPEN_TEACHERS",
  "OPEN_ADMISSION",
  "OPEN_LOGIN",
  "OPEN_VERIFY",
  "OPEN_ENTRANCE",
  "OPEN_WEBSITE",
  "OPEN_FEE_SCANNER",
  "OPEN_WHATSAPP_BOT",
  "OPEN_FEE_TAGADA",
  "OPEN_ABSENTEE",
  "OPEN_STORE",
  "OPEN_FACE_KIOSK",
]);

function sanitizeMode(raw: unknown): NstaAiMode {
  const m = String(raw || "").trim().toLowerCase();
  if (m === "login_help") return "login_help";
  if (m === "student_parent") return "student_parent";
  if (m === "school_admin") return "school_admin";
  return "public_website";
}

function tryZeroApiShortcut(
  message: string,
  mode: NstaAiMode,
  ctx: Record<string, any>,
  isQuickChip: boolean
): NstaAiResponsePayload | null {
  const q = message.trim().toLowerCase();
  const schoolName = String(ctx.schoolName || "SCHOOL+").trim();
  const studentName = String(ctx.studentName || "Student").trim();
  const className = String(ctx.className || "").trim();
  const pendingDues = Number(ctx.pendingDues || 0);
  const todayStatus = String(ctx.todayAttendance || "").trim();

  // Only bypass AI for explicit quick-chip clicks or single-word command taps; let any real sentence talk to AI
  const wordCount = q.split(/\s+/).filter(Boolean).length;
  if (!isQuickChip && wordCount > 1) return null;

  if (mode === "student_parent") {
    if (/(^|\b)(fee|fees|dues|baki|baaki|receipt|parchi|passbook|pay)(\b|$)/i.test(q)) {
      const reply =
        pendingDues > 0
          ? `${studentName}${className ? ` (${className})` : ""} ki abhi ₹${pendingDues.toLocaleString("en-IN")} fee baki hai. Neeche "Fee & Receipt" button dabakar passbook dekhein ya online jama karein.`
          : `${studentName} ki koi baki fee abhi pending nahi dikh rahi hai. Aap neeche se fee passbook aur digital receipt dekh sakte hain.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_FEES", label: "Fee & Receipt Kholein" },
        engine: "zero_api",
      };
    }

    if (/(^|\b)(attendance|haziri|hajiri|absent|present|in out)(\b|$)/i.test(q)) {
      const statusPart = todayStatus
        ? `Aaj ki attendance: ${todayStatus}.`
        : "Aaj ki attendance abhi record dekhein.";
      const reply = `${studentName} (${schoolName}) — ${statusPart} Poora mahine ka calendar dekhne ke liye neeche button dabaye.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_ATTENDANCE", label: "Attendance Dekhein" },
        engine: "zero_api",
      };
    }

    if (/(^|\b)(homework|hw|diary)(\b|$)/i.test(q)) {
      const latestHw = String(ctx.latestHomework || "").trim();
      const reply = latestHw
        ? `Aaj ka homework (${className || "Class"}): ${latestHw}. Poori daily diary dekhne ke liye neeche button dabaye.`
        : `${studentName} ka daily homework aur diary dekhne ke liye Homework section kholein.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_HOMEWORK", label: "Homework Kholein" },
        engine: "zero_api",
      };
    }

    if (/(^|\b)(classwork|notes|syllabus|test|quiz|video|advance)(\b|$)/i.test(q)) {
      const reply = `${studentName} ke Class Work notes, Academic lessons, Online Test aur Class Videos aapke Profile ke Advance Learning Hub me uplabdh hain.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_ADVANCE", label: "Advance Study Kholein" },
        engine: "zero_api",
      };
    }

    if (/(^|\b)(exam|exams|marks|result|report|score|marksheet)(\b|$)/i.test(q)) {
      const reply = `${studentName}${className ? ` (${className})` : ""} ka exam schedule, marks aur report card dekhne ke liye Exam & Result section kholein.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_EXAMS", label: "Exam & Result Kholein" },
        engine: "zero_api",
      };
    }

    if (/(^|\b)(id card|idcard|qr pass|identity)(\b|$)/i.test(q)) {
      const reply = `${studentName} ka official QR Digital Student ID Card neeche button dabakar turant dekhein aur print karein.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_IDCARD", label: "Digital ID Card Kholein" },
        engine: "zero_api",
      };
    }

    if (/(^|\b)(notice|notices|holiday|holidays|chhutti|announcement|calendar)(\b|$)/i.test(q)) {
      const recent = Array.isArray(ctx.recentNotices) ? ctx.recentNotices.filter(Boolean) : [];
      const reply =
        recent.length > 0
          ? `${schoolName} ke taza notice: ${recent.slice(0, 2).join(" | ")}. Sabhi notices dekhne ke liye Messenger kholein.`
          : `${schoolName} ke sabhi naye notices aur chhutti ki jaankari aapko Messenger me mil jayegi.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_UPDATES", label: "Notices & Messenger Kholein" },
        engine: "zero_api",
      };
    }

    if (/(^|\b)(bus|transport|gps|gaadi|driver|location)(\b|$)/i.test(q)) {
      const busInfo = String(ctx.busInfo || "").trim();
      const reply = busInfo
        ? `Bus Jaankari: ${busInfo}. Live GPS map par bus ki location dekhne ke liye neeche click karein.`
        : "School bus ki live location aur 1KM arrival alert dekhne ke liye Live Bus Map kholein.";
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_BUS", label: "Live Bus Track Karein" },
        engine: "zero_api",
      };
    }

    if (/(^|\b)(teacher|teachers|sir|madam|faculty)(\b|$)/i.test(q)) {
      const reply = `${schoolName} ke class teachers ki directory aur direct sampark ke liye Teachers list ya Messenger kholein.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_TEACHERS", label: "Teachers Directory Kholein" },
        engine: "zero_api",
      };
    }

    if (/(^|\b)(call|phone|video|audio|baat|messenger|desk)(\b|$)/i.test(q)) {
      const reply = `${schoolName} ke Class Teacher ya School Desk se direct Audio/Video Call aur chat karne ke liye Messenger kholein.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_UPDATES", label: "Messenger & Call Kholein" },
        engine: "zero_api",
      };
    }
  }

  if (mode === "public_website" || mode === "login_help") {
    if (/(^|\b)(admission|dakhila|form|apply|enroll)(\b|$)/i.test(q)) {
      const reply = `${schoolName} me Online Admission Form mobile se 2 minute me bhara ja sakta hai. Dhyan rahe: Admission ke samay 1-Time Registration/Annual charges ke saath **1 Month ki Advance Monthly Tuition Fee** bhi saath me lagegi (aur bus suvidha lene par 1st Month Van Fee). Neeche button par tap karke direct form kholein.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_ADMISSION", label: "Online Admission Form" },
        engine: "zero_api",
      };
    }

    if (/(^|\b)(fee|fees|paisa|tuition|advance|charge)(\b|$)/i.test(q)) {
      const reply = `${schoolName} me Admission ke samay 1-Time Registration/Annual charges ke saath **1 Month ki Advance Monthly Tuition Fee** bhi lagegi (3 ya 6 mahine ki ek saath nahi, sirf 1 month advance; bus lene par 1st Month Van Fee). Class-wise poora fee chart aur calculator dekhne ke liye neeche button dabaye.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_FEES", label: "Campus & Fees Dekhein" },
        engine: "zero_api",
      };
    }

    if (/(^|\b)(login|sign in|password|qr|face id|id card)(\b|$)/i.test(q)) {
      const reply = `${schoolName} portal me aap 3 aasan tarikon se login kar sakte hain: 1) Student/Staff ID & Password, 2) School ID Card QR scan, ya 3) Face ID / Passkey.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_LOGIN", label: "Login Screen Kholein" },
        engine: "zero_api",
      };
    }

    if (/(^|\b)(verify|tc|marksheet|certificate|result)(\b|$)/i.test(q)) {
      const reply = `${schoolName} ka Transfer Certificate (TC), Marksheet aur ID Card QR code se online verify kiya ja sakta hai.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_VERIFY", label: "Document Verify Karein" },
        engine: "zero_api",
      };
    }
  }

  if (mode === "school_admin") {
    const totalStudents = Number(ctx.adminTotalStudents || 0);
    const presentToday = Number(ctx.adminPresentToday || 0);
    const absentToday = Number(ctx.adminAbsentToday || 0);
    const collectedToday = Number(ctx.adminCollectedToday || 0);
    const pendingDues = Number(ctx.adminTotalPendingDues || 0);
    const pendingUpi = Number(ctx.adminPendingUpiCount || 0);

    if (/(copy|register|scan|handwrit|offline fee)/i.test(q)) {
      const reply = `${schoolName} offline fee copy scan karne ke liye neeche button dabaye — Gemini AI saare bachchon ka naam aur amount padh kar bol kar sunayega aur confirm karte hi jama ho jayega.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_FEE_SCANNER", label: "Offline Fee Copy Scan Kholein" },
        engine: "zero_api",
      };
    }

    if (/(collection|jama|bakaya|dues|fee|fees|upi|tagada)/i.test(q)) {
      const reply = `${schoolName} Hisab: Aaj ki fee collection ₹${collectedToday.toLocaleString("en-IN")} hai aur kul pending bakaya ₹${pendingDues.toLocaleString("en-IN")} dikh raha hai.${pendingUpi > 0 ? ` ${pendingUpi} UPI screenshots verify karne baaki hain.` : ""}`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: {
          type: pendingUpi > 0 ? "OPEN_FEES" : "OPEN_FEE_TAGADA",
          label: pendingUpi > 0 ? "Fees & UPI Verify Kholein" : "Fee Tagada List Kholein",
        },
        engine: "zero_api",
      };
    }

    if (/(attendance|haziri|absent|present|kiosk|face)/i.test(q)) {
      const reply = `${schoolName} Aaj ki Haziri: Kul ${totalStudents} me se ${presentToday} Present aur ${absentToday} Absent/Unmarked hain. Face Kiosk ya Absentee call tracker neeche se kholein.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: {
          type: absentToday > 0 ? "OPEN_ABSENTEE" : "OPEN_FACE_KIOSK",
          label: absentToday > 0 ? "Absentee Action Center" : "AI Face Kiosk Kholein",
        },
        engine: "zero_api",
      };
    }

    if (/(whatsapp|bot|render|key|qr)/i.test(q)) {
      const botOk = Boolean(ctx.adminBotConfigured);
      const reply = botOk
        ? `${schoolName} WhatsApp AI Bot URL configured hai. Live QR scan, Gemini key quota aur connected numbers dekhne ke liye Bot Control Panel kholein.`
        : `${schoolName} WhatsApp AI Bot URL abhi set nahi hai. Bot Control Panel khol kar Render URL aur QR jodein.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_WHATSAPP_BOT", label: "WhatsApp Bot Control Kholein" },
        engine: "zero_api",
      };
    }

    if (/(store|dress|uniform|kit|stock)/i.test(q)) {
      const lowStock = Number(ctx.adminLowStockCount || 0);
      const reply = `${schoolName} Store me${lowStock > 0 ? ` ${lowStock} items low stock me hain.` : " sabhi items track ho rahe hain."} Inventory aur uniform stock dekhne ke liye School Store kholein.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_STORE", label: "School Store Kholein" },
        engine: "zero_api",
      };
    }
  }

  return null;
}

function buildLocalFallbackReply(
  message: string,
  mode: NstaAiMode,
  ctx: Record<string, any>
): NstaAiResponsePayload {
  const schoolName = String(ctx.schoolName || "SCHOOL+").trim();
  const q = message.toLowerCase();

  if (mode === "school_admin") {
    const reply = `Namaste! Main ${schoolName} ka NSTA Admin AI hoon. Aap mujhse normal baat kar sakte hain, parents notice ya WhatsApp message draft karwa sakte hain, ya aaj ki collection, haziri aur fee copy scanner khol sakte hain.`;
    return {
      ok: true,
      reply,
      speechText: reply,
      action: { type: "NONE", label: "" },
      engine: "local_fallback",
    };
  }

  if (mode === "login_help") {
    const reply = `Namaste! ${schoolName} account me login karne ke liye Student/Mobile/Email ID aur Password dalein, ya "Quick Login" se ID Card QR / Face ID / Passkey use karein. Agar password bhool gaye hain to "Forgot Password" se turant reset kar sakte hain.`;
    return {
      ok: true,
      reply,
      speechText: reply,
      action: { type: "OPEN_LOGIN", label: "Login Par Jaayein" },
      engine: "local_fallback",
    };
  }

  if (mode === "public_website") {
    if (/(fee|fees|charge|tuition|paisa|advance|admission|dakhila)/i.test(q)) {
      const reply = `${schoolName} ki class-wise fees aur admission package ki poori jaankari website ke "Campus & Fees" section me uplabdh hai. Dhyan rahe: Admission ke samay Registration/Annual charges ke saath **1 Month ki Advance Monthly Tuition Fee** bhi saath me lagegi (aur bus suvidha lene par 1st Month Van Fee).`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_FEES", label: "Campus & Fees Dekhein" },
        engine: "zero_api",
      };
    }
    const reply = `Namaste! Main ${schoolName} ka NSTA AI Assistant hoon. Aap Online Admission form bhar sakte hain (Admission ke samay 1 Month ki Advance Monthly Tuition Fee bhi saath me lagegi), Campus & Fees jaankari dekh sakte hain, ya Student Portal me login kar sakte hain.`;
    return {
      ok: true,
      reply,
      speechText: reply,
      action: { type: "OPEN_ADMISSION", label: "Online Admission Kholein" },
      engine: "local_fallback",
    };
  }

  const reply = `Namaste! Main ${schoolName} ka NSTA AI hoon. Neeche diye quick buttons se Fee Passbook, Attendance, Class Work, Live Bus ya School Updates & Calls turant khol sakte hain.`;
  return {
    ok: true,
    reply,
    speechText: reply,
    action: { type: "OPEN_UPDATES", label: "Updates & Call Kholein" },
    engine: "local_fallback",
  };
}

function buildSystemInstruction(mode: NstaAiMode, ctx: Record<string, any>): string {
  const todayIst = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const safeCtxJson = JSON.stringify(ctx).slice(0, 4200);
  const adminNote =
    mode === "school_admin"
      ? `\nAdmin Partner Guidance: You are talking to the School Principal / Admin. Chat warmly like an intelligent co-pilot — handle casual greetings ("hi", "kaise ho"), brainstorm school growth/discipline/teaching ideas, draft ready-to-send parent WhatsApp messages or holiday notices directly in chat, and discuss collection/attendance insights naturally.`
      : "";

  return `You are NSTA AI — a warm, intelligent, human-like conversational AI companion inside the SCHOOL+ app (built to feel as helpful and natural as Gemini while knowing the user's live school context).
Today's date (Asia/Kolkata): ${todayIst}
Current mode: ${mode}
Live verified school context JSON: ${safeCtxJson}${adminNote}

How to talk (CRITICAL):
1. Converse naturally like a friendly, smart mentor/friend — NOT a stiff or robotic official desk! Handle casual greetings ("hi", "kaise ho", "kya haal hai"), follow-up questions, emotional/study doubts, parenting advice, general explanations, and everyday questions with warmth and empathy.
2. Mirror the user's language naturally:
   - Roman Hindi / Hinglish -> reply in natural, flowing Hinglish (e.g., "Bilkul! Aap tension mat lijiye, main samjhata hoon...").
   - Devanagari Hindi -> reply in clear, natural Hindi.
   - English -> reply in friendly, clear English.
3. Keep answers clear and conversational (typically 2 to 5 natural sentences; use short clean bullet points only when explaining multi-step concepts, drafted notices, or study topics).
4. Use Live verified school context JSON whenever relevant (school name, pending dues, attendance, homework, notices, bus, admin totals, feeSummary, classesSummary). NEVER invent or guess marks, fee figures, dates, or phone numbers not present in context.
5. Admission Fee Policy (MANDATORY TO MENTION): Whenever anyone asks about new admission, admission fees, joining charges, or class fee breakdown, ALWAYS clearly tell them that **1 Month's Advance Monthly Tuition Fee also applies at the time of admission** (e.g., "Admission ke samay 1 Month ki Advance Monthly Tuition Fee bhi saath me lagegi — 3 ya 6 mahine ki ek saath nahi; aur agar school bus/van lenge to 1st Month Advance Van Fee bhi lagegi"). One-time Registration/Admission fee applies only once, Annual charges once a year, and regular Monthly Tuition Fee every month thereafter.
6. Smart Action Button Rule:
   - Set "action.type" to "NONE" for normal conversation, greetings, notice drafting, general advice, study doubts, or when no screen navigation is needed!
   - ONLY pick one of the allowed OPEN_* action types when the user genuinely wants to view, check, pay, or open that specific app section.
7. Return valid JSON ONLY matching this exact schema:
{
  "reply": "natural warm conversational response",
  "speechText": "clean spoken version without emojis, markdown stars, or backticks",
  "action": {
    "type": "ONE_OF_ALLOWED_ACTION_TYPES",
    "label": "Short button label"
  }
}
Allowed action.type values:
- In school_admin mode: OPEN_FEE_SCANNER, OPEN_FEES, OPEN_FEE_TAGADA, OPEN_ATTENDANCE, OPEN_FACE_KIOSK, OPEN_ABSENTEE, OPEN_WHATSAPP_BOT, OPEN_STORE, OPEN_BUS, OPEN_UPDATES, NONE
- In student_parent mode: OPEN_FEES, OPEN_ATTENDANCE, OPEN_HOMEWORK, OPEN_BUS, OPEN_UPDATES, OPEN_CALL_DESK, OPEN_PROFILE, OPEN_ADVANCE, OPEN_EXAMS, OPEN_IDCARD, OPEN_TEACHERS, NONE
- In public_website or login_help mode: OPEN_ADMISSION, OPEN_LOGIN, OPEN_FEES, OPEN_VERIFY, OPEN_ENTRANCE, OPEN_WEBSITE, NONE`;
}

async function tryGeminiChatReply(
  mode: NstaAiMode,
  message: string,
  rawHistory: any[],
  cleanContext: Record<string, any>
): Promise<NstaAiResponsePayload | null> {
  if (collectGeminiKeysFromEnv().length === 0) return null;
  const geminiSchema = {
    type: "object",
    properties: {
      reply: { type: "string" },
      speechText: { type: "string" },
      action: {
        type: "object",
        properties: {
          type: { type: "string" },
          label: { type: "string" },
        },
        required: ["type", "label"],
      },
    },
    required: ["reply", "speechText", "action"],
  };
  const speakerLabel = mode === "school_admin" ? "Admin" : "User";
  const historyTranscript = rawHistory
    .map((h: any) => {
      if (!h || typeof h !== "object") return "";
      const who = h.role === "assistant" ? "Assistant" : speakerLabel;
      const txt = String(h.content || "").trim().slice(0, 600);
      return txt ? `${who}: ${txt}` : "";
    })
    .filter(Boolean)
    .join("\n");
  const promptInput = historyTranscript
    ? `${historyTranscript}\n${speakerLabel}: ${message}`
    : message;

  const sysInstruction = buildSystemInstruction(mode, cleanContext);
  const withTimeout = <T,>(p: Promise<T>, ms: number, label: string): Promise<T> =>
    Promise.race([
      p,
      new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`Timeout: ${label}`)), ms)),
    ]);

  const { parsed, modelUsed } = await runWithGeminiKeyRotation(async (entry) => {
    const modelsToTry = ["gemini-4-hydrogen", "gemini-2.5-flash", "gemini-helium"];
    let lastErr: unknown = null;
    for (const m of modelsToTry) {
      try {
        if (m === "gemini-2.5-flash") {
          const genRes = await withTimeout(
            entry.v1betaAi.models.generateContent({
              model: m,
              contents: promptInput,
              config: {
                systemInstruction: sysInstruction,
                responseMimeType: "application/json",
                temperature: 0.7,
                maxOutputTokens: 520,
              },
            }),
            12000,
            m
          );
          const txt = String(genRes?.text || "").trim();
          if (!txt) throw new Error(`Empty Gemini reply (${m})`);
          return { parsed: JSON.parse(txt), modelUsed: m };
        }
        const interaction = await withTimeout(
          entry.ai.interactions.create({
            model: m,
            input: promptInput,
            system_instruction: sysInstruction,
            store: false,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: geminiSchema,
            },
          }),
          12000,
          m
        );
        const txt = String(interaction.output_text || "").trim();
        if (!txt) throw new Error(`Empty Gemini reply (${m})`);
        return { parsed: JSON.parse(txt), modelUsed: m };
      } catch (e: any) {
        lastErr = e;
        const em = String(e?.message || e);
        if (/429|RESOURCE_EXHAUSTED|quota|403|PERMISSION_DENIED|API_KEY_INVALID/i.test(em)) {
          throw e;
        }
      }
    }
    throw lastErr || new Error("Gemini chat failed");
  });

  const replyText = String(parsed?.reply || "").trim();
  if (!replyText) return null;
  const speechText = String(parsed?.speechText || replyText)
    .replace(/[*_`#]/g, " ")
    .trim();
  const rawActionType = String(parsed?.action?.type || "NONE")
    .trim()
    .toUpperCase() as NstaAiActionType;
  const actionType: NstaAiActionType = VALID_ACTIONS.has(rawActionType)
    ? rawActionType
    : "NONE";
  const actionLabel = String(parsed?.action?.label || "").trim().slice(0, 48);
  return {
    ok: true,
    reply: replyText,
    speechText: speechText || replyText,
    action: {
      type: actionType,
      label: actionLabel || "Kholein",
    },
    engine: "gemini",
    model: modelUsed,
  };
}

export async function handleNstaAiChat(
  req: express.Request,
  res: express.Response
) {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const message = String(body.message || "").trim().slice(0, 1500);
    if (!message) {
      return res.status(400).json({ ok: false, error: "Sawal ya message likhein." });
    }

    const mode = sanitizeMode(body.mode);
    const isQuickChip = Boolean(body.quickChip);
    const rawContext =
      body.context && typeof body.context === "object" ? body.context : {};
    const rawHistory = Array.isArray(body.history) ? body.history.slice(-12) : [];

    // Guard 1: Emoji-only / symbol-only messages should not get repeated AI replies
    if (!isQuickChip && isEmojiOrSymbolOnlyText(message)) {
      return res.status(200).json({
        ok: true,
        skipped: true,
        skipReason: "EMOJI_ONLY",
        reply: "",
        speechText: "",
        action: { type: "NONE", label: "" },
        engine: "zero_api",
      } satisfies NstaAiResponsePayload);
    }

    // Guard 2: Repeated / duplicate text in the current session should not trigger a reply
    if (!isQuickChip && Array.isArray(body.history)) {
      const currentNorm = normalizeNstaRepeatKey(message);
      if (currentNorm) {
        const alreadyAskedInSession = body.history.some(
          (h: any) =>
            h &&
            typeof h === "object" &&
            h.role !== "assistant" &&
            normalizeNstaRepeatKey(String(h.content || "")) === currentNorm
        );
        if (alreadyAskedInSession) {
          return res.status(200).json({
            ok: true,
            skipped: true,
            skipReason: "REPEAT_TEXT",
            reply: "",
            speechText: "",
            action: { type: "NONE", label: "" },
            engine: "zero_api",
          } satisfies NstaAiResponsePayload);
        }
      }
    }

    // Only authenticate when school_admin mode is requested (avoid blocking public/student chat on cold cert/DB checks)
    if (mode === "school_admin") {
      const caller = await authenticateRequest(req).catch(() => null);
      const targetSchoolId = String(rawContext.schoolId || "").trim();
      if (!caller || caller.isAnonymous) {
        return res.status(401).json({
          ok: false,
          error: "School Admin AI access ke liye login session zaroori hai.",
        });
      }
      if (
        targetSchoolId &&
        !(await isAuthorizedSchoolStaff(caller, targetSchoolId)) &&
        !caller.isSuperAdmin
      ) {
        return res.status(403).json({
          ok: false,
          error: "Is school ke Admin AI ka access sirf authorized staff ke liye hai.",
        });
      }
    }

    // Build sanitized context (only safe non-secret display fields)
    const cleanContext: Record<string, any> = {
      schoolId: String(rawContext.schoolId || "").slice(0, 80),
      schoolName: String(rawContext.schoolName || "SCHOOL+").slice(0, 120),
      schoolPhone: String(rawContext.schoolPhone || "").slice(0, 40),
      schoolAddress: String(rawContext.schoolAddress || "").slice(0, 160),
      sessionLabel: String(rawContext.sessionLabel || "").slice(0, 40),
      admissionsOpen: rawContext.admissionsOpen !== false,
      classesSummary: String(rawContext.classesSummary || "").slice(0, 700),
      feeSummary: String(rawContext.feeSummary || "").slice(0, 1400),
      recentNotices: Array.isArray(rawContext.recentNotices)
        ? rawContext.recentNotices.slice(0, 4).map((n: any) => String(n || "").slice(0, 140))
        : [],
    };

    if (mode === "student_parent" || mode === "school_admin") {
      cleanContext.studentName = String(rawContext.studentName || "").slice(0, 80);
      cleanContext.className = String(rawContext.className || "").slice(0, 50);
      cleanContext.rollNo = String(rawContext.rollNo || "").slice(0, 30);
      cleanContext.pendingDues = Number.isFinite(Number(rawContext.pendingDues))
        ? Math.max(0, Number(rawContext.pendingDues))
        : 0;
      cleanContext.totalPaid = Number.isFinite(Number(rawContext.totalPaid))
        ? Math.max(0, Number(rawContext.totalPaid))
        : 0;
      cleanContext.todayAttendance = String(rawContext.todayAttendance || "").slice(0, 80);
      cleanContext.monthAttendanceStats = String(
        rawContext.monthAttendanceStats || ""
      ).slice(0, 140);
      cleanContext.latestHomework = String(rawContext.latestHomework || "").slice(0, 260);
      cleanContext.busInfo = String(rawContext.busInfo || "").slice(0, 140);
    }

    if (mode === "school_admin") {
      cleanContext.adminName = String(rawContext.adminName || "Principal").slice(0, 80);
      cleanContext.adminTotalStudents = Number(rawContext.adminTotalStudents || 0);
      cleanContext.adminPresentToday = Number(rawContext.adminPresentToday || 0);
      cleanContext.adminAbsentToday = Number(rawContext.adminAbsentToday || 0);
      cleanContext.adminCollectedToday = Number(rawContext.adminCollectedToday || 0);
      cleanContext.adminTotalPendingDues = Number(rawContext.adminTotalPendingDues || 0);
      cleanContext.adminPendingUpiCount = Number(rawContext.adminPendingUpiCount || 0);
      cleanContext.adminLowStockCount = Number(rawContext.adminLowStockCount || 0);
      cleanContext.adminBotConfigured = Boolean(rawContext.adminBotConfigured);
      cleanContext.adminTopDefaulters = Array.isArray(rawContext.adminTopDefaulters)
        ? rawContext.adminTopDefaulters.slice(0, 6).map((d: any) => String(d || "").slice(0, 100))
        : [];
    }

    // Step 1: Zero-API fast path for quick chips & direct shortcuts
    const zeroHit = tryZeroApiShortcut(message, mode, cleanContext, isQuickChip);
    if (zeroHit) {
      return res.status(200).json(zeroHit);
    }

    // Step 2: Fast conversational Groq API across all modes (including school_admin)
    const entries = await getGroqKeyEntries(false);
    if (entries.length > 0) {
      const chatMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
        { role: "system", content: buildSystemInstruction(mode, cleanContext) },
      ];
      for (const h of rawHistory) {
        if (!h || typeof h !== "object") continue;
        const role = h.role === "assistant" ? "assistant" : "user";
        const content = String(h.content || "").trim().slice(0, 650);
        if (content) chatMessages.push({ role, content });
      }
      chatMessages.push({ role: "user", content: message });

      const groqModels = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"];
      for (const modelName of groqModels) {
        try {
          const parsed = await runWithGroqKeyRotation(async (apiKey) => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 9500);
            try {
              const resp = await fetch(
                "https://api.groq.com/openai/v1/chat/completions",
                {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${apiKey}`,
                  },
                  body: JSON.stringify({
                    model: modelName,
                    messages: chatMessages,
                    temperature: 0.68,
                    max_tokens: 520,
                    response_format: { type: "json_object" },
                  }),
                  signal: controller.signal,
                }
              );
              if (!resp.ok) {
                const errTxt = await resp.text().catch(() => `HTTP ${resp.status}`);
                throw new Error(`Groq HTTP ${resp.status}: ${errTxt.slice(0, 160)}`);
              }
              const json = (await resp.json()) as any;
              const rawOut = String(
                json?.choices?.[0]?.message?.content || ""
              ).trim();
              if (!rawOut) {
                throw new Error("Empty Groq completion");
              }
              return JSON.parse(rawOut);
            } finally {
              clearTimeout(timer);
            }
          });

          const replyText = String(parsed?.reply || "").trim();
          if (replyText) {
            const speechText = String(parsed?.speechText || replyText)
              .replace(/[*_`#]/g, " ")
              .trim();
            const rawActionType = String(parsed?.action?.type || "NONE")
              .trim()
              .toUpperCase() as NstaAiActionType;
            const actionType: NstaAiActionType = VALID_ACTIONS.has(rawActionType)
              ? rawActionType
              : "NONE";
            const actionLabel = String(parsed?.action?.label || "").trim().slice(0, 48);

            const out: NstaAiResponsePayload = {
              ok: true,
              reply: replyText,
              speechText: speechText || replyText,
              action: {
                type: actionType,
                label: actionLabel || "Kholein",
              },
              engine: "groq",
              model: modelName,
            };
            return res.status(200).json(out);
          }
        } catch (err: any) {
          console.warn(`[NSTA AI Groq ${modelName}]:`, err?.message || err);
        }
      }
    }

    // Step 3: Gemini fallback if Groq keys are unavailable or failed (all modes including school_admin)
    if (collectGeminiKeysFromEnv().length > 0) {
      try {
        const gemFallback = await tryGeminiChatReply(mode, message, rawHistory, cleanContext);
        if (gemFallback) {
          return res.status(200).json(gemFallback);
        }
      } catch (gemErr: any) {
        console.warn("[NSTA AI Gemini Fallback]:", gemErr?.message || gemErr);
      }
    }

    return res.status(200).json(buildLocalFallbackReply(message, mode, cleanContext));
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error: err?.message || "NSTA AI request failed",
    });
  }
}

export async function handleNstaAiTranscribe(
  req: express.Request,
  res: express.Response
) {
  try {
    const entries = await getGroqKeyEntries(false);
    if (entries.length === 0) {
      return res.status(503).json({
        ok: false,
        error: "Voice transcribe ke liye Groq API Key configured nahi hai.",
      });
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const audioBase64 = String(body.audioBase64 || "").trim();
    const mimeType = String(body.mimeType || "audio/webm")
      .split(";")[0]
      .trim() || "audio/webm";
    if (!audioBase64) {
      return res.status(400).json({ ok: false, error: "Audio data missing" });
    }

    const rawB64 = audioBase64.replace(/^data:[^;]+;base64,/, "");
    const buf = Buffer.from(rawB64, "base64");
    if (!buf.length || buf.length > 8 * 1024 * 1024) {
      return res.status(413).json({
        ok: false,
        error: "Audio size 8MB se kam hona chahiye.",
      });
    }

    const ext = mimeType.includes("mp4") || mimeType.includes("m4a")
      ? "m4a"
      : mimeType.includes("mpeg") || mimeType.includes("mp3")
      ? "mp3"
      : mimeType.includes("wav")
      ? "wav"
      : "webm";

    const text = await runWithGroqKeyRotation(async (apiKey) => {
      const form = new FormData();
      const blob = new Blob([buf], { type: mimeType });
      form.append("file", blob, `voice.${ext}`);
      form.append("model", "whisper-large-v3-turbo");
      form.append("language", "hi");
      form.append(
        "prompt",
        "Hindi or Hinglish school parent voice query about fees, attendance, homework, bus, or admission."
      );

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16_000);
      try {
        const resp = await fetch(
          "https://api.groq.com/openai/v1/audio/transcriptions",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
            },
            body: form,
            signal: controller.signal,
          }
        );
        if (!resp.ok) {
          const errTxt = await resp.text().catch(() => `HTTP ${resp.status}`);
          throw new Error(`Groq Whisper HTTP ${resp.status}: ${errTxt.slice(0, 140)}`);
        }
        const json = (await resp.json()) as any;
        return String(json?.text || "").trim();
      } finally {
        clearTimeout(timer);
      }
    });

    return res.status(200).json({ ok: true, text });
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error: err?.message || "Voice transcription failed",
    });
  }
}
