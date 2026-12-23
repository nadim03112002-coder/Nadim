import type express from "express";
import { GoogleGenAI } from "@google/genai";

let sharedAi: GoogleGenAI | null = null;
let sharedAudioAi: GoogleGenAI | null = null;
let initializedKey = "";

function getGeminiClients(): { ai: GoogleGenAI; audioAi: GoogleGenAI } | null {
  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;
  if (!sharedAi || !sharedAudioAi || initializedKey !== apiKey) {
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    sharedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    initializedKey = apiKey;
  }
  return { ai: sharedAi, audioAi: sharedAudioAi };
}

export async function handleAnalyzeNstaAgentRecording(
  req: express.Request,
  res: express.Response
) {
  try {
    const clients = getGeminiClients();
    if (!clients) {
      return res.status(503).json({
        ok: false,
        error: "GEMINI_API_KEY Settings > Secrets me configured nahi hai.",
      });
    }

    const body = req.body || {};
    let audioBase64 = String(body.audioBase64 || "").trim();
    let mimeType = String(body.mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";
    const audioUrl = String(body.audioUrl || "").trim();
    const triggerTitle = String(body.triggerTitle || "School Call").trim();
    const triggerCategory = String(body.triggerCategory || "CUSTOM").trim();
    const scriptSpoken = String(body.scriptSpoken || "").trim();
    const studentName = String(body.studentName || "Student").trim();
    const className = String(body.className || "").trim();
    const dueAmount = Number(body.dueAmount || 0);

    // If audioBase64 wasn't sent directly, try fetching from safe local or https URL
    if (!audioBase64 && audioUrl) {
      try {
        const origin = `${req.protocol}://${req.get("host")}`;
        const targetUrl = audioUrl.startsWith("/")
          ? `${origin}${audioUrl}`
          : audioUrl.startsWith("https://")
          ? audioUrl
          : "";
        if (targetUrl) {
          const resp = await fetch(targetUrl);
          if (resp.ok) {
            const arr = await resp.arrayBuffer();
            if (arr.byteLength > 0 && arr.byteLength <= 15 * 1024 * 1024) {
              audioBase64 = Buffer.from(arr).toString("base64");
              const ct = resp.headers.get("content-type");
              if (ct && ct.includes("audio/")) {
                mimeType = ct.split(";")[0].trim();
              }
            }
          }
        }
      } catch {}
    }

    if (!audioBase64) {
      return res.status(400).json({
        ok: false,
        error: "Audio data available nahi hai.",
      });
    }

    // Step 1: Transcribe the parent's call recording with gemini-3.5-transcribe
    const transcribeInteraction = await clients.audioAi.interactions.create({
      model: "gemini-3.5-transcribe",
      input: [
        {
          type: "audio",
          data: audioBase64,
          mime_type: mimeType,
        },
        {
          type: "text",
          text: "Transcribe this Hindi/English parent phone response accurately.",
        },
      ],
      store: false,
    });

    const transcript = String(transcribeInteraction.output_text || "").trim();
    if (!transcript) {
      return res.json({
        ok: true,
        transcript: "",
        summary: "Recording suni gayi par parent ki spasht aawaz detect nahi hui.",
        promiseDate: null,
      });
    }

    // Step 2: Summarize response & extract payment/action promise date in structured JSON
    const todayIst = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const summaryInteraction = await clients.ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "You summarize school-to-parent call recordings in concise Hinglish for the school admin and extract any promised payment/action date.",
      input: `Today's date (Asia/Kolkata): ${todayIst}
Trigger: ${triggerTitle} (${triggerCategory})
Student: ${studentName}${className ? ` (${className})` : ""}${dueAmount > 0 ? `, Pending Fee: ₹${dueAmount}` : ""}
Agent Script Spoken: ${scriptSpoken}
Parent Transcript: ${transcript}

Return a 1-2 line Hinglish summary of what the parent said, and if they promised a payment or action date, resolve it to YYYY-MM-DD (otherwise null).`,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            summary: {
              type: "string",
              description: "Concise 1-2 line Hinglish summary for School Admin.",
            },
            promiseDate: {
              type: ["string", "null"],
              description: "Resolved YYYY-MM-DD promise date if parent mentioned a date/day, else null.",
            },
          },
          required: ["summary", "promiseDate"],
        },
      },
    });

    let summary = transcript;
    let promiseDate: string | null = null;
    try {
      const parsed = JSON.parse(String(summaryInteraction.output_text || "{}").trim());
      if (parsed?.summary) summary = String(parsed.summary).trim();
      if (parsed?.promiseDate && /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.promiseDate).trim())) {
        promiseDate = String(parsed.promiseDate).trim();
      }
    } catch {}

    return res.json({
      ok: true,
      transcript,
      summary,
      promiseDate,
    });
  } catch (err: any) {
    const msg = String(err?.message || "Gemini audio analysis failed");
    console.error("[NSTA Agent Gemini Analyze] Error:", msg);
    return res.status(500).json({
      ok: false,
      error: msg,
    });
  }
}
