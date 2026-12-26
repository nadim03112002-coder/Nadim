import type express from "express";
import { authenticateRequest } from "./_firebaseAdminAuth.js";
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
  | "OPEN_WEBSITE";

export interface NstaAiResponsePayload {
  ok: true;
  reply: string;
  speechText: string;
  action: {
    type: NstaAiActionType;
    label: string;
  };
  engine: "zero_api" | "groq" | "local_fallback";
  model?: string;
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

  // Only bypass Groq for explicit quick-chip clicks or pure single-intent short commands
  const wordCount = q.split(/\s+/).filter(Boolean).length;
  if (!isQuickChip && wordCount > 5) return null;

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
      const reply = `${schoolName} me Online Admission Form mobile se 2 minute me bhara ja sakta hai. Neeche button par tap karke direct form kholein.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_ADMISSION", label: "Online Admission Form" },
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

  return null;
}

function buildLocalFallbackReply(
  message: string,
  mode: NstaAiMode,
  ctx: Record<string, any>
): NstaAiResponsePayload {
  const schoolName = String(ctx.schoolName || "SCHOOL+").trim();
  const q = message.toLowerCase();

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
    if (/(fee|fees|charge|tuition|paisa)/i.test(q)) {
      const reply = `${schoolName} ki class-wise fees aur admission package ki poori jaankari website ke "Campus & Fees" section me uplabdh hai.`;
      return {
        ok: true,
        reply,
        speechText: reply,
        action: { type: "OPEN_FEES", label: "Campus & Fees Dekhein" },
        engine: "local_fallback",
      };
    }
    const reply = `Namaste! Main ${schoolName} ka NSTA AI Assistant hoon. Aap Online Admission form bhar sakte hain, Campus & Fees jaankari dekh sakte hain, ya Student Portal me login kar sakte hain.`;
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
  const safeCtxJson = JSON.stringify(ctx).slice(0, 3500);

  return `You are NSTA AI, the official helpful smart assistant inside the SCHOOL+ app.
Today's date (Asia/Kolkata): ${todayIst}
Current mode: ${mode}
Live verified context JSON: ${safeCtxJson}

Rules:
1. Reply in warm, respectful, simple Hinglish (easy Hindi written in Roman script so parents in India understand effortlessly) unless user writes pure English.
2. Keep replies concise (2 to 4 short sentences max), clear, and practical.
3. NEVER invent fee figures, attendance dates, phone numbers, or marks that are NOT in Live verified context JSON. If a number is missing, tell the parent cleanly to open the relevant section using the action button.
4. Always return strict JSON matching this exact shape:
{
  "reply": "string",
  "speechText": "short clean spoken sentence for TTS without emojis or symbols",
  "action": {
    "type": "ONE_OF_ALLOWED_ACTION_TYPES",
    "label": "Short button label in Hinglish/English"
  }
}
Allowed action.type values:
- In student_parent mode: OPEN_FEES, OPEN_ATTENDANCE, OPEN_HOMEWORK, OPEN_BUS, OPEN_UPDATES, OPEN_CALL_DESK, OPEN_PROFILE, OPEN_ADVANCE, NONE
- In public_website or login_help mode: OPEN_ADMISSION, OPEN_LOGIN, OPEN_FEES, OPEN_VERIFY, OPEN_ENTRANCE, OPEN_WEBSITE, NONE`;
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

    // For student_parent or school_admin modes, verify caller if auth token is sent
    const caller = await authenticateRequest(req).catch(() => null);
    if (mode === "school_admin" && (!caller || caller.isAnonymous)) {
      return res.status(401).json({
        ok: false,
        error: "School Admin AI access ke liye login session zaroori hai.",
      });
    }

    // Build sanitized context (only safe non-secret display fields)
    const cleanContext: Record<string, any> = {
      schoolId: String(rawContext.schoolId || "").slice(0, 80),
      schoolName: String(rawContext.schoolName || "SCHOOL+").slice(0, 120),
      schoolPhone: String(rawContext.schoolPhone || "").slice(0, 40),
      schoolAddress: String(rawContext.schoolAddress || "").slice(0, 160),
      sessionLabel: String(rawContext.sessionLabel || "").slice(0, 40),
      admissionsOpen: rawContext.admissionsOpen !== false,
      classesSummary: String(rawContext.classesSummary || "").slice(0, 350),
      feeSummary: String(rawContext.feeSummary || "").slice(0, 350),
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

    // Step 1: Zero-API fast path for quick chips & direct shortcuts
    const zeroHit = tryZeroApiShortcut(message, mode, cleanContext, isQuickChip);
    if (zeroHit) {
      return res.status(200).json(zeroHit);
    }

    // Step 2: Check Groq API keys
    const entries = await getGroqKeyEntries(false);
    if (entries.length === 0) {
      return res.status(200).json(buildLocalFallbackReply(message, mode, cleanContext));
    }

    const rawHistory = Array.isArray(body.history) ? body.history.slice(-6) : [];
    const chatMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
      { role: "system", content: buildSystemInstruction(mode, cleanContext) },
    ];
    for (const h of rawHistory) {
      if (!h || typeof h !== "object") continue;
      const role = h.role === "assistant" ? "assistant" : "user";
      const content = String(h.content || "").trim().slice(0, 700);
      if (content) chatMessages.push({ role, content });
    }
    chatMessages.push({ role: "user", content: message });

    const modelName = "llama-3.3-70b-versatile";
    try {
      const parsed = await runWithGroqKeyRotation(async (apiKey) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 14_000);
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
                temperature: 0.35,
                max_tokens: 420,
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

      if (!replyText) {
        return res.status(200).json(buildLocalFallbackReply(message, mode, cleanContext));
      }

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
    } catch (err: any) {
      console.warn("[NSTA AI Groq Fallback]:", err?.message || err);
      return res.status(200).json(buildLocalFallbackReply(message, mode, cleanContext));
    }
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
